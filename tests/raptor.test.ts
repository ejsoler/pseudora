import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Interpreter } from "../src/core/interpreter";
import { newFunction, newProgram, newStmt, type Program, type Stmt } from "../src/core/model";
import { exportRaptor, importRaptor, looksLikeRaptor } from "../src/core/raptor";

const s = (kind: Stmt["kind"], props: object = {}) => Object.assign(newStmt(kind), props) as Stmt;

function run(p: Program, inputs: string[] = []): string {
  let out = "";
  const it = new Interpreter(p, { output: (t, nl) => (out += t + (nl ? "\n" : "")) }).run();
  let r = it.next();
  while (!r.done) r = r.value.type === "input" ? it.next(inputs.shift()) : it.next();
  return out;
}

function program(...body: Stmt[]): Program {
  const p = newProgram();
  p.functions[0].body = body;
  return p;
}

/** Saves as RAPTOR and opens the result again. */
function roundTrip(p: Program): Program {
  return importRaptor(exportRaptor(p).xml).program;
}

describe("RAPTOR files: saving", () => {
  it("writes the XML format of the current RAPTOR", () => {
    const { xml } = exportRaptor(program(s("output", { expression: '"Hi"' })));
    expect(xml.startsWith("<MainWindowViewModel.Raptor_File")).toBe(true);
    expect(xml).toContain("<a:Text>Main</a:Text><a:kind>Subchart</a:kind>");
    expect(xml).toContain(">Start</_text_str>");
    expect(xml).toContain(">End</_text_str>");
    expect(xml).toContain('"Hi"');
  });

  it("writes functions as procedures, with the returned value as an output parameter", () => {
    const p = program(s("declare", { names: "y", type: "Integer" }), s("assign", { variable: "y", expression: "Twice(4)" }), s("output", { expression: "y" }));
    const twice = newFunction("Twice");
    twice.params = [{ name: "x", type: "Integer", isArray: false }];
    twice.returnType = "Integer";
    twice.returnVar = "r";
    twice.body = [s("declare", { names: "r", type: "Integer" }), s("assign", { variable: "r", expression: "x * 2" })];
    p.functions.push(twice);
    const { xml } = exportRaptor(p);
    expect(xml).toContain('<a:Subchart i:type="a:Procedure_Chart">');
    expect(xml).toContain("Twice(4, y)"); // y = Twice(4) is a call that stores the result in y
    expect(xml).toContain("Start (in x, out r)");
    expect(roundTrip(p).functions.map((f) => f.name)).toEqual(["Main", "Twice"]);
  });

  it("renames variables that RAPTOR reserves (number, pi, max, ...)", () => {
    const p = program(s("declare", { names: "number", type: "Integer" }), s("assign", { variable: "number", expression: "5" }), s("output", { expression: "number" }));
    const { xml } = exportRaptor(p);
    expect(xml).toContain("number_:=5");
    expect(run(roundTrip(p))).toBe("5\n");
  });

  it("uses + to join text and puts a comparison stored in a variable into an If", () => {
    const p = program(
      s("declare", { names: "n", type: "Integer" }),
      s("declare", { names: "big", type: "Boolean" }),
      s("assign", { variable: "n", expression: "7" }),
      s("assign", { variable: "big", expression: "n > 5" }),
      s("if", { condition: "big", then: [s("output", { expression: '"n is " & n' })], else: [] }),
    );
    const { xml, notes } = exportRaptor(p);
    expect(xml).not.toContain("&amp;"); // no & operator
    expect(xml).toContain('"n is " + n');
    expect(notes.join(" ")).toContain("If blocks");
    expect(run(roundTrip(p))).toBe("n is 7\n");
  });

  it("turns Pseudora-only blocks and functions RAPTOR lacks into comments", () => {
    const { xml, notes } = exportRaptor(program(s("forward", { distance: "10" }), s("output", { expression: "ToString(5) & Len(\"ab\")" }), s("output", { expression: "EndOfFile()" })));
    expect(xml).toContain("Pseudora forward block (not available in RAPTOR)");
    expect(xml).toContain("Not available in RAPTOR: Output EndOfFile()");
    expect(notes.join(" ")).toContain("saved as comments");
  });
});

