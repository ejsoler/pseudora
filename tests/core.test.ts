import { describe, expect, it } from "vitest";
import { declareBefore, declaredNames, newFunction, newProgram, newStmt, parseProgramFile, plainVariable, type Program, type Stmt } from "../src/core/model";
import { describeFrame, Interpreter, RuntimeError } from "../src/core/interpreter";
import { parseExpr } from "../src/core/expr";
import { generateCode, LANGUAGES } from "../src/core/codegen";

function s<K extends Stmt["kind"]>(kind: K, props: Partial<Extract<Stmt, { kind: K }>>): Stmt {
  return Object.assign(newStmt(kind), props) as Stmt;
}

function run(p: Program, inputs: string[] = []): string {
  let out = "";
  const it = new Interpreter(p, { output: (t, nl) => (out += t + (nl ? "\n" : "")) }).run();
  let r = it.next();
  while (!r.done) {
    r = r.value.type === "input" ? it.next(inputs.shift()) : it.next();
  }
  return out;
}

function factorialProgram(): Program {
  const p = newProgram();
  const fact = newFunction("Factorial");
  fact.params = [{ name: "n", type: "Integer", isArray: false }];
  fact.returnType = "Integer";
  fact.returnVar = "result";
  fact.body = [
    s("declare", { names: "result", type: "Integer" }),
    s("if", {
      condition: "n <= 1",
      then: [s("assign", { variable: "result", expression: "1" })],
      else: [s("assign", { variable: "result", expression: "n * Factorial(n - 1)" })],
    }),
  ];
  p.functions.push(fact);
  p.functions[0].body = [
    s("declare", { names: "n, i", type: "Integer" }),
    s("declare", { names: "squares", type: "Integer", isArray: true, size: "5" }),
    s("input", { variable: "n" }),
    s("output", { expression: '"Factorial of " & n & " is " & Factorial(n)' }),
    s("for", {
      variable: "i",
      start: "0",
      end: "4",
      body: [s("assign", { variable: "squares[i]", expression: "i ^ 2" })],
    }),
    s("output", { expression: "squares[4] + 7 / 2", newline: false }),
    s("output", { expression: '" " & 7.0 / 2 & " " & (3 > 2 and not false)' }),
    s("declare", { names: "k", type: "Integer" }),
    s("assign", { variable: "k", expression: "0" }),
    s("do", { condition: "k < 3", body: [s("assign", { variable: "k", expression: "k + 1" })] }),
    s("while", { condition: "k > 0", body: [s("output", { expression: "k", newline: false }), s("assign", { variable: "k", expression: "k - 1" })] }),
    s("for", { variable: "i", start: "10", end: "1", step: "3", descending: true, body: [s("output", { expression: '" " & i', newline: false })] }),
  ];
  return p;
}

describe("expressions", () => {
  it("respects precedence", () => {
    const e = parseExpr("1 + 2 * 3 ^ 2 = 19 and not x");
    expect(e.k).toBe("bin");
  });
  it("reports readable errors", () => {
    expect(() => parseExpr("(1 + 2")).toThrow(/Expected '\)'/);
    expect(() => parseExpr('"abc')).toThrow(/closing quote/);
  });
});

describe("interpreter", () => {
  it("runs a complete program", () => {
    expect(run(factorialProgram(), ["5"])).toBe("Factorial of 5 is 120\n19 3.5 true\n321 10 7 4 1");
  });
  it("re-asks on invalid input", () => {
    const p = newProgram();
    p.functions[0].body = [s("declare", { names: "x", type: "Integer" }), s("input", { variable: "x" }), s("output", { expression: "x * 2" })];
    expect(run(p, ["abc", "4"])).toBe("'abc' is not a valid Integer. Try again.\n8\n");
  });
  it("reports runtime errors with the block id", () => {
    const p = newProgram();
    const bad = s("output", { expression: "y" });
    p.functions[0].body = [bad];
    try {
      run(p);
      throw new Error("should fail");
    } catch (e) {
      expect(e).toBeInstanceOf(RuntimeError);
      expect((e as RuntimeError).blockId).toBe(bad.id);
      expect((e as Error).message).toMatch(/not been declared/);
    }
  });
  it("drops the decimals when a Real is stored in an Integer (like Flowgorithm)", () => {
    const p = newProgram();
    p.functions[0].body = [
      s("declare", { names: "x, y", type: "Integer" }),
      s("assign", { variable: "x", expression: "7.9" }),
      s("assign", { variable: "y", expression: "-2.5" }),
      s("output", { expression: 'x & " " & y' }),
    ];
    expect(run(p)).toBe("7 -2\n");
    expect(generateCode(p, "Java")).toContain("x = (int) (7.9);");
    expect(generateCode(p, "Python")).toContain("x = int(7.9)");
    expect(generateCode(p, "Go")).toContain("x = int(7.9)");
    expect(generateCode(p, "Rust")).toContain("x = (7.9) as i64;");
  });
});

