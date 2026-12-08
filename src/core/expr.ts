// Expression language: tokenizer, parser and built-in function catalogue.
//
// Operators (lowest to highest precedence):
//   or ||   and &&   not !   = == != <> < <= > >=   &   + -   * / % mod   unary -   ^
import type { DataType } from "./model";

export type BinOp = "or" | "and" | "==" | "!=" | "<" | "<=" | ">" | ">=" | "&" | "+" | "-" | "*" | "/" | "%" | "^";

export type Expr =
  | { k: "num"; v: number; real: boolean }
  | { k: "str"; v: string }
  | { k: "bool"; v: boolean }
  | { k: "var"; name: string }
  | { k: "index"; name: string; index: Expr }
  | { k: "call"; name: string; args: Expr[] }
  | { k: "un"; op: "-" | "not"; e: Expr }
  | { k: "paren"; e: Expr }
  | { k: "bin"; op: BinOp; l: Expr; r: Expr };

export class ParseError extends Error {}

interface Tok {
  t: "num" | "str" | "id" | "op" | "eof";
  v: string;
  pos: number;
}

const OPS = ["==", "!=", "<>", "<=", ">=", "&&", "||", "<", ">", "=", "+", "-", "*", "/", "%", "^", "&", "!", "(", ")", "[", "]", ","];

export const KEYWORDS = new Set(["and", "or", "not", "mod", "true", "false"]);

function tokenize(src: string): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      const m = /^[0-9]*\.?[0-9]+(?:[eE][+-]?[0-9]+)?|^[0-9]+\.?/.exec(src.slice(i))!;
      toks.push({ t: "num", v: m[0], pos: i });
      i += m[0].length;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let s = "";
      while (j < src.length && src[j] !== c) {
        s += src[j];
        j++;
      }
      if (j >= src.length) throw new ParseError(`Missing closing quote ${c} for the text that starts at position ${i + 1}.`);
      toks.push({ t: "str", v: s, pos: i });
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))!;
      toks.push({ t: "id", v: m[0], pos: i });
      i += m[0].length;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new ParseError(`Unexpected character '${c}' at position ${i + 1}.`);
    toks.push({ t: "op", v: op, pos: i });
    i += op.length;
  }
  toks.push({ t: "eof", v: "", pos: src.length });
  return toks;
}

class Parser {
  private i = 0;
  constructor(private toks: Tok[]) {}

  private peek(): Tok {
    return this.toks[this.i];
  }
  private next(): Tok {
    return this.toks[this.i++];
  }
  private isOp(...ops: string[]): boolean {
    const t = this.peek();
    return t.t === "op" && ops.includes(t.v);
  }
  private isWord(...words: string[]): boolean {
    const t = this.peek();
    return t.t === "id" && words.includes(t.v.toLowerCase());
  }
  private expect(op: string): void {
    const t = this.next();
    if (t.t !== "op" || t.v !== op) {
      throw new ParseError(t.t === "eof" ? `Expected '${op}' but the expression ended.` : `Expected '${op}' but found '${t.v}'.`);
    }
  }

  parse(): Expr {
    if (this.peek().t === "eof") throw new ParseError("The expression is empty.");
    const e = this.or();
    const t = this.peek();
    if (t.t !== "eof") throw new ParseError(`Unexpected '${t.v}' at position ${t.pos + 1}.`);
    return e;
  }

  private or(): Expr {
    let l = this.and();
    while (this.isOp("||") || this.isWord("or")) {
      this.next();
      l = { k: "bin", op: "or", l, r: this.and() };
    }
    return l;
  }
  private and(): Expr {
    let l = this.not();
    while (this.isOp("&&") || this.isWord("and")) {
      this.next();
      l = { k: "bin", op: "and", l, r: this.not() };
    }
    return l;
  }
  private not(): Expr {
    if (this.isOp("!") || this.isWord("not")) {
      this.next();
      return { k: "un", op: "not", e: this.not() };
    }
    return this.cmp();
  }
  private cmp(): Expr {
    let l = this.concat();
    while (this.isOp("=", "==", "!=", "<>", "<", "<=", ">", ">=")) {
      const v = this.next().v;
      const op: BinOp = v === "=" ? "==" : v === "<>" ? "!=" : (v as BinOp);
      l = { k: "bin", op, l, r: this.concat() };
    }
    return l;
  }
  private concat(): Expr {
    let l = this.add();
    while (this.isOp("&")) {
      this.next();
      l = { k: "bin", op: "&", l, r: this.add() };
    }
    return l;
  }
  private add(): Expr {
    let l = this.mul();
    while (this.isOp("+", "-")) {
      const op = this.next().v as BinOp;
      l = { k: "bin", op, l, r: this.mul() };
    }
    return l;
  }
  private mul(): Expr {
    let l = this.unary();
    while (this.isOp("*", "/", "%") || this.isWord("mod")) {
      const v = this.next().v;
      const op: BinOp = v.toLowerCase() === "mod" ? "%" : (v as BinOp);
      l = { k: "bin", op, l, r: this.unary() };
    }
    return l;
  }
  private unary(): Expr {
    if (this.isOp("-")) {
      this.next();
      return { k: "un", op: "-", e: this.unary() };
    }
    if (this.isOp("+")) {
      this.next();
      return this.unary();
    }
    return this.pow();
  }
  private pow(): Expr {
    const base = this.primary();
    if (this.isOp("^")) {
      this.next();
      return { k: "bin", op: "^", l: base, r: this.unary() };
    }
    return base;
  }
  private primary(): Expr {
    const t = this.next();
    if (t.t === "num") {
      const real = /[.eE]/.test(t.v);
      return { k: "num", v: Number(t.v), real };
    }
    if (t.t === "str") return { k: "str", v: t.v };
    if (t.t === "op" && t.v === "(") {
      const e = this.or();
      this.expect(")");
      return { k: "paren", e };
    }
    if (t.t === "id") {
      const lower = t.v.toLowerCase();
      if (lower === "true" || lower === "false") return { k: "bool", v: lower === "true" };
      if (KEYWORDS.has(lower)) throw new ParseError(`'${t.v}' is a keyword and cannot be used here.`);
      if (this.isOp("(")) {
        this.next();
        const args: Expr[] = [];
        if (!this.isOp(")")) {
          args.push(this.or());
          while (this.isOp(",")) {
            this.next();
            args.push(this.or());
          }
        }
        this.expect(")");
        return { k: "call", name: t.v, args };
      }
      if (this.isOp("[")) {
        this.next();
        const index = this.or();
        this.expect("]");
        return { k: "index", name: t.v, index };
      }
      return { k: "var", name: t.v };
    }
    if (t.t === "eof") throw new ParseError("The expression ended unexpectedly.");
    throw new ParseError(`Unexpected '${t.v}' at position ${t.pos + 1}.`);
  }
}