describe("RAPTOR files: round trip keeps what a program does", () => {
  it("assignments, loops and a for loop", () => {
    const p = program(
      s("declare", { names: "i, total", type: "Integer" }),
      s("assign", { variable: "total", expression: "0" }),
      s("for", { variable: "i", start: "1", end: "5", step: "1", body: [s("assign", { variable: "total", expression: "total + i" })] }),
      s("output", { expression: "total" }),
      s("while", { condition: "total > 12", body: [s("assign", { variable: "total", expression: "total - 5" })] }),
      s("output", { expression: "total" }),
      s("do", { condition: "total < 20", body: [s("assign", { variable: "total", expression: "total * 2" })] }),
      s("output", { expression: "total" }),
    );
    expect(run(roundTrip(p))).toBe(run(p));
    expect(run(p)).toBe("15\n10\n20\n");
  });

  it("input, if/else and text", () => {
    const p = program(
      s("declare", { names: "name", type: "String" }),
      s("declare", { names: "age", type: "Integer" }),
      s("input", { variable: "name", prompt: '"Name? "' }),
      s("input", { variable: "age" }),
      s("if", { condition: "age >= 18 and name != \"\"", then: [s("output", { expression: '"Hello, " & name' })], else: [s("output", { expression: '"Too young"' })] }),
    );
    // RAPTOR's Input always has a prompt, so "Enter age" is added to the one without
    expect(run(roundTrip(p), ["Ana", "20"])).toBe("Name? Enter ageHello, Ana\n");
    expect(run(roundTrip(p), ["Ana", "12"])).toBe("Name? Enter ageToo young\n");
  });

  it("arrays (RAPTOR counts from 1, Pseudora from 0)", () => {
    const p = program(
      s("declare", { names: "a", type: "Integer", isArray: true, size: "3" }),
      s("declare", { names: "i", type: "Integer" }),
      s("for", { variable: "i", start: "0", end: "2", step: "1", body: [s("assign", { variable: "a[i]", expression: "i * 10" })] }),
      s("output", { expression: "a[0] + a[1] + a[2]" }),
      s("output", { expression: "a[2]" }),
    );
    const { xml } = exportRaptor(p);
    expect(xml).toContain("a[3]:=0");
    expect(xml).toContain("a[i+1]:=i * 10");
    expect(run(roundTrip(p))).toBe("30\n20\n");
  });

  it("a recursive function used inside an expression", () => {
    const p = program(s("output", { expression: "Factorial(5)" }));
    const f = newFunction("Factorial");
    f.params = [{ name: "n", type: "Integer", isArray: false }];
    f.returnType = "Integer";
    f.returnVar = "result";
    f.body = [
      s("declare", { names: "result", type: "Integer" }),
      s("if", { condition: "n <= 1", then: [s("assign", { variable: "result", expression: "1" })], else: [s("assign", { variable: "result", expression: "n * Factorial(n - 1)" })] }),
    ];
    p.functions.push(f);
    const { xml } = exportRaptor(p);
    expect(xml).toContain("Factorial(5, tmp1)");
    expect(xml).toContain("Factorial(n - 1, tmp"); // the call is moved out of the expression
    expect(run(p)).toBe("120\n");
    // the opened program has procedures with an output parameter, which Pseudora cannot send back,
    // so only the structure is checked here
    const back = roundTrip(p);
    expect(back.functions.map((fn) => fn.name)).toEqual(["Main", "Factorial"]);
    expect(importRaptor(xml).notes.join(" ")).toContain("output parameters");
  });

  it("comments are kept", () => {
    const back = roundTrip(program(s("comment", { text: "Start here" }), s("output", { expression: '"x"' })));
    expect(back.functions[0].body.some((st) => st.kind === "comment" && st.text === "Start here")).toBe(true);
  });
});

describe("RAPTOR files: opening", () => {
  it("opens a file written by RAPTOR itself (XML)", () => {
    const { program: p, notes } = importRaptor(readFileSync("tests/fixtures/raptor-written.rap", "utf8"));
    expect(p.functions[0].name).toBe("Main");
    expect(run(p, ["Ana"])).toBe("What is your name?\nEnter nameHello, Ana!\n");
    expect(notes.join(" ")).toContain("no types");
  });

  it("opens a file in the older binary format", () => {
    const bytes = new Uint8Array(readFileSync("tests/fixtures/old-format.rap"));
    const { program: p } = importRaptor(bytes);
    expect(p.functions.map((f) => f.name)).toEqual(["Main", "Show"]);
    expect(p.functions[1].params.map((x) => x.name)).toEqual(["msg"]);
    const main = p.functions[0].body;
    expect(main.map((st) => st.kind)).toEqual(["declare", "comment", "assign", "input", "while", "call"]);
    expect(main[1]).toMatchObject({ kind: "comment", text: "Count down" });
    expect(p.functions[1].params[0].type).toBe("String"); // from the caller's "Go!"
    expect(run(p, ["3"])).toBe("How many? 3\n2\n1\nGo!\n");
  });

  it("guesses the types of the variables from how they are used", () => {
    const xml = exportRaptor(
      program(
        s("declare", { names: "t", type: "String" }),
        s("declare", { names: "r", type: "Real" }),
        s("declare", { names: "k", type: "Integer" }),
        s("assign", { variable: "t", expression: '"hi"' }),
        s("assign", { variable: "r", expression: "2.5" }),
        s("assign", { variable: "k", expression: "3" }),
      ),
    ).xml;
    const types = Object.fromEntries(importRaptor(xml).program.functions[0].body.filter((st) => st.kind === "declare").map((st) => [(st as { names: string }).names, (st as { type: string }).type]));
    expect(types).toEqual({ t: "String", r: "Real", k: "Integer" });
  });

  it("recognizes RAPTOR files and rejects other files", () => {
    expect(looksLikeRaptor(new Uint8Array(), "a.rap")).toBe(true);
    expect(looksLikeRaptor(new TextEncoder().encode("<MainWindowViewModel.Raptor_File xmlns="), "a.txt")).toBe(true);
    expect(looksLikeRaptor(new TextEncoder().encode("{}"), "a.pseudora")).toBe(false);
    expect(() => importRaptor("<html><body/></html>")).toThrow(/not a RAPTOR flowchart/);
    expect(() => importRaptor(new Uint8Array([1, 2, 3, 4, 5]))).toThrow(/RAPTOR/);
  });
});