describe("code generation", () => {
  for (const lang of LANGUAGES) {
    it(`generates ${lang}`, () => {
      const code = generateCode(factorialProgram(), lang);
      expect(code).toContain("Factorial");
      expect(code).not.toContain("invalid expression");
    });
  }
  it("lists C and COBOL among the languages", () => {
    expect(LANGUAGES).toContain("C");
    expect(LANGUAGES).toContain("COBOL");
    expect(LANGUAGES.length).toBe(37);
  });
  it("writes C with 64-bit integers, and helper functions only when the program needs them", () => {
    const p = newProgram();
    p.functions[0].body = [s("declare", { names: "a", type: "Integer" }), s("assign", { variable: "a", expression: "6 * 7" }), s("output", { expression: "a" })];
    const plain = generateCode(p, "C");
    expect(plain).toContain("#include <stdio.h>");
    expect(plain).toContain("long long a = 0;");
    expect(plain).toContain("a = 6 * 7;");
    expect(plain).toContain('printf("%lld\\n", a);');
    expect(plain).not.toContain("static const char *cat(");
    p.functions[0].body.push(s("output", { expression: '"Answer: " & a' }));
    const joined = generateCode(p, "C");
    expect(joined).toContain("static const char *cat(");
    expect(joined).toContain("puts(cat(");
  });
  it("passes the length of arrays to C functions", () => {
    const p = newProgram();
    const f = newFunction("Total");
    f.params = [{ name: "v", type: "Integer", isArray: true }];
    f.returnType = "Integer";
    f.returnVar = "t";
    f.body = [s("declare", { names: "t", type: "Integer" }), s("assign", { variable: "t", expression: "Size(v)" })];
    p.functions.push(f);
    p.functions[0].body = [s("declare", { names: "a", type: "Integer", isArray: true, size: "3" }), s("output", { expression: "Total(a)" })];
    const code = generateCode(p, "C");
    expect(code).toContain("long long Total(long long v[], long long v_len);");
    expect(code).toContain("Total(a, (long long)(sizeof(a) / sizeof(a[0])))");
    expect(code).toContain("t = v_len;");
  });
  it("writes COBOL with the program first, then recursive subprograms called with copied arguments", () => {
    const cob = generateCode(factorialProgram(), "COBOL");
    expect(cob.startsWith(">>SOURCE FORMAT FREE")).toBe(true);
    expect(cob).toContain("PROGRAM-ID. MAIN-PROGRAM.");
    expect(cob).toContain("PROGRAM-ID. FN-FACTORIAL IS RECURSIVE.");
    expect(cob).toContain('CALL "FN-FACTORIAL" USING BY CONTENT');
    expect(cob.indexOf("MAIN-PROGRAM")).toBeLessThan(cob.indexOf("FN-FACTORIAL"));
  });
  it("keeps COBOL variables clear of reserved words and converts numbers to text with helpers", () => {
    const p = newProgram();
    p.functions[0].body = [s("declare", { names: "count, end", type: "Integer" }), s("assign", { variable: "count", expression: "4" }), s("output", { expression: '"Count: " & count' })];
    const cob = generateCode(p, "COBOL");
    expect(cob).toContain("01 WS-COUNT USAGE BINARY-DOUBLE VALUE 0.");
    expect(cob).toContain("01 WS-END USAGE BINARY-DOUBLE VALUE 0.");
    expect(cob).toContain('CALL "PS-INT-TEXT"');
    expect(cob).toContain("PROGRAM-ID. PS-INT-TEXT.");
  });
  it("renames identifiers that a language reserves", () => {
    const p = factorialProgram(); // uses variables named n, i, result
    p.functions[0].body.unshift(s("declare", { names: "name, data", type: "String" }));
    expect(generateCode(p, "Pascal")).toContain("result_: Integer;");
    expect(generateCode(p, "Nim")).toContain("var resultVar: int");
    expect(generateCode(p, "QBasic")).toContain("DIM nameVar AS STRING");
    expect(generateCode(p, "AppleScript")).toContain("set |data| to");
    expect(generateCode(p, "VBA")).toContain("Dim name_ As String");
  });
  it("keeps compound loop bounds together (Smalltalk has no precedence)", () => {
    const p = newProgram();
    p.functions[0].body = [s("declare", { names: "i, n", type: "Integer" }), s("assign", { variable: "n", expression: "3" }), s("for", { variable: "i", start: "0", end: "n - 1", body: [] })];
    expect(generateCode(p, "Smalltalk")).toContain("[i <= (n - 1)] whileTrue: [");
  });
  it("calls methods on typed values in Rust and wraps literals in C++", () => {
    const p = newProgram();
    p.functions[0].body = [s("output", { expression: 'Abs(-7) & 2 ^ 10 & Len("hello")' })];
    expect(generateCode(p, "Rust")).toContain("((-7) as i64).abs()");
    expect(generateCode(p, "Rust")).toContain("(2 as i64).pow(10 as u32)");
    expect(generateCode(p, "C++")).toContain('string("hello").length()');
  });
  it("wraps method receivers in parentheses", () => {
    const p = newProgram();
    p.functions[0].body = [s("output", { expression: 'ToFixed(7.0 / 2, 2) & Len("a" & "b")' })];
    const js = generateCode(p, "JavaScript");
    expect(js).toContain("(7.0 / 2).toFixed(2)");
    expect(js).toContain('("a" + "b").length');
    expect(generateCode(p, "Java")).toContain('("a" + "b").length()');
  });
  it("produces runnable-looking Python", () => {
    const code = generateCode(factorialProgram(), "Python");
    expect(code).toContain("def Factorial(n):");
    expect(code).toContain("for i in range(10, 1 - 1, -3):");
    expect(code).toContain('print("Factorial of " + str(n) + " is " + str(Factorial(n)))');
  });
});

