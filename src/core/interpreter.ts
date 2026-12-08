// Step-by-step interpreter. Execution is a generator so the UI can pause before every block,
// highlight it, and feed keyboard input back in.
import type { DataType, FileMode, Func, Program, Stmt } from "./model";
import { splitNames } from "./model";
import { type Expr, findBuiltin, parseExpr, parseTarget } from "./expr";

export type Val =
  | { t: "Integer"; v: number }
  | { t: "Real"; v: number }
  | { t: "String"; v: string }
  | { t: "Boolean"; v: boolean };

export interface Variable {
  name: string;
  type: DataType;
  isArray: boolean;
  value?: Val; // scalar
  values?: (Val | undefined)[]; // array
}

export interface Frame {
  func: Func;
  vars: Map<string, Variable>;
}

export type Event =
  | { type: "step"; id: string; func: string }
  | { type: "input"; variable: string; varType: DataType }
  | { type: "breakpoint"; id: string }
  // Asks the host to read a file. The host resumes with its text, or with undefined if it does not exist.
  | { type: "file-read"; path: string }
  // Asks the host to write a file, then resume.
  | { type: "file-write"; path: string; content: string };

export type TurtleOp =
  | { op: "forward"; distance: number; draw: boolean }
  | { op: "turn"; degrees: number } // positive = clockwise
  | { op: "clear" }
  | { op: "home" }
  | { op: "pen"; down: boolean; color: string; width: number };

interface OpenFile {
  path: string;
  mode: FileMode;
  lines: string[]; // read mode
  pos: number;
  prefix: string; // append mode: the existing content
  out: string[]; // write/append mode
}

export class RuntimeError extends Error {
  constructor(
    message: string,
    public blockId?: string,
  ) {
    super(message);
  }
}

const MAX_DEPTH = 500;
type Gen<T> = Generator<Event, T, string | undefined>;

export interface InterpreterIO {
  output(text: string, newline: boolean): void;
  turtle?(op: TurtleOp): void;
}

/** Text for a value. `decimals` fixes how many decimal places Real values show (undefined = automatic). */
export function formatVal(v: Val, decimals?: number): string {
  switch (v.t) {
    case "Integer":
      return String(v.v);
    case "Real":
      if (!Number.isFinite(v.v)) return String(v.v);
      if (decimals !== undefined) {
        const text = v.v.toFixed(decimals);
        return /^-0(\.0*)?$/.test(text) ? text.slice(1) : text; // no "-0.00"
      }
      if (Number.isInteger(v.v) && Math.abs(v.v) < 1e15) return v.v.toFixed(1);
      return String(Number(v.v.toPrecision(15)));
    case "String":
      return v.v;
    case "Boolean":
      return v.v ? "true" : "false";
  }
}

export function startBlockId(func: Func): string {
  return `start:${func.name}`;
}
export function endBlockId(func: Func): string {
  return `end:${func.name}`;
}

export class Interpreter {
  readonly stack: Frame[] = [];
  private current = "";
  private file: OpenFile | null = null;

  /** Decimal places for Real values (from the program's settings), or undefined for automatic. */
  readonly decimals: number | undefined;

  constructor(
    private program: Program,
    private io: InterpreterIO,
  ) {
    const d = program.realDecimals;
    this.decimals = typeof d === "number" && d >= 0 && d <= 10 ? Math.floor(d) : undefined;
  }

  private fmt(v: Val): string {
    return formatVal(v, this.decimals);
  }

  get currentBlock(): string {
    return this.current;
  }

  *run(): Gen<void> {
    const main = this.program.functions[0];
    yield* this.callFunction(main, []);
    // Save a file that the program forgot to close.
    if (this.file) yield* this.closeFile();
  }

  private *closeFile(): Gen<void> {
    const f = this.file!;
    this.file = null;
    if (f.mode !== "read") {
      yield { type: "file-write", path: f.path, content: f.prefix + f.out.map((l) => l + "\n").join("") };
    }
  }

  // ------------------------------------------------------------ functions

