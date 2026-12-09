// Import and export of Flowgorithm programs (.fprg, an XML format).
//
// Mapping (Flowgorithm element -> Pseudora block):
//   declare, assign, input, output, if/then/else, while, for, do, call, comment, breakpoint,
//   home, clear, turn (rotate=left|right), forward (pen=up|down).
// Flowgorithm blocks Pseudora does not know are kept as XML inside a note and written back
// unchanged. Pseudora-only blocks (Pen colour/width, file blocks) become Flowgorithm comments.
import { DATA_TYPES, type DataType, type Func, newProgram, type Param, type Program, type Stmt, uid, splitNames, walk } from "./model";

// ------------------------------------------------------------------ minimal XML

export interface XNode {
  name: string;
  attrs: Record<string, string>;
  children: XNode[];
}

const ENTITIES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] === "#") return String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e] ?? m;
  });
}

export function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/\r?\n/g, "&#10;");
}

/** Parses the small XML subset Flowgorithm writes: elements, attributes, comments, the declaration. */
export function parseXml(text: string): XNode {
  let i = 0;
  const fail = (msg: string): never => {
    throw new Error(`This is not a valid Flowgorithm file (${msg} near character ${i}).`);
  };
  const skip = () => {
    for (;;) {
      while (i < text.length && /\s/.test(text[i])) i++;
      if (text.startsWith("<?", i)) {
        const end = text.indexOf("?>", i);
        if (end < 0) fail("unfinished declaration");
        i = end + 2;
      } else if (text.startsWith("<!--", i)) {
        const end = text.indexOf("-->", i);
        if (end < 0) fail("unfinished comment");
        i = end + 3;
      } else if (i < text.length && text[i] !== "<") {
        // ignore stray text between elements
        while (i < text.length && text[i] !== "<") i++;
      } else return;
    }
  };
  const element = (): XNode => {
    if (text[i] !== "<") fail("expected <");
    i++;
    const name = /^[\w:.-]+/.exec(text.slice(i))?.[0] ?? fail("expected an element name");
    i += name.length;
    const attrs: Record<string, string> = {};
    for (;;) {
      while (/\s/.test(text[i] ?? "")) i++;
      if (text.startsWith("/>", i)) {
        i += 2;
        return { name, attrs, children: [] };
      }
      if (text[i] === ">") {
        i++;
        break;
      }
      const an = /^[\w:.-]+/.exec(text.slice(i))?.[0] ?? fail("expected an attribute");
      i += an.length;
      while (/\s/.test(text[i] ?? "")) i++;
      if (text[i] !== "=") fail("expected =");
      i++;
      while (/\s/.test(text[i] ?? "")) i++;
      const q = text[i];
      if (q !== '"' && q !== "'") fail("expected a quoted value");
      const end = text.indexOf(q, i + 1);
      if (end < 0) fail("unfinished attribute value");
      attrs[an] = decode(text.slice(i + 1, end));
      i = end + 1;
    }
    const children: XNode[] = [];
    for (;;) {
      skip();
      if (text.startsWith("</", i)) {
        const end = text.indexOf(">", i);
        if (text.slice(i + 2, end).trim() !== name) fail(`</${name}> expected`);
        i = end + 1;
        return { name, attrs, children };
      }
      if (i >= text.length) fail(`</${name}> missing`);
      children.push(element());
    }
  };
  skip();
  const root = element();
  return root;
}

export function serializeXml(node: XNode, indent = 0): string[] {
  const pad = "    ".repeat(indent);
  const attrs = Object.entries(node.attrs)
    .map(([k, v]) => ` ${k}="${escapeXml(v)}"`)
    .join("");
  if (!node.children.length) return [`${pad}<${node.name}${attrs}/>`];
  return [`${pad}<${node.name}${attrs}>`, ...node.children.flatMap((c) => serializeXml(c, indent + 1)), `${pad}</${node.name}>`];
}

// ------------------------------------------------------------------ import

export interface ImportResult {
  program: Program;
  /** Things the user should know (blocks kept as they were, etc.). */
  notes: string[];
}