describe("turtle, files and breakpoints", () => {
  function runIO(p: Program, files: Record<string, string> = {}) {
    let out = "";
    const ops: string[] = [];
    const events: string[] = [];
    const it = new Interpreter(p, { output: (t, nl) => (out += t + (nl ? "\n" : "")), turtle: (op) => ops.push(JSON.stringify(op)) }).run();
    let r = it.next();
    while (!r.done) {
      const ev = r.value;
      events.push(ev.type);
      if (ev.type === "file-read") r = it.next(files[ev.path]);
      else if (ev.type === "file-write") {
        files[ev.path] = ev.content;
        r = it.next();
      } else r = it.next();
    }
    return { out, ops, events, files };
  }

  it("sends turtle commands", () => {
    const p = newProgram();
    p.functions[0].body = [
      s("pen", { down: false, color: "red", width: "1 + 2" }),
      s("forward", { distance: "10 * 2" }),
      s("turn", { angle: "90", direction: "left" }),
      s("home", {}),
      s("clear", {}),
    ];
    expect(runIO(p).ops).toEqual([
      '{"op":"pen","down":false,"color":"red","width":3}',
      '{"op":"forward","distance":20,"draw":true}',
      '{"op":"turn","degrees":-90}',
      '{"op":"home"}',
      '{"op":"clear"}',
    ]);
  });

  it("writes, appends and reads files", () => {
    const p = newProgram();
    p.functions[0].body = [
      s("declare", { names: "n, total", type: "Integer" }),
      s("open", { path: '"a.txt"', mode: "write" }),
      s("write", { expression: "5" }),
      s("close", {}),
      s("open", { path: '"a.txt"', mode: "append" }),
      s("write", { expression: "7" }),
      s("close", {}),
      s("assign", { variable: "total", expression: "0" }),
      s("open", { path: '"a.txt"', mode: "read" }),
      s("while", { condition: "not EndOfFile()", body: [s("read", { variable: "n" }), s("assign", { variable: "total", expression: "total + n" })] }),
      s("close", {}),
      s("output", { expression: "total" }),
    ];
    const r = runIO(p);
    expect(r.files["a.txt"]).toBe("5\n7\n");
    expect(r.out).toBe("12\n");
  });

  it("saves a file the program forgot to close", () => {
    const p = newProgram();
    p.functions[0].body = [s("open", { path: '"b.txt"', mode: "write" }), s("write", { expression: '"hi"' })];
    expect(runIO(p).files["b.txt"]).toBe("hi\n");
  });

  it("reports reading past the end and missing files", () => {
    const p = newProgram();
    p.functions[0].body = [s("declare", { names: "x", type: "Integer" }), s("open", { path: '"c.txt"', mode: "read" }), s("read", { variable: "x" })];
    expect(() => runIO(p, { "c.txt": "" })).toThrow(/no more lines/);
    expect(() => runIO(p)).toThrow(/does not exist/);
  });

  it("yields a breakpoint event", () => {
    const p = newProgram();
    p.functions[0].body = [s("breakpoint", {})];
    expect(runIO(p).events).toContain("breakpoint");
  });

  it("generates code for the new blocks in every language", () => {
    const p = newProgram();
    p.functions[0].body = [
      s("declare", { names: "x", type: "Integer" }),
      s("open", { path: '"d.txt"', mode: "read" }),
      s("while", { condition: "not EndOfFile()", body: [s("read", { variable: "x" })] }),
      s("close", {}),
      s("forward", { distance: "50" }),
      s("breakpoint", {}),
    ];
    for (const lang of LANGUAGES) expect(generateCode(p, lang)).not.toContain("invalid expression");
    const py = generateCode(p, "Python");
    expect(py).toContain("import turtle");
    expect(py).toContain("t.forward(50)");
    expect(py).toContain("while not end_of_file(file):");
    expect(generateCode(p, "Java")).toContain("while (fileReader.ready())");
    expect(generateCode(p, "C++")).toContain("while (fileIn.peek() != EOF)");
  });
});

