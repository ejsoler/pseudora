// Template-driven code generation. The engine walks the flowchart; a LangSpec says how each
// construct is written in a language. Adding a language means writing one spec object.
import type { DataType, FileMode, Func, Program, Stmt } from "./model";
import { splitNames, walk } from "./model";
import { type Expr, findBuiltin, parseExpr } from "./expr";
import { features, precedence, quote, realLiteral, Scope, turtleText, type T, type TurtleStmt } from "./codegen";

export type Lines = string | string[];

export interface Ctx {
  scope: Scope;
  func: Func;
  isMain: boolean;
  program: Program;
  uses: Set<string>;
  /** Parameters the function assigns to (some languages need a mutable copy). */
  assignedParams: Set<string>;
  /** Mode of the latest Open block, so Close/Read know which handle to use. */
  fileMode: FileMode;
  engine: TemplateEmitter;
}

export type BuiltinFn = (a: string[], recv: string, types: T[], c: Ctx) => string;

export interface ProgramParts {
  header: string[];
  funcs: string[][];
  main: string[];
  mainHoisted: string[];
  uses: Set<string>;
  feats: ReturnType<typeof features>;
}

export interface LoopParts {
  start: Lines;
  inside?: Lines; // emitted at the end of the body, at body depth
  end: Lines;
}

export interface LangSpec {
  name: string;
  ext: string;
  indent?: string;
  comment(text: string): string;

  // literals
  str?(s: string): string;
  bool?: [string, string];
  real?(v: number): string;
  pi?: string;

  // variables
  /** Renames identifiers the language reserves (e.g. `name` in QBasic). */
  ident?(name: string): string;
  ref?(name: string, c: Ctx): string;
  lhs?(name: string, c: Ctx): string;
  index?(name: string, idx: string, c: Ctx): string;
  oneBased?: boolean;
  /** Assignment to an array element, when it is not `index = value`. */
  assignIndex?(name: string, idx: string, value: string, c: Ctx): Lines;

  // operators (operands are already rendered)
  and?: string;
  or?: string;
  not?(x: string): string;
  ops?: Partial<Record<"==" | "!=" | "<" | "<=" | ">" | ">=", string>>;
  strCmp?(l: string, op: string, r: string): string;
  mod?(l: string, r: string, ints: boolean): string;
  pow?(l: string, r: string, ints: boolean): string;
  intDiv?(l: string, r: string): string;
  realDiv?(l: string, r: string): string;
  concat?(l: string, r: string, lt: T, rt: T, c: Ctx): string;
  toStr?(code: string, t: T, c: Ctx): string;
  /** When set, the language needs explicit Integer -> Real conversions. */
  toReal?(code: string): string;
  /** Real -> Integer, dropping the decimals (Integer = Real assignments, like Flowgorithm). */
  toInt?(code: string): string;
  /** Wrap operands of and/or/not in parentheses (e.g. Pascal, where `and` binds tighter than `>`). */
  parenLogic?: boolean;
  /** Wrap every nested binary operation (languages without operator precedence, e.g. Smalltalk). */
  fullParens?: boolean;
  /** A Boolean value used as a condition (T-SQL needs `@b = 1`). */
  condition?(code: string, t: T, e: Expr, c: Ctx): string;
  /** A condition stored into a Boolean variable (T-SQL needs CASE WHEN). */
  boolValue?(code: string, e: Expr): string;
  builtins?: Partial<Record<string, BuiltinFn>>;
  /** Full control over how an expression is written (Bash). Return undefined to use the default. */
  render?(e: Expr, c: Ctx): string | undefined;
  userCall?(f: Func, args: string[], c: Ctx, asStatement: boolean, argExprs: Expr[]): string;