  private findFunc(name: string): Func | undefined {
    const lower = name.toLowerCase();
    return this.program.functions.find((f) => f.name.toLowerCase() === lower);
  }

  private *callFunction(func: Func, args: (Val | Variable)[]): Gen<Val | undefined> {
    if (this.stack.length >= MAX_DEPTH) {
      throw new RuntimeError(`Too many nested calls (more than ${MAX_DEPTH}). Is there a recursion without an end?`, this.current);
    }
    const frame: Frame = { func, vars: new Map() };
    func.params.forEach((p, i) => {
      const a = args[i];
      if (p.isArray) {
        frame.vars.set(p.name, a as Variable); // arrays are passed by reference
      } else {
        frame.vars.set(p.name, { name: p.name, type: p.type, isArray: false, value: coerce(a as Val, p.type, p.name) });
      }
    });
    this.stack.push(frame);
    yield* this.step(startBlockId(func), func);
    yield* this.execList(func.body, frame);
    yield* this.step(endBlockId(func), func);
    let result: Val | undefined;
    if (func.returnType !== "None") {
      const rv = frame.vars.get(func.returnVar);
      if (!rv) throw new RuntimeError(`Function ${func.name} must declare its return variable '${func.returnVar}'.`, endBlockId(func));
      if (rv.isArray) throw new RuntimeError(`Function ${func.name} cannot return an array.`, endBlockId(func));
      if (!rv.value) throw new RuntimeError(`Function ${func.name} ended without assigning a value to '${func.returnVar}'.`, endBlockId(func));
      result = rv.value;
    }
    // Keep Main's frame so the Variables panel can show the final values.
    if (this.stack.length > 1) this.stack.pop();
    return result;
  }

  private *step(id: string, func: Func): Gen<void> {
    this.current = id;
    yield { type: "step", id, func: func.name };
  }

  // ------------------------------------------------------------ statements

  private *execList(list: Stmt[], frame: Frame): Gen<void> {
    for (const s of list) {
      yield* this.exec(s, frame);
    }
  }

  private *exec(s: Stmt, frame: Frame): Gen<void> {
    if (s.kind === "comment") return;
    yield* this.step(s.id, frame.func);
    try {
      yield* this.execInner(s, frame);
    } catch (e) {
      if (e instanceof RuntimeError && !e.blockId) e.blockId = s.id;
      throw e;
    }
  }

