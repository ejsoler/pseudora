import { cloneStmt, declareBefore, declaredNames, locate, newProgram, newStmt, parseProgramFile, walk, childLists, programUses, NO_FIELDS, TURTLE_KINDS, type Program, type Stmt, type StmtKind } from "./core/model";
import { describeFrame, endBlockId, startBlockId, type Interpreter } from "./core/interpreter";
import { Renderer, blockLabel, shapeIcon, type Slot } from "./ui/render";
import { editBlock, editFunction, programProperties } from "./ui/dialogs";
import { Runner, type RunState } from "./ui/runner";
import { EXAMPLES } from "./ui/examples";
import { TurtleCanvas } from "./ui/turtle";
import { chartPng, chartSvg, copyPng } from "./ui/export";
import { applyScheme, openSchemeEditor } from "./ui/scheme";
import { isFirstRun, openTutorial } from "./ui/tutorial";
import { openUpdates, startUpdateChecks, subscribeUpdates, updateWaiting } from "./ui/updates";
import { exportFprg, importFprg, looksLikeFprg } from "./core/fprg";
import { exportRaptor, importRaptor, looksLikeRaptor } from "./core/raptor";
import { findLayout, layoutWith, loadLayout, openLayoutPicker, saveLayout, type PanelName } from "./ui/layout";
import { loadLanguage, openLanguagePicker, renderCode, renderLanguageButton, saveLanguage } from "./ui/codeview";
import type { Language } from "./core/codegen";
import * as platform from "./platform";
import { applyTheme, loadTheme, nextTheme, THEME_ICON, THEME_LABEL, type ThemeChoice } from "./theme";

// ---------------------------------------------------------------- state

let theme: ThemeChoice = loadTheme();

let program: Program = newProgram();
let funcIndex = 0;
let filePath: string | null = null;
let fileName = "Untitled.pseudora";
let dirty = false;
let selectedId: string | null = null;
let clipboard: Stmt | null = null;
let zoom = 1;
let activeId: string | null = null;
let errorId: string | null = null;
const undoStack: string[] = [];
const redoStack: string[] = [];

const renderer = new Renderer();
let slots: Slot[] = [];

const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const svg = $<SVGSVGElement>("svg.chart");
const canvasWrap = $(".canvas-wrap");
const tabs = $(".tabs");
const consoleOut = $(".console-out");
const consoleIn = $<HTMLFormElement>(".console-in");
const consoleInput = consoleIn.querySelector("input") as HTMLInputElement;
const varsBody = $(".vars-body");
const varsWhere = $(".vars .where");
const statusMsg = $(".status-msg");
const statusFile = $(".status-file");
const PANELS: Record<PanelName, HTMLElement> = {
  graphics: $(".panel.graphics"),
  code: $(".panel.code-panel"),
  vars: $(".panel.vars"),
  console: $(".panel.console"),
};
const codeLang = $<HTMLButtonElement>(".code-lang");
const codeView = $(".code-panel pre.code code");
let layoutId = loadLayout();
let codeLanguage: Language = loadLanguage();
const turtle = new TurtleCanvas($<HTMLCanvasElement>(".turtle-canvas"));

// The insert menu, grouped like a palette. Left column: statements; right column: extras.
const MENU: { title: string; column: 0 | 1; items: { kind: StmtKind; name: string; hint: string }[] }[] = [
  { title: "Input / Output", column: 0, items: [{ kind: "input", name: "Input", hint: "Read from keyboard" }, { kind: "output", name: "Output", hint: "Show in console" }] },
  { title: "Variables", column: 0, items: [{ kind: "declare", name: "Declare", hint: "Create variables" }, { kind: "assign", name: "Assign", hint: "Set a variable" }] },
  { title: "Control", column: 0, items: [{ kind: "if", name: "If", hint: "Choose a path" }, { kind: "call", name: "Call", hint: "Run a function" }] },
  {
    title: "Looping",
    column: 0,
    items: [
      { kind: "while", name: "While", hint: "Loop while true" },
      { kind: "for", name: "For", hint: "Count a variable" },
      { kind: "do", name: "Do", hint: "Loop, check after" },
    ],
  },
  { title: "Miscellaneous", column: 0, items: [{ kind: "comment", name: "Comment", hint: "A note" }, { kind: "breakpoint", name: "Breakpoint", hint: "Pause here" }] },
  {
    title: "Turtle Graphics",
    column: 1,
    items: [
      { kind: "forward", name: "Forward", hint: "Move and draw" },
      { kind: "turn", name: "Turn", hint: "Rotate" },
      { kind: "pen", name: "Pen", hint: "Up/down, color" },
      { kind: "home", name: "Home", hint: "Back to centre" },
      { kind: "clear", name: "Clear", hint: "Erase drawing" },
    ],
  },
  {
    title: "Files",
    column: 1,
    items: [
      { kind: "open", name: "Open", hint: "Open a text file" },
      { kind: "close", name: "Close", hint: "Close the file" },
      { kind: "read", name: "Read", hint: "Read a line" },
      { kind: "write", name: "Write", hint: "Write a line" },
    ],
  },
];

// ---------------------------------------------------------------- runner