  // statements
  declare(name: string, type: DataType, isArray: boolean, size: string, c: Ctx): Lines;
  /** Declarations that must go at the top of the function (Pascal, Fortran, Ada). */
  hoist?(name: string, type: DataType, isArray: boolean, size: string, c: Ctx): Lines;
  assign?(target: string, value: string, c: Ctx, t: T): Lines;
  readValue?(t: T, c: Ctx, prompt?: string): string;
  inputStmt?(target: string, t: T, c: Ctx, prompt?: string): Lines;
  /** The input statement shows the prompt itself (dialog boxes, Python-like input(prompt)). */
  inlinePrompt?: boolean;
  output(expr: string, newline: boolean, t: T, c: Ctx): Lines;
  call?(code: string, c: Ctx): Lines;
  ifThen(cond: string): Lines;
  else: Lines;
  endIf: Lines;
  whileLoop(cond: string): { start: Lines; end: Lines };
  forLoop(v: string, start: string, end: string, step: string | null, desc: boolean, c: Ctx): LoopParts;
  doLoop(cond: string, c: Ctx): LoopParts;
  /** Statement needed by languages that do not allow empty blocks. */
  empty?: string;
  breakpoint?: Lines;
  turtle?(s: TurtleStmt, c: Ctx): Lines;
  file?: {
    open(path: string, mode: FileMode, c: Ctx): Lines;
    readValue?(t: T, c: Ctx): string;
    readStmt?(target: string, t: T, c: Ctx): Lines;
    write(expr: string, t: T, c: Ctx): Lines;
    close(mode: FileMode, c: Ctx): Lines;
    eof: string;
    notEof?: string;
  };

  func(f: Func, c: Ctx, body: string[], hoisted: string[]): string[];
  program(p: Program, parts: ProgramParts): string[];
}

const arr = (l: Lines | undefined): string[] => (l === undefined || l === "" ? [] : (Array.isArray(l) ? l : [l]).flatMap((x) => x.split("\n")));

export class TemplateEmitter {
  readonly ind: string;
  constructor(readonly spec: LangSpec) {
    this.ind = spec.indent ?? "    ";
  }

  /** Indents lines by `n` levels (empty lines stay empty). */
  indent(lines: string[], n = 1): string[] {
    const pad = this.ind.repeat(n);
    return lines.map((l) => (l === "" ? "" : pad + l));
  }

  generate(p: Program): string {
    const uses = new Set<string>();
    const funcs = p.functions.slice(1).map((f) => {
      const c = this.ctx(f, p, uses, false);
      const hoisted: string[] = [];
      const body = this.block(f.body, c, hoisted);
      return this.spec.func(this.renamed(f), c, body, hoisted);
    });
    const main = p.functions[0];
    const mc = this.ctx(main, p, uses, true);
    const mainHoisted: string[] = [];
    const mainBody = this.block(main.body, mc, mainHoisted);
    const header = [this.spec.comment(p.title || "Untitled")];
    if (p.author) header.push(this.spec.comment(`Author: ${p.author}`));
    header.push(this.spec.comment(`Generated by Pseudora (${this.spec.name})`));
    return this.spec.program(p, { header, funcs, main: mainBody, mainHoisted, uses, feats: features(p) }).join("\n");
  }

  /** Identifier as written in the target language. */
  id(name: string): string {
    return this.spec.ident ? this.spec.ident(name) : name;
  }

  private renamed(f: Func): Func {
    if (!this.spec.ident) return f;
    return { ...f, params: f.params.map((p) => ({ ...p, name: this.id(p.name) })), returnVar: this.id(f.returnVar) };
  }

  private ctx(f: Func, p: Program, uses: Set<string>, isMain: boolean): Ctx {
    const assignedParams = new Set<string>();
    const params = new Set(f.params.filter((x) => !x.isArray).map((x) => x.name));
    const mark = (src: string) => {
      try {
        const e = parseExpr(src);
        if (e.k === "var" && params.has(e.name)) assignedParams.add(e.name);
      } catch {
        /* ignore invalid targets */
      }
    };
    walk(f.body, (s) => {
      if (s.kind === "assign" || s.kind === "input" || s.kind === "read") mark(s.variable);
      if (s.kind === "for") mark(s.variable);
    });
    return { scope: new Scope(f, p), func: f, isMain, program: p, uses, assignedParams, fileMode: "read", engine: this };
  }

  // ------------------------------------------------------------ statements

  block(list: Stmt[], c: Ctx, hoisted: string[]): string[] {
    const out: string[] = [];
    for (const s of list) out.push(...this.stmt(s, c, hoisted));
    if (this.spec.empty && list.every((s) => s.kind === "comment")) out.push(this.spec.empty);
    return out;
  }