  private *execInner(s: Stmt, frame: Frame): Gen<void> {
    switch (s.kind) {
      case "declare": {
        const names = splitNames(s.names);
        let size = 0;
        if (s.isArray) {
          const sv = yield* this.eval(parse(s.size), frame);
          if (sv.t !== "Integer") throw new RuntimeError("The array size must be an Integer.");
          if (sv.v < 0) throw new RuntimeError("The array size cannot be negative.");
          size = sv.v;
        }
        for (const name of names) {
          frame.vars.set(
            name,
            s.isArray ? { name, type: s.type, isArray: true, values: new Array(size).fill(undefined) } : { name, type: s.type, isArray: false },
          );
        }
        return;
      }
      case "assign": {
        const val = yield* this.eval(parse(s.expression), frame);
        yield* this.store(parseTarget(s.variable), val, frame);
        return;
      }
      case "input": {
        const target = parseTarget(s.variable);
        const v = this.lookup((target as { name: string }).name, frame);
        // The prompt is evaluated once; the typed value then appears on the same line.
        const prompt = s.prompt?.trim() ? this.fmt(yield* this.eval(parse(s.prompt), frame)) : "";
        for (;;) {
          if (prompt) this.io.output(prompt, false);
          const text = (yield { type: "input", variable: s.variable, varType: v.type }) ?? "";
          const parsed = parseInput(text, v.type);
          if (parsed) {
            yield* this.store(target, parsed, frame);
            return;
          }
          this.io.output(`'${text}' is not a valid ${v.type}. Try again.`, true);
        }
      }
      case "output": {
        const val = yield* this.eval(parse(s.expression), frame);
        this.io.output(this.fmt(val), s.newline);
        return;
      }
      case "if": {
        const c = yield* this.evalBool(s.condition, frame);
        yield* this.execList(c ? s.then : s.else, frame);
        return;
      }
      case "while": {
        while (yield* this.evalBool(s.condition, frame)) {
          yield* this.execList(s.body, frame);
          yield* this.step(s.id, frame.func);
        }
        return;
      }
      case "do": {
        do {
          yield* this.execList(s.body, frame);
          yield* this.step(s.id, frame.func);
        } while (yield* this.evalBool(s.condition, frame));
        return;
      }
      case "for": {
        const v = this.lookup(s.variable, frame);
        if (v.isArray || (v.type !== "Integer" && v.type !== "Real")) {
          throw new RuntimeError(`The loop variable '${s.variable}' must be an Integer or Real.`);
        }
        const start = yield* this.evalNum(s.start, frame);
        const end = yield* this.evalNum(s.end, frame);
        const step = yield* this.evalNum(s.step || "1", frame);
        if (step.v <= 0) throw new RuntimeError("The loop step must be greater than zero.");
        v.value = coerce(start, v.type, v.name);
        const inRange = () => (s.descending ? (v.value!.v as number) >= end.v : (v.value!.v as number) <= end.v);
        while (inRange()) {
          yield* this.execList(s.body, frame);
          yield* this.step(s.id, frame.func);
          const cur = v.value!.v as number;
          v.value = coerce({ t: v.type === "Integer" && step.t === "Integer" ? "Integer" : "Real", v: s.descending ? cur - step.v : cur + step.v } as Val, v.type, v.name);
        }
        return;
      }
      case "call": {
        const e = parse(s.expression);
        if (e.k !== "call") throw new RuntimeError("A Call block must contain a function call, like  ShowMenu()  or  Draw(5).");
        yield* this.evalCall(e, frame, true);
        return;
      }
      case "breakpoint":
        if (s.when?.trim() && !(yield* this.evalBool(s.when, frame))) return;
        yield { type: "breakpoint", id: s.id };
        return;
      case "forward": {
        const d = yield* this.evalNum(s.distance, frame);
        this.io.turtle?.({ op: "forward", distance: d.v, draw: !s.move });
        return;
      }
      case "turn": {
        const a = yield* this.evalNum(s.angle, frame);
        this.io.turtle?.({ op: "turn", degrees: s.direction === "right" ? a.v : -a.v });
        return;
      }
      case "clear":
      case "home":
        this.io.turtle?.({ op: s.kind });
        return;
      case "pen": {
        const w = yield* this.evalNum(s.width || "1", frame);
        if (w.v < 0) throw new RuntimeError("The pen width cannot be negative.");
        this.io.turtle?.({ op: "pen", down: s.down, color: s.color.trim() || "black", width: w.v });
        return;
      }
      case "open": {
        if (this.file) throw new RuntimeError(`The file '${this.file.path}' is still open. Close it before opening another one.`);
        const pv = yield* this.eval(parse(s.path), frame);
        if (pv.t !== "String" || !pv.v.trim()) throw new RuntimeError("The file name must be a non-empty String, like \"scores.txt\".");
        const path = pv.v.trim();
        const f: OpenFile = { path, mode: s.mode, lines: [], pos: 0, prefix: "", out: [] };
        if (s.mode !== "write") {
          const text = yield { type: "file-read", path };
          if (text === undefined) {
            if (s.mode === "read") throw new RuntimeError(`The file '${path}' does not exist or cannot be read.`);
          } else if (s.mode === "read") {
            f.lines = text.split(/\r?\n/);
            if (f.lines[f.lines.length - 1] === "") f.lines.pop();
          } else {
            f.prefix = text === "" || text.endsWith("\n") ? text : text + "\n";
          }
        }
        this.file = f;
        return;
      }
      case "read": {
        const f = this.file;
        if (!f || f.mode !== "read") throw new RuntimeError("Open a file for reading before using Read.");
        if (f.pos >= f.lines.length) throw new RuntimeError(`There are no more lines to read in '${f.path}'. Check EndOfFile() before reading.`);
        const target = parseTarget(s.variable);
        const v = this.lookup((target as { name: string }).name, frame);
        const line = f.lines[f.pos++];
        const parsed = parseInput(line, v.type);
        if (!parsed) throw new RuntimeError(`Line ${f.pos} of '${f.path}' ('${line}') is not a valid ${v.type}.`);
        yield* this.store(target, parsed, frame);
        return;
      }
      case "write": {
        const f = this.file;
        if (!f || f.mode === "read") throw new RuntimeError("Open a file for writing (or appending) before using Write.");
        const val = yield* this.eval(parse(s.expression), frame);
        f.out.push(this.fmt(val));
        return;
      }
      case "close":
        if (!this.file) throw new RuntimeError("There is no open file to close.");
        yield* this.closeFile();
        return;
    }
  }

