// Modal dialogs for editing blocks and function properties.
import { DATA_TYPES, plainVariable, splitNames, type DataType, type Func, type Program, type Stmt } from "../core/model";
import { checkIdentifier, parseExpr, parseTarget } from "../core/expr";

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const TITLES: Record<Stmt["kind"], string> = {
  declare: "Declare",
  assign: "Assign",
  input: "Input",
  output: "Output",
  if: "If",
  while: "While",
  for: "For",
  do: "Do",
  call: "Call",
  comment: "Comment",
  forward: "Forward",
  turn: "Turn",
  clear: "Clear",
  home: "Home",
  pen: "Pen",
  open: "Open file",
  read: "Read from file",
  write: "Write to file",
  close: "Close file",
  breakpoint: "Breakpoint",
};

const HELP: Record<Stmt["kind"], string> = {
  declare: "Creates variables. Separate several names with commas.",
  assign: "Stores the result of an expression in a variable.",
  input: "Reads a value typed by the user into a variable. The prompt is shown first, on the same line where the user types. A variable that does not exist yet can be declared here.",
  output: "Shows a value in the console. Join texts with &.",
  if: "Runs the True branch when the condition holds, the False branch otherwise.",
  while: "Repeats the body while the condition is true. Checked before each pass.",
  for: "Counts a variable from a start value to an end value (both included).",
  do: "Runs the body, then repeats it while the condition is true.",
  call: "Runs a function that does not return a value.",
  comment: "A note for people reading the flowchart. It is not executed.",
  forward: "Moves the turtle forward, drawing a line if the pen is down. The canvas is 400 × 400 with (0, 0) in the centre.",
  turn: "Rotates the turtle by a number of degrees.",
  clear: "Erases everything drawn so far. The turtle stays where it is.",
  home: "Moves the turtle back to the centre, facing up.",
  pen: "Lifts or lowers the pen, and sets its color and width.",
  open: "Opens a text file. Only one file can be open at a time. A name without a folder is looked up next to the saved flowchart.",
  read: "Reads the next line of the open file into a variable. Use EndOfFile() to know when to stop.",
  write: "Writes a value as a new line of the open file.",
  close: "Closes the open file and saves what was written.",
  breakpoint: "Pauses the program here while it runs, so you can look at the variables.",
};

type Field =
  | { key: string; label: string; type: "text"; value: string; placeholder?: string; mono?: boolean }
  | { key: string; label: string; type: "textarea"; value: string }
  | { key: string; label: string; type: "select"; value: string; options: [string, string][] }
  | { key: string; label: string; type: "check"; value: boolean };