const runner = new Runner({
  output: (text, newline) => writeConsole(text, newline ? "\n" : ""),
  requestInput: (variable, type) => {
    ensurePanel("console");
    consoleIn.hidden = false;
    ($(".console-in .prompt") as HTMLElement).textContent = `${variable} (${type})`;
    consoleInput.value = "";
    consoleInput.focus();
    setStatus(`Waiting for input: type a value for ${variable} and press Enter.`);
  },
  highlight: (id, func) => {
    activeId = id;
    if (func && program.functions[funcIndex]?.name !== func) {
      const i = program.functions.findIndex((f) => f.name === func);
      if (i >= 0) {
        funcIndex = i;
        render();
        return;
      }
    }
    applyHighlight(true);
  },
  stateChanged: (s) => updateRunUi(s),
  finished: (err, func) => {
    consoleIn.hidden = true;
    endConsoleLine();
    if (err) {
      errorId = err.blockId ?? null;
      activeId = null;
      const failed = errorId;
      const i = failed
        ? program.functions.findIndex((f) => locate(f.body, failed) !== null || startBlockId(f) === failed || endBlockId(f) === failed)
        : program.functions.findIndex((f) => f.name === func);
      if (i >= 0) funcIndex = i;
      writeConsole(`Error: ${err.message}`, "\n", "err");
      setStatus(`Stopped with an error. The block that failed is marked in red.`);
    } else {
      activeId = null;
      writeConsole("Program finished.", "\n", "sys");
      setStatus("Program finished.");
    }
    render();
  },
  refreshVariables: (interp) => showVariables(interp),
  turtle: (op) => turtle.apply(op),
  breakpoint: () => setStatus("Stopped at a breakpoint. Look at the variables, then press Run to continue or Step to go block by block."),
  readFile: async (name) => platform.readDataFile(await platform.resolveDataPath(name, filePath)),
  writeFile: async (name, content) => platform.writeDataFile(await platform.resolveDataPath(name, filePath), content),
});

function updateRunUi(s: RunState): void {
  document.body.dataset.run = s;
  const btn = (cmd: string) => $<HTMLButtonElement>(`[data-cmd="${cmd}"]`);
  btn("run").disabled = s === "running" || s === "waiting-input";
  btn("pause").disabled = s !== "running";
  btn("step").disabled = s === "waiting-input" || s === "running";
  btn("stop").disabled = s === "idle";
  for (const c of ["new", "open", "undo", "redo", "examples"]) btn(c).disabled = s !== "idle";
  decimalsSelect.disabled = s !== "idle"; // the setting is read when a run starts
  if (s === "running") setStatus("Running…");
  if (s === "paused") setStatus("Paused. Press Step to run the highlighted block, or Run to continue.");
  if (s === "idle") consoleIn.hidden = true;
  renderTabs();
}

function startRun(mode: "run" | "step"): void {
  if (!runner.active) {
    // Make sure the program's output can be seen.
    if (programUses(program, TURTLE_KINDS)) ensurePanel("graphics");
    if (programUses(program, ["input", "output"])) ensurePanel("console");
    errorId = null;
    selectedId = null;
    if (consoleOut.childElementCount) writeConsole("", "\n", "sep");
    turtle.reset();
    funcIndex = 0;
    render();
  }
  if (mode === "run") runner.run(program);
  else runner.step(program);
}

// ---------------------------------------------------------------- console & variables

let openLine: HTMLElement | null = null;

function writeConsole(text: string, end: string, cls = ""): void {
  if (cls === "sep") {
    endConsoleLine();
    const hr = document.createElement("hr");
    consoleOut.appendChild(hr);
    return;
  }
  if (cls) endConsoleLine();
  if (!openLine) {
    openLine = document.createElement("div");
    openLine.className = `line ${cls}`;
    consoleOut.appendChild(openLine);
  }
  openLine.textContent += text;
  if (end === "\n") openLine = null;
  consoleOut.scrollTop = consoleOut.scrollHeight;
}

function endConsoleLine(): void {
  openLine = null;
}

consoleIn.addEventListener("submit", (e) => {
  e.preventDefault();
  const value = consoleInput.value;
  consoleIn.hidden = true;
  runner.provideInput(value);
});

function showVariables(interp: Interpreter): void {
  const frame = interp.stack[interp.stack.length - 1];
  if (!frame) return;
  varsWhere.textContent = interp.stack.map((f) => f.func.name).join(" › ");
  const rows = describeFrame(frame, interp.decimals);
  if (!rows.length) {
    varsBody.innerHTML = `<p class="muted">No variables declared yet.</p>`;
    return;
  }
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  varsBody.innerHTML = `<table><thead><tr><th>Name</th><th>Type</th><th>Value</th></tr></thead><tbody>${rows
    .map((r) => `<tr><td class="mono">${esc(r.name)}</td><td>${esc(r.type)}</td><td class="mono val">${esc(r.value)}</td></tr>`)
    .join("")}</tbody></table>`;
}

// ---------------------------------------------------------------- rendering

function currentFunc() {
  return program.functions[funcIndex] ?? program.functions[0];
}

// ---------------------------------------------------------------- decimal places

