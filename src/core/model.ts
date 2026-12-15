// The flowchart program model. A program is a list of functions; the first one is always Main.
// Flowcharts are structured (like the code they represent), so blocks nest inside If/loops.

export type DataType = "Integer" | "Real" | "String" | "Boolean";
export const DATA_TYPES: DataType[] = ["Integer", "Real", "String", "Boolean"];

interface Base {
  id: string;
}

export interface DeclareStmt extends Base {
  kind: "declare";
  names: string; // comma separated list, e.g. "x, y"
  type: DataType;
  isArray: boolean;
  size: string; // expression, only for arrays
}
export interface AssignStmt extends Base {
  kind: "assign";
  variable: string; // "x" or "a[i]"
  expression: string;
}
export interface InputStmt extends Base {
  kind: "input";
  variable: string;
  /** Optional expression shown before reading, e.g. "Enter your age: " (no new line after it). */
  prompt?: string;
}
export interface OutputStmt extends Base {
  kind: "output";
  expression: string;
  newline: boolean;
}
export interface IfStmt extends Base {
  kind: "if";
  condition: string;
  then: Stmt[];
  else: Stmt[];
}
export interface WhileStmt extends Base {
  kind: "while";
  condition: string;
  body: Stmt[];
}
export interface ForStmt extends Base {
  kind: "for";
  variable: string;
  start: string;
  end: string;
  step: string;
  descending: boolean;
  body: Stmt[];
}
export interface DoStmt extends Base {
  kind: "do";
  condition: string;
  body: Stmt[];
}
export interface CallStmt extends Base {
  kind: "call";
  expression: string; // e.g. "DrawLine(5)"
}
export interface CommentStmt extends Base {
  kind: "comment";
  text: string;
  /** A Flowgorithm block Pseudora does not know, kept as XML so it is saved back unchanged. */
  fprgXml?: string;
}

// Turtle graphics: a pen moving on a canvas. Heading 0 = up, Turn right = clockwise.
export interface ForwardStmt extends Base {
  kind: "forward";
  distance: string;
  /** Move without drawing, whatever the pen state (Flowgorithm's pen="up"). */
  move?: boolean;
}
export interface TurnStmt extends Base {
  kind: "turn";
  angle: string;
  direction: "left" | "right";
}
export interface ClearStmt extends Base {
  kind: "clear";
}
export interface HomeStmt extends Base {
  kind: "home";
}
export interface PenStmt extends Base {
  kind: "pen";
  down: boolean;
  color: string; // CSS color name or #hex
  width: string; // expression
}

// Files: one file open at a time, read and written line by line.
export type FileMode = "read" | "write" | "append";
export interface OpenStmt extends Base {
  kind: "open";
  path: string; // expression, e.g. "scores.txt"
  mode: FileMode;
}
export interface ReadStmt extends Base {
  kind: "read";
  variable: string;
}
export interface WriteStmt extends Base {
  kind: "write";
  expression: string;
}
export interface CloseStmt extends Base {
  kind: "close";
}

/** Pauses the program when it is reached. */
export interface BreakpointStmt extends Base {
  kind: "breakpoint";
  /** Pause only when this condition is true. Empty = always pause. */
  when?: string;
}

export type Stmt =
  | ForwardStmt
  | TurnStmt
  | ClearStmt
  | HomeStmt
  | PenStmt
  | OpenStmt
  | ReadStmt
  | WriteStmt
  | CloseStmt
  | BreakpointStmt
  | DeclareStmt
  | AssignStmt
  | InputStmt
  | OutputStmt
  | IfStmt
  | WhileStmt
  | ForStmt
  | DoStmt
  | CallStmt
  | CommentStmt;

export type StmtKind = Stmt["kind"];

export interface Param {
  name: string;
  type: DataType;
  isArray: boolean;
}

export interface Func {
  name: string;
  params: Param[];
  returnType: DataType | "None";
  returnIsArray: boolean;
  returnVar: string;
  body: Stmt[];
}

export interface Program {
  format: "pseudora";
  version: 1;
  title: string;
  author: string;
  functions: Func[]; // functions[0] is Main
  /** Description ("about" in Flowgorithm). */
  about?: string;
  /** Decimal places used to show Real values (0-10). Missing = automatic. */
  realDecimals?: number;
  /** Metadata from an imported Flowgorithm file, written back unchanged on export. */
  /** Attributes keep their order and may repeat (Flowgorithm adds an "edited" entry per session). */
  fprg?: { fileversion: string; attributes: { name: string; value: string }[] };
}