function fieldHtml(f: Field): string {
  const id = `f-${f.key}`;
  switch (f.type) {
    case "text":
      return `<label class="field" data-key="${f.key}"><span>${f.label}</span><input id="${id}" type="text" class="${f.mono === false ? "" : "mono"}" spellcheck="false" autocomplete="off" value="${esc(f.value)}" placeholder="${esc(f.placeholder ?? "")}"></label>`;
    case "textarea":
      return `<label class="field" data-key="${f.key}"><span>${f.label}</span><textarea id="${id}" rows="4">${esc(f.value)}</textarea></label>`;
    case "select":
      return `<label class="field" data-key="${f.key}"><span>${f.label}</span><select id="${id}">${f.options.map(([v, t]) => `<option value="${esc(v)}"${v === f.value ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
    case "check":
      return `<label class="field check" data-key="${f.key}"><input id="${id}" type="checkbox"${f.value ? " checked" : ""}><span>${f.label}</span></label>`;
  }
}

export interface DialogOptions {
  title: string;
  help?: string;
  bodyHtml: string;
  okLabel?: string;
  /** Text of the Cancel button; null hides it. */
  cancelLabel?: string | null;
  onMount?: (root: HTMLElement) => void;
  onCancel?: () => void;
  wide?: boolean;
  /** Return an error message to keep the dialog open, or null to close it. */
  onOk: (root: HTMLElement) => string | null;
}

export function openDialog(opts: DialogOptions): void {
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `
    <div class="modal${opts.wide ? " wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(opts.title)}">
      <h2>${esc(opts.title)}</h2>
      ${opts.help ? `<p class="help">${esc(opts.help)}</p>` : ""}
      <form class="modal-body" novalidate>${opts.bodyHtml}
        <p class="error" hidden></p>
        <div class="modal-actions">
          ${opts.cancelLabel === null ? "" : `<button type="button" class="btn" data-act="cancel">${esc(opts.cancelLabel ?? "Cancel")}</button>`}
          <button type="submit" class="btn primary">${esc(opts.okLabel ?? "OK")}</button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(backdrop);
  const root = backdrop.querySelector(".modal") as HTMLElement;
  const form = root.querySelector("form")!;
  const error = root.querySelector(".error") as HTMLElement;
  const close = () => {
    backdrop.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const cancel = () => {
    opts.onCancel?.();
    close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      cancel();
    }
  };
  document.addEventListener("keydown", onKey, true);
  root.querySelector('[data-act="cancel"]')?.addEventListener("click", cancel);
  backdrop.addEventListener("mousedown", (e) => {
    if (e.target === backdrop) cancel();
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const msg = opts.onOk(root);
    if (msg) {
      error.textContent = msg;
      error.hidden = false;
    } else {
      close();
    }
  });
  opts.onMount?.(root);
  const first = root.querySelector<HTMLElement>("input[type=text], textarea, select");
  first?.focus();
  if (first instanceof HTMLInputElement) first.select();
}

const val = (root: HTMLElement, key: string) => (root.querySelector(`#f-${key}`) as HTMLInputElement).value.trim();
const checked = (root: HTMLElement, key: string) => (root.querySelector(`#f-${key}`) as HTMLInputElement).checked;

function checkExpr(src: string, what: string): string | null {
  if (!src) return `Please enter ${what}.`;
  try {
    parseExpr(src);
    return null;
  } catch (e) {
    const label = what.replace(/^(an?|the) /, "");
    return `${label[0].toUpperCase() + label.slice(1)}: ${(e as Error).message}`;
  }
}
function checkTarget(src: string): string | null {
  if (!src) return "Please enter a variable.";
  try {
    parseTarget(src);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
}

const typeOptions = DATA_TYPES.map((t) => [t, t] as [string, string]);

/**
 * The Input block's "Declare this variable" option follows the variable being typed: it is offered (and
 * ticked, until the user chooses otherwise) only for a plain name that does not exist yet.
 */
function wireDeclareOption(root: HTMLElement, isDeclared: (name: string) => boolean): void {
  const variable = root.querySelector("#f-variable") as HTMLInputElement;
  const box = root.querySelector("#f-declare") as HTMLInputElement;
  const typeField = root.querySelector('[data-key="declareType"]') as HTMLElement;
  const hint = root.querySelector(".declare-hint") as HTMLElement;
  let touched = false;
  box.addEventListener("change", () => {
    touched = true;
    sync();
  });
  const sync = () => {
    const raw = variable.value.trim();
    const name = plainVariable(raw);
    let note = "";
    if (!raw) {
      box.disabled = true;
      box.checked = false;
    } else if (!name) {
      box.disabled = true;
      box.checked = false;
      if (raw.includes("[")) note = "An array element such as a[i] cannot be declared here. Declare the array with a Declare block.";
    } else if (checkIdentifier(name)) {
      box.disabled = true;
      box.checked = false;
    } else if (isDeclared(name)) {
      box.disabled = true;
      box.checked = false;
      note = `${name} is already declared.`;
    } else {
      box.disabled = false;
      if (!touched) box.checked = true;
      note = box.checked ? `A Declare block for ${name} will be added above this block.` : `${name} is not declared yet. Tick the box to add its Declare block.`;
    }
    typeField.hidden = !box.checked;
    hint.hidden = !note;
    hint.textContent = note;
  };
  variable.addEventListener("input", sync);
  sync();
}

/** What an Input block asks the editor to add next to it. */
export interface InputExtras {
  declare?: { name: string; type: DataType };
}

/**
 * `isDeclared` tells whether a variable name already exists in the function being edited; the Input
 * block uses it to offer declaring its variable right there (the editor then adds the Declare block).
 */
export function editBlock(s: Stmt, onSave: (apply: () => void, extras?: InputExtras) => void, isDeclared: (name: string) => boolean = () => true): void {
  let fields: Field[] = [];
  switch (s.kind) {
    case "declare":
      fields = [
        { key: "names", label: "Variable names", type: "text", value: s.names, placeholder: "e.g. total, count" },
        { key: "type", label: "Type", type: "select", value: s.type, options: typeOptions },
        { key: "isArray", label: "Array", type: "check", value: s.isArray },
        { key: "size", label: "Array size", type: "text", value: s.size, placeholder: "e.g. 10" },
      ];
      break;
    case "assign":
      fields = [
        { key: "variable", label: "Variable", type: "text", value: s.variable, placeholder: "e.g. total" },
        { key: "expression", label: "Expression", type: "text", value: s.expression, placeholder: "e.g. total + price * 2" },
      ];
      break;
    case "input":
      fields = [
        { key: "prompt", label: "Prompt (optional)", type: "text", value: s.prompt ?? "", placeholder: 'e.g. "Enter your age: "' },
        { key: "variable", label: "Variable", type: "text", value: s.variable, placeholder: "e.g. age" },
        { key: "declare", label: "Declare this variable (adds a Declare block above this one)", type: "check", value: false },
        { key: "declareType", label: "Type", type: "select", value: "Integer", options: typeOptions },
      ];
      break;
    case "output":
      fields = [
        { key: "expression", label: "Expression", type: "text", value: s.expression, placeholder: 'e.g. "Hello, " & name' },
        { key: "newline", label: "Start a new line after the output", type: "check", value: s.newline },
      ];
      break;
    case "if":
    case "while":
    case "do":
      fields = [{ key: "condition", label: "Condition", type: "text", value: s.condition, placeholder: "e.g. age >= 18" }];
      break;
    case "for":
      fields = [
        { key: "variable", label: "Variable", type: "text", value: s.variable, placeholder: "e.g. i" },
        { key: "start", label: "Start value", type: "text", value: s.start },
        { key: "end", label: "End value", type: "text", value: s.end },
        {
          key: "direction",
          label: "Direction",
          type: "select",
          value: s.descending ? "down" : "up",
          options: [
            ["up", "Increasing"],
            ["down", "Decreasing"],
          ],
        },
        { key: "step", label: "Step", type: "text", value: s.step },
      ];
      break;
    case "call":
      fields = [{ key: "expression", label: "Function call", type: "text", value: s.expression, placeholder: "e.g. ShowMenu()" }];
      break;
    case "comment":
      fields = [{ key: "text", label: "Comment", type: "textarea", value: s.text }];
      break;
    case "forward":
      fields = [
        { key: "distance", label: "Distance", type: "text", value: s.distance, placeholder: "e.g. 100" },
        { key: "move", label: "Move without drawing", type: "check", value: !!s.move },
      ];
      break;
    case "breakpoint":
      fields = [{ key: "when", label: "Pause only when (optional)", type: "text", value: s.when ?? "", placeholder: "e.g. i = 5   (empty: always pause)" }];
      break;
    case "turn":
      fields = [
        {
          key: "direction",
          label: "Direction",
          type: "select",
          value: s.direction,
          options: [
            ["right", "Right (clockwise)"],
            ["left", "Left (counter-clockwise)"],
          ],
        },
        { key: "angle", label: "Angle in degrees", type: "text", value: s.angle, placeholder: "e.g. 90" },
      ];
      break;
    case "pen":
      fields = [
        {
          key: "state",
          label: "Pen",
          type: "select",
          value: s.down ? "down" : "up",
          options: [
            ["down", "Down (draws)"],
            ["up", "Up (moves without drawing)"],
          ],
        },
        { key: "color", label: "Color", type: "text", value: s.color, placeholder: "e.g. red, navy or #3366ff", mono: false },
        { key: "width", label: "Width", type: "text", value: s.width, placeholder: "e.g. 2" },
      ];
      break;
    case "open":
      fields = [
        { key: "path", label: "File name", type: "text", value: s.path, placeholder: 'e.g. "scores.txt"' },
        {
          key: "mode",
          label: "Mode",
          type: "select",
          value: s.mode,
          options: [
            ["read", "Read"],
            ["write", "Write (replaces the file)"],
            ["append", "Append (adds to the end)"],
          ],
        },
      ];
      break;
    case "read":
      fields = [{ key: "variable", label: "Variable", type: "text", value: s.variable, placeholder: "e.g. score" }];
      break;
    case "write":
      fields = [{ key: "expression", label: "Expression", type: "text", value: s.expression, placeholder: 'e.g. name & "," & score' }];
      break;
    case "clear":
    case "home":
    case "close":
      break;
  }

  openDialog({
    title: `${TITLES[s.kind]} block`,
    help: HELP[s.kind],
    bodyHtml: fields.map(fieldHtml).join("") + (s.kind === "input" ? '<p class="help declare-hint" hidden></p>' : ""),
    onMount: (root) => {
      if (s.kind === "input") wireDeclareOption(root, isDeclared);
      if (s.kind === "declare") {
        const box = root.querySelector("#f-isArray") as HTMLInputElement;
        const sizeField = root.querySelector('[data-key="size"]') as HTMLElement;
        const sync = () => (sizeField.hidden = !box.checked);
        box.addEventListener("change", sync);
        sync();
      }
    },
    onOk: (root) => {
      switch (s.kind) {
        case "declare": {
          const names = splitNames(val(root, "names"));
          if (!names.length) return "Please enter at least one variable name.";
          for (const n of names) {
            const err = checkIdentifier(n);
            if (err) return err;
          }
          const isArray = checked(root, "isArray");
          const size = val(root, "size");
          if (isArray) {
            const err = checkExpr(size, "the array size");
            if (err) return err;
          }
          onSave(() => Object.assign(s, { names: names.join(", "), type: val(root, "type") as DataType, isArray, size: isArray ? size : "" }));
          return null;
        }
        case "assign": {
          const err = checkTarget(val(root, "variable")) ?? checkExpr(val(root, "expression"), "an expression");
          if (err) return err;
          onSave(() => Object.assign(s, { variable: val(root, "variable"), expression: val(root, "expression") }));
          return null;
        }
        case "input": {
          const prompt = val(root, "prompt");
          const err = checkTarget(val(root, "variable")) ?? (prompt ? checkExpr(prompt, "the prompt") : null);
          if (err) return err;
          const name = plainVariable(val(root, "variable"));
          const box = root.querySelector("#f-declare") as HTMLInputElement;
          const declare = name && box.checked && !box.disabled ? { name, type: val(root, "declareType") as DataType } : undefined;
          onSave(
            () => {
              s.variable = val(root, "variable");
              if (prompt) s.prompt = prompt;
              else delete s.prompt;
            },
            declare ? { declare } : undefined,
          );
          return null;
        }
        case "output": {
          const err = checkExpr(val(root, "expression"), "an expression");
          if (err) return err;
          onSave(() => Object.assign(s, { expression: val(root, "expression"), newline: checked(root, "newline") }));
          return null;
        }
        case "if":
        case "while":
        case "do": {
          const err = checkExpr(val(root, "condition"), "a condition");
          if (err) return err;
          onSave(() => Object.assign(s, { condition: val(root, "condition") }));
          return null;
        }
        case "for": {
          const v = val(root, "variable");
          const err =
            (v ? checkIdentifier(v) : "Please enter the loop variable.") ??
            checkExpr(val(root, "start"), "a start value") ??
            checkExpr(val(root, "end"), "an end value") ??
            checkExpr(val(root, "step") || "1", "a step");
          if (err) return err;
          onSave(() =>
            Object.assign(s, { variable: v, start: val(root, "start"), end: val(root, "end"), step: val(root, "step") || "1", descending: val(root, "direction") === "down" }),
          );
          return null;
        }
        case "call": {
          const src = val(root, "expression");
          const err = checkExpr(src, "a function call");
          if (err) return err;
          if (parseExpr(src).k !== "call") return "Write a function call with parentheses, like  ShowMenu()  or  Draw(5).";
          onSave(() => Object.assign(s, { expression: src }));
          return null;
        }
        case "comment": {
          const text = (root.querySelector("#f-text") as HTMLTextAreaElement).value.trim();
          onSave(() => Object.assign(s, { text }));
          return null;
        }
        case "forward": {
          const err = checkExpr(val(root, "distance"), "a distance");
          if (err) return err;
          const move = checked(root, "move");
          onSave(() => {
            s.distance = val(root, "distance");
            if (move) s.move = true;
            else delete s.move;
          });
          return null;
        }
        case "breakpoint": {
          const when = val(root, "when");
          if (when) {
            const err = checkExpr(when, "a condition");
            if (err) return err;
          }
          onSave(() => {
            if (when) s.when = when;
            else delete s.when;
          });
          return null;
        }
        case "turn": {
          const err = checkExpr(val(root, "angle"), "an angle");
          if (err) return err;
          onSave(() => Object.assign(s, { angle: val(root, "angle"), direction: val(root, "direction") }));
          return null;
        }
        case "pen": {
          const color = val(root, "color") || "black";
          if (!CSS.supports("color", color)) return `'${color}' is not a color. Use a name like red or blue, or a code like #3366ff.`;
          const err = checkExpr(val(root, "width") || "1", "a width");
          if (err) return err;
          onSave(() => Object.assign(s, { down: val(root, "state") === "down", color, width: val(root, "width") || "1" }));
          return null;
        }
        case "open": {
          const err = checkExpr(val(root, "path"), "a file name");
          if (err) return err;
          onSave(() => Object.assign(s, { path: val(root, "path"), mode: val(root, "mode") }));
          return null;
        }
        case "read": {
          const err = checkTarget(val(root, "variable"));
          if (err) return err;
          onSave(() => Object.assign(s, { variable: val(root, "variable") }));
          return null;
        }
        case "write": {
          const err = checkExpr(val(root, "expression"), "an expression");
          if (err) return err;
          onSave(() => Object.assign(s, { expression: val(root, "expression") }));
          return null;
        }
        default:
          onSave(() => {});
          return null;
      }
    },
  });
}

/** Add or edit a function (name, parameters, return value). */
export function editFunction(program: Program, func: Func | null, onSave: (apply: (f: Func) => void) => void): void {
  const f: Func = func ?? { name: "", params: [], returnType: "None", returnIsArray: false, returnVar: "", body: [] };
  const paramRow = (p: { name: string; type: DataType; isArray: boolean }) => `
    <div class="param-row">
      <input type="text" class="mono p-name" placeholder="name" value="${esc(p.name)}" spellcheck="false" autocomplete="off">
      <select class="p-type">${DATA_TYPES.map((t) => `<option${t === p.type ? " selected" : ""}>${t}</option>`).join("")}</select>
      <label class="check small"><input type="checkbox" class="p-array"${p.isArray ? " checked" : ""}> Array</label>
      <button type="button" class="btn icon p-remove" title="Remove parameter" aria-label="Remove parameter">✕</button>
    </div>`;
  const body = `
    ${fieldHtml({ key: "name", label: "Function name", type: "text", value: f.name, placeholder: "e.g. Average" })}
    <div class="field"><span>Parameters</span>
      <div class="params">${f.params.map(paramRow).join("")}</div>
      <button type="button" class="btn small add-param">+ Add parameter</button>
    </div>
    ${fieldHtml({ key: "returnType", label: "Return type", type: "select", value: f.returnType, options: [["None", "None (does not return a value)"], ...typeOptions] })}
    ${fieldHtml({ key: "returnVar", label: "Return variable", type: "text", value: f.returnVar, placeholder: "e.g. result" })}`;

  openDialog({
    title: func ? "Function properties" : "New function",
    help: "A function is a separate flowchart that Main (or other functions) can call. Values that return need a variable declared inside the function.",
    bodyHtml: body,
    okLabel: func ? "OK" : "Create",
    onMount: (root) => {
      const params = root.querySelector(".params") as HTMLElement;
      root.querySelector(".add-param")!.addEventListener("click", () => {
        params.insertAdjacentHTML("beforeend", paramRow({ name: "", type: "Integer", isArray: false }));
        (params.lastElementChild!.querySelector(".p-name") as HTMLInputElement).focus();
      });
      params.addEventListener("click", (e) => {
        const btn = (e.target as HTMLElement).closest(".p-remove");
        if (btn) btn.closest(".param-row")!.remove();
      });
      const rt = root.querySelector("#f-returnType") as HTMLSelectElement;
      const rv = root.querySelector('[data-key="returnVar"]') as HTMLElement;
      const sync = () => (rv.hidden = rt.value === "None");
      rt.addEventListener("change", sync);
      sync();
    },
    onOk: (root) => {
      const name = val(root, "name");
      const nameErr = name ? checkIdentifier(name) : "Please enter a function name.";
      if (nameErr) return nameErr;
      if (name.toLowerCase() === "main") return "'Main' is reserved for the main program.";
      if (program.functions.some((g) => g !== func && g.name.toLowerCase() === name.toLowerCase())) return `A function named '${name}' already exists.`;
      const params: Func["params"] = [];
      for (const row of root.querySelectorAll(".param-row")) {
        const pn = (row.querySelector(".p-name") as HTMLInputElement).value.trim();
        if (!pn) return "Every parameter needs a name.";
        const err = checkIdentifier(pn);
        if (err) return err;
        if (params.some((p) => p.name === pn)) return `The parameter '${pn}' is repeated.`;
        params.push({ name: pn, type: (row.querySelector(".p-type") as HTMLSelectElement).value as DataType, isArray: (row.querySelector(".p-array") as HTMLInputElement).checked });
      }
      const returnType = val(root, "returnType") as Func["returnType"];
      const returnVar = val(root, "returnVar");
      if (returnType !== "None") {
        const err = returnVar ? checkIdentifier(returnVar) : "Please enter the variable whose value is returned.";
        if (err) return err;
      }
      onSave((target) => Object.assign(target, { name, params, returnType, returnVar: returnType === "None" ? "" : returnVar }));
      return null;
    },
  });
}

export function programProperties(program: Program, onSave: (apply: () => void) => void): void {
  openDialog({
    title: "Program properties",
    bodyHtml:
      fieldHtml({ key: "title", label: "Title", type: "text", value: program.title, mono: false }) +
      fieldHtml({ key: "author", label: "Author", type: "text", value: program.author, mono: false }),
    onOk: (root) => {
      onSave(() => Object.assign(program, { title: val(root, "title") || "Untitled", author: val(root, "author") }));
      return null;
    },
  });
}