  private *store(target: Expr, val: Val, frame: Frame): Gen<void> {
    if (target.k === "var") {
      const v = this.lookup(target.name, frame);
      if (v.isArray) throw new RuntimeError(`'${v.name}' is an array. Use an index, like ${v.name}[0].`);
      v.value = coerce(val, v.type, v.name);
      return;
    }
    if (target.k === "index") {
      const v = this.lookup(target.name, frame);
      if (!v.isArray) throw new RuntimeError(`'${v.name}' is not an array.`);
      const i = yield* this.index(v, target.index, frame);
      v.values![i] = coerce(val, v.type, `${v.name}[${i}]`);
    }
  }

  private lookup(name: string, frame: Frame): Variable {
    const v = frame.vars.get(name);
    if (!v) {
      const similar = [...frame.vars.keys()].find((k) => k.toLowerCase() === name.toLowerCase());
      throw new RuntimeError(
        similar ? `Variable '${name}' does not exist. Did you mean '${similar}'?` : `Variable '${name}' has not been declared. Add a Declare block first.`,
      );
    }
    return v;
  }

  private *index(v: Variable, e: Expr, frame: Frame): Gen<number> {
    const iv = yield* this.eval(e, frame);
    if (iv.t !== "Integer") throw new RuntimeError(`The index of '${v.name}' must be an Integer.`);
    if (iv.v < 0 || iv.v >= v.values!.length) {
      throw new RuntimeError(`Index ${iv.v} is outside the array '${v.name}' (valid: 0 to ${v.values!.length - 1}).`);
    }
    return iv.v;
  }

  // ------------------------------------------------------------ expressions

  private *evalBool(src: string, frame: Frame): Gen<boolean> {
    const v = yield* this.eval(parse(src), frame);
    if (v.t !== "Boolean") throw new RuntimeError(`The condition '${src}' must be true or false, but it is a ${v.t}.`);
    return v.v;
  }

  private *evalNum(src: string, frame: Frame): Gen<Val & { v: number }> {
    const v = yield* this.eval(parse(src), frame);
    if (v.t !== "Integer" && v.t !== "Real") throw new RuntimeError(`'${src}' must be a number.`);
    return v;
  }