const decimalsSelect = $<HTMLSelectElement>(".decimals-select");
decimalsSelect.innerHTML =
  `<option value="auto">Auto</option>` + Array.from({ length: 11 }, (_, d) => `<option value="${d}">${d}</option>`).join("");
decimalsSelect.addEventListener("change", () => {
  const v = decimalsSelect.value;
  mutate(() => {
    if (v === "auto") delete program.realDecimals;
    else program.realDecimals = Number(v);
  });
  setStatus(v === "auto" ? "Real values are shown with automatic decimals." : `Real values are shown with ${v} decimal place${v === "1" ? "" : "s"}.`);
});

function render(): void {
  decimalsSelect.value = program.realDecimals === undefined ? "auto" : String(program.realDecimals);
  const func = currentFunc();
  const result = renderer.render(func, funcIndex === 0);
  slots = result.slots;
  svg.innerHTML = `<g class="root">${result.svg}</g>`;
  svg.setAttribute("viewBox", `0 0 ${result.width} ${result.height}`);
  svg.style.width = `${result.width * zoom}px`;
  svg.style.height = `${result.height * zoom}px`;
  applyHighlight(false);
  renderTabs();
  updateEditUi();
}

function applyHighlight(scroll: boolean): void {
  svg.querySelectorAll(".block.active, .block.selected, .block.error").forEach((el) => el.classList.remove("active", "selected", "error"));
  const find = (id: string | null) => (id ? svg.querySelector(`.block[data-id="${CSS.escape(id)}"]`) : null);
  find(selectedId)?.classList.add("selected");
  find(errorId)?.classList.add("error");
  const active = find(activeId);
  if (active) {
    active.classList.add("active");
    if (scroll) scrollIntoViewIfNeeded(active as SVGGraphicsElement);
  }
}

function scrollIntoViewIfNeeded(el: SVGGraphicsElement): void {
  const r = el.getBoundingClientRect();
  const w = canvasWrap.getBoundingClientRect();
  if (r.top < w.top + 20 || r.bottom > w.bottom - 20 || r.left < w.left || r.right > w.right) {
    el.scrollIntoView({ block: "center", inline: "nearest", behavior: runner.speed >= 3 ? "auto" : "smooth" });
  }
}

function renderTabs(): void {
  const running = runner.active;
  tabs.innerHTML =
    program.functions
      .map(
        (f, i) =>
          `<button class="tab${i === funcIndex ? " current" : ""}" data-func="${i}" title="${i === 0 ? "The main program" : "Double-click to edit this function"}">${i === 0 ? "Main" : f.name}${
            i > 0 && !running ? `<span class="tab-close" data-delete-func="${i}" title="Delete function" aria-label="Delete function ${f.name}">✕</span>` : ""
          }</button>`,
      )
      .join("") + (running ? "" : `<button class="tab add" data-cmd="add-func" title="Add a new function">+ Function</button>`);
}

tabs.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  const del = t.closest<HTMLElement>("[data-delete-func]");
  if (del) {
    e.stopPropagation();
    deleteFunction(Number(del.dataset.deleteFunc));
    return;
  }
  const tab = t.closest<HTMLElement>("[data-func]");
  if (tab) {
    funcIndex = Number(tab.dataset.func);
    selectedId = null;
    render();
    return;
  }
  if (t.closest('[data-cmd="add-func"]')) addFunction();
});

tabs.addEventListener("dblclick", (e) => {
  const tab = (e.target as HTMLElement).closest<HTMLElement>("[data-func]");
  if (!tab || runner.active) return;
  const i = Number(tab.dataset.func);
  if (i === 0) programProperties(program, (apply) => mutate(apply));
  else editFunction(program, program.functions[i], (apply) => mutate(() => apply(program.functions[i])));
});

function addFunction(): void {
  editFunction(program, null, (apply) =>
    mutate(() => {
      const f = { name: "", params: [], returnType: "None" as const, returnIsArray: false, returnVar: "", body: [] };
      apply(f);
      program.functions.push(f);
      funcIndex = program.functions.length - 1;
    }),
  );
}

async function deleteFunction(i: number): Promise<void> {
  const f = program.functions[i];
  if (!f) return;
  const used = program.functions.some((g) => {
    let found = false;
    walk(g.body, (s) => {
      const text = JSON.stringify(s);
      if (new RegExp(`\\b${f.name}\\s*\\(`, "i").test(text) && !childLists(s).length) found = true;
    });
    return found;
  });
  const msg = used ? `The function ${f.name} is still called somewhere. Delete it anyway?` : `Delete the function ${f.name}?`;
  if (!(await platform.confirmDialog(msg, "Delete function"))) return;
  mutate(() => {
    program.functions.splice(i, 1);
    if (funcIndex >= program.functions.length) funcIndex = program.functions.length - 1;
  });
}

// ---------------------------------------------------------------- editing

function snapshot(): string {
  return JSON.stringify(program);
}

function mutate(fn: () => void): void {
  undoStack.push(snapshot());
  if (undoStack.length > 200) undoStack.shift();
  redoStack.length = 0;
  fn();
  errorId = null;
  setDirty(true);
  render();
  void publish();
}