  private body(list: Stmt[], c: Ctx, hoisted: string[]): string[] {
    return this.indent(this.block(list, c, hoisted));
  }

  private loop(parts: LoopParts, body: string[]): string[] {
    return [...arr(parts.start), ...body, ...this.indent(arr(parts.inside)), ...arr(parts.end)];
  }

  stmt(s: Stmt, c: Ctx, hoisted: string[]): string[] {
    const S = this.spec;
    switch (s.kind) {
      case "declare": {
        const out: string[] = [];
        for (const n of splitNames(s.names)) {
          const size = s.isArray ? this.ex(s.size, c) : "";
          if (S.hoist) hoisted.push(...arr(S.hoist(this.id(n), s.type, s.isArray, size, c)));
          out.push(...arr(S.declare(this.id(n), s.type, s.isArray, size, c)));
        }
        return out;
      }
      case "assign":
        return this.store(s.variable, s.expression, c);
      case "input": {
        const t = this.typeOfSrc(s.variable, c);
        const hasPrompt = !!s.prompt?.trim();
        const prompt = hasPrompt ? this.ex(s.prompt!, c) : undefined;
        // Languages without a built-in prompt print it (no new line) right before reading.
        const before = hasPrompt && !S.inlinePrompt ? arr(S.output(prompt!, false, this.typeOfSrc(s.prompt!, c), c)) : [];
        const inline = S.inlinePrompt ? prompt : undefined;
        if (S.inputStmt) return [...before, ...arr(S.inputStmt(this.target(s.variable, c), t, c, inline))];
        return [...before, ...this.storeValue(s.variable, S.readValue ? S.readValue(t, c, inline) : "input()", c)];
      }
      case "output": {
        const e = this.parse(s.expression);
        return arr(S.output(this.ex(s.expression, c), s.newline, e ? c.scope.typeOf(e) : "Unknown", c));
      }
      case "if":
        return [
          ...arr(S.ifThen(this.cond(s.condition, c))),
          ...this.body(s.then, c, hoisted),
          ...(s.else.length ? [...arr(S.else), ...this.body(s.else, c, hoisted)] : []),
          ...arr(S.endIf),
        ];
      case "while": {
        const w = S.whileLoop(this.cond(s.condition, c));
        return [...arr(w.start), ...this.body(s.body, c, hoisted), ...arr(w.end)];
      }
      case "do":
        return this.loop(S.doLoop(this.cond(s.condition, c), c), this.body(s.body, c, hoisted));
      case "for": {
        const step = s.step.trim() === "" || s.step.trim() === "1" ? null : this.ex(s.step, c);
        const v = this.target(s.variable, c);
        return this.loop(S.forLoop(v, this.ex(s.start, c), this.ex(s.end, c), step, s.descending, c), this.body(s.body, c, hoisted));
      }
      case "call": {
        const e = this.parse(s.expression);
        if (!e || e.k !== "call") return [S.comment(`Call ${s.expression}`)];
        const code = this.callExpr(e, c, true);
        return arr(S.call ? S.call(code, c) : code);
      }
      case "comment":
        return s.text.split("\n").map((t) => S.comment(t));
      case "forward":
      case "turn":
      case "clear":
      case "home":
      case "pen":
        if (S.turtle) return arr(S.turtle(s, c));
        return [S.comment(`${turtleText(s, (x) => this.ex(x, c))}  (turtle graphics are not available in ${S.name})`)];
      case "breakpoint":
        return arr(S.breakpoint ?? S.comment("Breakpoint"));
      case "open":
      case "read":
      case "write":
      case "close":
        return this.fileStmt(s, c);
    }
  }