const asType = (t: string | undefined): DataType => (DATA_TYPES.find((d) => d.toLowerCase() === (t ?? "").toLowerCase()) ?? "Integer") as DataType;
const isTrue = (v: string | undefined) => (v ?? "").toLowerCase() === "true";

export function importFprg(text: string): ImportResult {
  const root = parseXml(text);
  if (root.name !== "flowgorithm") throw new Error("This file is not a Flowgorithm program (.fprg).");
  const notes: string[] = [];
  const unknown = new Set<string>();
  const p = newProgram();
  const attributes = (root.children.find((c) => c.name === "attributes")?.children ?? [])
    .filter((a) => a.name === "attribute" && a.attrs.name)
    .map((a) => ({ name: a.attrs.name, value: a.attrs.value ?? "" }));
  const attr = (n: string) => attributes.find((a) => a.name === n)?.value;
  p.title = attr("name") || "Untitled";
  p.author = attr("authors") ?? "";
  p.about = attr("about") ?? "";
  p.fprg = { fileversion: root.attrs.fileversion ?? "4.2", attributes };

  const stmts = (nodes: XNode[]): Stmt[] => nodes.map(stmt);
  const childrenOf = (n: XNode, name: string) => n.children.find((c) => c.name === name)?.children ?? [];
  const stmt = (n: XNode): Stmt => {
    const a = n.attrs;
    const id = uid();
    switch (n.name) {
      case "declare":
        return { id, kind: "declare", names: a.name ?? "", type: asType(a.type), isArray: isTrue(a.array), size: a.size ?? "" };
      case "assign":
        return { id, kind: "assign", variable: a.variable ?? "", expression: a.expression ?? "" };
      case "input":
        return { id, kind: "input", variable: a.variable ?? "" };
      case "output":
        return { id, kind: "output", expression: a.expression ?? "", newline: (a.newline ?? "True").toLowerCase() !== "false" };
      case "if":
        return { id, kind: "if", condition: a.expression ?? "", then: stmts(childrenOf(n, "then")), else: stmts(childrenOf(n, "else")) };
      case "while":
        return { id, kind: "while", condition: a.expression ?? "", body: stmts(n.children) };
      case "do":
        return { id, kind: "do", condition: a.expression ?? "", body: stmts(n.children) };
      case "for":
        return {
          id,
          kind: "for",
          variable: a.variable ?? "",
          start: a.start ?? "1",
          end: a.end ?? "1",
          step: a.step || "1",
          descending: (a.direction ?? "inc").toLowerCase() === "dec",
          body: stmts(n.children),
        };
      case "call":
        return { id, kind: "call", expression: a.expression ?? "" };
      case "comment":
        return { id, kind: "comment", text: a.text ?? "" };
      case "breakpoint":
        return isTrue(a.always ?? "True") || !(a.expression ?? "").trim() ? { id, kind: "breakpoint" } : { id, kind: "breakpoint", when: a.expression };
      case "home":
        return { id, kind: "home" };
      case "clear":
        return { id, kind: "clear" };
      case "turn":
        return { id, kind: "turn", angle: a.expression ?? "0", direction: (a.rotate ?? "right").toLowerCase() === "left" ? "left" : "right" };
      case "forward":
        return { id, kind: "forward", distance: a.expression ?? "0", ...((a.pen ?? "down").toLowerCase() === "up" ? { move: true } : {}) };
      default:
        unknown.add(n.name);
        return { id, kind: "comment", text: `Flowgorithm "${n.name}" block (kept as is; Pseudora cannot run it)`, fprgXml: serializeXml(n).join("\n") };
    }
  };

  const funcs: Func[] = root.children
    .filter((c) => c.name === "function")
    .map((f) => {
      const params: Param[] = childrenOf(f, "parameters")
        .filter((x) => x.name === "parameter")
        .map((x) => ({ name: x.attrs.name ?? "", type: asType(x.attrs.type), isArray: isTrue(x.attrs.array) }));
      const type = f.attrs.type ?? "None";
      return {
        name: f.attrs.name ?? "Function",
        params,
        returnType: type.toLowerCase() === "none" ? "None" : asType(type),
        returnIsArray: false,
        returnVar: f.attrs.variable ?? "",
        body: stmts(childrenOf(f, "body")),
      };
    });
  const mainIndex = funcs.findIndex((f) => f.name.toLowerCase() === "main");
  if (mainIndex < 0) throw new Error("This Flowgorithm file has no Main function.");
  const [main] = funcs.splice(mainIndex, 1);
  main.name = "Main";
  p.functions = [main, ...funcs];
  normalizeCase(p);
  if (unknown.size) notes.push(`Some Flowgorithm blocks are not supported in Pseudora and were kept as notes (${[...unknown].join(", ")}). They are saved back unchanged when you export to .fprg.`);
  return { program: p, notes };
}

