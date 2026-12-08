import { describe, expect, it } from "vitest";
import { exportFprg, fixCase, importFprg, parseXml } from "../src/core/fprg";
import { Interpreter } from "../src/core/interpreter";
import { newProgram, newStmt, type Program, type Stmt } from "../src/core/model";

// A file in Flowgorithm's format (same layout as files saved by Flowgorithm 4.2).
const SAMPLE = `<?xml version="1.0"?>
<flowgorithm fileversion="4.2">
    <attributes>
        <attribute name="name" value="Sample"/>
        <attribute name="authors" value="teacher"/>
        <attribute name="about" value="All blocks"/>
        <attribute name="saved" value="2024-10-10 05:51:35 PM"/>
        <attribute name="created" value="QUJDREVG"/>
        <attribute name="edited" value="R0hJSktM"/>
        <attribute name="edited" value="TU5PUFFS"/>
    </attributes>
    <function name="Main" type="None" variable="">
        <parameters/>
        <body>
            <declare name="Total, i" type="Integer" array="False" size=""/>
            <declare name="scores" type="Real" array="True" size="3"/>
            <assign variable="total" expression="0"/>
            <comment text="Sum &quot;three&quot; numbers"/>
            <for variable="I" start="0" end="2" direction="inc" step="1">
                <assign variable="Scores[i]" expression="I * 1.5"/>
                <assign variable="TOTAL" expression="total + Square(i)"/>
            </for>
            <if expression="total &gt;= 5 and not (total = 100)">
                <then>
                    <output expression="&quot;Total: &quot; &amp; total" newline="True"/>
                </then>
                <else/>
            </if>
            <while expression="i &gt; 0">
                <assign variable="i" expression="i - 1"/>
            </while>
            <do expression="i &lt; 2">
                <assign variable="i" expression="i + 1"/>
            </do>
            <call expression="Show(i)"/>
            <breakpoint expression="" always="True"/>
            <breakpoint expression="i = 99" always="False"/>
            <home/>
            <turn expression="90" rotate="left"/>
            <forward expression="50" pen="up"/>
            <forward expression="100" pen="down"/>
            <clear/>
            <open expression="&quot;data.txt&quot;" mode="read"/>
        </body>
    </function>
    <function name="Square" type="Integer" variable="result">
        <parameters>
            <parameter name="n" type="Integer" array="False"/>
        </parameters>
        <body>
            <declare name="result" type="Integer" array="False" size=""/>
            <assign variable="RESULT" expression="N * n"/>
        </body>
    </function>
    <function name="Show" type="None" variable="">
        <parameters>
            <parameter name="value" type="Integer" array="False"/>
        </parameters>
        <body>
            <output expression="value" newline="False"/>
        </body>
    </function>
</flowgorithm>
`;

const lines = (s: string) => s.trimEnd().split("\n");