function restore(state: string): void {
  program = JSON.parse(state);
  if (funcIndex >= program.functions.length) funcIndex = 0;
  selectedId = null;
  setDirty(true);
  render();
  void publish();
}

function undo(): void {
  const prev = undoStack.pop();
  if (!prev || runner.active) return;
  redoStack.push(snapshot());
  restore(prev);
}

function redo(): void {
  const next = redoStack.pop();
  if (!next || runner.active) return;
  undoStack.push(snapshot());
  restore(next);
}

function updateEditUi(): void {
  $<HTMLButtonElement>('[data-cmd="undo"]').disabled = runner.active || undoStack.length === 0;
  $<HTMLButtonElement>('[data-cmd="redo"]').disabled = runner.active || redoStack.length === 0;
}

function findStmt(id: string): { list: Stmt[]; index: number; stmt: Stmt } | null {
  const loc = locate(currentFunc().body, id);
  return loc ? { ...loc, stmt: loc.list[loc.index] } : null;
}

function insertNew(kind: StmtKind, slot: Slot): void {
  const stmt = newStmt(kind);
  if (NO_FIELDS.includes(kind)) {
    mutate(() => {
      slot.list.splice(slot.index, 0, stmt);
      selectedId = stmt.id;
    });
    return;
  }
  editBlock(
    stmt,
    (apply, extras) =>
      mutate(() => {
        apply();
        slot.list.splice(slot.index, 0, stmt);
        if (extras?.declare) declareBefore(slot.list, slot.index, extras.declare.name, extras.declare.type);
        selectedId = stmt.id;
      }),
    isDeclared,
  );
}

/** Whether the current function already has a parameter or a Declare block with this name. */
function isDeclared(name: string): boolean {
  return declaredNames(currentFunc()).has(name.toLowerCase());
}

function editSelected(id: string): void {
  if (runner.active) return;
  if (id.startsWith("start:") || id.startsWith("end:")) {
    if (funcIndex === 0) programProperties(program, (apply) => mutate(apply));
    else editFunction(program, currentFunc(), (apply) => mutate(() => apply(currentFunc())));
    return;
  }
  const found = findStmt(id);
  if (!found) return;
  // Edit a copy so Cancel leaves the block untouched; apply on the real block through mutate.
  const copy = JSON.parse(JSON.stringify(found.stmt)) as Stmt;
  editBlock(
    copy,
    (apply, extras) =>
      mutate(() => {
        apply();
        const live = findStmt(id);
        // Replace the block (not merge), so options that were turned off are really removed.
        if (live) {
          live.list[live.index] = copy;
          if (extras?.declare) declareBefore(live.list, live.index, extras.declare.name, extras.declare.type);
        }
      }),
    isDeclared,
  );
}

function deleteSelected(): void {
  if (!selectedId || runner.active) return;
  const found = findStmt(selectedId);
  if (!found) return;
  mutate(() => {
    found.list.splice(found.index, 1);
    const next = found.list[found.index] ?? found.list[found.index - 1];
    selectedId = next?.id ?? null;
  });
}

function copySelected(cut: boolean): void {
  if (!selectedId) return;
  const found = findStmt(selectedId);
  if (!found) return;
  clipboard = JSON.parse(JSON.stringify(found.stmt));
  setStatus(`${cut ? "Cut" : "Copied"}: ${blockLabel(found.stmt)}. Click a + on any arrow and choose Paste.`);
  if (cut) deleteSelected();
}

function pasteAt(slot: Slot): void {
  if (!clipboard) return;
  const copy = cloneStmt(clipboard);
  mutate(() => {
    slot.list.splice(slot.index, 0, copy);
    selectedId = copy.id;
  });
}

// ---------------------------------------------------------------- popup menus

let popup: HTMLElement | null = null;

function closePopup(): void {
  popup?.remove();
  popup = null;
}

function showPopup(x: number, y: number, html: string, onPick: (action: string) => void): void {
  closePopup();
  popup = document.createElement("div");
  popup.className = "popup";
  popup.setAttribute("role", "menu");
  popup.innerHTML = html;
  document.body.appendChild(popup);
  const r = popup.getBoundingClientRect();
  popup.style.left = `${Math.max(8, Math.min(x, window.innerWidth - r.width - 8))}px`;
  popup.style.top = `${Math.max(8, Math.min(y, window.innerHeight - r.height - 8))}px`;
  popup.addEventListener("click", (e) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>("[data-action]");
    if (!item || item.hasAttribute("disabled")) return;
    const action = item.dataset.action!;
    closePopup();
    onPick(action);
  });
  (popup.querySelector("button:not([disabled])") as HTMLElement | null)?.focus();
}

document.addEventListener("mousedown", (e) => {
  if (popup && !popup.contains(e.target as Node)) closePopup();
});