/**
 * Flowgorithm ignores upper/lower case in names; Pseudora (and most languages) do not.
 * Rewrites every use of a name with the spelling of its declaration.
 */
function normalizeCase(p: Program): void {
  const funcNames = new Map(p.functions.map((f) => [f.name.toLowerCase(), f.name]));
  for (const f of p.functions) {
    const names = new Map(funcNames);
    const add = (n: string) => {
      if (n && !names.has(n.toLowerCase())) names.set(n.toLowerCase(), n);
    };
    f.params.forEach((x) => add(x.name));
    walk(f.body, (s) => {
      if (s.kind === "declare") splitNames(s.names).forEach(add);
    });
    add(f.returnVar);
    const fix = (src: string) => fixCase(src, names);
    if (f.returnVar) f.returnVar = names.get(f.returnVar.toLowerCase()) ?? f.returnVar;
    walk(f.body, (s) => {
      switch (s.kind) {
        case "declare":
          s.size = fix(s.size);
          break;
        case "assign":
          s.variable = fix(s.variable);
          s.expression = fix(s.expression);
          break;
        case "input":
        case "read":
          s.variable = fix(s.variable);
          break;
        case "output":
        case "call":
        case "write":
          s.expression = fix(s.expression);
          break;
        case "if":
        case "while":
        case "do":
          s.condition = fix(s.condition);
          break;
        case "for":
          s.variable = fix(s.variable);
          s.start = fix(s.start);
          s.end = fix(s.end);
          s.step = fix(s.step);
          break;
        case "forward":
          s.distance = fix(s.distance);
          break;
        case "turn":
          s.angle = fix(s.angle);
          break;
        case "breakpoint":
          if (s.when) s.when = fix(s.when);
          break;
      }
    });
  }
}

/** Replaces identifiers (outside quoted text) with their canonical spelling. */
export function fixCase(src: string, names: Map<string, string>): string {
  return src.replace(/"[^"]*"|'[^']*'|[A-Za-z_][A-Za-z0-9_]*/g, (tok) => (tok[0] === '"' || tok[0] === "'" ? tok : (names.get(tok.toLowerCase()) ?? tok)));
}

// ------------------------------------------------------------------ export

