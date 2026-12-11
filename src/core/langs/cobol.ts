// COBOL (GnuCOBOL, free format). COBOL has no expressions for text or conditions, and every
// variable lives in a separate DATA DIVISION, so this language has its own generator instead of
// a template: expressions are lowered into COMPUTE / MOVE / IF statements, using temporary
// variables when a value needs converting first.
//
//   - Integer = BINARY-DOUBLE (64 bits), Real = FLOAT-LONG, String = PIC X(256), Boolean = PIC 9.
//   - Main is the first program; every user function is a RECURSIVE subprogram called with CALL.
//     Arguments are copied (BY CONTENT) into temporaries of the parameter's exact type, arrays go
//     BY REFERENCE with their length, and a function's result comes back in a last parameter.
//   - Arrays are tables of up to 1000 items with a separate length variable (Size).
//   - Text is converted with small helper programs (PS-INT-TEXT, PS-REAL-TEXT, PS-TO-FIXED).
import type { DataType, Func, Program, Stmt } from "../model";
import { splitNames, walk } from "../model";
import { type Expr, findBuiltin, parseExpr } from "../expr";
import { precedence, Scope, turtleText, type T } from "../codegen";

const STR_LEN = 256;
const CAPACITY = 1000;

type Kind = "int" | "real" | "str" | "bool";
const kindOf = (t: T | DataType): Kind => (t === "Integer" ? "int" : t === "Real" ? "real" : t === "Boolean" ? "bool" : "str");
const TAG: Record<Kind, string> = { int: "I", real: "R", str: "S", bool: "B" };

const usageOf = (k: Kind) => ({ int: "USAGE BINARY-DOUBLE", real: "USAGE FLOAT-LONG", str: `PIC X(${STR_LEN})`, bool: "PIC 9" })[k];
const valueOf = (k: Kind) => ({ int: "VALUE 0", real: "VALUE 0", str: "VALUE SPACES", bool: "VALUE 0" })[k];

/** A COBOL alphanumeric literal (long ones are split and joined with &). */
function lit(s: string): string {
  const chunks = s.match(/[\s\S]{1,100}/g) ?? [""];
  return chunks.map((c) => `"${c.replace(/"/g, '""')}"`).join(" & ");
}

function numLit(v: number, real: boolean): string {
  if (Number.isInteger(v) && !real) return String(v);
  let t = String(v);
  if (/e/i.test(t)) t = v.toFixed(20).replace(/0+$/, "");
  return t.endsWith(".") ? t + "0" : t;
}

const CMP: Record<string, string> = { "==": "=", "!=": "NOT =", "<": "<", "<=": "<=", ">": ">", ">=": ">=" };

const isCompare = (op: string) => op in CMP;
/** True for expressions that are conditions (comparisons, and/or/not, EndOfFile) rather than stored values. */
function isCondLike(e: Expr): boolean {
  if (e.k === "paren") return isCondLike(e.e);
  if (e.k === "un") return e.op === "not";
  if (e.k === "call") return findBuiltin(e.name)?.name === "EndOfFile";
  return e.k === "bin" && (e.op === "and" || e.op === "or" || isCompare(e.op));
}

// ---------------------------------------------------------------------------- helper programs

