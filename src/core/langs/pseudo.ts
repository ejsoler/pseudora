// Textbook pseudocode styles: Gaddis (Starting Out with Programming Logic & Design) and IB (IBO).
import type { Expr } from "../expr";
import type { Ctx, LangSpec } from "../templates";
import { whileFor } from "../templates";

const body = (c: Ctx, lines: string[], ret: string[] = []) => c.engine.indent([...lines, ...ret]);

/** Leaves of a chain of text joins: a & b & c -> [a, b, c]. */
function joinParts(e: Expr, c: Ctx): Expr[] | null {
  const isJoin = (x: Expr) => x.k === "bin" && (x.op === "&" || (x.op === "+" && (c.scope.typeOf(x.l) === "String" || c.scope.typeOf(x.r) === "String")));
  if (!isJoin(e)) return null;
  const parts: Expr[] = [];
  const walkJoin = (x: Expr) => {
    if (isJoin(x) && x.k === "bin") {
      walkJoin(x.l);
      walkJoin(x.r);
    } else parts.push(x);
  };
  walkJoin(e);
  return parts;
}

export const Gaddis: LangSpec = {
  name: "Gaddis Pseudocode",
  ext: "txt",
  comment: (t) => `// ${t}`,
  render: (e, c) => {
    const parts = joinParts(e, c);
    return parts ? parts.map((p) => c.engine.expr(p, c)).join(" & ") : undefined;
  },
  and: "AND",
  or: "OR",
  not: (x) => `NOT ${x}`,
  ops: { "!=": "!=" },
  mod: (l, r) => `${l} MOD ${r}`,
  pow: (l, r) => `${l} ^ ${r}`,
  concat: (l, r) => `${l} & ${r}`,
  declare: (n, t, isArr, size) => (isArr ? `Declare ${t} ${n}[${size}]` : `Declare ${t} ${n}`),
  assign: (t, v) => `Set ${t} = ${v}`,
  inputStmt: (t) => `Input ${t}`,
  // Gaddis' Display joins items with commas.
  output: (e) => `Display ${e.split(" & ").join(", ")}`,
  call: (code) => `Call ${code}`,
  ifThen: (c) => `If ${c} Then`,
  else: "Else",
  endIf: "End If",
  whileLoop: (c) => ({ start: `While ${c}`, end: "End While" }),
  doLoop: (c) => ({ start: "Do", end: `While ${c}` }),
  forLoop: (v, s, e, st, d) => ({ start: `For ${v} = ${s} To ${e}${d ? ` Step -${st ?? "1"}` : st ? ` Step ${st}` : ""}`, end: "End For" }),
  breakpoint: "// Breakpoint",
  file: {
    open: (p, mode) => [`Declare ${mode === "read" ? "InputFile" : mode === "append" ? "OutputFile AppendMode" : "OutputFile"} dataFile`, `Open dataFile ${p}`],
    readStmt: (t) => `Read dataFile ${t}`,
    write: (e) => `Write dataFile ${e}`,
    close: () => "Close dataFile",
    eof: "eof(dataFile)",
  },
  func: (f, c, b) => {
    const ps = f.params.map((p) => `${p.type}${p.isArray ? " Array" : ""} ${p.name}`).join(", ");
    return f.returnType === "None"
      ? [`Module ${f.name}(${ps})`, ...body(c, b), "End Module"]
      : [`Function ${f.returnType} ${f.name}(${ps})`, ...body(c, b, [`Return ${f.returnVar}`]), "End Function"];
  },
  program: (_p, x) => [...x.header, "", "Module main()", ...x.main.map((l) => (l ? "    " + l : l)), "End Module", ...x.funcs.flatMap((f) => ["", ...f])],
};

export const IBO: LangSpec = {
  name: "IBO Pseudocode",
  ext: "txt",
  comment: (t) => `// ${t}`,
  and: "AND",
  or: "OR",
  not: (x) => `NOT ${x}`,
  ops: { "==": "=", "!=": "≠", "<=": "≤", ">=": "≥" },
  mod: (l, r) => `${l} mod ${r}`,
  intDiv: (l, r) => `${l} div ${r}`,
  pow: (l, r) => `${l} ^ ${r}`,
  concat: (l, r) => `${l} + ${r}`,
  declare: (n, t, isArr, size) => (isArr ? `${n} = new Array(${size})` : `${n} = ${({ Integer: "0", Real: "0.0", String: '""', Boolean: "false" } as Record<string, string>)[t]}`),
  assign: (t, v) => `${t} = ${v}`,
  inputStmt: (t) => `input ${t}`,
  output: (e) => `output ${e}`,
  ifThen: (c) => `if ${c} then`,
  else: "else",
  endIf: "end if",
  whileLoop: (c) => ({ start: `loop while ${c}`, end: "end loop" }),
  // IB pseudocode has no post-test loop: a flag makes the body run at least once.
  doLoop: (c) => ({ start: ["FIRST_PASS = true", `loop while FIRST_PASS OR (${c})`, "    FIRST_PASS = false"], end: "end loop" }),
  forLoop: (v, s, e, st, d) =>
    st === null && !d ? { start: `loop ${v} from ${s} to ${e}`, end: "end loop" } : whileFor(v, s, e, st, d, { assign: (t, x) => `${t} = ${x}`, whileStart: (c) => `loop while ${c}`, whileEnd: "end loop", le: "≤", ge: "≥" }),
  func: (f, c, b) => [`method ${f.name}(${f.params.map((p) => p.name).join(", ")})`, ...body(c, b, f.returnType === "None" ? [] : [`return ${f.returnVar}`]), "end method"],
  program: (_p, x) => [...x.header, "", ...x.funcs.flatMap((f) => [...f, ""]), "// Main", ...x.main],
};

export const PSEUDO_SPECS = [Gaddis, IBO];