export interface ExportResult {
  xml: string;
  notes: string[];
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** Flowgorithm's date format: yyyy-MM-dd hh:mm:ss tt */
export function fprgDate(d = new Date()): string {
  const h = d.getHours() % 12 || 12;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(h)}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} ${d.getHours() < 12 ? "AM" : "PM"}`;
}

export function exportFprg(p: Program, now = new Date()): ExportResult {
  const notes = new Set<string>();
  const el = (name: string, attrs: Record<string, string> = {}, children: XNode[] = []): XNode => ({ name, attrs, children });
  const bool = (b: boolean) => (b ? "True" : "False");
  let penDown = true; // Pseudora's Pen block decides whether Forward draws

  // Flowgorithm's Input has no prompt: it becomes an Output without a new line, then the Input.
  const nodes = (list: Stmt[]): XNode[] =>
    list.flatMap((s) => (s.kind === "input" && s.prompt?.trim() ? [el("output", { expression: s.prompt, newline: "False" }), stmt(s)] : [stmt(s)]));
  const stmt = (s: Stmt): XNode => {
    switch (s.kind) {
      case "declare":
        return el("declare", { name: s.names, type: s.type, array: bool(s.isArray), size: s.isArray ? s.size : "" });
      case "assign":
        return el("assign", { variable: s.variable, expression: s.expression });
      case "input":
        return el("input", { variable: s.variable });
      case "output":
        return el("output", { expression: s.expression, newline: bool(s.newline) });
      case "if":
        return el("if", { expression: s.condition }, [el("then", {}, nodes(s.then)), el("else", {}, nodes(s.else))]);
      case "while":
        return el("while", { expression: s.condition }, nodes(s.body));
      case "do":
        return el("do", { expression: s.condition }, nodes(s.body));
      case "for":
        return el("for", { variable: s.variable, start: s.start, end: s.end, direction: s.descending ? "dec" : "inc", step: s.step || "1" }, nodes(s.body));
      case "call":
        return el("call", { expression: s.expression });
      case "comment":
        if (s.fprgXml) {
          try {
            return parseXml(s.fprgXml);
          } catch {
            /* fall back to a plain comment */
          }
        }
        return el("comment", { text: s.text });
      case "breakpoint":
        return el("breakpoint", { expression: s.when ?? "", always: bool(!s.when) });
      case "home":
        return el("home");
      case "clear":
        return el("clear");
      case "turn":
        return el("turn", { expression: s.angle, rotate: s.direction });
      case "forward":
        return el("forward", { expression: s.distance, pen: !s.move && penDown ? "down" : "up" });
      case "pen":
        penDown = s.down;
        if (s.color.trim().toLowerCase() !== "black" || (s.width.trim() !== "" && s.width.trim() !== "1" && s.width.trim() !== "2")) {
          notes.add("Pen colour and width are not exported (Flowgorithm's Forward block only chooses draw or move).");
        }
        return el("comment", { text: `Pseudora: Pen ${s.down ? "down" : "up"}, ${s.color}, width ${s.width}` });
      case "open":
      case "read":
      case "write":
      case "close": {
        notes.add("File blocks (Open, Read, Write, Close) were exported as comments.");
        const text =
          s.kind === "open" ? `Open ${s.path} for ${s.mode}` : s.kind === "read" ? `Read ${s.variable}` : s.kind === "write" ? `Write ${s.expression}` : "Close the file";
        return el("comment", { text: `Pseudora file block: ${text}` });
      }
    }
  };

  // Our values for the editable attributes; everything else (including Flowgorithm's own
  // `created` / `edited` fingerprints) is written back exactly as it was imported, never invented.
  const ours: Record<string, string> = { name: p.title === "Untitled" ? "" : p.title, authors: p.author, about: p.about ?? "", saved: fprgDate(now) };
  const list = (p.fprg?.attributes ?? []).map((a) => (a.name in ours ? { name: a.name, value: ours[a.name] } : a));
  for (const k of ["name", "authors", "about", "saved"]) if (!list.some((a) => a.name === k)) list.splice(["name", "authors", "about", "saved"].indexOf(k), 0, { name: k, value: ours[k] });
  const attrNodes = list.map((a) => el("attribute", { name: a.name, value: a.value }));

  const funcNode = (f: Func): XNode =>
    el("function", { name: f.name, type: f.returnType, variable: f.returnType === "None" ? "" : f.returnVar }, [
      el(
        "parameters",
        {},
        f.params.map((x) => el("parameter", { name: x.name, type: x.type, array: bool(x.isArray) })),
      ),
      el("body", {}, (() => {
        penDown = true;
        return nodes(f.body);
      })()),
    ]);

  const root = el("flowgorithm", { fileversion: p.fprg?.fileversion ?? "4.2" }, [el("attributes", {}, attrNodes), ...p.functions.map(funcNode)]);
  return { xml: ['<?xml version="1.0"?>', ...serializeXml(root)].join("\n") + "\n", notes: [...notes] };
}

export function looksLikeFprg(text: string, fileName = ""): boolean {
  return /\.fprg$/i.test(fileName) || /^\s*(<\?xml[^>]*>\s*)?<flowgorithm[\s>]/.test(text);
}