  *eval(e: Expr, frame: Frame): Gen<Val> {
    switch (e.k) {
      case "num":
        return e.real ? { t: "Real", v: e.v } : { t: "Integer", v: e.v };
      case "str":
        return { t: "String", v: e.v };
      case "bool":
        return { t: "Boolean", v: e.v };
      case "paren":
        return yield* this.eval(e.e, frame);
      case "var": {
        if (!frame.vars.has(e.name) && e.name.toLowerCase() === "pi") return { t: "Real", v: Math.PI };
        const v = this.lookup(e.name, frame);
        if (v.isArray) throw new RuntimeError(`'${v.name}' is an array. Use an index, like ${v.name}[0].`);
        if (!v.value) throw new RuntimeError(`Variable '${v.name}' has not been assigned a value yet.`);
        return v.value;
      }
      case "index": {
        const v = this.lookup(e.name, frame);
        if (!v.isArray) throw new RuntimeError(`'${v.name}' is not an array.`);
        const i = yield* this.index(v, e.index, frame);
        const val = v.values![i];
        if (!val) throw new RuntimeError(`${v.name}[${i}] has not been assigned a value yet.`);
        return val;
      }
      case "call": {
        const r = yield* this.evalCall(e, frame, false);
        return r!;
      }
      case "un": {
        const v = yield* this.eval(e.e, frame);
        if (e.op === "-") {
          if (v.t === "Integer" || v.t === "Real") return { t: v.t, v: -v.v } as Val;
          throw new RuntimeError(`Cannot use '-' with a ${v.t}.`);
        }
        if (v.t !== "Boolean") throw new RuntimeError(`'not' needs a Boolean, not a ${v.t}.`);
        return { t: "Boolean", v: !v.v };
      }
      case "bin":
        return yield* this.evalBin(e.op, e.l, e.r, frame);
    }
  }

  private *evalBin(op: string, le: Expr, re: Expr, frame: Frame): Gen<Val> {
    const l = yield* this.eval(le, frame);
    if (op === "and" || op === "or") {
      if (l.t !== "Boolean") throw new RuntimeError(`'${op}' needs Boolean values, not ${l.t}.`);
      if (op === "and" && !l.v) return l;
      if (op === "or" && l.v) return l;
      const r = yield* this.eval(re, frame);
      if (r.t !== "Boolean") throw new RuntimeError(`'${op}' needs Boolean values, not ${r.t}.`);
      return r;
    }
    const r = yield* this.eval(re, frame);
    const isNum = (v: Val) => v.t === "Integer" || v.t === "Real";
    if (op === "&" || (op === "+" && (l.t === "String" || r.t === "String"))) {
      return { t: "String", v: this.fmt(l) + this.fmt(r) };
    }
    switch (op) {
      case "+":
      case "-":
      case "*":
      case "/":
      case "%":
      case "^": {
        if (!isNum(l) || !isNum(r)) throw new RuntimeError(`Cannot use '${op === "%" ? "mod" : op}' with ${l.t} and ${r.t}.`);
        const a = l.v as number;
        const b = r.v as number;
        const ints = l.t === "Integer" && r.t === "Integer";
        let v: number;
        switch (op) {
          case "+":
            v = a + b;
            break;
          case "-":
            v = a - b;
            break;
          case "*":
            v = a * b;
            break;
          case "/":
            if (b === 0) throw new RuntimeError("Division by zero.");
            v = ints ? Math.trunc(a / b) : a / b;
            break;
          case "%":
            if (b === 0) throw new RuntimeError("Division by zero (mod).");
            v = a % b;
            break;
          default:
            v = Math.pow(a, b);
            return ints && b >= 0 ? { t: "Integer", v } : { t: "Real", v };
        }
        return ints ? { t: "Integer", v } : { t: "Real", v };
      }
      default: {
        // comparisons
        let a: number | string | boolean = l.v;
        let b: number | string | boolean = r.v;
        const comparable = (isNum(l) && isNum(r)) || l.t === r.t;
        if (!comparable) throw new RuntimeError(`Cannot compare ${l.t} with ${r.t}.`);
        if (l.t === "Boolean") {
          a = Number(a);
          b = Number(b);
        }
        let res: boolean;
        switch (op) {
          case "==":
            res = a === b;
            break;
          case "!=":
            res = a !== b;
            break;
          case "<":
            res = a < b;
            break;
          case "<=":
            res = a <= b;
            break;
          case ">":
            res = a > b;
            break;
          default:
            res = a >= b;
        }
        return { t: "Boolean", v: res };
      }
    }
  }