describe("input prompt", () => {
  const prog = () => {
    const p = newProgram();
    p.functions[0].body = [
      s("declare", { names: "age", type: "Integer" }),
      s("declare", { names: "name", type: "String" }),
      s("input", { variable: "name", prompt: '"Name: "' }),
      s("input", { variable: "age", prompt: 'name & ", your age? "' }),
      s("output", { expression: 'name & " is " & age' }),
    ];
    return p;
  };
  it("shows the prompt on the same line as the answer, and again after a bad value", () => {
    expect(run(prog(), ["Ana", "x", "12"])).toBe("Name: Ana, your age? 'x' is not a valid Integer. Try again.\nAna, your age? Ana is 12\n");
  });
  it("generates the prompt in every language", () => {
    const p = prog();
    expect(generateCode(p, "Python")).toContain('name = input("Name: ")');
    expect(generateCode(p, "Python")).toContain('age = int(input(name + ", your age? "))');
    expect(generateCode(p, "Java")).toContain('System.out.print("Name: ");');
    expect(generateCode(p, "JavaScript")).toContain('name = prompt("Name: ");');
    expect(generateCode(p, "Bash")).toContain('read -r -p "Name: " name');
    expect(generateCode(p, "QBasic")).toContain('INPUT "Name: ", nameVar');
    expect(generateCode(p, "QBasic")).toContain('PRINT nameVar + ", your age? ";');
    expect(generateCode(p, "VBA")).toContain('name_ = InputBox("Name: ")');
    expect(generateCode(p, "Go")).toContain('fmt.Print("Name: ")');
    for (const lang of LANGUAGES) expect(generateCode(p, lang), lang).not.toContain("invalid expression");
  });
});

describe("decimal places for Real values", () => {
  const prog = (decimals?: number) => {
    const p = newProgram();
    if (decimals !== undefined) p.realDecimals = decimals;
    p.functions[0].body = [
      s("declare", { names: "r, tiny", type: "Real" }),
      s("declare", { names: "n", type: "Integer" }),
      s("assign", { variable: "r", expression: "35.0 / 3" }),
      s("assign", { variable: "tiny", expression: "-0.001" }),
      s("assign", { variable: "n", expression: "7" }),
      s("output", { expression: 'r & " | " & ToString(r) & " | " & tiny & " | " & n & " | " & 4.0' }),
    ];
    return p;
  };
  it("is automatic by default", () => {
    expect(run(prog())).toBe("11.6666666666667 | 11.6666666666667 | -0.001 | 7 | 4.0\n");
  });
  it("uses the chosen number of decimals for Reals only", () => {
    expect(run(prog(2))).toBe("11.67 | 11.67 | 0.00 | 7 | 4.00\n");
    expect(run(prog(0))).toBe("12 | 12 | 0 | 7 | 4\n");
  });
  it("applies to the Variables panel", () => {
    const interp = new Interpreter(prog(3), { output: () => {} });
    const g = interp.run();
    let r = g.next();
    while (!r.done) r = g.next();
    const rows = describeFrame(interp.stack[0], interp.decimals);
    expect(rows.find((x) => x.name === "r")?.value).toBe("11.667");
    expect(rows.find((x) => x.name === "n")?.value).toBe("7");
  });
});