const HELPERS: Record<string, string[]> = {
  "PS-INT-TEXT": [
    "IDENTIFICATION DIVISION.",
    "PROGRAM-ID. PS-INT-TEXT.",
    "DATA DIVISION.",
    "WORKING-STORAGE SECTION.",
    "01 W-EDIT PIC -(19)9.",
    "LINKAGE SECTION.",
    "01 P-VALUE USAGE BINARY-DOUBLE.",
    `01 P-TEXT PIC X(${STR_LEN}).`,
    "PROCEDURE DIVISION USING P-VALUE P-TEXT.",
    "    MOVE P-VALUE TO W-EDIT",
    "    MOVE FUNCTION TRIM(W-EDIT) TO P-TEXT",
    "    GOBACK.",
    "END PROGRAM PS-INT-TEXT.",
  ],
  "PS-REAL-TEXT": [
    "IDENTIFICATION DIVISION.",
    "PROGRAM-ID. PS-REAL-TEXT.",
    "DATA DIVISION.",
    "WORKING-STORAGE SECTION.",
    "01 W-ROUND PIC S9(18)V9(14).",
    "01 W-EDIT PIC -(19)9.9(14).",
    "01 W-TEXT PIC X(64).",
    "01 W-LEN USAGE BINARY-DOUBLE.",
    "LINKAGE SECTION.",
    "01 P-VALUE USAGE FLOAT-LONG.",
    `01 P-TEXT PIC X(${STR_LEN}).`,
    "PROCEDURE DIVISION USING P-VALUE P-TEXT.",
    "    MOVE 0 TO W-ROUND",
    "    COMPUTE W-ROUND ROUNDED = P-VALUE",
    "        ON SIZE ERROR MOVE 0 TO W-ROUND",
    "    END-COMPUTE",
    "    MOVE W-ROUND TO W-EDIT",
    "    MOVE FUNCTION TRIM(W-EDIT) TO W-TEXT",
    "    COMPUTE W-LEN = FUNCTION LENGTH(FUNCTION TRIM(W-TEXT TRAILING))",
    '    PERFORM UNTIL W-LEN <= 2 OR W-TEXT(W-LEN:1) NOT = "0"',
    "        SUBTRACT 1 FROM W-LEN",
    "    END-PERFORM",
    '    IF W-TEXT(W-LEN:1) = "."',
    "        ADD 1 TO W-LEN",
    "    END-IF",
    "    MOVE SPACES TO P-TEXT",
    "    MOVE W-TEXT(1:W-LEN) TO P-TEXT",
    "    GOBACK.",
    "END PROGRAM PS-REAL-TEXT.",
  ],
  "PS-TO-FIXED": [
    "IDENTIFICATION DIVISION.",
    "PROGRAM-ID. PS-TO-FIXED.",
    "DATA DIVISION.",
    "WORKING-STORAGE SECTION.",
    "01 W-SCALED PIC S9(31).",
    "01 W-ABS PIC 9(31).",
    "01 W-DIGITS PIC X(31).",
    "01 W-N USAGE BINARY-DOUBLE.",
    "01 W-INT-LEN USAGE BINARY-DOUBLE.",
    "01 W-FIRST USAGE BINARY-DOUBLE.",
    "01 W-OUT PIC X(80).",
    "01 W-POS USAGE BINARY-DOUBLE.",
    "LINKAGE SECTION.",
    "01 P-VALUE USAGE FLOAT-LONG.",
    "01 P-DIGITS USAGE BINARY-DOUBLE.",
    `01 P-TEXT PIC X(${STR_LEN}).`,
    "PROCEDURE DIVISION USING P-VALUE P-DIGITS P-TEXT.",
    "    EVALUATE TRUE",
    "        WHEN P-DIGITS < 0 MOVE 0 TO W-N",
    "        WHEN P-DIGITS > 14 MOVE 14 TO W-N",
    "        WHEN OTHER MOVE P-DIGITS TO W-N",
    "    END-EVALUATE",
    "    MOVE 0 TO W-SCALED",
    "    COMPUTE W-SCALED ROUNDED = P-VALUE * 10 ** W-N",
    "        ON SIZE ERROR MOVE 0 TO W-SCALED",
    "    END-COMPUTE",
    "    IF W-SCALED < 0",
    "        COMPUTE W-ABS = 0 - W-SCALED",
    "    ELSE",
    "        MOVE W-SCALED TO W-ABS",
    "    END-IF",
    "    MOVE W-ABS TO W-DIGITS",
    "    COMPUTE W-INT-LEN = 31 - W-N",
    "    MOVE 1 TO W-FIRST",
    "    PERFORM UNTIL W-FIRST >= W-INT-LEN OR W-DIGITS(W-FIRST:1) NOT = \"0\"",
    "        ADD 1 TO W-FIRST",
    "    END-PERFORM",
    "    MOVE SPACES TO W-OUT",
    "    MOVE 1 TO W-POS",
    "    IF P-VALUE < 0",
    '        MOVE "-" TO W-OUT(W-POS:1)',
    "        ADD 1 TO W-POS",
    "    END-IF",
    "    MOVE W-DIGITS(W-FIRST:W-INT-LEN - W-FIRST + 1) TO W-OUT(W-POS:W-INT-LEN - W-FIRST + 1)",
    "    COMPUTE W-POS = W-POS + W-INT-LEN - W-FIRST + 1",
    "    IF W-N > 0",
    '        MOVE "." TO W-OUT(W-POS:1)',
    "        ADD 1 TO W-POS",
    "        MOVE W-DIGITS(W-INT-LEN + 1:W-N) TO W-OUT(W-POS:W-N)",
    "    END-IF",
    "    MOVE FUNCTION TRIM(W-OUT) TO P-TEXT",
    "    GOBACK.",
    "END PROGRAM PS-TO-FIXED.",
  ],
};

// ---------------------------------------------------------------------------- generator

class CobolGen {
  private helpers = new Set<string>();
  private usesRandom = false;

  // state of the unit (Main or one function) being generated
  private func!: Func;
  private isMain = true;
  private scope!: Scope;
  private proc: string[] = [];
  private depth = 0;
  private cur: Record<Kind, number> = { int: 0, real: 0, str: 0, bool: 0 };
  private maxTemp: Record<Kind, number> = { int: 0, real: 0, str: 0, bool: 0 };
  private persistent: { kind: Kind; name: string }[] = [];
  private usesEmpty = false;
  private usesLine = false;
  private usesFile = false;
  private sizes = new Map<string, string>();