  private *evalCall(e: Expr & { k: "call" }, frame: Frame, asStatement: boolean): Gen<Val | undefined> {
    const user = this.findFunc(e.name);
    if (user && user !== this.program.functions[0]) {
      if (e.args.length !== user.params.length) {
        throw new RuntimeError(`${user.name} needs ${user.params.length} argument(s), but ${e.args.length} were given.`);
      }
      if (!asStatement && user.returnType === "None") {
        throw new RuntimeError(`${user.name} does not return a value. Use a Call block for it.`);
      }
      const args: (Val | Variable)[] = [];
      for (let i = 0; i < e.args.length; i++) {
        const p = user.params[i];
        const a = e.args[i];
        if (p.isArray) {
          if (a.k !== "var") throw new RuntimeError(`Argument ${i + 1} of ${user.name} must be an array variable.`);
          const v = this.lookup(a.name, frame);
          if (!v.isArray || v.type !== p.type) throw new RuntimeError(`Argument ${i + 1} of ${user.name} must be a ${p.type} array.`);
          args.push(v);
        } else {
          args.push(yield* this.eval(a, frame));
        }
      }
      return yield* this.callFunction(user, args);
    }
    if (user) throw new RuntimeError("Main cannot be called.");
    const b = findBuiltin(e.name);
    if (!b) throw new RuntimeError(`There is no function called '${e.name}'.`);
    if (e.args.length !== b.args.length) throw new RuntimeError(`${b.name} needs ${b.args.length} argument(s), but ${e.args.length} were given.`);
    if (b.name === "EndOfFile") {
      if (!this.file || this.file.mode !== "read") throw new RuntimeError("EndOfFile() needs a file opened for reading.");
      return { t: "Boolean", v: this.file.pos >= this.file.lines.length };
    }
    if (b.name === "Size") {
      const a = e.args[0];
      if (a.k !== "var") throw new RuntimeError("Size needs an array variable.");
      const v = this.lookup(a.name, frame);
      if (!v.isArray) throw new RuntimeError(`'${v.name}' is not an array.`);
      return { t: "Integer", v: v.values!.length };
    }
    const vals: Val[] = [];
    for (const a of e.args) vals.push(yield* this.eval(a, frame));
    return callBuiltin(b.name, vals, this.decimals);
  }
}

function parse(src: string): Expr {
  try {
    return parseExpr(src);
  } catch (e) {
    throw new RuntimeError((e as Error).message);
  }
}

function coerce(v: Val, type: DataType, name: string): Val {
  if (v.t === type) return v;
  if (type === "Real" && v.t === "Integer") return { t: "Real", v: v.v };
  // Like Flowgorithm: storing a number with decimals in an Integer drops the decimals (3.7 -> 3).
  if (type === "Integer" && v.t === "Real") return { t: "Integer", v: Math.trunc(v.v) };
  throw new RuntimeError(`Cannot store a ${v.t} value in the ${type} variable '${name}'.`);
}

function parseInput(text: string, type: DataType): Val | null {
  const t = text.trim();
  switch (type) {
    case "Integer":
      return /^[+-]?\d+$/.test(t) ? { t: "Integer", v: parseInt(t, 10) } : null;
    case "Real":
      return t !== "" && Number.isFinite(Number(t)) ? { t: "Real", v: Number(t) } : null;
    case "Boolean":
      if (/^(true|t|yes|y)$/i.test(t)) return { t: "Boolean", v: true };
      if (/^(false|f|no|n)$/i.test(t)) return { t: "Boolean", v: false };
      return null;
    case "String":
      return { t: "String", v: text };
  }
}

function num(v: Val, fn: string): number {
  if (v.t !== "Integer" && v.t !== "Real") throw new RuntimeError(`${fn} needs a number, not a ${v.t}.`);
  return v.v;
}
function int(v: Val, fn: string): number {
  if (v.t !== "Integer") throw new RuntimeError(`${fn} needs an Integer, not a ${v.t}.`);
  return v.v;
}
function str(v: Val, fn: string): string {
  if (v.t !== "String") throw new RuntimeError(`${fn} needs a String, not a ${v.t}.`);
  return v.v;
}
const real = (v: number): Val => {
  if (Number.isNaN(v)) throw new RuntimeError("The result is not a number (for example, the square root of a negative number).");
  return { t: "Real", v };
};