function showInsertMenu(slot: Slot, x: number, y: number): void {
  const item = (k: { kind: StmtKind; name: string; hint: string }) =>
    `<button class="menu-item" data-action="${k.kind}" role="menuitem" title="${k.hint}">${shapeIcon(k.kind)}<span class="name">${k.name}</span></button>`;
  const column = (c: 0 | 1) =>
    `<div class="menu-col">${MENU.filter((g) => g.column === c)
      .map((g) => `<section><div class="menu-title">${g.title}</div><div class="grid">${g.items.map(item).join("")}</div></section>`)
      .join("")}</div>`;
  const paste = clipboard
    ? `<section><div class="menu-title">Clipboard</div><button class="menu-item" data-action="paste" role="menuitem">${shapeIcon(clipboard.kind)}<span class="name">Paste</span><span class="hint">${blockLabel(clipboard).slice(0, 28)}</span></button></section>`
    : "";
  showPopup(x, y, `<div class="insert-menu">${column(0)}<div class="menu-col">${paste}${column(1).slice('<div class="menu-col">'.length)}</div>`, (a) =>
    a === "paste" ? pasteAt(slot) : insertNew(a as StmtKind, slot),
  );
}

function showBlockMenu(id: string, x: number, y: number): void {
  const isTerminal = id.startsWith("start:") || id.startsWith("end:");
  const mod = navigator.platform.toLowerCase().includes("mac") ? "⌘" : "Ctrl+";
  const item = (a: string, label: string, key = "", disabled = false) =>
    `<button class="menu-item row" data-action="${a}" role="menuitem"${disabled ? " disabled" : ""}><span class="name">${label}</span><span class="hint">${key}</span></button>`;
  const html = isTerminal
    ? item("edit", funcIndex === 0 ? "Program properties…" : "Function properties…")
    : item("edit", "Edit…", "Enter") + item("cut", "Cut", `${mod}X`) + item("copy", "Copy", `${mod}C`) + item("duplicate", "Duplicate", `${mod}D`) + `<div class="sep"></div>` + item("delete", "Delete", "Del");
  showPopup(x, y, html, (a) => {
    if (a === "edit") editSelected(id);
    if (a === "cut") copySelected(true);
    if (a === "copy") copySelected(false);
    if (a === "duplicate") duplicateSelected();
    if (a === "delete") deleteSelected();
  });
}

function duplicateSelected(): void {
  if (!selectedId) return;
  const found = findStmt(selectedId);
  if (!found) return;
  const copy = cloneStmt(found.stmt);
  mutate(() => {
    found.list.splice(found.index + 1, 0, copy);
    selectedId = copy.id;
  });
}

function showSaveMenu(): void {
  const btn = $('[data-cmd="save-menu"]');
  const r = btn.getBoundingClientRect();
  const mod = navigator.platform.toLowerCase().includes("mac") ? "⌘" : "Ctrl+";
  const item = (a: string, label: string, hint = "") =>
    `<button class="menu-item row" data-action="${a}" role="menuitem"><span class="name">${label}</span><span class="hint">${hint}</span></button>`;
  showPopup(
    r.left,
    r.bottom + 4,
    item("save", "Save", `${mod}S`) + item("save-as", "Save As…", `${mod}⇧S`) + `<div class="sep"></div>` + item("fprg", "Save as Flowgorithm (.fprg)…") + item("rap", "Save as RAPTOR (.rap)…") + item("native", "Save as Pseudora (.pseudora)…"),
    (a) => {
      if (a === "save") void saveFile();
      if (a === "save-as") void saveFile(true);
      if (a === "fprg") void saveFile(true, "fprg");
      if (a === "rap") void saveFile(true, "rap");
      if (a === "native") void saveFile(true, "pseudora");
    },
  );
}

const examplesBtn = $('[data-cmd="examples"]');
function showExamplesMenu(): void {
  const r = examplesBtn.getBoundingClientRect();
  const html = EXAMPLES.map((ex, i) => `<button class="menu-item row" data-action="${i}" role="menuitem"><span class="name">${ex.name}</span></button>`).join("");
  showPopup(r.left, r.bottom + 4, `<div class="menu-title">Open an example</div>${html}`, async (a) => {
    if (!(await confirmDiscard())) return;
    loadProgram(EXAMPLES[Number(a)].build(), null, `${EXAMPLES[Number(a)].name}.pseudora`);
  });
}

// ---------------------------------------------------------------- canvas interaction

let drag: { id: string; x: number; y: number; active: boolean; ghost?: HTMLElement; target?: Slot | null; copy: boolean } | null = null;

svg.addEventListener("click", (e) => {
  if (runner.active) return;
  const t = e.target as Element;
  const slotEl = t.closest<SVGGElement>(".slot");
  if (slotEl) {
    const slot = slots[Number(slotEl.dataset.slot)];
    if (slot) showInsertMenu(slot, e.clientX + 6, e.clientY + 6);
    return;
  }
  const block = t.closest<SVGGElement>(".block");
  selectedId = block?.dataset.id ?? null;
  applyHighlight(false);
});

svg.addEventListener("dblclick", (e) => {
  const block = (e.target as Element).closest<SVGGElement>(".block");
  if (block?.dataset.id) editSelected(block.dataset.id);
});

svg.addEventListener("contextmenu", (e) => {
  const block = (e.target as Element).closest<SVGGElement>(".block");
  e.preventDefault();
  if (!block?.dataset.id || runner.active) return;
  selectedId = block.dataset.id;
  applyHighlight(false);
  showBlockMenu(block.dataset.id, e.clientX, e.clientY);
});