  private fileStmt(s: Stmt & { kind: "open" | "read" | "write" | "close" }, c: Ctx): string[] {
    const F = this.spec.file;
    if (!F) {
      const text = s.kind === "open" ? `Open ${s.path} (${s.mode})` : s.kind === "read" ? `Read ${s.variable}` : s.kind === "write" ? `Write ${s.expression}` : "Close";
      return [this.spec.comment(`${text}  (files are not available in ${this.spec.name})`)];
    }
    switch (s.kind) {
      case "open":
        c.fileMode = s.mode;
        return arr(F.open(this.ex(s.path, c), s.mode, c));
      case "read": {
        const t = this.typeOfSrc(s.variable, c);
        if (F.readStmt) return arr(F.readStmt(this.target(s.variable, c), t, c));
        return this.storeValue(s.variable, F.readValue!(t, c), c);
      }
      case "write": {
        const e = this.parse(s.expression);
        return arr(F.write(this.ex(s.expression, c), e ? c.scope.typeOf(e) : "Unknown", c));
      }
      case "close":
        return arr(F.close(c.fileMode, c));
    }
  }

  /** target = expression, with the conversions the language needs. */
  private store(targetSrc: string, exprSrc: string, c: Ctx): string[] {
    const e = this.parse(exprSrc);
    let value = this.ex(exprSrc, c);
    const tt = this.typeOfSrc(targetSrc, c);
    if (e) {
      const et = c.scope.typeOf(e);
      if (tt === "Real" && et === "Integer" && this.spec.toReal) value = this.spec.toReal(value);
      if (tt === "Integer" && et === "Real" && this.spec.toInt) value = this.spec.toInt(value);
      if (tt === "Boolean" && this.spec.boolValue && isCondition(e)) value = this.spec.boolValue(value, e);
    }
    return this.storeValue(targetSrc, value, c);
  }

  storeValue(targetSrc: string, value: string, c: Ctx): string[] {
    const S = this.spec;
    const t = this.parse(targetSrc);
    const tt = this.typeOfSrc(targetSrc, c);
    if (t && t.k === "index" && S.assignIndex) return arr(S.assignIndex(this.id(t.name), this.indexExpr(t.index, c), value, c));
    const target = this.target(targetSrc, c);
    return arr(S.assign ? S.assign(target, value, c, tt) : `${target} = ${value}`);
  }

  target(src: string, c: Ctx): string {
    const t = this.parse(src);
    if (!t) return src;
    if (t.k === "var") {
      const n = this.id(t.name);
      return this.spec.lhs ? this.spec.lhs(n, c) : this.spec.ref ? this.spec.ref(n, c) : n;
    }
    if (t.k === "index") return this.indexRef(t.name, t.index, c);
    return this.ex(src, c);
  }

  typeOfSrc(src: string, c: Ctx): T {
    const e = this.parse(src);
    return e ? c.scope.typeOf(e) : "Unknown";
  }

  private parse(src: string): Expr | null {
    try {
      return parseExpr(src);
    } catch {
      return null;
    }
  }

  private cond(src: string, c: Ctx): string {
    const e = this.parse(src);
    const code = this.ex(src, c);
    return e && this.spec.condition ? this.spec.condition(code, c.scope.typeOf(e), e, c) : code;
  }

  // ------------------------------------------------------------ expressions

  ex(src: string, c: Ctx): string {
    const e = this.parse(src);
    return e ? this.expr(e, c) : `${src} ${this.spec.comment("invalid expression")}`;
  }

  private indexExpr(idx: Expr, c: Ctx): string {
    if (!this.spec.oneBased) return this.expr(idx, c);
    if (idx.k === "num" && !idx.real) return String(idx.v + 1);
    const code = this.expr(idx, c);
    return precedence(idx) < 6 ? `(${code}) + 1` : `${code} + 1`;
  }

  private indexRef(name: string, idx: Expr, c: Ctx): string {
    const i = this.indexExpr(idx, c);
    const n = this.id(name);
    return this.spec.index ? this.spec.index(n, i, c) : `${n}[${i}]`;
  }

  callExpr(e: Expr & { k: "call" }, c: Ctx, asStatement: boolean): string {
    const S = this.spec;
    const args = e.args.map((a) => this.expr(a, c));
    const user = c.scope.userFunc(e.name);
    if (user) return S.userCall ? S.userCall(user, args, c, asStatement, e.args) : `${user.name}(${args.join(", ")})`;
    const b = findBuiltin(e.name);
    if (!b) return `${e.name}(${args.join(", ")})`;
    if (b.name === "EndOfFile") return S.file?.eof ?? "EndOfFile()";
    const recv = e.args[0] && precedence(e.args[0]) < 10 ? `(${args[0]})` : (args[0] ?? "");
    const fn = S.builtins?.[b.name];
    return fn ? fn(args, recv, e.args.map((a) => c.scope.typeOf(a)), c) : `${b.name}(${args.join(", ")})`;
  }