describe("Flowgorithm .fprg", () => {
  it("imports every supported block", () => {
    const { program, notes } = importFprg(SAMPLE);
    expect(program.title).toBe("Sample");
    expect(program.author).toBe("teacher");
    expect(program.functions.map((f) => f.name)).toEqual(["Main", "Square", "Show"]);
    const kinds = program.functions[0].body.map((s) => s.kind);
    expect(kinds).toEqual(["declare", "declare", "assign", "comment", "for", "if", "while", "do", "call", "breakpoint", "breakpoint", "home", "turn", "forward", "forward", "clear", "comment"]);
    const body = program.functions[0].body;
    expect(body[10]).toMatchObject({ kind: "breakpoint", when: "i = 99" });
    expect(body[12]).toMatchObject({ kind: "turn", direction: "left", angle: "90" });
    expect(body[13]).toMatchObject({ kind: "forward", move: true });
    expect(body[14]).not.toHaveProperty("move");
    // the unknown <open> block is kept as XML
    expect(body[16]).toMatchObject({ kind: "comment" });
    expect((body[16] as { fprgXml?: string }).fprgXml).toContain("<open");
    expect(notes.join(" ")).toMatch(/open/);
    expect(program.functions[1]).toMatchObject({ returnType: "Integer", returnVar: "result", params: [{ name: "n", type: "Integer", isArray: false }] });
  });

  it("writes the same file back (only the save date changes)", () => {
    const { program } = importFprg(SAMPLE);
    const { xml } = exportFprg(program, new Date(2025, 0, 2, 15, 4, 5));
    const a = lines(SAMPLE);
    const b = lines(xml);
    expect(b.length).toBe(a.length);
    const changed = a.map((l, i) => (l === b[i] ? null : i)).filter((x) => x !== null);
    // line 7 is the "saved" attribute; the names whose case was normalised also change
    expect(b[6]).toBe('        <attribute name="saved" value="2025-01-02 03:04:05 PM"/>');
    for (const i of changed) if (i !== 6) expect(a[i!].toLowerCase()).toBe(b[i!].toLowerCase());
    expect(xml).toContain('<attribute name="edited" value="R0hJSktM"/>');
    expect(xml).toContain('<attribute name="edited" value="TU5PUFFS"/>');
    expect(xml).toContain('<open expression="&quot;data.txt&quot;" mode="read"/>');
  });

  it("uses the declared spelling for names (Flowgorithm ignores case)", () => {
    const { program } = importFprg(SAMPLE);
    const body = program.functions[0].body;
    expect(body[2]).toMatchObject({ variable: "Total" });
    const loop = body[4] as Stmt & { kind: "for" };
    expect(loop.variable).toBe("i");
    expect(loop.body[0]).toMatchObject({ variable: "scores[i]", expression: "i * 1.5" });
    expect(loop.body[1]).toMatchObject({ variable: "Total", expression: "Total + Square(i)" });
    expect(program.functions[1].body[1]).toMatchObject({ variable: "result", expression: "n * n" });
    expect(fixCase('"Total" & total', new Map([["total", "Total"]]))).toBe('"Total" & Total');
  });

  it("runs an imported program", () => {
    const { program } = importFprg(SAMPLE);
    let out = "";
    const run = new Interpreter(program, { output: (t, nl) => (out += t + (nl ? "\n" : "")) }).run();
    let r = run.next();
    let pauses = 0;
    while (!r.done) {
      if (r.value.type === "breakpoint") pauses++;
      r = run.next();
    }
    expect(out).toBe("Total: 5\n2");
    expect(pauses).toBe(1); // the conditional breakpoint (i = 99) does not pause
  });

  it("exports Codigram-only blocks as comments and says so", () => {
    const p: Program = newProgram();
    const s = (kind: Stmt["kind"], props: object) => Object.assign(newStmt(kind), props) as Stmt;
    p.functions[0].body = [
      s("pen", { down: false, color: "red", width: "3" }),
      s("forward", { distance: "10" }),
      s("pen", { down: true, color: "black", width: "2" }),
      s("forward", { distance: "20" }),
      s("open", { path: '"a.txt"', mode: "write" }),
      s("write", { expression: "1" }),
      s("close", {}),
    ];
    const { xml, notes } = exportFprg(p);
    expect(xml).toContain('<forward expression="10" pen="up"/>');
    expect(xml).toContain('<forward expression="20" pen="down"/>');
    expect(xml).toContain("Codigram file block: Open &quot;a.txt&quot; for write");
    expect(notes.join(" ")).toMatch(/File blocks/);
    expect(notes.join(" ")).toMatch(/Pen colour/);
    expect(xml).not.toContain('name="created"'); // never invented
    expect(() => parseXml(xml)).not.toThrow();
  });

  it("rejects files that are not Flowgorithm programs", () => {
    expect(() => importFprg("<html></html>")).toThrow(/not a Flowgorithm/);
    expect(() => importFprg("<flowgorithm><function name")).toThrow(/not a valid Flowgorithm/);
  });
});

describe("Flowgorithm export of Input prompts", () => {
  it("writes the prompt as an Output without a new line before the Input", () => {
    const p = newProgram();
    p.functions[0].body = [Object.assign(newStmt("declare"), { names: "x" }) as Stmt, Object.assign(newStmt("input"), { variable: "x", prompt: '"x? "' }) as Stmt];
    const { xml } = exportFprg(p);
    expect(xml).toContain('<output expression="&quot;x? &quot;" newline="False"/>\n            <input variable="x"/>');
  });
});