svg.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || runner.active) return;
  const block = (e.target as Element).closest<SVGGElement>(".block");
  const id = block?.dataset.id;
  if (!id || id.includes(":")) return;
  drag = { id, x: e.clientX, y: e.clientY, active: false, copy: e.altKey };
});

window.addEventListener("mousemove", (e) => {
  if (!drag) return;
  if (!drag.active) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    const found = findStmt(drag.id);
    if (!found) {
      drag = null;
      return;
    }
    drag.active = true;
    drag.ghost = document.createElement("div");
    drag.ghost.className = `drag-ghost k-${found.stmt.kind}`;
    drag.ghost.textContent = blockLabel(found.stmt);
    document.body.appendChild(drag.ghost);
    document.body.classList.add("dragging");
  }
  drag.copy = e.altKey;
  drag.ghost!.style.left = `${e.clientX + 12}px`;
  drag.ghost!.style.top = `${e.clientY + 8}px`;
  drag.ghost!.dataset.copy = String(drag.copy);
  svg.querySelectorAll(".slot.drop").forEach((el) => el.classList.remove("drop"));
  const under = document.elementFromPoint(e.clientX, e.clientY)?.closest<SVGGElement>(".slot");
  const slot = under ? slots[Number(under.dataset.slot)] : null;
  drag.target = slot && canDrop(drag.id, slot, drag.copy) ? slot : null;
  if (drag.target) under!.classList.add("drop");
});

window.addEventListener("mouseup", () => {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (!d.active) return;
  d.ghost?.remove();
  document.body.classList.remove("dragging");
  svg.querySelectorAll(".slot.drop").forEach((el) => el.classList.remove("drop"));
  if (!d.target) return;
  const target = d.target;
  mutate(() => {
    const found = findStmt(d.id);
    if (!found) return;
    if (d.copy) {
      const copy = cloneStmt(found.stmt);
      target.list.splice(target.index, 0, copy);
      selectedId = copy.id;
      return;
    }
    found.list.splice(found.index, 1);
    let index = target.index;
    if (target.list === found.list && found.index < index) index--;
    target.list.splice(index, 0, found.stmt);
    selectedId = found.stmt.id;
  });
});

function canDrop(id: string, slot: Slot, copy: boolean): boolean {
  const found = findStmt(id);
  if (!found) return false;
  // A block cannot be dropped inside itself.
  let inside = false;
  walk([found.stmt], (s) => {
    for (const list of childLists(s)) if (list === slot.list) inside = true;
  });
  if (inside) return false;
  if (!copy && slot.list === found.list && (slot.index === found.index || slot.index === found.index + 1)) return false;
  return true;
}

canvasWrap.addEventListener(
  "wheel",
  (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
  },
  { passive: false },
);

function setZoom(z: number): void {
  zoom = Math.min(2.5, Math.max(0.4, Math.round(z * 100) / 100));
  $('[data-cmd="zoom-reset"]').textContent = `${Math.round(zoom * 100)}%`;
  render();
}

// ---------------------------------------------------------------- side panel splitter

const splitter = $(".splitter");
const side = $(".side");
splitter.addEventListener("mousedown", (e) => {
  e.preventDefault();
  const startX = e.clientX;
  const startW = side.getBoundingClientRect().width;
  const move = (ev: MouseEvent) => {
    side.style.width = `${Math.min(window.innerWidth * 0.6, Math.max(240, startW - (ev.clientX - startX)))}px`;
  };
  const up = () => {
    window.removeEventListener("mousemove", move);
    window.removeEventListener("mouseup", up);
  };
  window.addEventListener("mousemove", move);
  window.addEventListener("mouseup", up);
});

// ---------------------------------------------------------------- files

function setDirty(d: boolean): void {
  dirty = d;
  const title = `${dirty ? "• " : ""}${fileName.replace(/\.(pseudora|cgm)$/i, "")} — Pseudora`;
  void platform.setWindowTitle(title);
  statusFile.textContent = `${fileName}${dirty ? " (modified)" : ""}`;
}

function setStatus(msg: string): void {
  statusMsg.textContent = msg;
}

async function confirmDiscard(): Promise<boolean> {
  if (!dirty) return true;
  return platform.confirmDialog("You have unsaved changes. Discard them?");
}

function loadProgram(p: Program, path: string | null, name: string): void {
  runner.stop();
  program = p;
  funcIndex = 0;
  filePath = path;
  fileName = name;
  selectedId = null;
  errorId = null;
  activeId = null;
  undoStack.length = 0;
  redoStack.length = 0;
  setDirty(false);
  render();
  void publish();
  setStatus(defaultHint());
}

async function newFile(): Promise<void> {
  if (runner.active || !(await confirmDiscard())) return;
  loadProgram(newProgram(), null, "Untitled.pseudora");
}