let counter = 0;
export function uid(): string {
  counter += 1;
  return `b${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function newProgram(): Program {
  return {
    format: "pseudora",
    version: 1,
    title: "Untitled",
    author: "",
    functions: [newFunction("Main")],
  };
}

export function newFunction(name: string): Func {
  return { name, params: [], returnType: "None", returnIsArray: false, returnVar: "", body: [] };
}

export function newStmt(kind: StmtKind): Stmt {
  const id = uid();
  switch (kind) {
    case "declare":
      return { id, kind, names: "", type: "Integer", isArray: false, size: "" };
    case "assign":
      return { id, kind, variable: "", expression: "" };
    case "input":
      return { id, kind, variable: "" };
    case "output":
      return { id, kind, expression: "", newline: true };
    case "if":
      return { id, kind, condition: "", then: [], else: [] };
    case "while":
      return { id, kind, condition: "", body: [] };
    case "for":
      return { id, kind, variable: "", start: "1", end: "10", step: "1", descending: false, body: [] };
    case "do":
      return { id, kind, condition: "", body: [] };
    case "call":
      return { id, kind, expression: "" };
    case "comment":
      return { id, kind, text: "" };
    case "forward":
      return { id, kind, distance: "50" };
    case "turn":
      return { id, kind, angle: "90", direction: "right" };
    case "clear":
    case "home":
    case "close":
    case "breakpoint":
      return { id, kind };
    case "pen":
      return { id, kind, down: true, color: "black", width: "2" };
    case "open":
      return { id, kind, path: '"data.txt"', mode: "read" };
    case "read":
      return { id, kind, variable: "" };
    case "write":
      return { id, kind, expression: "" };
  }
}

/** Blocks that have nothing to edit are inserted directly. */
export const NO_FIELDS: StmtKind[] = ["clear", "home", "close", "breakpoint"];

export const TURTLE_KINDS: StmtKind[] = ["forward", "turn", "clear", "home", "pen"];
export const FILE_KINDS: StmtKind[] = ["open", "read", "write", "close"];

export function programUses(p: Program, kinds: StmtKind[]): boolean {
  let found = false;
  for (const f of p.functions) walk(f.body, (s) => (found ||= kinds.includes(s.kind)));
  return found;
}

/** Deep copy with fresh ids (used for copy/paste). */
export function cloneStmt(s: Stmt): Stmt {
  const copy = JSON.parse(JSON.stringify(s)) as Stmt;
  const refresh = (st: Stmt) => {
    st.id = uid();
    for (const list of childLists(st)) list.forEach(refresh);
  };
  refresh(copy);
  return copy;
}

export function childLists(s: Stmt): Stmt[][] {
  switch (s.kind) {
    case "if":
      return [s.then, s.else];
    case "while":
    case "for":
    case "do":
      return [s.body];
    default:
      return [];
  }
}

/** Finds the list containing the statement with the given id, and its index. */
export function locate(list: Stmt[], id: string): { list: Stmt[]; index: number } | null {
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) return { list, index: i };
    for (const child of childLists(list[i])) {
      const found = locate(child, id);
      if (found) return found;
    }
  }
  return null;
}

export function walk(list: Stmt[], fn: (s: Stmt) => void): void {
  for (const s of list) {
    fn(s);
    for (const child of childLists(s)) walk(child, fn);
  }
}

/** Names a function can already use, in lowercase: its parameters and every variable it declares. */
export function declaredNames(f: Func): Set<string> {
  const names = new Set<string>(f.params.map((p) => p.name.toLowerCase()));
  walk(f.body, (s) => {
    if (s.kind === "declare") for (const n of splitNames(s.names)) names.add(n.toLowerCase());
  });
  return names;
}

/** The variable an Input block reads into, when it is a plain name (not an array element like a[i]). */
export function plainVariable(target: string): string | null {
  const t = target.trim();
  return /^[A-Za-z_]\w*$/.test(t) ? t : null;
}

/** Puts a new Declare block for `name` just before position `index` of `list`, and returns it. */
export function declareBefore(list: Stmt[], index: number, name: string, type: DataType): Stmt {
  const decl = newStmt("declare");
  Object.assign(decl, { names: name, type });
  list.splice(index, 0, decl);
  return decl;
}

export function splitNames(names: string): string[] {
  return names
    .split(",")
    .map((n) => n.trim())
    .filter((n) => n.length > 0);
}

/** Validates and normalizes a loaded file. Throws with a readable message. */
export function parseProgramFile(text: string): Program {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This file is not a valid Pseudora flowchart.");
  }
  const p = data as { format?: string } & Program;
  // "codigram" is the marker of files saved before the app was renamed to Pseudora (.cgm files).
  if (!p || (p.format !== "pseudora" && p.format !== "codigram") || !Array.isArray(p.functions) || p.functions.length === 0) {
    throw new Error("This file is not a valid Pseudora flowchart.");
  }
  p.format = "pseudora";
  return p;
}