const cache = new Map<string, Expr>();

export function parseExpr(src: string): Expr {
  const hit = cache.get(src);
  if (hit) return hit;
  const e = new Parser(tokenize(src)).parse();
  if (cache.size > 5000) cache.clear();
  cache.set(src, e);
  return e;
}

/** Parses an assignment target: a variable or an array element. */
export function parseTarget(src: string): Expr {
  const e = parseExpr(src);
  if (e.k !== "var" && e.k !== "index") throw new ParseError("Expected a variable name, like  x  or  list[i].");
  return e;
}

export const IDENT_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function checkIdentifier(name: string): string | null {
  if (!IDENT_RE.test(name)) return `'${name}' is not a valid name. Use letters, digits and _ (not starting with a digit).`;
  if (KEYWORDS.has(name.toLowerCase())) return `'${name}' is a keyword and cannot be used as a name.`;
  if (findBuiltin(name)) return `'${name}' is the name of a built-in function.`;
  return null;
}

// ---------------------------------------------------------------- built-ins

export type ArgKind = "num" | "int" | "str" | "any" | "array";
export interface Builtin {
  name: string;
  args: ArgKind[];
  ret: DataType | "same";
  help: string;
}

export const BUILTINS: Builtin[] = [
  { name: "Abs", args: ["num"], ret: "same", help: "Absolute value" },
  { name: "Arccos", args: ["num"], ret: "Real", help: "Arc cosine (radians)" },
  { name: "Arcsin", args: ["num"], ret: "Real", help: "Arc sine (radians)" },
  { name: "Arctan", args: ["num"], ret: "Real", help: "Arc tangent (radians)" },
  { name: "Cos", args: ["num"], ret: "Real", help: "Cosine (radians)" },
  { name: "Int", args: ["num"], ret: "Integer", help: "Integer part of a number" },
  { name: "Log", args: ["num"], ret: "Real", help: "Natural logarithm" },
  { name: "Log10", args: ["num"], ret: "Real", help: "Base-10 logarithm" },
  { name: "Sgn", args: ["num"], ret: "Integer", help: "Sign: -1, 0 or 1" },
  { name: "Sin", args: ["num"], ret: "Real", help: "Sine (radians)" },
  { name: "Sqrt", args: ["num"], ret: "Real", help: "Square root" },
  { name: "Tan", args: ["num"], ret: "Real", help: "Tangent (radians)" },
  { name: "Random", args: ["int"], ret: "Integer", help: "Random integer from 0 to n - 1" },
  { name: "Len", args: ["str"], ret: "Integer", help: "Length of a string" },
  { name: "Char", args: ["str", "int"], ret: "String", help: "Character at a position (0-based)" },
  { name: "ToChar", args: ["int"], ret: "String", help: "Character with the given code" },
  { name: "ToCode", args: ["str"], ret: "Integer", help: "Character code of the first character" },
  { name: "ToInteger", args: ["str"], ret: "Integer", help: "Converts text to Integer" },
  { name: "ToReal", args: ["str"], ret: "Real", help: "Converts text to Real" },
  { name: "ToString", args: ["any"], ret: "String", help: "Converts a value to text" },
  { name: "ToFixed", args: ["num", "int"], ret: "String", help: "Real as text with n decimals" },
  { name: "Size", args: ["array"], ret: "Integer", help: "Number of elements of an array" },
  { name: "EndOfFile", args: [], ret: "Boolean", help: "True when the open file has no more lines to read" },
];

export function findBuiltin(name: string): Builtin | undefined {
  const lower = name.toLowerCase();
  return BUILTINS.find((b) => b.name.toLowerCase() === lower);
}

/** Free variables and called functions, used for validation. */
export function exprVars(e: Expr, out: Set<string> = new Set()): Set<string> {
  switch (e.k) {
    case "var":
      out.add(e.name);
      break;
    case "index":
      out.add(e.name);
      exprVars(e.index, out);
      break;
    case "call":
      e.args.forEach((a) => exprVars(a, out));
      break;
    case "un":
    case "paren":
      exprVars(e.e, out);
      break;
    case "bin":
      exprVars(e.l, out);
      exprVars(e.r, out);
      break;
  }
  return out;
}