async function openFile(): Promise<void> {
  if (runner.active || !(await confirmDiscard())) return;
  try {
    const f = await platform.openFile();
    if (!f) return;
    if (f.bytes && looksLikeRaptor(f.bytes, f.name)) {
      const { program: p, notes } = importRaptor(f.bytes);
      // no path: Save asks where to put it, so the original RAPTOR file is never overwritten by mistake
      loadProgram(p, null, f.name.replace(/\.(rap|oldrap)$/i, ".pseudora"));
      setStatus([`Opened the RAPTOR flowchart ${f.name}.`, ...notes].join(" "));
    } else if (looksLikeFprg(f.content, f.name)) {
      const { program: p, notes } = importFprg(f.content);
      loadProgram(p, f.path, f.name);
      setStatus([`Opened the Flowgorithm program ${f.name}.`, ...notes].join(" "));
    } else {
      loadProgram(parseProgramFile(f.content), f.path, f.name);
    }
  } catch (e) {
    await platform.showError((e as Error).message ?? String(e));
  }
}

/** Saves in the current file's format. Save As lets you pick .pseudora or .fprg; `as` forces one. */
async function saveFile(saveAs = false, as?: platform.FileFormat): Promise<void> {
  try {
    const base = fileName.replace(/\.(pseudora|cgm|fprg|rap|oldrap)$/i, "");
    const format = as ?? platform.formatOf(fileName);
    const suggested = `${base}.${format}`;
    let notes: string[] = [];
    const saved = await platform.saveFile(saveAs || as ? null : filePath, suggested, (fmt) => {
      if (fmt === "pseudora") return JSON.stringify(program, null, 2);
      if (fmt === "rap") {
        const r = exportRaptor(program);
        notes = r.notes;
        return r.xml;
      }
      const out = exportFprg(program);
      notes = out.notes;
      return out.xml;
    });
    if (!saved) return;
    const path = saved.path;
    if (platform.isTauri) filePath = path;
    fileName = path.split(/[\\/]/).pop() ?? path;
    setDirty(false);
    setStatus([`Saved ${fileName}${saved.format === "fprg" ? " in Flowgorithm format" : saved.format === "rap" ? " in RAPTOR format" : ""}.`, ...notes].join(" "));
  } catch (e) {
    await platform.showError((e as Error).message ?? String(e));
  }
}

// ---------------------------------------------------------------- theme

// ---------------------------------------------------------------- layout

function setLayout(id: string, remember = true): void {
  const layout = findLayout(id);
  layoutId = layout.id;
  if (remember) saveLayout(layout.id);
  document.body.classList.toggle("no-side", layout.panels.length === 0);
  for (const [name, el] of Object.entries(PANELS) as [PanelName, HTMLElement][]) {
    const i = layout.panels.indexOf(name);
    el.hidden = i < 0;
    el.style.order = String(i);
    el.style.borderBottom = i >= 0 && i < layout.panels.length - 1 ? "" : "0";
  }
  refreshCodePanel();
}

/** Switches to a layout that shows `panel`, if the current one does not. */
function ensurePanel(panel: "console" | "graphics"): void {
  const next = layoutWith(layoutId, panel);
  if (next === layoutId) return;
  setLayout(next);
  setStatus(`Layout changed to “${findLayout(next).label}” so you can see the program's ${panel === "console" ? "console" : "drawing"}.`);
}

function refreshCodePanel(): void {
  if (PANELS.code.hidden) return;
  renderCode(codeView, program, codeLanguage);
}

renderLanguageButton(codeLang, codeLanguage);
codeLang.addEventListener("click", () =>
  openLanguagePicker(codeLang, codeLanguage, (lang) => {
    codeLanguage = lang;
    saveLanguage(lang);
    renderLanguageButton(codeLang, lang);
    refreshCodePanel();
  }),
);

function publish(): Promise<void> {
  refreshCodePanel();
  return platform.publishProgram(program, theme);
}

function setTheme(t: ThemeChoice): void {
  theme = t;
  applyTheme(t);
  applyScheme();
  const btn = $('[data-cmd="theme"]');
  btn.innerHTML = `${THEME_ICON[t]}<span>${THEME_LABEL[t]}</span>`;
  btn.title = `Theme: ${THEME_LABEL[t]} (click to change)`;
  void publish();
}

// ---------------------------------------------------------------- images

function imageName(ext: string): string {
  const base = (program.title || "flowchart").replace(/[^\w-]+/g, "_");
  return funcIndex === 0 ? `${base}.${ext}` : `${base}-${currentFunc().name}.${ext}`;
}

function copyImage(): void {
  const img = chartSvg(currentFunc(), funcIndex === 0);
  copyPng(chartPng(img)).then(
    () => setStatus(`Copied ${funcIndex === 0 ? "Main" : currentFunc().name} to the clipboard as an image. Paste it into any document.`),
    (e) => void platform.showError(`Could not copy the image: ${(e as Error).message ?? e}`),
  );
}

async function exportImage(kind: "png" | "svg"): Promise<void> {
  try {
    const img = chartSvg(currentFunc(), funcIndex === 0);
    const name =
      kind === "svg"
        ? await platform.exportFile(imageName("svg"), img.svg, { name: "SVG vector image", extensions: ["svg"] })
        : await platform.exportFile(imageName("png"), await chartPng(img), { name: "PNG image", extensions: ["png"] });
    if (name) setStatus(`Exported ${name}.`);
  } catch (e) {
    await platform.showError(`Could not export the image: ${(e as Error).message ?? e}`);
  }
}

// ---------------------------------------------------------------- commands

