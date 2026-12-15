// Import and export of RAPTOR flowcharts (.rap).
//
// RAPTOR has two file formats:
//  * the current one (RAPTOR Avalonia, 2022 and later) is XML written by .NET's DataContractSerializer;
//  * older RAPTOR versions saved the .NET BinaryFormatter format (what most .rap files found online use).
// Pseudora opens both and saves the XML one.
//
// RAPTOR has no declarations and no types, only Assignment, Call, Input, Output, Selection (If) and a
// Loop that ends when its condition is true. Pseudora guesses the types of the variables it opens and
// turns declarations into assignments when it saves.
import { type Expr, findBuiltin, parseExpr } from "./expr";
import { type DataType, type Func, newProgram, type Param, type Program, type Stmt, uid, walk } from "./model";
import type { ImportResult } from "./fprg";

// ------------------------------------------------------------------ RAPTOR's own tree

/** A RAPTOR block (a .NET object): its class name and its fields. */
export interface RNode {
  cls: string;
  f: Record<string, unknown>;
}
export type RChartKind = "Subchart" | "Procedure" | "Function" | "UML";
export interface RChart {
  name: string;
  kind: RChartKind;
  start: RNode | null;
}

const isNode = (v: unknown): v is RNode => typeof v === "object" && v !== null && "cls" in v && "f" in v;
const str = (n: RNode, key: string): string => {
  const v = n.f[key];
  return typeof v === "string" ? v : v === undefined || v === null ? "" : String(v);
};
const bool = (n: RNode, key: string): boolean => n.f[key] === true || n.f[key] === "true";
const child = (n: RNode, key: string): RNode | null => (isNode(n.f[key]) ? (n.f[key] as RNode) : null);

// ------------------------------------------------------------------ XML reader (current RAPTOR)

interface XEl {
  name: string;
  attrs: Record<string, string>;
  kids: XEl[];
  text: string;
}

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] === "#") return String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ({ lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" } as Record<string, string>)[e] ?? m;
  });
}