  generate(p: Program): string {
    this.program = p;
    this.usesRandom = /\bRandom\s*\(/i.test(JSON.stringify(p.functions));
    const units = p.functions.map((f, i) => this.unit(f, i === 0));
    const out: string[] = [">>SOURCE FORMAT FREE", `*> ${p.title || "Untitled"}`];
    if (p.author) out.push(`*> Author: ${p.author}`);
    out.push("*> Generated by Pseudora (COBOL)", "*> Build and run: cobc -x program.cob -o program && ./program", "");
    out.push(...units[0]);
    for (const h of Object.keys(HELPERS)) if (this.helpers.has(h)) out.push("", ...HELPERS[h]);
    for (const u of units.slice(1)) out.push("", ...u);
    return out.join("\n") + "\n";
  }
  private program!: Program;

  // ---------------------------------------------------------------- names

  private isParam(name: string): boolean {
    return this.func.params.some((p) => p.name === name);
  }
  private v(name: string): string {
    const up = name.toUpperCase();
    if (this.isMain) return `WS-${up}`;
    return this.isParam(name) ? `LK-${up}` : `LS-${up}`;
  }
  private item(name: string, idx: string): string {
    return `${this.v(name)}-ITEM (${idx} + 1)`;
  }
  private len(name: string): string {
    return `${this.v(name)}-LEN`;
  }
  private fnId(f: Func | string): string {
    return `FN-${(typeof f === "string" ? f : f.name).toUpperCase()}`;
  }

  // ---------------------------------------------------------------- output helpers

  private emit(text: string): void {
    for (const l of text.split("\n")) this.proc.push("    ".repeat(this.depth) + l);
  }
  private nested(fn: () => void): void {
    this.depth++;
    fn();
    this.depth--;
  }
  /** Runs `fn` and returns what it emitted instead of emitting it. */
  private capture<R>(fn: () => R, extraDepth = 0): { lines: string[]; value: R } {
    const saved = this.proc;
    this.proc = [];
    this.depth += extraDepth;
    const value = fn();
    this.depth -= extraDepth;
    const lines = this.proc;
    this.proc = saved;
    return { lines, value };
  }
  private tmp(kind: Kind): string {
    const n = ++this.cur[kind];
    this.maxTemp[kind] = Math.max(this.maxTemp[kind], n);
    return `T-${TAG[kind]}${n}`;
  }
  private ptmp(kind: Kind): string {
    const name = `T-P${TAG[kind]}${this.persistent.filter((x) => x.kind === kind).length + 1}`;
    this.persistent.push({ kind, name });
    return name;
  }
  private parse(src: string): Expr | null {
    try {
      return parseExpr(src);
    } catch {
      return null;
    }
  }
  private type(e: Expr): T {
    return this.scope.typeOf(e);
  }

  // ---------------------------------------------------------------- expressions

  /** Numeric (Integer or Real) expression for COMPUTE / comparisons. */
  private num(e: Expr): string {
    switch (e.k) {
      case "num":
        return numLit(e.v, e.real);
      case "paren":
        return `(${this.num(e.e)})`;
      case "var":
        if (!this.scope.vars.has(e.name) && e.name.toLowerCase() === "pi") return "FUNCTION PI";
        return this.v(e.name);
      case "index":
        return this.item(e.name, this.num(e.index));
      case "un": {
        const inner = this.num(e.e);
        return `(-${precedence(e.e) < 8 ? `(${inner})` : inner})`;
      }
      case "call":
        return this.numCall(e);
      case "bin": {
        const p = precedence(e);
        const sub = (x: Expr, min: number) => {
          const s = this.num(x);
          return precedence(x) < min ? `(${s})` : s;
        };
        const lt = this.type(e.l);
        const rt = this.type(e.r);
        const l = sub(e.l, p);
        const r = sub(e.r, p + 1);
        switch (e.op) {
          case "+":
          case "-":
          case "*":
            return `${l} ${e.op} ${r}`;
          case "/":
            return lt === "Integer" && rt === "Integer" ? `FUNCTION INTEGER-PART(${this.num(e.l)} / ${this.num(e.r)})` : `${l} / ${r}`;
          case "%":
            return `FUNCTION REM(${this.num(e.l)}, ${this.num(e.r)})`;
          case "^":
            return `${sub(e.l, 10)} ** ${sub(e.r, 10)}`;
          default:
            return `${l} ${e.op} ${r}`;
        }
      }
      default:
        return "0";
    }
  }

  /** A single field or literal for a numeric value, spilling an expression into a temporary when needed. */
  private numField(e: Expr, kind: "int" | "real", allowLiteral = false): string {
    const t = this.type(e);
    if ((e.k === "var" || e.k === "index") && kindOf(t) === kind) return this.num(e);
    // CALL arguments must be fields of the parameter's exact type; a literal would be read as garbage
    if (allowLiteral && e.k === "num" && kind === "real") return numLit(e.v, true);
    if (allowLiteral && e.k === "num" && kind === "int" && Number.isInteger(e.v)) return numLit(e.v, false);
    const tmp = this.tmp(kind);
    this.emit(`COMPUTE ${tmp} = ${this.num(e)}`);
    return tmp;
  }

  private numCall(e: Expr & { k: "call" }): string {
    const user = this.scope.userFunc(e.name);
    if (user) return this.callUser(user, e.args) ?? "0";
    const b = findBuiltin(e.name);
    const a = e.args;
    const n = (i: number) => this.num(a[i]);
    switch (b?.name) {
      case "Abs":
        return `FUNCTION ABS(${n(0)})`;
      case "Arccos":
        return `FUNCTION ACOS(${n(0)})`;
      case "Arcsin":
        return `FUNCTION ASIN(${n(0)})`;
      case "Arctan":
        return `FUNCTION ATAN(${n(0)})`;
      case "Cos":
        return `FUNCTION COS(${n(0)})`;
      case "Int":
        return `FUNCTION INTEGER-PART(${n(0)})`;
      case "Log":
        return `FUNCTION LOG(${n(0)})`;
      case "Log10":
        return `FUNCTION LOG10(${n(0)})`;
      case "Sgn":
        return `FUNCTION SIGN(${n(0)})`;
      case "Sin":
        return `FUNCTION SIN(${n(0)})`;
      case "Sqrt":
        return `FUNCTION SQRT(${n(0)})`;
      case "Tan":
        return `FUNCTION TAN(${n(0)})`;
      case "Random":
        this.usesRandom = true;
        return `FUNCTION INTEGER(FUNCTION RANDOM * (${n(0)}))`;
      case "Len":
        return `FUNCTION LENGTH(${this.str(a[0])})`;
      case "ToCode": {
        const s = this.strField(a[0]);
        return `(FUNCTION ORD(${s}(1:1)) - 1)`;
      }
      case "ToInteger":
        return `FUNCTION INTEGER-PART(FUNCTION NUMVAL(${this.str(a[0])}))`;
      case "ToReal":
        return `FUNCTION NUMVAL(${this.str(a[0])})`;
      case "Size": {
        const arr = a[0];
        return arr && arr.k === "var" ? this.len(arr.name) : "0";
      }
      default:
        return "0";
    }
  }

  /** The text of a String expression in a field that can be sliced (a variable or a temporary). */
  private strField(e: Expr): string {
    if (e.k === "var" && this.type(e) === "String") return this.v(e.name);
    if (e.k === "index" && this.type(e) === "String") return this.item(e.name, this.num(e.index));
    const tmp = this.tmp("str");
    this.emit(`MOVE ${this.str(e)} TO ${tmp}`);
    return tmp;
  }

  /** A String expression as an operand for DISPLAY / MOVE / CONCATENATE. */
  private str(e: Expr): string {
    switch (e.k) {
      case "str":
        if (e.v === "") {
          this.usesEmpty = true;
          return "FUNCTION TRIM(T-EMPTY)";
        }
        return lit(e.v);
      case "paren":
        return this.str(e.e);
      case "var":
        return this.type(e) === "String" || this.type(e) === "Unknown" ? `FUNCTION TRIM(${this.v(e.name)} TRAILING)` : this.textOf(e);
      case "index":
        return this.type(e) === "String" ? `FUNCTION TRIM(${this.item(e.name, this.num(e.index))} TRAILING)` : this.textOf(e);
      case "call":
        return this.type(e) === "String" ? this.strCall(e) : this.textOf(e);
      case "bin":
        if (e.op === "&" || (e.op === "+" && (this.type(e.l) === "String" || this.type(e.r) === "String"))) return this.concat(e);
        return this.textOf(e);
      default:
        return this.textOf(e);
    }
  }

  private concat(e: Expr): string {
    const parts: Expr[] = [];
    const collect = (x: Expr) => {
      if (x.k === "bin" && (x.op === "&" || (x.op === "+" && (this.type(x.l) === "String" || this.type(x.r) === "String")))) {
        collect(x.l);
        collect(x.r);
      } else parts.push(x);
    };
    collect(e);
    const ops: string[] = [];
    let pending = ""; // consecutive literals are merged
    const flush = () => {
      if (pending !== "") ops.push(lit(pending));
      pending = "";
    };
    for (const p of parts) {
      const inner = p.k === "paren" ? p.e : p;
      if (inner.k === "str") pending += inner.v;
      else {
        flush();
        ops.push(this.str(p));
      }
    }
    flush();
    if (ops.length === 0) {
      this.usesEmpty = true;
      return "FUNCTION TRIM(T-EMPTY)";
    }
    return ops.length === 1 ? ops[0] : `FUNCTION CONCATENATE(${ops.join(", ")})`;
  }

  private strCall(e: Expr & { k: "call" }): string {
    const user = this.scope.userFunc(e.name);
    if (user) {
      const out = this.callUser(user, e.args);
      return out ? `FUNCTION TRIM(${out} TRAILING)` : lit("");
    }
    const b = findBuiltin(e.name);
    const a = e.args;
    switch (b?.name) {
      case "Char": {
        const s = this.strField(a[0]);
        return `${s}(${this.num(a[1])} + 1:1)`;
      }
      case "ToChar":
        return `FUNCTION CHAR(${this.num(a[0])} + 1)`;
      case "ToString":
        return this.textOf(a[0]);
      case "ToFixed": {
        this.helpers.add("PS-TO-FIXED");
        const x = this.numField(a[0], "real");
        const n = this.numField(a[1], "int");
        const out = this.tmp("str");
        this.emit(`CALL "PS-TO-FIXED" USING BY CONTENT ${x} BY CONTENT ${n} BY REFERENCE ${out}`);
        return `FUNCTION TRIM(${out} TRAILING)`;
      }
      default:
        return lit(e.name);
    }
  }

  /** Any value as text (numbers and Booleans need converting). */
  private textOf(e: Expr): string {
    const t = this.type(e);
    if (t === "String" || t === "Unknown") return this.str(e);
    const out = this.tmp("str");
    if (t === "Boolean") {
      this.emit(`IF ${this.cond(e)}`);
      this.nested(() => this.emit(`MOVE "true" TO ${out}`));
      this.emit("ELSE");
      this.nested(() => this.emit(`MOVE "false" TO ${out}`));
      this.emit("END-IF");
    } else if (t === "Integer") {
      this.helpers.add("PS-INT-TEXT");
      this.emit(`CALL "PS-INT-TEXT" USING BY CONTENT ${this.numField(e, "int")} BY REFERENCE ${out}`);
    } else {
      this.helpers.add("PS-REAL-TEXT");
      this.emit(`CALL "PS-REAL-TEXT" USING BY CONTENT ${this.numField(e, "real")} BY REFERENCE ${out}`);
    }
    return `FUNCTION TRIM(${out} TRAILING)`;
  }

  // ---------------------------------------------------------------- conditions and Booleans

  private cond(e: Expr): string {
    switch (e.k) {
      case "paren":
        return `(${this.cond(e.e)})`;
      case "bool":
        return e.v ? "1 = 1" : "1 = 0";
      case "un":
        return `NOT (${this.cond(e.e)})`;
      case "call":
        if (findBuiltin(e.name)?.name === "EndOfFile") {
          this.usesFile = true;
          return "PS-FILE-EOF = 1";
        }
        return `${this.boolField(e)} = 1`;
      case "bin": {
        if (e.op === "and" || e.op === "or") return `(${this.cond(e.l)}) ${e.op === "and" ? "AND" : "OR"} (${this.cond(e.r)})`;
        if (isCompare(e.op)) {
          const lt = this.type(e.l);
          const rt = this.type(e.r);
          const op = CMP[e.op];
          if (lt === "String" || rt === "String") return `${this.str(e.l)} ${op} ${this.str(e.r)}`;
          if (lt === "Boolean" && rt === "Boolean") return `${this.boolField(e.l)} ${op} ${this.boolField(e.r)}`;
          return `${this.num(e.l)} ${op} ${this.num(e.r)}`;
        }
        return `${this.boolField(e)} = 1`;
      }
      default:
        return `${this.boolField(e)} = 1`;
    }
  }

  /** A Boolean value as a field holding 0 or 1. */
  private boolField(e: Expr): string {
    if (e.k === "bool") return e.v ? "1" : "0";
    if (e.k === "var") return this.v(e.name);
    if (e.k === "index") return this.item(e.name, this.num(e.index));
    if (e.k === "call" && this.scope.userFunc(e.name)) return this.callUser(this.scope.userFunc(e.name)!, e.args) ?? "0";
    if (isCondLike(e)) {
      const tmp = this.tmp("bool");
      this.setBool(tmp, e);
      return tmp;
    }
    return "0";
  }

  /** target = (a Boolean expression) */
  private setBool(target: string, e: Expr): void {
    if (isCondLike(e)) {
      this.emit(`IF ${this.cond(e)}`);
      this.nested(() => this.emit(`MOVE 1 TO ${target}`));
      this.emit("ELSE");
      this.nested(() => this.emit(`MOVE 0 TO ${target}`));
      this.emit("END-IF");
    } else this.emit(`MOVE ${this.boolField(e)} TO ${target}`);
  }

  // ---------------------------------------------------------------- calls to user functions

  /** Emits the CALL. Returns the temporary that holds the result (null for a function with no result). */
  private callUser(user: Func, args: Expr[]): string | null {
    const parts: string[] = [];
    user.params.forEach((p, i) => {
      const a = args[i];
      if (!a) return;
      if (p.isArray) {
        if (a.k === "var") parts.push(`BY REFERENCE ${this.v(a.name)} BY REFERENCE ${this.len(a.name)}`);
        return;
      }
      const k = kindOf(p.type);
      let field: string;
      const at = this.type(a);
      if (k === "str") {
        if ((a.k === "var" || a.k === "index") && at === "String") field = a.k === "var" ? this.v(a.name) : this.item(a.name, this.num(a.index));
        else {
          field = this.tmp("str");
          this.emit(`MOVE ${this.str(a)} TO ${field}`);
        }
      } else if (k === "bool") {
        if (a.k === "var") field = this.v(a.name);
        else {
          field = this.tmp("bool");
          this.setBool(field, a);
        }
      } else field = this.numField(a, k);
      // a numeric variable of the other kind (Integer to a Real parameter, or the reverse) is converted first
      if ((k === "int" || k === "real") && (a.k === "var" || a.k === "index") && kindOf(at) !== k) {
        const conv = this.tmp(k);
        this.emit(`COMPUTE ${conv} = ${field}`);
        field = conv;
      }
      parts.push(`BY CONTENT ${field}`);
    });
    let result: string | null = null;
    if (user.returnType !== "None") {
      result = this.tmp(kindOf(user.returnType));
      parts.push(`BY REFERENCE ${result}`);
    }
    this.emit(`CALL "${this.fnId(user)}" USING ${parts.join(" ")}`.trimEnd());
    return result;
  }

  // ---------------------------------------------------------------- statements

  private lvalue(src: string): { name: string; type: T } | null {
    const e = this.parse(src);
    if (!e) return null;
    if (e.k === "var") return { name: this.v(e.name), type: this.type(e) };
    if (e.k === "index") return { name: this.item(e.name, this.num(e.index)), type: this.type(e) };
    return null;
  }

  private block(list: Stmt[]): void {
    this.nested(() => {
      if (list.every((s) => s.kind === "comment" && !s.text.trim()) || list.length === 0) this.emit("CONTINUE");
      else {
        const before = this.proc.length;
        for (const s of list) this.stmt(s);
        if (!this.proc.slice(before).some((l) => l.trim() && !l.trim().startsWith("*>"))) this.emit("CONTINUE");
      }
    });
  }

  private stmt(s: Stmt): void {
    this.cur = { int: 0, real: 0, str: 0, bool: 0 };
    switch (s.kind) {
      case "declare":
        for (const n of splitNames(s.names)) {
          if (!s.isArray) continue;
          const size = this.parse(s.size);
          this.emit(`COMPUTE ${this.len(n)} = ${size ? this.num(size) : "0"}`);
        }
        return;
      case "assign": {
        const e = this.parse(s.expression);
        const target = this.parse(s.variable);
        if (!e || !target) return this.emit(`*> ${s.variable} = ${s.expression}  (invalid expression)`);
        const tt = target.k === "var" || target.k === "index" ? this.type(target) : "Unknown";
        const lv = this.lvalue(s.variable);
        if (!lv) return;
        this.assignTo(lv.name, tt, e);
        return;
      }
      case "input": {
        if (s.prompt?.trim()) {
          const pe = this.parse(s.prompt);
          if (pe) this.emit(`DISPLAY ${this.str(pe)} WITH NO ADVANCING`);
        }
        const lv = this.lvalue(s.variable);
        if (!lv) return;
        this.usesLine = true;
        this.emit("ACCEPT PS-LINE");
        this.fromLine(lv.name, lv.type, "PS-LINE");
        return;
      }
      case "output": {
        const e = this.parse(s.expression);
        if (!e) return this.emit(`*> Output ${s.expression}  (invalid expression)`);
        const tail = s.newline ? "" : " WITH NO ADVANCING";
        if (this.type(e) === "Boolean") {
          this.emit(`IF ${this.cond(e)}`);
          this.nested(() => this.emit(`DISPLAY "true"${tail}`));
          this.emit("ELSE");
          this.nested(() => this.emit(`DISPLAY "false"${tail}`));
          this.emit("END-IF");
        } else this.emit(`DISPLAY ${this.str(e)}${tail}`);
        return;
      }
      case "if": {
        const e = this.parse(s.condition);
        const c = e ? this.cond(e) : "1 = 0";
        this.emit(`IF ${c}`);
        this.block(s.then);
        if (s.else.length) {
          this.emit("ELSE");
          this.block(s.else);
        }
        this.emit("END-IF");
        return;
      }
      case "while": {
        const e = this.parse(s.condition);
        const probe = this.capture(() => (e ? this.cond(e) : "1 = 0"), 1);
        if (probe.lines.length === 0) {
          this.emit(`PERFORM UNTIL NOT (${probe.value})`);
          this.block(s.body);
        } else {
          this.emit("PERFORM UNTIL EXIT");
          this.proc.push(...probe.lines);
          this.nested(() => {
            this.emit(`IF NOT (${probe.value})`);
            this.nested(() => this.emit("EXIT PERFORM"));
            this.emit("END-IF");
          });
          this.block(s.body);
        }
        this.emit("END-PERFORM");
        return;
      }
      case "do": {
        const e = this.parse(s.condition);
        const probe = this.capture(() => (e ? this.cond(e) : "1 = 0"), 1);
        if (probe.lines.length === 0) {
          this.emit(`PERFORM WITH TEST AFTER UNTIL NOT (${probe.value})`);
          this.block(s.body);
        } else {
          this.emit("PERFORM UNTIL EXIT");
          this.block(s.body);
          this.proc.push(...probe.lines);
          this.nested(() => {
            this.emit(`IF NOT (${probe.value})`);
            this.nested(() => this.emit("EXIT PERFORM"));
            this.emit("END-IF");
          });
        }
        this.emit("END-PERFORM");
        return;
      }
      case "for": {
        const lv = this.lvalue(s.variable);
        const start = this.parse(s.start);
        const end = this.parse(s.end);
        const step = this.parse(s.step.trim() || "1");
        if (!lv || !start || !end || !step) return this.emit("*> For loop with an invalid expression");
        const k = kindOf(lv.type) === "real" ? "real" : "int";
        const bound = (x: Expr) => {
          if (x.k === "num") return this.num(x);
          const t = this.ptmp(k);
          this.emit(`COMPUTE ${t} = ${this.num(x)}`);
          return t;
        };
        const endField = bound(end);
        let stepField = bound(step);
        if (s.descending) {
          const t = this.ptmp(k);
          this.emit(`COMPUTE ${t} = 0 - ${stepField}`);
          stepField = t;
        }
        const from = this.numField(start, k, true);
        this.emit(`PERFORM VARYING ${lv.name} FROM ${from} BY ${stepField} UNTIL ${lv.name} ${s.descending ? "<" : ">"} ${endField}`);
        this.block(s.body);
        this.emit("END-PERFORM");
        return;
      }
      case "call": {
        const e = this.parse(s.expression);
        if (!e || e.k !== "call") return this.emit(`*> Call ${s.expression}`);
        const user = this.scope.userFunc(e.name);
        if (user) this.callUser(user, e.args);
        else this.emit(`*> Call ${s.expression}  (not a function of this program)`);
        return;
      }
      case "comment":
        for (const t of s.text.split("\n")) this.emit(`*> ${t}`);
        return;
      case "breakpoint":
        return this.emit("*> Breakpoint");
      case "forward":
      case "turn":
      case "clear":
      case "home":
      case "pen":
        return this.emit(`*> ${turtleText(s, (x) => x)}  (turtle graphics are not available in COBOL)`);
      case "open": {
        this.usesFile = true;
        const e = this.parse(s.path);
        this.emit(`MOVE ${e ? this.str(e) : '"data.txt"'} TO PS-FILE-NAME`);
        if (s.mode === "read") {
          this.emit("OPEN INPUT PS-FILE");
          this.emit("MOVE 0 TO PS-FILE-EOF");
          this.emit("PERFORM PS-FILE-FILL");
        } else this.emit(`OPEN ${s.mode === "write" ? "OUTPUT" : "EXTEND"} PS-FILE`);
        return;
      }
      case "read": {
        this.usesFile = true;
        const lv = this.lvalue(s.variable);
        if (!lv) return;
        this.fromLine(lv.name, lv.type, "PS-FILE-BUF");
        this.emit("PERFORM PS-FILE-FILL");
        return;
      }
      case "write": {
        this.usesFile = true;
        const e = this.parse(s.expression);
        if (!e) return;
        this.emit(`MOVE ${this.type(e) === "Boolean" ? this.textOf(e) : this.str(e)} TO PS-REC`);
        this.emit("WRITE PS-REC");
        return;
      }
      case "close":
        this.usesFile = true;
        return this.emit("CLOSE PS-FILE");
    }
  }

  private assignTo(target: string, tt: T, e: Expr): void {
    const k = kindOf(tt);
    if (k === "str") this.emit(`MOVE ${this.str(e)} TO ${target}`);
    else if (k === "bool") this.setBool(target, e);
    else this.emit(`COMPUTE ${target} = ${this.num(e)}`);
  }

  /** target = the text in a buffer, converted to the type of the target */
  private fromLine(target: string, t: T, buffer: string): void {
    const k = kindOf(t);
    if (k === "str") this.emit(`MOVE ${buffer} TO ${target}`);
    else if (k === "int") this.emit(`COMPUTE ${target} = FUNCTION INTEGER-PART(FUNCTION NUMVAL(${buffer}))`);
    else if (k === "real") this.emit(`COMPUTE ${target} = FUNCTION NUMVAL(${buffer})`);
    else {
      this.emit(`IF FUNCTION TRIM(${buffer} TRAILING) = "true"`);
      this.nested(() => this.emit(`MOVE 1 TO ${target}`));
      this.emit("ELSE");
      this.nested(() => this.emit(`MOVE 0 TO ${target}`));
      this.emit("END-IF");
    }
  }

  // ---------------------------------------------------------------- one program unit

  private capacityOf(name: string): number {
    const src = this.sizes.get(name);
    const e = src ? this.parse(src) : null;
    return e && e.k === "num" && Number.isInteger(e.v) ? Math.max(1, e.v) : CAPACITY;
  }

  private dataFor(name: string, kind: "WS" | "LS" | "LK", isArray: boolean, type: DataType): string[] {
    const base = `${kind}-${name.toUpperCase()}`;
    const k = kindOf(type);
    const withValue = kind !== "LK";
    if (!isArray) return [`01 ${base} ${usageOf(k)}${withValue ? " " + valueOf(k) : ""}.`];
    const cap = kind === "LK" ? CAPACITY : this.capacityOf(name);
    return [`01 ${base}.`, `    05 ${base}-ITEM ${usageOf(k)} OCCURS ${cap} TIMES.`, `01 ${base}-LEN USAGE BINARY-DOUBLE${withValue ? " VALUE 0" : ""}.`];
  }

  private unit(f: Func, isMain: boolean): string[] {
    this.func = f;
    this.isMain = isMain;
    this.scope = new Scope(f, this.program);
    this.proc = [];
    this.depth = 1;
    this.cur = { int: 0, real: 0, str: 0, bool: 0 };
    this.maxTemp = { int: 0, real: 0, str: 0, bool: 0 };
    this.persistent = [];
    this.usesEmpty = this.usesLine = this.usesFile = false;
    this.sizes = new Map();
    walk(f.body, (s) => {
      if (s.kind === "declare" && s.isArray) for (const n of splitNames(s.names)) if (!this.sizes.has(n)) this.sizes.set(n, s.size);
    });

    if (isMain && this.usesRandom) this.emit("COMPUTE T-SEED = FUNCTION RANDOM(FUNCTION SECONDS-PAST-MIDNIGHT)");
    for (const s of f.body) this.stmt(s);
    if (!isMain && f.returnType !== "None") {
      const rv = this.parse(f.returnVar);
      this.cur = { int: 0, real: 0, str: 0, bool: 0 };
      if (rv && rv.k === "var") this.emit(`MOVE ${this.v(rv.name)} TO LK-RETURN`);
    }
    const body = this.proc;

    // ---- data
    const local: string[] = [];
    const linkage: string[] = [];
    const usingNames: string[] = [];
    const kind = isMain ? "WS" : "LS";
    for (const [name, info] of this.scope.vars) {
      if (!isMain && this.isParam(name)) {
        linkage.push(...this.dataFor(name, "LK", info.isArray, info.type));
        usingNames.push(`LK-${name.toUpperCase()}`);
        if (info.isArray) usingNames.push(`LK-${name.toUpperCase()}-LEN`);
      } else local.push(...this.dataFor(name, kind, info.isArray, info.type));
    }
    if (!isMain && f.returnType !== "None") {
      linkage.push(`01 LK-RETURN ${usageOf(kindOf(f.returnType))}.`);
      usingNames.push("LK-RETURN");
    }
    const temps: string[] = [];
    for (const k of ["int", "real", "str", "bool"] as Kind[]) {
      for (let i = 1; i <= this.maxTemp[k]; i++) temps.push(`01 T-${TAG[k]}${i} ${usageOf(k)} ${valueOf(k)}.`);
    }
    for (const p of this.persistent) temps.push(`01 ${p.name} ${usageOf(p.kind)} ${valueOf(p.kind)}.`);
    if (this.usesEmpty) temps.push("01 T-EMPTY PIC X VALUE SPACE.");
    if (this.usesLine) temps.push(`01 PS-LINE PIC X(${STR_LEN}) VALUE SPACES.`);
    if (this.usesFile) temps.push(`01 PS-FILE-NAME PIC X(${STR_LEN}) VALUE SPACES.`, "01 PS-FILE-STATUS PIC XX.", "01 PS-FILE-EOF PIC 9 VALUE 1.", `01 PS-FILE-BUF PIC X(${STR_LEN}) VALUE SPACES.`);
    if (isMain && this.usesRandom) temps.push("01 T-SEED USAGE FLOAT-LONG VALUE 0.");

    // ---- text
    const out: string[] = ["IDENTIFICATION DIVISION."];
    out.push(isMain ? "PROGRAM-ID. MAIN-PROGRAM." : `PROGRAM-ID. ${this.fnId(f)} IS RECURSIVE.`);
    if (this.usesFile) {
      out.push(
        "ENVIRONMENT DIVISION.",
        "INPUT-OUTPUT SECTION.",
        "FILE-CONTROL.",
        "    SELECT PS-FILE ASSIGN TO DYNAMIC PS-FILE-NAME",
        "        ORGANIZATION IS LINE SEQUENTIAL",
        "        FILE STATUS IS PS-FILE-STATUS.",
      );
    }
    out.push("DATA DIVISION.");
    if (this.usesFile) out.push("FILE SECTION.", "FD PS-FILE.", `01 PS-REC PIC X(${STR_LEN}).`);
    const storage = isMain ? "WORKING-STORAGE SECTION." : "LOCAL-STORAGE SECTION.";
    if (local.length || temps.length) out.push(storage, ...local, ...temps);
    if (linkage.length) out.push("LINKAGE SECTION.", ...linkage);
    out.push(usingNames.length ? `PROCEDURE DIVISION USING ${usingNames.join(" ")}.` : "PROCEDURE DIVISION.");
    out.push(...body);
    out.push(isMain ? "    STOP RUN." : "    GOBACK.");
    if (this.usesFile) {
      out.push("PS-FILE-FILL.", "    READ PS-FILE INTO PS-FILE-BUF", "        AT END MOVE 1 TO PS-FILE-EOF", "    END-READ.");
    }
    out.push(isMain ? "END PROGRAM MAIN-PROGRAM." : `END PROGRAM ${this.fnId(f)}.`);
    return out;
  }
}

export function generateCobol(program: Program): string {
  return new CobolGen().generate(program);
}