const commands: Record<string, () => void> = {
  new: () => void newFile(),
  open: () => void openFile(),
  save: () => void saveFile(),
  "save-as": () => void saveFile(true),
  "save-menu": showSaveMenu,
  examples: showExamplesMenu,
  undo,
  redo,
  run: () => startRun("run"),
  step: () => startRun("step"),
  pause: () => runner.pause(),
  stop: () => {
    if (!runner.active) return;
    runner.stop();
    writeConsole("Program stopped.", "\n", "sys");
    setStatus("Program stopped.");
    render();
  },
  "zoom-in": () => setZoom(zoom * 1.15),
  "zoom-out": () => setZoom(zoom / 1.15),
  "zoom-reset": () => setZoom(1),
  code: () => void platform.openCodeWindow(),
  theme: () => setTheme(nextTheme(theme)),
  "copy-image": copyImage,
  "export-png": () => void exportImage("png"),
  "export-svg": () => void exportImage("svg"),
  layout: () => openLayoutPicker(layoutId, (id) => setLayout(id)),
  tutorial: () => showTutorial(),
  updates: () => openUpdates(),
  colors: () => openSchemeEditor(() => setStatus("Color scheme saved.")),
  "clear-console": () => {
    consoleOut.innerHTML = "";
    openLine = null;
  },
};

document.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLElement>("button[data-cmd]");
  if (!btn || btn.closest(".tabs")) return;
  commands[btn.dataset.cmd!]?.();
});

$<HTMLInputElement>('[data-cmd="speed"]').addEventListener("input", (e) => {
  runner.speed = Number((e.target as HTMLInputElement).value);
});

document.addEventListener("keydown", (e) => {
  if (document.querySelector(".modal-backdrop")) return;
  const target = e.target as HTMLElement;
  const typing = target.matches("input, textarea, select");
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();
  if (e.key === "Escape") closePopup();
  if (e.key === "F5") {
    e.preventDefault();
    if (e.shiftKey) commands.stop();
    else if (runner.state !== "running") commands.run();
    return;
  }
  if (e.key === "F1") {
    e.preventDefault();
    showTutorial();
    return;
  }
  if (e.key === "F10") {
    e.preventDefault();
    commands.step();
    return;
  }
  if (mod && key === "s") {
    e.preventDefault();
    void saveFile(e.shiftKey);
    return;
  }
  if (mod && key === "o") {
    e.preventDefault();
    void openFile();
    return;
  }
  if (mod && key === "n") {
    e.preventDefault();
    void newFile();
    return;
  }
  if (mod && e.shiftKey && key === "c") {
    e.preventDefault();
    copyImage();
    return;
  }
  if (mod && key === "e") {
    e.preventDefault();
    commands.code();
    return;
  }
  if (mod && (key === "=" || key === "+")) {
    e.preventDefault();
    commands["zoom-in"]();
    return;
  }
  if (mod && key === "-") {
    e.preventDefault();
    commands["zoom-out"]();
    return;
  }
  if (mod && key === "0") {
    e.preventDefault();
    commands["zoom-reset"]();
    return;
  }
  if (typing || runner.active) return;
  if (mod && key === "z") {
    e.preventDefault();
    if (e.shiftKey) redo();
    else undo();
  } else if (mod && key === "y") {
    e.preventDefault();
    redo();
  } else if (mod && key === "c") {
    copySelected(false);
  } else if (mod && key === "x") {
    copySelected(true);
  } else if (mod && key === "d") {
    e.preventDefault();
    duplicateSelected();
  } else if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
    e.preventDefault();
    deleteSelected();
  } else if (e.key === "Enter" && selectedId) {
    e.preventDefault();
    editSelected(selectedId);
  }
});

// ---------------------------------------------------------------- start

function defaultHint(): string {
  return "Click a + on any arrow to add a block. Double-click a block to edit it. Drag blocks to move them (hold Alt to copy).";
}

void platform.onCodeWindowReady(() => void publish());
void platform.guardClose(() => dirty);
setLayout(layoutId, false);
setTheme(theme);
setDirty(false);
updateRunUi("idle");
render();
setStatus(defaultHint());

function showTutorial(): void {
  if (runner.active) return;
  openTutorial({
    openExample: async (name) => {
      const ex = EXAMPLES.find((x) => x.name === name);
      if (!ex || !(await confirmDiscard())) return false;
      loadProgram(ex.build(), null, `${ex.name}.pseudora`);
      setStatus(`Example “${ex.name}” loaded. Press Run (F5) to try it. Press F1 to go back to the tutorial.`);
      return true;
    },
  });
}

// Greet new users once.
if (isFirstRun()) showTutorial();

// Updates are checked quietly in the background; a newer version only lights up the toolbar button.
subscribeUpdates((u) => {
  const btn = $<HTMLButtonElement>('[data-cmd="updates"]');
  const waiting = updateWaiting(u);
  btn.classList.toggle("has-update", waiting);
  btn.classList.toggle("icon-only", !waiting);
  btn.querySelector("span")!.hidden = !waiting;
  btn.title = waiting ? `Pseudora ${u.info?.version} is available. Click for details.` : "Updates";
  btn.setAttribute("aria-label", btn.title);
});
startUpdateChecks();