  expr(e: Expr, c: Ctx): string {
    const S = this.spec;
    const custom = S.render?.(e, c);
    if (custom !== undefined) return custom;
    const sub = (x: Expr, min: number) => {
      const s = this.expr(x, c);
      const nested = x.k === "bin" || x.k === "un";
      return precedence(x) < min || (S.fullParens && nested) ? `(${s})` : s;
    };
    const logic = (x: Expr, min: number) => {
      let s = sub(x, min);
      if (S.parenLogic && (x.k === "bin" || x.k === "un") && !s.startsWith("(")) s = `(${s})`;
      return S.condition ? S.condition(s, c.scope.typeOf(x), x, c) : s;
    };
    switch (e.k) {
      case "num":
        return e.real ? (S.real ? S.real(e.v) : realLiteral(e.v)) : String(e.v);
      case "str":
        return S.str ? S.str(e.v) : quote(e.v);
      case "bool":
        return (S.bool ?? ["true", "false"])[e.v ? 0 : 1];
      case "paren":
        return `(${this.expr(e.e, c)})`;
      case "var":
        if (!c.scope.vars.has(e.name) && e.name.toLowerCase() === "pi") return S.pi ?? "3.141592653589793";
        return S.ref ? S.ref(this.id(e.name), c) : this.id(e.name);
      case "index":
        return this.indexRef(e.name, e.index, c);
      case "call":
        if (e.k === "call" && findBuiltin(e.name)?.name === "EndOfFile") return S.file?.eof ?? "EndOfFile()";
        return this.callExpr(e, c, false);
      case "un":
        if (e.op === "-") return `-${sub(e.e, 8)}`;
        if (e.e.k === "call" && findBuiltin(e.e.name)?.name === "EndOfFile" && S.file?.notEof) return S.file.notEof;
        return S.not ? S.not(logic(e.e, 10)) : `!${logic(e.e, 10)}`;
      case "bin": {
        const p = precedence(e);
        const lt = c.scope.typeOf(e.l);
        const rt = c.scope.typeOf(e.r);
        if (e.op === "and" || e.op === "or") {
          return `${logic(e.l, p)} ${e.op === "and" ? (S.and ?? "&&") : (S.or ?? "||")} ${logic(e.r, p + 1)}`;
        }
        let l = sub(e.l, p);
        let r = sub(e.r, p + 1);
        const ints = lt === "Integer" && rt === "Integer";
        // Strictly typed languages: convert the Integer side of a mixed operation.
        if (S.toReal && !ints && e.op !== "&" && lt !== "String" && rt !== "String") {
          if (lt === "Integer") l = S.toReal(l);
          if (rt === "Integer") r = S.toReal(r);
        }
        switch (e.op) {
          case "&":
          case "+":
            if (e.op === "&" || lt === "String" || rt === "String") {
              return S.concat ? S.concat(sub(e.l, 6), sub(e.r, 7), lt, rt, c) : `${this.toStr(sub(e.l, 6), lt, c)} + ${this.toStr(sub(e.r, 7), rt, c)}`;
            }
            return `${l} + ${r}`;
          case "-":
          case "*":
            return `${l} ${e.op} ${r}`;
          case "/":
            if (ints) return S.intDiv ? S.intDiv(l, r) : `${l} / ${r}`;
            return S.realDiv ? S.realDiv(l, r) : `${l} / ${r}`;
          case "%":
            return S.mod ? S.mod(l, r, ints) : `${l} % ${r}`;
          case "^":
            return S.pow ? S.pow(this.wrapIfNeeded(e.l, c, 10), this.wrapIfNeeded(e.r, c, 10), ints) : `${sub(e.l, 10)} ^ ${sub(e.r, 9)}`;
          default: {
            if (lt === "String" && rt === "String" && S.strCmp) return S.strCmp(l, e.op, r);
            return `${l} ${S.ops?.[e.op] ?? e.op} ${r}`;
          }
        }
      }
    }
  }