function parseXmlTree(text: string): XEl {
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const fail = (msg: string): never => {
    throw new Error(`This is not a valid RAPTOR file (${msg}).`);
  };
  const root: XEl = { name: "#root", attrs: {}, kids: [], text: "" };
  const stack: XEl[] = [root];
  while (i < text.length) {
    if (text[i] !== "<") {
      const end = text.indexOf("<", i);
      const chunk = text.slice(i, end < 0 ? text.length : end);
      if (stack.length > 1) stack[stack.length - 1].text += decode(chunk);
      i = end < 0 ? text.length : end;
    } else if (text.startsWith("<?", i)) {
      const end = text.indexOf("?>", i);
      i = end < 0 ? fail("unfinished declaration") : end + 2;
    } else if (text.startsWith("<!--", i)) {
      const end = text.indexOf("-->", i);
      i = end < 0 ? fail("unfinished comment") : end + 3;
    } else if (text.startsWith("</", i)) {
      const end = text.indexOf(">", i);
      if (end < 0 || stack.length < 2) fail("unbalanced tags");
      stack.pop();
      i = end + 1;
    } else {
      const m = /^<([\w:.-]+)/.exec(text.slice(i, i + 200)) ?? fail("expected an element name");
      const el: XEl = { name: m![1], attrs: {}, kids: [], text: "" };
      i += m![0].length;
      for (;;) {
        while (/\s/.test(text[i] ?? "")) i++;
        if (text[i] === "/" && text[i + 1] === ">") {
          i += 2;
          stack[stack.length - 1].kids.push(el);
          break;
        }
        if (text[i] === ">") {
          i++;
          stack[stack.length - 1].kids.push(el);
          stack.push(el);
          break;
        }
        const a = /^([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/.exec(text.slice(i, i + 4000)) ?? fail("bad attribute");
        el.attrs[a![1]] = decode(a![3] ?? a![4] ?? "");
        i += a![0].length;
      }
    }
  }
  if (stack.length !== 1 || root.kids.length !== 1) fail("unfinished file");
  return root.kids[0];
}

const local = (name: string) => name.slice(name.indexOf(":") + 1);
const typeOf = (el: XEl) => el.attrs["i:type"] ?? "";

/** Converts an XML element of the new format into a value. */
function xmlValue(el: XEl, fallbackClass = ""): unknown {
  if (el.attrs["i:nil"] === "true") return null;
  const type = typeOf(el);
  const t = local(type);
  if (type.startsWith("a:") || (!type && el.kids.length > 0)) {
    if (t === "Component.FootPrint") return null;
    if (el.kids.length === 0) return el.text; // an enum such as Rectangle.Kind_Of
    const f: Record<string, unknown> = {};
    for (const k of el.kids) f[local(k.name)] = xmlValue(k);
    return { cls: t || fallbackClass, f } satisfies RNode;
  }
  if (t === "int") return parseInt(el.text, 10);
  if (t === "boolean") return el.text.trim() === "true";
  return el.text; // string, guid, dateTime, or an untyped leaf
}

function readXml(text: string): RChart[] {
  const root = parseXmlTree(text);
  if (!/Raptor_File$/.test(root.name)) throw new Error("This XML file is not a RAPTOR flowchart.");
  const subcharts = root.kids.find((k) => local(k.name) === "subcharts");
  if (!subcharts) throw new Error("This RAPTOR file has no flowcharts in it.");
  return subcharts.kids.map((sc) => {
    const get = (n: string) => sc.kids.find((k) => local(k.name) === n);
    const startEl = get("Start");
    const start = startEl ? xmlValue(startEl, "Oval") : null;
    return {
      name: get("Text")?.text ?? "Main",
      kind: (get("kind")?.text ?? "Subchart") as RChartKind,
      start: isNode(start) ? start : null,
    };
  });
}

// ------------------------------------------------------------------ binary reader (older RAPTOR)

interface ClassDef {
  name: string;
  members: string[];
  types: number[];
  extra: unknown[];
}
interface Ref {
  ref: number;
}
interface BObj {
  id: number;
  def: ClassDef;
  vals: unknown[];
}
const isRef = (v: unknown): v is Ref => typeof v === "object" && v !== null && "ref" in v;
const isBObj = (v: unknown): v is BObj => typeof v === "object" && v !== null && "def" in v && "vals" in v;

/** Reads one stream of .NET's BinaryFormatter (MS-NRBF) and returns its root value. */
class NrbfReader {
  pos: number;
  private readonly dv: DataView;
  private classes = new Map<number, ClassDef>();
  private objects = new Map<number, unknown>();
  constructor(private readonly b: Uint8Array, start: number) {
    this.pos = start;
    this.dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  }
  private u8() {
    return this.b[this.pos++];
  }
  private i32() {
    const v = this.dv.getInt32(this.pos, true);
    this.pos += 4;
    return v;
  }
  private i64() {
    const v = this.dv.getBigInt64(this.pos, true);
    this.pos += 8;
    return Number(v);
  }
  private lps(): string {
    let n = 0;
    for (let shift = 0; ; shift += 7) {
      const c = this.u8();
      n |= (c & 0x7f) << shift;
      if (!(c & 0x80)) break;
    }
    const s = new TextDecoder().decode(this.b.subarray(this.pos, this.pos + n));
    this.pos += n;
    return s;
  }
  private prim(t: number): unknown {
    switch (t) {
      case 1:
        return this.u8() !== 0;
      case 2:
      case 10:
        return this.u8();
      case 3: {
        const lead = this.b[this.pos];
        const len = lead < 0x80 ? 1 : lead < 0xe0 ? 2 : lead < 0xf0 ? 3 : 4;
        const s = new TextDecoder().decode(this.b.subarray(this.pos, this.pos + len));
        this.pos += len;
        return s;
      }
      case 5:
      case 18:
        return this.lps();
      case 6: {
        const v = this.dv.getFloat64(this.pos, true);
        this.pos += 8;
        return v;
      }
      case 7: {
        const v = this.dv.getInt16(this.pos, true);
        this.pos += 2;
        return v;
      }
      case 8:
      case 15:
        return this.i32();
      case 9:
      case 12:
      case 13:
      case 16:
        return this.i64();
      case 11: {
        const v = this.dv.getFloat32(this.pos, true);
        this.pos += 4;
        return v;
      }
      case 14: {
        const v = this.dv.getUint16(this.pos, true);
        this.pos += 2;
        return v;
      }
      default:
        throw new Error(`Unknown value type ${t} in this old RAPTOR file.`);
    }
  }
  private classInfo() {
    const id = this.i32();
    const name = this.lps();
    const count = this.i32();
    const members = Array.from({ length: count }, () => this.lps());
    return { id, name, members };
  }
  private readMembers(id: number, def: ClassDef): BObj {
    const obj: BObj = { id, def, vals: [] };
    this.objects.set(id, obj);
    let pendingNulls = 0;
    for (let k = 0; k < def.members.length; k++) {
      if (pendingNulls > 0) {
        pendingNulls--;
        obj.vals.push(null);
        continue;
      }
      if (def.types[k] === 0) {
        obj.vals.push(this.prim(def.extra[k] as number));
        continue;
      }
      let v = this.record();
      while (v === LIBRARY) v = this.record();
      if (isNulls(v)) {
        pendingNulls = v.nulls - 1;
        v = null;
      }
      obj.vals.push(v);
    }
    return obj;
  }
  /** Reads one record. Returns a value, a Ref, null, or one of the markers below. */
  record(): unknown {
    const t = this.u8();
    switch (t) {
      case 0:
        this.pos += 16;
        return HEADER;
      case 12:
        this.i32();
        this.lps();
        return LIBRARY;
      case 11:
        return END;
      case 10:
        return null;
      case 13:
        return { nulls: this.u8() };
      case 14:
        return { nulls: this.i32() };
      case 9:
        return { ref: this.i32() } satisfies Ref;
      case 6: {
        const id = this.i32();
        const s = this.lps();
        this.objects.set(id, s);
        return s;
      }
      case 8:
        return this.prim(this.u8());
      case 2:
      case 3:
      case 4:
      case 5: {
        const { id, name, members } = this.classInfo();
        let types: number[] = members.map(() => 2);
        let extra: unknown[] = members.map(() => null);
        if (t === 4 || t === 5) {
          types = members.map(() => this.u8());
          extra = types.map((bt) => {
            if (bt === 0 || bt === 7) return this.u8();
            if (bt === 3) return this.lps();
            if (bt === 4) return [this.lps(), this.i32()];
            return null;
          });
        }
        if (t === 3 || t === 5) this.i32(); // library id
        const def: ClassDef = { name, members, types, extra };
        this.classes.set(id, def);
        return this.readMembers(id, def);
      }
      case 1: {
        const id = this.i32();
        const meta = this.i32();
        const def = this.classes.get(meta);
        if (!def) throw new Error("This old RAPTOR file is damaged.");
        this.classes.set(id, def);
        return this.readMembers(id, def);
      }
      case 15: {
        const id = this.i32();
        const n = this.i32();
        const pt = this.u8();
        const arr = Array.from({ length: n }, () => this.prim(pt));
        this.objects.set(id, arr);
        return arr;
      }
      case 16:
      case 17: {
        const id = this.i32();
        const n = this.i32();
        const arr: unknown[] = [];
        while (arr.length < n) {
          const v = this.record();
          if (isNulls(v)) for (let q = 0; q < v.nulls; q++) arr.push(null);
          else arr.push(v);
        }
        this.objects.set(id, arr);
        return arr;
      }
      case 7: {
        const id = this.i32();
        const kind = this.u8();
        const rank = this.i32();
        const lens = Array.from({ length: rank }, () => this.i32());
        if (kind >= 3) for (let q = 0; q < rank; q++) this.i32();
        const bt = this.u8();
        let ex: unknown = null;
        if (bt === 0 || bt === 7) ex = this.u8();
        else if (bt === 3) ex = this.lps();
        else if (bt === 4) ex = [this.lps(), this.i32()];
        const total = lens.reduce((a, b) => a * b, 1);
        const arr: unknown[] = [];
        while (arr.length < total) {
          if (bt === 0) arr.push(this.prim(ex as number));
          else {
            const v = this.record();
            if (isNulls(v)) for (let q = 0; q < v.nulls; q++) arr.push(null);
            else arr.push(v);
          }
        }
        this.objects.set(id, arr);
        return arr;
      }
      default:
        throw new Error(`This old RAPTOR file has an unknown record (${t}).`);
    }
  }
  /** Reads a whole stream and returns its root value with every reference resolved. */
  stream(): unknown {
    let root: unknown;
    let have = false;
    for (;;) {
      const v = this.record();
      if (v === END) break;
      if (v === HEADER || v === LIBRARY) continue;
      if (!have) {
        root = v;
        have = true;
      }
    }
    return this.resolve(root, new Map());
  }
  private resolve(v: unknown, done: Map<BObj, RNode>): unknown {
    if (isRef(v)) return this.resolve(this.objects.get(v.ref) ?? null, done);
    if (isBObj(v)) {
      const known = done.get(v);
      if (known) return known;
      let cls = v.def.name.replace(/^raptor\./, "");
      const node: RNode = { cls, f: {} };
      done.set(v, node);
      v.def.members.forEach((m, k) => (node.f[m] = this.resolve(v.vals[k], done)));
      // enums are classes with a single value__ field
      if (v.def.members.length === 1 && v.def.members[0] === "value__") {
        const n = node.f.value__ as number;
        cls = cls.replace(/^System\./, "");
        return /Kind_Of$/.test(cls) ? (n === 1 ? "Call" : "Assignment") : /Subchart_Kinds$/.test(cls) ? (["Subchart", "Procedure", "Function", "UML"][n] ?? "Subchart") : n;
      }
      if (cls === "System.Int32" || cls === "System.Boolean" || cls === "System.String") return node.f.m_value;
      return node;
    }
    if (Array.isArray(v)) return v.map((x) => this.resolve(x, done));
    return v;
  }
}
const HEADER = Symbol("header");
const LIBRARY = Symbol("library");
const END = Symbol("end");
const isNulls = (v: unknown): v is { nulls: number } => typeof v === "object" && v !== null && "nulls" in v;

function readBinary(b: Uint8Array): RChart[] {
  const values: unknown[] = [];
  let pos = 0;
  try {
    while (pos < b.length) {
      const r = new NrbfReader(b, pos);
      values.push(r.stream());
      pos = r.pos;
    }
  } catch (e) {
    if (values.length < 5) throw new Error(`This is not a RAPTOR file Pseudora can read (${(e as Error).message}).`);
  }
  // version, ?, number of charts, then (name, kind, [parameter count]) for each chart, then each chart's blocks
  const count = values[2];
  if (typeof values[0] !== "number" || typeof count !== "number") throw new Error("This is not a RAPTOR file.");
  let at = 3;
  const heads: { name: string; kind: RChartKind }[] = [];
  for (let c = 0; c < count; c++) {
    const name = String(values[at++]);
    const kind = String(values[at++]) as RChartKind;
    if (kind !== "Subchart") at++;
    heads.push({ name, kind });
  }
  const starts = values.slice(at).filter((v): v is RNode => isNode(v) && /^Oval/.test(v.cls));
  return heads.map((h, c) => ({ ...h, start: starts[c] ?? null }));
}

// ------------------------------------------------------------------ expressions

const RAPTOR_TO_PSEUDORA: Record<string, string> = {
  sqrt: "Sqrt",
  abs: "Abs",
  floor: "Int",
  ln: "Log",
  log: "Log10",
  sin: "Sin",
  cos: "Cos",
  tan: "Tan",
  arcsin: "Arcsin",
  arccos: "Arccos",
  arctan: "Arctan",
  length_of: "Len",
};
const PSEUDORA_TO_RAPTOR: Record<string, string> = {
  Sqrt: "sqrt",
  Abs: "abs",
  Int: "floor",
  Log: "ln",
  Log10: "log",
  Sin: "sin",
  Cos: "cos",
  Tan: "tan",
  Arcsin: "arcsin",
  Arccos: "arccos",
  Arctan: "arctan",
  Len: "length_of",
  Size: "length_of",
};

const PREC: Record<string, number> = { or: 1, and: 2, "==": 4, "!=": 4, "<": 4, "<=": 4, ">": 4, ">=": 4, "&": 5, "+": 6, "-": 6, "*": 7, "/": 7, "%": 7, "^": 9 };
const REL = new Set(["==", "!=", "<", "<=", ">", ">="]);

type Style = "pseudora" | "raptor";

/** Collects the functions RAPTOR does not have (and counts every report, to spot blocks that use them). */
class Unsupported extends Set<string> {
  count = 0;
  /** Functions written as the plain value (ToString(x) -> x). */
  readonly approx = new Set<string>();
  override add(v: string): this {
    this.count++;
    return super.add(v);
  }
}

/** Words RAPTOR does not accept as variable names (checked with RAPTOR's own parser). */
const RAPTOR_RESERVED = new Set(
  "number string e pi max min abs random log sin cos tan arcsin arccos arctan floor ceiling sqrt length_of true false and or not mod rem yes no exponent".split(" "),
);
/** Renames a variable when RAPTOR would reject its name. */
const raptorName = (n: string): string => (RAPTOR_RESERVED.has(n.toLowerCase()) ? `${n}_` : n);

/** Prints an expression. `shift` moves array positions (RAPTOR counts from 1, Pseudora from 0). */
function printExpr(e: Expr, style: Style, shift: number, unknown: Set<string>): string {
  const u = unknown as Unsupported;
  const p = (x: Expr) => printExpr(x, style, shift, unknown);
  switch (e.k) {
    case "num":
      return e.real && Number.isInteger(e.v) ? `${e.v}.0` : String(e.v);
    case "str":
      return `"${e.v}"`;
    case "bool":
      return e.v ? "true" : "false";
    case "var":
      return style === "raptor" ? raptorName(e.name) : e.name;
    case "index": {
      const inner = e.index.k === "num" ? String(e.index.v + shift) : shift === 0 ? p(e.index) : `${wrap(e.index, 6, p)}${shift > 0 ? "+" : "-"}${Math.abs(shift)}`;
      return `${style === "raptor" ? raptorName(e.name) : e.name}[${inner}]`;
    }
    case "call": {
      let name = e.name;
      if (style === "raptor" && name.toLowerCase() === "random" && e.args.length === 1) return `floor(random * ${wrap(e.args[0], 8, p, true)})`;
      if (style === "raptor" && /^(tostring|tofixed|tointeger|toreal)$/i.test(name) && e.args.length >= 1) {
        u.approx?.add(name);
        return p(e.args[0]);
      }
      if (style === "raptor") {
        const mapped = PSEUDORA_TO_RAPTOR[name] ?? PSEUDORA_TO_RAPTOR[name[0].toUpperCase() + name.slice(1)];
        if (mapped) name = mapped;
        else if (findBuiltin(name)) unknown.add(name);
      } else {
        const mapped = RAPTOR_TO_PSEUDORA[name.toLowerCase()];
        if (mapped) name = mapped;
        else if (!findBuiltin(name) && /^(random|ceiling|max|min|round|pi|e)$/i.test(name)) unknown.add(name);
      }
      return `${name}(${e.args.map(p).join(", ")})`;
    }
    case "un":
      return e.op === "not" ? `not ${wrap(e.e, 3, p)}` : `-${wrap(e.e, 8, p)}`;
    case "paren":
      return `(${p(e.e)})`;
    case "bin": {
      let op: string = e.op;
      if (style === "raptor") op = op === "&" ? "+" : op;
      else op = op === "&" && false ? "&" : op;
      const spaced = op === "and" || op === "or" ? ` ${op} ` : ` ${op} `;
      return `${wrap(e.l, PREC[e.op], p, false)}${spaced}${wrap(e.r, PREC[e.op], p, true)}`;
    }
  }
}
function wrap(e: Expr, prec: number, p: (x: Expr) => string, right = false): string {
  const own = e.k === "bin" ? PREC[e.op] : e.k === "un" ? (e.op === "not" ? 3 : 8) : 10;
  return own < prec || (right && own === prec) ? `(${p(e)})` : p(e);
}

/** RAPTOR writes some operators differently from Pseudora; text is normalized before parsing. */
function raptorToPseudoraText(text: string): string {
  return text.replace(/\/=/g, "!=").replace(/\*\*/g, "^").replace(/\brem\b/gi, "mod");
}

// ------------------------------------------------------------------ RAPTOR -> Pseudora

interface VarInfo {
  name: string;
  isArray: boolean;
  maxIndex: number;
  unsizedArray: boolean;
  ev: Set<DataType>;
  intUse: boolean;
}

export function importRaptor(data: Uint8Array | string): ImportResult {
  const text = typeof data === "string" ? data : data.length > 0 && (data[0] === 0x3c || (data[0] === 0xef && data[1] === 0xbb)) ? new TextDecoder().decode(data) : null;
  const charts = text !== null ? readXml(text) : readBinary(data as Uint8Array);
  if (charts.length === 0) throw new Error("This RAPTOR file has no flowcharts in it.");
  const notes: string[] = [];
  const note = (n: string) => {
    if (!notes.includes(n)) notes.push(n);
  };
  const procNames = new Set(charts.filter((c) => c.kind !== "UML").map((c) => c.name.toLowerCase()));
  const untranslated = new Set<string>();

  const funcs: Func[] = [];
  charts.forEach((chart, index) => {
    if (chart.kind === "UML") {
      note(`The UML diagram "${chart.name}" was skipped (Pseudora has no class diagrams).`);
      return;
    }
    const vars = new Map<string, VarInfo>();
    const info = (name: string): VarInfo => {
      name = name.trim();
      const key = name.toLowerCase();
      let v = vars.get(key);
      if (!v) vars.set(key, (v = { name, isArray: false, maxIndex: 0, unsizedArray: false, ev: new Set(), intUse: false }));
      return v;
    };
    /** Translates an expression and records the variables it uses. */
    const tr = (src: string, what: string): string => {
      const raw = src.trim();
      if (!raw) return raw;
      try {
        const e = parseExpr(raptorToPseudoraText(raw));
        const out = printExpr(e, "pseudora", -1, untranslated);
        const mark = (x: Expr): void => {
          if (x.k === "var") info(x.name);
          else if (x.k === "index") {
            const v = info(x.name);
            v.isArray = true;
            if (x.index.k === "num") v.maxIndex = Math.max(v.maxIndex, x.index.v);
            else v.unsizedArray = true;
            intUse(x.index);
            mark(x.index);
          } else if (x.k === "call") x.args.forEach(mark);
          else if (x.k === "un" || x.k === "paren") mark(x.e);
          else if (x.k === "bin") {
            if (x.op === "%") {
              intUse(x.l);
              intUse(x.r);
            }
            mark(x.l);
            mark(x.r);
          }
        };
        mark(e);
        return out;
      } catch {
        note(`Pseudora could not understand "${raw}" in ${what}; it was kept as written.`);
        return raw;
      }
    };
    const intUse = (x: Expr) => {
      if (x.k === "var") info(x.name).intUse = true;
    };

    const comments = (n: RNode): Stmt[] => {
      const c = child(n, "_comment");
      if (!c) return [];
      const lines = Array.from({ length: Number(c.f._num_lines ?? 0) }, (_, k) => String(c.f[`_line${k}`] ?? ""));
      return lines.length ? [{ id: uid(), kind: "comment", text: lines.join(" ").trim() }] : [];
    };
    const negate = (cond: string): string => {
      const t = cond.trim();
      const m = /^([^<>=!()"]+?)\s*(==|!=|<=|>=|<|>)\s*([^<>=!()"]+)$/.exec(t);
      if (m && !/\b(and|or|not)\b|&&|\|\|/i.test(t)) {
        const inv: Record<string, string> = { "==": "!=", "!=": "==", "<": ">=", ">": "<=", "<=": ">", ">=": "<" };
        return `${m[1].trim()} ${inv[m[2]]} ${m[3].trim()}`;
      }
      return `not (${t})`;
    };
    const clone = (list: Stmt[]): Stmt[] => JSON.parse(JSON.stringify(list), (k, v) => (k === "id" ? uid() : v));

    const chain = (first: RNode | null): Stmt[] => {
      const out: Stmt[] = [];
      for (let n = first; n; n = child(n, "_Successor")) {
        out.push(...comments(n));
        const id = uid();
        const text = str(n, "_text_str").trim();
        switch (n.cls) {
          case "Oval":
          case "Oval_Procedure":
          case "Oval_Return":
            break; // Start and End
          case "Parallelogram":
            if (bool(n, "_is_input")) {
              const prompt = str(n, "_prompt").trim();
              const stmt: Stmt = { id, kind: "input", variable: tr(text, "an Input block") };
              if (prompt) stmt.prompt = bool(n, "_input_expression") ? tr(prompt, "an Input prompt") : `"${prompt.replace(/"/g, "'")}"`;
              out.push(stmt);
            } else out.push({ id, kind: "output", expression: tr(text, "an Output block"), newline: bool(n, "_new_line") });
            break;
          case "Rectangle": {
            if (str(n, "_kind") === "Call") {
              const callee = /^\s*([A-Za-z_]\w*)/.exec(text)?.[1] ?? "";
              if (procNames.has(callee.toLowerCase())) {
                const expr = tr(/\(/.test(text) ? text : `${text}()`, "a Call block");
                out.push({ id, kind: "call", expression: expr });
              } else {
                out.push({ id, kind: "comment", text: `RAPTOR call: ${text}` });
                note(`The RAPTOR call "${text}" has no Pseudora equivalent and became a comment.`);
              }
            } else {
              const at = text.indexOf(":=") >= 0 ? text.indexOf(":=") : text.indexOf("=");
              const eq = text.indexOf(":=") >= 0 ? 2 : 1;
              if (at < 0) out.push({ id, kind: "comment", text });
              else {
                const lhs = tr(text.slice(0, at), "an Assignment");
                const rhs = tr(text.slice(at + eq), "an Assignment");
                try {
                  const rhsAst = parseExpr(rhs);
                  const note0 = (x: Expr): void => {
                    if (x.k === "str") info(lhs.replace(/\[.*$/, "")).ev.add("String");
                    else if (x.k === "bool") info(lhs.replace(/\[.*$/, "")).ev.add("Boolean");
                  };
                  note0(rhsAst);
                } catch {
                  /* kept as text */
                }
                out.push({ id, kind: "assign", variable: lhs, expression: rhs });
              }
            }
            break;
          }
          case "IF_Control":
            out.push({ id, kind: "if", condition: tr(text, "an If block"), then: chain(child(n, "_left_Child")), else: chain(child(n, "_right_Child")) });
            break;
          case "Loop": {
            // RAPTOR: run "before", stop when the condition is true, otherwise run "after" and repeat.
            const cond = negate(tr(text, "a Loop"));
            const before = chain(child(n, "_before_Child"));
            const after = chain(child(n, "_after_Child"));
            if (before.length === 0) out.push({ id, kind: "while", condition: cond, body: after });
            else if (after.length === 0) out.push({ id, kind: "do", condition: cond, body: before });
            else {
              out.push(...clone(before));
              out.push({ id, kind: "while", condition: cond, body: [...after, ...clone(before)] });
            }
            break;
          }
          default:
            out.push({ id, kind: "comment", text: `RAPTOR block "${n.cls}" is not supported` });
            note(`The RAPTOR block "${n.cls}" is not supported and became a comment.`);
        }
      }
      return out;
    };

    const body = chain(chart.start);
    const params: Param[] = [];
    const start = chart.start;
    if (start && start.cls !== "Oval") {
      const n = Number(start.f._numparams ?? 0);
      for (let k = 0; k < n; k++) {
        const name = String(start.f[`_paramname${k}`] ?? "");
        if (bool(start, `_paramoutput${k}`) && !untranslated.has(`out:${chart.name}`)) {
          untranslated.add(`out:${chart.name}`);
          note(`"${chart.name}" has output parameters. Pseudora passes values only, so the result is not sent back to the caller.`);
        }
        params.push({ name, type: "Real", isArray: false });
        info(name);
      }
    }
    // gather what the assignments say about each variable's type
    walk(body, (s) => {
      if (s.kind === "input") info(s.variable.replace(/\[.*$/, ""));
      if (s.kind === "assign") {
        const lhs = s.variable.replace(/\[.*$/, "");
        const v = info(lhs);
        try {
          for (const t of exprTypes(parseExpr(s.expression), vars)) v.ev.add(t);
        } catch {
          /* ignore */
        }
      }
      if (s.kind === "output" || s.kind === "if" || s.kind === "while" || s.kind === "do") {
        const src = s.kind === "output" ? s.expression : s.condition;
        try {
          const e = parseExpr(src);
          if (s.kind !== "output") stringCompare(e, vars);
        } catch {
          /* ignore */
        }
      }
    });
    const typeOfVar = (v: VarInfo): DataType => (v.ev.has("String") ? "String" : v.ev.has("Boolean") ? "Boolean" : v.ev.has("Real") ? "Real" : v.ev.has("Integer") || v.intUse ? "Integer" : "Real");
    for (const p of params) p.type = typeOfVar(info(p.name));
    const paramKeys = new Set(params.map((p) => p.name.toLowerCase()));
    const declares: Stmt[] = [];
    for (const v of vars.values()) {
      if (!v.name || paramKeys.has(v.name.toLowerCase())) continue;
      if (/^(random|true|false)$/i.test(v.name) || findBuiltin(v.name)) continue;
      const type = typeOfVar(v);
      declares.push({ id: uid(), kind: "declare", names: v.name, type, isArray: v.isArray, size: v.isArray ? String(v.unsizedArray || v.maxIndex < 1 ? 100 : v.maxIndex) : "" });
      if (v.isArray) note(`RAPTOR arrays start at 1 and Pseudora's at 0, so every position of "${v.name}" was shifted by one.`);
    }
    funcs.push({ name: index === 0 ? "Main" : chart.name, params, returnType: "None", returnIsArray: false, returnVar: "", body: [...declares, ...body] });
  });

  if (funcs.length === 0) throw new Error("This RAPTOR file has no flowcharts in it.");
  // a parameter has the type of what the callers pass to it
  const declared = (f: Func, name: string): DataType | undefined => {
    const key = name.toLowerCase();
    const par = f.params.find((q) => q.name.toLowerCase() === key);
    if (par) return par.type;
    let found: DataType | undefined;
    walk(f.body, (st) => {
      if (st.kind === "declare" && st.names.toLowerCase() === key) found = st.type;
    });
    return found;
  };
  const argType = (e: Expr, f: Func): DataType | undefined => {
    switch (e.k) {
      case "str":
        return "String";
      case "bool":
        return "Boolean";
      case "num":
        return e.real || !Number.isInteger(e.v) ? "Real" : "Integer";
      case "var":
        return declared(f, e.name);
      case "paren":
        return argType(e.e, f);
      default:
        return undefined;
    }
  };
  for (const f of funcs) {
    walk(f.body, (st) => {
      if (st.kind !== "call") return;
      try {
        const call = parseExpr(st.expression);
        if (call.k !== "call") return;
        const callee = funcs.find((c) => c.name.toLowerCase() === call.name.toLowerCase());
        call.args.forEach((arg, i) => {
          const t = callee && argType(arg, f);
          if (callee && t && callee.params[i]) callee.params[i].type = t;
        });
      } catch {
        /* ignore */
      }
    });
  }
  const p = newProgram();
  p.functions = funcs;
  p.title = "RAPTOR flowchart";
  if (untranslated.size) {
    const names = [...untranslated].filter((n) => !n.startsWith("out:"));
    if (names.length) note(`Pseudora has no "${names.join(", ")}" function, so those calls will not run.`);
  }
  note('RAPTOR variables have no types. Pseudora chose a type for each Declare block from how the variable is used (Real when it could not tell); change them if needed.');
  return { program: p, notes };
}

/** Types an expression gives its target. */
function exprTypes(e: Expr, vars: Map<string, VarInfo>): DataType[] {
  switch (e.k) {
    case "num":
      return [e.real || !Number.isInteger(e.v) ? "Real" : "Integer"];
    case "str":
      return ["String"];
    case "bool":
      return ["Boolean"];
    case "var": {
      const v = vars.get(e.name.toLowerCase());
      return v ? [...v.ev] : [];
    }
    case "index": {
      const v = vars.get(e.name.toLowerCase());
      return v ? [...v.ev] : [];
    }
    case "call": {
      const b = findBuiltin(e.name);
      return b && b.ret !== "same" ? [b.ret] : [];
    }
    case "un":
    case "paren":
      return e.k === "un" && e.op === "not" ? ["Boolean"] : exprTypes(e.e, vars);
    case "bin": {
      if (REL.has(e.op) || e.op === "and" || e.op === "or") return ["Boolean"];
      const l = exprTypes(e.l, vars);
      const r = exprTypes(e.r, vars);
      if (e.op === "&" || l.includes("String") || r.includes("String")) return ["String"];
      if (e.op === "/" || e.op === "^" || l.includes("Real") || r.includes("Real")) return ["Real"];
      return [...l, ...r];
    }
  }
}

/** A variable compared with a text is a String. */
function stringCompare(e: Expr, vars: Map<string, VarInfo>): void {
  if (e.k === "bin") {
    if (REL.has(e.op)) {
      const textual = e.l.k === "str" || e.r.k === "str";
      const side = e.l.k === "str" ? e.r : e.l;
      if (textual && side.k === "var") vars.get(side.name.toLowerCase())?.ev.add("String");
    }
    stringCompare(e.l, vars);
    stringCompare(e.r, vars);
  } else if (e.k === "un" || e.k === "paren") stringCompare(e.e, vars);
}

// ------------------------------------------------------------------ Pseudora -> RAPTOR

const NS_A = "http://schemas.datacontract.org/2004/07/raptor";
const NS_XS = "http://www.w3.org/2001/XMLSchema";
const NS_SER = "http://schemas.microsoft.com/2003/10/Serialization/";
const NS_VM = "http://schemas.datacontract.org/2004/07/RAPTOR_Avalonia_MVVM.ViewModels";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const guid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "00000000-0000-4000-8000-" + Math.random().toString(16).slice(2, 14).padEnd(12, "0"));

const fInt = (name: string, v: number) => `<${name} i:type="b:int" xmlns="">${v}</${name}>`;
const fBool = (name: string, v: boolean) => `<${name} i:type="b:boolean" xmlns="">${v}</${name}>`;
const fStr = (name: string, v: string) => (v === "" ? `<${name} i:type="b:string" xmlns=""/>` : `<${name} i:type="b:string" xmlns="">${esc(v)}</${name}>`);
const fGuid = (name: string) => `<${name} i:type="c:guid" xmlns="">${guid()}</${name}>`;
const fNil = (name: string) => `<${name} i:nil="true" xmlns=""/>`;

/** A RAPTOR block ready to write. */
interface RBlock {
  cls: "Oval" | "Oval_Procedure" | "Rectangle" | "Parallelogram" | "IF_Control" | "Loop";
  text: string;
  next: RBlock | null;
  comment?: string;
  // Rectangle
  call?: boolean;
  // Parallelogram
  input?: boolean;
  prompt?: string;
  newline?: boolean;
  // If / Loop
  yes?: RBlock | null;
  no?: RBlock | null;
  before?: RBlock | null;
  after?: RBlock | null;
  // Procedure start
  params?: { name: string; input: boolean; output: boolean }[];
}

function blockXml(b: RBlock, tag: string, role: "none" | "child" | "before" | "after", y: number, typed: boolean): string {
  const cls = b.cls;
  // Only a chart's first block may leave out its type (the file format already says it is an Oval).
  const open = typed || cls !== "Oval" ? ` i:type="a:${cls}"` : "";
  const isEnd = cls === "Oval" && b.text === "End";
  const sub = (kind: "yes" | "no" | "before" | "after", name: string, r: "child" | "before" | "after") => {
    const c = b[kind];
    return c ? chainXml(c, name, r, y + 45) : fNil(name);
  };
  // RAPTOR reads the fields in the order it wrote them: the block's own fields first, then the shared ones.
  const head: string[] = [];
  if (cls === "Parallelogram") head.push(fStr("_prompt", b.input ? (b.prompt ?? "") : ""), fBool("_is_input", !!b.input), fBool("_new_line", b.newline !== false), fBool("_input_expression", !!b.input));
  if (cls === "IF_Control") {
    head.push(sub("yes", "_left_Child", "child"), sub("no", "_right_Child", "child"), fInt("_bottom", 0), fInt("_min_bottom", 0));
    head.push(fInt("_x_left", 0), fInt("_y_left", 0), fInt("_x_right", 0), fInt("_y_right", 0), fInt("_left_connector_y", 0), fInt("_right_connector_y", 0), fInt("_line_height", 0), fBool("_is_compressed", false));
  }
  if (cls === "Loop") {
    head.push(sub("before", "_before_Child", "before"), sub("after", "_after_Child", "after"), fInt("_bottom", 0), fInt("_min_before_bottom", 0), fInt("_before_bottom", 0), fInt("_after_bottom", 0));
    head.push(fInt("_x_left", 0), fInt("_y_left", 0), fInt("_x_right", 0), fInt("_y_right", 0), fInt("_left_connector_y", 0), fInt("_right_connector_y", 0), fInt("_line_height", 0), fStr("_LP", "Loop"), fBool("_is_compressed", false));
  }
  const base = [
    fInt("_serialization_version", 17),
    `<_FP i:type="a:Component.FootPrint" xmlns=""><a:height>${60 + 45}</a:height><a:left>54</a:left><a:right>54</a:right></_FP>`,
    fStr("_text_str", b.text),
    fStr("_name", cls === "Oval_Procedure" ? "Oval" : cls),
    fInt("_proximity", 10),
    fInt("_head_height", 60),
    fInt("_head_width", 90),
    fInt("_head_heightOrig", 60),
    fInt("_head_widthOrig", 90),
    fInt("_connector_length", isEnd ? 0 : 9),
    fInt("_x_location", 144),
    fInt("_y_location", y),
    b.next ? chainXml(b.next, "_Successor", "none", y + 45) : fNil("_Successor"),
    fBool("_is_child", role === "child"),
    fBool("_is_beforeChild", role === "before"),
    fBool("_is_afterChild", role === "after"),
    fBool("_full_text", true),
    fInt("_height_of_text", 13),
    fInt("_char_length", 0),
  ];
  if (b.comment) {
    const lines = b.comment.split(/\r?\n/);
    base.push(`<_comment i:type="a:CommentBox" xmlns="">${fInt("_num_lines", lines.length)}${fInt("_x_location", 72)}${fInt("_y_location", 0)}${fInt("_version", 1)}${lines.map((l, k) => fStr(`_line${k}`, l)).join("")}</_comment>`);
  } else base.push(fNil("_comment"));
  base.push(fGuid("_created_guid"), fGuid("_changed_guid"));
  const tail: string[] = [];
  if (cls === "Rectangle") tail.push(`<_kind i:type="a:Rectangle.Kind_Of" xmlns="">${b.call ? "Call" : "Assignment"}</_kind>`);
  if (cls === "Oval_Procedure") {
    const ps = b.params ?? [];
    tail.push(fInt("_numparams", ps.length));
    ps.forEach((p, k) => tail.push(fStr(`_paramname${k}`, p.name), fBool(`_paraminput${k}`, p.input), fBool(`_paramoutput${k}`, p.output)));
  }
  return `<${tag}${open} xmlns="">${[...head, ...base, ...tail].join("")}</${tag}>`;
}
function chainXml(first: RBlock, tag: string, role: "none" | "child" | "before" | "after", y: number): string {
  return blockXml(first, tag, role, y, true);
}

// --- statements -> blocks

interface ExportCtx {
  notes: Set<string>;
  unknown: Unsupported;
  returning: Map<string, Func>; // lower-case name -> function that returns a value
  temps: number;
}

const printR = (src: string, ctx: ExportCtx, what: string): string => {
  const raw = src.trim();
  if (!raw) return raw;
  try {
    return printExpr(parseExpr(raw), "raptor", 1, ctx.unknown);
  } catch {
    ctx.notes.add(`Pseudora could not translate "${raw}" in ${what}; it was written as it is.`);
    return raw;
  }
};

/** RAPTOR conditions must compare something: a lone value becomes `value == true`. */
function conditionR(src: string, ctx: ExportCtx, what: string): string {
  let e: Expr;
  try {
    e = parseExpr(src.trim());
  } catch {
    return printR(src, ctx, what);
  }
  const fix = (x: Expr): Expr => {
    if (x.k === "paren") return { k: "paren", e: fix(x.e) };
    if (x.k === "un" && x.op === "not") return { k: "un", op: "not", e: x.e.k === "bin" && REL.has(x.e.op) ? { k: "paren", e: x.e } : fix(x.e) };
    if (x.k === "bin" && (x.op === "and" || x.op === "or")) return { ...x, l: fix(x.l), r: fix(x.r) };
    if (x.k === "bin" && REL.has(x.op)) return x;
    if (x.k === "bool") return x;
    return { k: "bin", op: "==", l: x, r: { k: "bool", v: true } };
  };
  return printExpr(fix(e), "raptor", 1, ctx.unknown);
}

const isBoolean = (e: Expr): boolean => (e.k === "bin" && (REL.has(e.op) || e.op === "and" || e.op === "or")) || (e.k === "un" && e.op === "not") || (e.k === "paren" && isBoolean(e.e));

function link(blocks: RBlock[]): RBlock | null {
  for (let k = 0; k + 1 < blocks.length; k++) blocks[k].next = blocks[k + 1];
  return blocks[0] ?? null;
}

/**
 * RAPTOR cannot use a function inside an expression. Each such call becomes a Call block that
 * stores the result in a new variable (tmp1, tmp2...) and the expression uses that variable.
 */
function hoistCalls(src: string, ctx: ExportCtx, pre: RBlock[]): string {
  if (!src.trim() || ctx.returning.size === 0) return src;
  let e: Expr;
  try {
    e = parseExpr(src);
  } catch {
    return src;
  }
  let changed = false;
  const go = (x: Expr): Expr => {
    switch (x.k) {
      case "call": {
        const args = x.args.map(go);
        if (ctx.returning.has(x.name.toLowerCase())) {
          changed = true;
          ctx.temps += 1;
          const tmp = `tmp${ctx.temps}`;
          pre.push({ cls: "Rectangle", call: true, text: `${x.name}(${[...args.map((a) => printExpr(a, "raptor", 1, ctx.unknown)), tmp].join(", ")})`, next: null });
          return { k: "var", name: tmp };
        }
        return { ...x, args };
      }
      case "index":
        return { ...x, index: go(x.index) };
      case "un":
      case "paren":
        return { ...x, e: go(x.e) };
      case "bin":
        return { ...x, l: go(x.l), r: go(x.r) };
      default:
        return x;
    }
  };
  const out = go(e);
  return changed ? printExpr(out, "pseudora", 0, ctx.unknown) : src;
}

function toBlocks(list: Stmt[], ctx: ExportCtx): RBlock[] {
  const out: RBlock[] = [];
  let pending: string[] = [];
  const add = (b: RBlock) => {
    if (pending.length) {
      b.comment = [b.comment, ...pending].filter(Boolean).join("\n");
      pending = [];
    }
    out.push(b);
  };
  const assign = (text: string): RBlock => ({ cls: "Rectangle", text, next: null });
  for (const original of list) {
    let s: Stmt = original;
    const pre: RBlock[] = [];
    const direct = s.kind === "assign" && (() => {
      try {
        const a = parseExpr(s.expression);
        return a.k === "call" && ctx.returning.has(a.name.toLowerCase());
      } catch {
        return false;
      }
    })();
    if (s.kind === "assign" && !direct) s = { ...s, expression: hoistCalls(s.expression, ctx, pre) };
    else if (s.kind === "assign") s = { ...s, expression: s.expression }; // y = F(x) is written as Call F(x, y)
    else if (s.kind === "output") s = { ...s, expression: hoistCalls(s.expression, ctx, pre) };
    else if (s.kind === "if") s = { ...s, condition: hoistCalls(s.condition, ctx, pre) };
    else if (s.kind === "while" || s.kind === "do") s = { ...s, condition: hoistCalls(s.condition, ctx, pre) };
    else if (s.kind === "for") s = { ...s, start: hoistCalls(s.start, ctx, pre), end: hoistCalls(s.end, ctx, pre), step: hoistCalls(s.step, ctx, pre) };
    else if (s.kind === "call") {
      const c = { ...s };
      const m = /^\s*([A-Za-z_]\w*)\s*\((.*)\)\s*$/s.exec(c.expression);
      if (m) c.expression = `${m[1]}(${hoistCalls(m[2], ctx, pre).trim()})`;
      s = c;
    }
    const g0 = ctx.unknown.count;
    /** Adds a block, unless it uses something RAPTOR does not have: then it becomes a comment. */
    const leaf = (b: RBlock, what: string) => {
      if (ctx.unknown.count > g0) {
        pending.push(`Not available in RAPTOR: ${what}`);
        ctx.notes.add("Blocks that use functions RAPTOR does not have were saved as comments.");
      } else add(b);
    };
    /** A condition RAPTOR cannot read is replaced by "true" and kept as a comment. */
    const cond = (text: string, what: string, loop: boolean): string => {
      if (ctx.unknown.count <= g0) return text;
      pending.push(`Not available in RAPTOR: ${what}`);
      ctx.notes.add("Conditions that use functions RAPTOR does not have were replaced by true and kept as comments.");
      return loop ? "true" : "true";
    };
    // while/do conditions are checked again each time round, so the same calls are repeated at the end of the body
    const again: RBlock[] = pre.map((b) => ({ ...b, next: null }));
    for (const b of pre) add(b);
    switch (s.kind) {
      case "comment":
        if (!s.fprgXml) pending.push(s.text);
        break;
      case "declare": {
        const names = s.names.split(",").map((n) => n.trim()).filter(Boolean);
        for (const raw of names) {
          const n = raptorName(raw);
          const zero = s.type === "String" ? '""' : s.type === "Boolean" ? "false" : "0";
          add(assign(s.isArray ? `${n}[${printR(s.size || "1", ctx, "a Declare size")}]:=${zero}` : `${n}:=${zero}`));
        }
        break;
      }
      case "assign": {
        const lhs = printR(s.variable, ctx, "an Assign block");
        let ast: Expr | null = null;
        try {
          ast = parseExpr(s.expression);
        } catch {
          /* printR reports it */
        }
        const direct = ast && ast.k === "call" && ctx.returning.has(ast.name.toLowerCase());
        if (ast && direct && ast.k === "call") {
          leaf({ cls: "Rectangle", call: true, text: `${ast.name}(${[...ast.args.map((a) => printExpr(a, "raptor", 1, ctx.unknown)), lhs].join(", ")})`, next: null }, `${s.variable} = ${s.expression}`);
        } else if (ast && isBoolean(ast)) {
          ctx.notes.add("RAPTOR cannot store a comparison in a variable, so those assignments became If blocks that set true or false.");
          leaf({ cls: "IF_Control", text: conditionR(s.expression, ctx, "an Assign block"), yes: link([assign(`${lhs}:=true`)]), no: link([assign(`${lhs}:=false`)]), next: null }, `${s.variable} = ${s.expression}`);
        } else leaf(assign(`${lhs}:=${printR(s.expression, ctx, "an Assign block")}`), `${s.variable} = ${s.expression}`);
        break;
      }
      case "input":
        leaf({ cls: "Parallelogram", input: true, text: printR(s.variable, ctx, "an Input block"), prompt: s.prompt?.trim() ? printR(s.prompt, ctx, "an Input prompt") : `"Enter ${s.variable.replace(/"/g, "")}"`, next: null }, `Input ${s.variable}`);
        break;
      case "output":
        leaf({ cls: "Parallelogram", input: false, newline: s.newline, text: printR(s.expression, ctx, "an Output block"), next: null }, `Output ${s.expression}`);
        break;
      case "if":
      {
        const text = cond(conditionR(s.condition, ctx, "an If block"), `If ${s.condition}`, false);
        add({ cls: "IF_Control", text, yes: link(toBlocks(s.then, ctx)), no: link(toBlocks(s.else, ctx)), next: null });
      }
        break;
      case "while":
      {
        const text = cond(negateR(s.condition, ctx, "a While block"), `While ${s.condition}`, true);
        add({ cls: "Loop", text, before: null, after: link([...toBlocks(s.body, ctx), ...again]), next: null });
      }
        break;
      case "do":
      {
        const text = cond(negateR(s.condition, ctx, "a Do block"), `Do ... while ${s.condition}`, true);
        add({ cls: "Loop", text, before: link([...toBlocks(s.body, ctx), ...again]), after: null, next: null });
      }
        break;
      case "for": {
        const v = printR(s.variable, ctx, "a For block");
        const step = printR(s.step || "1", ctx, "a For block");
        const first = printR(s.start, ctx, "a For block");
        const last = printR(s.end, ctx, "a For block");
        const loopText = cond(`${v} ${s.descending ? "<" : ">"} ${last}`, `For ${s.variable} = ${s.start} to ${s.end}`, true);
        add(assign(`${v}:=${ctx.unknown.count > g0 ? "0" : first}`));
        const body = toBlocks(s.body, ctx);
        body.push(assign(`${v}:=${v}${s.descending ? "-" : "+"}${/^[\w.]+$/.test(step) ? step : `(${step})`}`));
        add({ cls: "Loop", text: loopText, before: null, after: link(body), next: null });
        break;
      }
      case "call": {
        const name = /^\s*([A-Za-z_]\w*)/.exec(s.expression)?.[1] ?? "";
        if (ctx.returning.has(name.toLowerCase())) ctx.notes.add(`"${name}" returns a value; RAPTOR needs a variable to receive it, so call it with "variable = ${name}(...)".`);
        const text = printR(/\(/.test(s.expression) ? s.expression : `${s.expression}()`, ctx, "a Call block");
        leaf({ cls: "Rectangle", call: true, text, next: null }, s.expression);
        break;
      }
      default:
        pending.push(`Pseudora ${s.kind} block (not available in RAPTOR)`);
        ctx.notes.add(`Pseudora's ${s.kind} blocks do not exist in RAPTOR and were saved as comments.`);
    }
  }
  if (pending.length) {
    const last = out[out.length - 1];
    if (last) last.comment = [last.comment, ...pending].filter(Boolean).join("\n");
    else out.push({ cls: "Rectangle", text: "", next: null, comment: pending.join("\n") });
  }
  return out;
}

/** RAPTOR loops end when the condition is true, so "repeat while c" is written as "stop when not c". */
function negateR(cond: string, ctx: ExportCtx, what: string): string {
  let e: Expr;
  try {
    e = parseExpr(cond.trim());
  } catch {
    return `not (${printR(cond, ctx, what)})`;
  }
  const inv: Record<string, string> = { "==": "!=", "!=": "==", "<": ">=", ">": "<=", "<=": ">", ">=": "<" };
  if (e.k === "bin" && REL.has(e.op)) return printExpr({ ...e, op: inv[e.op] as never }, "raptor", 1, ctx.unknown);
  return `not (${conditionR(cond, ctx, what)})`;
}

export function exportRaptor(program: Program): { xml: string; notes: string[] } {
  const ctx: ExportCtx = { notes: new Set(), unknown: new Unsupported(), returning: new Map(), temps: 0 };
  for (const f of program.functions) if (f.returnType !== "None" && f.name !== "Main") ctx.returning.set(f.name.toLowerCase(), f);

  const charts = program.functions.map((f, index) => {
    const isMain = index === 0;
    const params = f.params.map((p) => ({ name: raptorName(p.name), input: true, output: false }));
    if (!isMain && f.returnType !== "None" && f.returnVar) params.push({ name: raptorName(f.returnVar), input: false, output: true });
    const start: RBlock = isMain ? { cls: "Oval", text: "Start", next: null } : { cls: "Oval_Procedure", text: `Start (${params.map((p) => `${p.input && p.output ? "in out" : p.output ? "out" : "in"} ${p.name}`).join(", ")})`, params, next: null };
    const end: RBlock = { cls: "Oval", text: "End", next: null };
    start.next = link([...toBlocks(f.body, ctx), end]);
    const procedure = !isMain;
    return (
      `<a:Subchart${procedure ? ' i:type="a:Procedure_Chart"' : ""}>` +
      blockXml(start, "a:Start", "none", 18, procedure) +
      `<a:Text>${esc(isMain ? "Main" : f.name)}</a:Text><a:kind>${procedure ? "Procedure" : "Subchart"}</a:kind></a:Subchart>`
    );
  });
  for (const f of ctx.returning.values()) if (!f.returnVar) ctx.notes.add(`"${f.name}" returns a value but has no return variable, so RAPTOR cannot send it back.`);
  if (ctx.unknown.approx.size) ctx.notes.add(`RAPTOR does not need ${[...ctx.unknown.approx].join(", ")}, so the plain value was written instead.`);
  if (ctx.unknown.size) ctx.notes.add(`RAPTOR has no "${[...ctx.unknown].join(", ")}" function; the blocks that use it were saved as comments.`);
  if (ctx.returning.size > 0) ctx.notes.add("Functions that return a value were saved as RAPTOR procedures; the returned value is an extra output parameter.");
  let arrays = false;
  for (const f of program.functions) walk(f.body, (st) => void (arrays ||= st.kind === "declare" && st.isArray));
  if (arrays) ctx.notes.add("RAPTOR starts arrays at 1, so array positions were shifted by one.");

  const now = new Date().toISOString();
  const log =
    `<log xmlns:a="${NS_A}">${fInt("_serialization_version", 17)}${fInt("_count", 1)}${fStr("_user0", "Pseudora")}${fStr("_machine0", "Pseudora")}` +
    `<_date0 i:type="b:dateTime" xmlns="">${now}</_date0><_kind0 i:type="a:logging_info.event_kind" xmlns="">Saved</_kind0></log>`;
  const xml =
    `<MainWindowViewModel.Raptor_File xmlns="${NS_VM}" xmlns:i="http://www.w3.org/2001/XMLSchema-instance" xmlns:b="${NS_XS}" xmlns:c="${NS_SER}">` +
    `<FileGuid>${guid()}</FileGuid>${log}<subcharts xmlns:a="${NS_A}">${charts.join("")}</subcharts></MainWindowViewModel.Raptor_File>`;
  return { xml, notes: [...ctx.notes] };
}

/** True when the file is RAPTOR's: by extension, or by looking at how it starts. */
export function looksLikeRaptor(bytes: Uint8Array, fileName = ""): boolean {
  if (/\.(rap|oldrap)$/i.test(fileName)) return true;
  const head = new TextDecoder().decode(bytes.subarray(0, 300));
  return /<MainWindowViewModel\.Raptor_File/.test(head);
}