describe("files from before the rename", () => {
  it("opens .cgm files saved by Codigram 0.1.0", () => {
    const old = JSON.stringify({ ...newProgram(), format: "codigram", title: "Old file" });
    const p = parseProgramFile(old);
    expect(p.title).toBe("Old file");
    expect(p.format).toBe("pseudora");
  });
  it("still rejects files that are not flowcharts", () => {
    expect(() => parseProgramFile('{"format":"other","functions":[]}')).toThrow(/not a valid Pseudora/);
  });
});

import { compareVersions, parseRelease, RELEASES_PAGE, releaseNotesText } from "../src/core/updates";

describe("update check", () => {
  it("compares versions numerically", () => {
    expect(compareVersions("0.1.10", "0.1.9")).toBeGreaterThan(0);
    expect(compareVersions("v0.2.0", "0.1.1")).toBeGreaterThan(0);
    expect(compareVersions("0.1.1", "v0.1.1")).toBe(0);
    expect(compareVersions("0.1", "0.1.0")).toBe(0);
    expect(compareVersions("0.1.1", "1.0.0")).toBeLessThan(0);
  });
  it("reads GitHub's latest release", () => {
    const r = parseRelease({ tag_name: "v0.2.0", name: "Pseudora v0.2.0", body: "Notes", html_url: "https://github.com/ejsoler/pseudora/releases/tag/v0.2.0" });
    expect(r).toEqual({ version: "0.2.0", name: "Pseudora v0.2.0", notes: "Notes", url: "https://github.com/ejsoler/pseudora/releases/tag/v0.2.0" });
  });
  it("never opens a link outside GitHub", () => {
    expect(parseRelease({ tag_name: "v9.9.9", html_url: "https://evil.example/download" }).url).toBe(RELEASES_PAGE);
  });
  it("shows the release notes as plain text, without the download table", () => {
    const md = "**New:** a Help menu.\n\n- Faster runs\n- Fixes for the [code window](https://x.example)\n\n| System | Download |\n|---|---|\n| Mac | `dmg` |\n\n## Download\n\nGet it below.";
    expect(releaseNotesText(md)).toBe("New: a Help menu.\n\n- Faster runs\n- Fixes for the code window");
    expect(releaseNotesText("")).toBe("");
    expect(releaseNotesText("x".repeat(2000)).length).toBeLessThanOrEqual(1201);
  });
  it("rejects answers without a version", () => {
    expect(() => parseRelease({ message: "Not Found" })).toThrow();
  });
});


describe("declaring a variable from an Input block", () => {
  it("knows which names a function already has", () => {
    const f = newFunction("Total");
    f.params = [{ name: "Amount", type: "Real", isArray: false }];
    f.body = [s("declare", { names: "count, Sum", type: "Integer" }), s("if", { condition: "true", then: [s("declare", { names: "inner", type: "String" })], else: [] })];
    const names = declaredNames(f);
    for (const n of ["amount", "count", "sum", "inner"]) expect(names.has(n), n).toBe(true);
    expect(names.has("age")).toBe(false);
  });
  it("offers only plain variable names", () => {
    expect(plainVariable("age")).toBe("age");
    expect(plainVariable("  total_2 ")).toBe("total_2");
    expect(plainVariable("scores[i]")).toBeNull();
    expect(plainVariable("2cool")).toBeNull();
    expect(plainVariable("")).toBeNull();
  });
  it("adds the Declare block right before the Input, and the program then runs", () => {
    const p = newProgram();
    const input = s("input", { variable: "age", prompt: '"Age: "' });
    p.functions[0].body = [input, s("output", { expression: 'age & " years"' })];
    declareBefore(p.functions[0].body, 0, "age", "Integer");
    const [first, second] = p.functions[0].body;
    expect(first.kind).toBe("declare");
    expect(first).toMatchObject({ names: "age", type: "Integer", isArray: false });
    expect(second).toBe(input);
    expect(generateCode(p, "Python")).toContain("age = 0");
    expect(run(p, ["42"])).toBe("Age: 42 years\n");
  });
});