function callBuiltin(name: string, a: Val[], decimals?: number): Val {
  switch (name) {
    case "Abs":
      return { t: a[0].t, v: Math.abs(num(a[0], name)) } as Val;
    case "Arccos":
      return real(Math.acos(num(a[0], name)));
    case "Arcsin":
      return real(Math.asin(num(a[0], name)));
    case "Arctan":
      return real(Math.atan(num(a[0], name)));
    case "Cos":
      return real(Math.cos(num(a[0], name)));
    case "Int":
      return { t: "Integer", v: Math.trunc(num(a[0], name)) };
    case "Log": {
      const x = num(a[0], name);
      if (x <= 0) throw new RuntimeError("Log needs a number greater than zero.");
      return real(Math.log(x));
    }
    case "Log10": {
      const x = num(a[0], name);
      if (x <= 0) throw new RuntimeError("Log10 needs a number greater than zero.");
      return real(Math.log10(x));
    }
    case "Sgn":
      return { t: "Integer", v: Math.sign(num(a[0], name)) };
    case "Sin":
      return real(Math.sin(num(a[0], name)));
    case "Sqrt":
      return real(Math.sqrt(num(a[0], name)));
    case "Tan":
      return real(Math.tan(num(a[0], name)));
    case "Random": {
      const n = int(a[0], name);
      if (n <= 0) throw new RuntimeError("Random needs a number greater than zero.");
      return { t: "Integer", v: Math.floor(Math.random() * n) };
    }
    case "Len":
      return { t: "Integer", v: str(a[0], name).length };
    case "Char": {
      const s = str(a[0], name);
      const i = int(a[1], name);
      if (i < 0 || i >= s.length) throw new RuntimeError(`Char: position ${i} is outside the text (length ${s.length}).`);
      return { t: "String", v: s[i] };
    }
    case "ToChar":
      return { t: "String", v: String.fromCharCode(int(a[0], name)) };
    case "ToCode": {
      const s = str(a[0], name);
      if (s.length === 0) throw new RuntimeError("ToCode needs a non-empty text.");
      return { t: "Integer", v: s.charCodeAt(0) };
    }
    case "ToInteger": {
      const s = str(a[0], name).trim();
      if (!/^[+-]?\d+$/.test(s)) throw new RuntimeError(`ToInteger: '${s}' is not a whole number.`);
      return { t: "Integer", v: parseInt(s, 10) };
    }
    case "ToReal": {
      const s = str(a[0], name).trim();
      const n = Number(s);
      if (s === "" || !Number.isFinite(n)) throw new RuntimeError(`ToReal: '${s}' is not a number.`);
      return { t: "Real", v: n };
    }
    case "ToString":
      return { t: "String", v: formatVal(a[0], decimals) };
    case "ToFixed": {
      const d = int(a[1], name);
      if (d < 0 || d > 20) throw new RuntimeError("ToFixed: the number of decimals must be between 0 and 20.");
      return { t: "String", v: num(a[0], name).toFixed(d) };
    }
  }
  throw new RuntimeError(`Unknown function ${name}.`);
}

/** Snapshot of the variables of the innermost frame, for the Variables panel. */
export function describeFrame(frame: Frame, decimals?: number): { name: string; type: string; value: string }[] {
  const rows: { name: string; type: string; value: string }[] = [];
  for (const v of frame.vars.values()) {
    if (v.isArray) {
      const items = v.values!.map((x) => (x ? (x.t === "String" ? JSON.stringify(x.v) : formatVal(x, decimals)) : "?"));
      rows.push({ name: v.name, type: `${v.type}[${v.values!.length}]`, value: `[${items.join(", ")}]` });
    } else {
      rows.push({
        name: v.name,
        type: v.type,
        value: v.value ? (v.value.t === "String" ? JSON.stringify(v.value.v) : formatVal(v.value, decimals)) : "—",
      });
    }
  }
  return rows;
}