  private wrapIfNeeded(x: Expr, c: Ctx, min: number): string {
    const s = this.expr(x, c);
    return precedence(x) < min ? `(${s})` : s;
  }

  toStr(code: string, t: T, c: Ctx): string {
    if (t === "String") return code;
    return this.spec.toStr ? this.spec.toStr(code, t, c) : code;
  }
}

function isCondition(e: Expr): boolean {
  if (e.k === "paren") return isCondition(e.e);
  if (e.k === "un") return e.op === "not";
  return e.k === "bin" && ["and", "or", "==", "!=", "<", "<=", ">", ">="].includes(e.op);
}

// ------------------------------------------------------------------ shared helpers for specs

export { arr };

/** A C-style block layout: `if (c) {`, `} else {`, `}` and friends. */
export const C_BLOCKS = {
  ifThen: (cond: string) => `if (${cond}) {`,
  else: "} else {",
  endIf: "}",
  whileLoop: (cond: string) => ({ start: `while (${cond}) {`, end: "}" }),
  doLoop: (cond: string) => ({ start: "do {", end: `} while (${cond});` }),
};

/** for (v = s; v <= e; v += step) */
export function cFor(v: string, start: string, end: string, step: string | null, desc: boolean, semi = ";"): LoopParts {
  const cmp = desc ? ">=" : "<=";
  const inc = desc ? (step ? `${v} -= ${step}` : `${v}--`) : step ? `${v} += ${step}` : `${v}++`;
  return { start: `for (${v} = ${start}${semi} ${v} ${cmp} ${end}${semi} ${inc}) {`, end: "}" };
}

/** v = s; while v <= e ... v = v + step (for languages without a counting loop that fits). */
export function whileFor(
  v: string,
  start: string,
  end: string,
  step: string | null,
  desc: boolean,
  o: { assign: (t: string, v: string) => string; whileStart: (c: string) => string; whileEnd: string; le?: string; ge?: string },
): LoopParts {
  const cmp = desc ? (o.ge ?? ">=") : (o.le ?? "<=");
  const st = step ?? "1";
  // Parenthesise compound bounds: some languages (Smalltalk) have no operator precedence.
  return {
    start: [o.assign(v, start), o.whileStart(`${v} ${cmp} ${w(end)}`)],
    inside: o.assign(v, `${v} ${desc ? "-" : "+"} ${w(st)}`),
    end: o.whileEnd,
  };
}

export function stdStr(s: string): string {
  return quote(s);
}

/** "x" doubled-quote strings (BASIC, Pascal-like with ', SQL). */
export function doubledQuote(s: string, q = '"'): string {
  return q + s.split(q).join(q + q) + q;
}

export const TYPE_DEFAULT: Record<DataType, string> = { Integer: "0", Real: "0.0", String: '""', Boolean: "false" };

/** True when `code` is entirely enclosed in one pair of parentheses. */
function isWrapped(code: string): boolean {
  if (!code.startsWith("(") || !code.endsWith(")")) return false;
  let depth = 0;
  let inStr: string | null = null;
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (inStr) {
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'") inStr = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0 && i < code.length - 1) return false;
    }
  }
  return true;
}

/** Wraps an operand in parentheses unless it is a single term (name, literal, call, index). */
export function w(code: string): string {
  if (isWrapped(code)) return code;
  if (/^[\w.$@]+(\[[^\]]*\]|\([^()]*\))?$/.test(code)) return code;
  if (/^"([^"\\]|\\.)*"$/.test(code) || /^'([^'\\]|\\.)*'$/.test(code)) return code;
  return `(${code})`;
}

/** Name of the variable written by a parameter that the function assigns to. */
export const paramIn = (name: string) => `${name}_in`;

/** Builds an `ident` function that appends `suffix` to reserved words (case-insensitive). */
export function reserved(words: string, suffix: string): (name: string) => string {
  const set = new Set(words.split(/\s+/).filter(Boolean));
  return (name) => (set.has(name.toLowerCase()) ? name + suffix : name);
}
