// The Source Code window: the flowchart translated to a programming language, live.
// "Compare" shows a second language side by side.
import { generateCode, LANGUAGES, type Language } from "./core/codegen";
import { languageExt, loadLanguage, openLanguagePicker, renderCode, renderLanguageButton, saveLanguage } from "./ui/codeview";
import type { Program } from "./core/model";
import { isTauri, subscribeProgram } from "./platform";
import { applyTheme, loadTheme, type ThemeChoice } from "./theme";

applyTheme(loadTheme(), false);

const KEY_SECOND = "codigram.language2";
const KEY_COMPARE = "codigram.compare";

const panesEl = document.querySelector(".cw-panes") as HTMLElement;
const compareBtn = document.querySelector('[data-act="compare"]') as HTMLButtonElement;
const statusMsg = document.querySelector(".status-msg") as HTMLElement;
const statusFile = document.querySelector(".status-file") as HTMLElement;

function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

let program: Program | null = null;
let compare = load(KEY_COMPARE) === "1";

const first = loadLanguage();
const savedSecond = load(KEY_SECOND) as Language | null;
const second: Language = savedSecond && (LANGUAGES as readonly string[]).includes(savedSecond) ? savedSecond : first === "Java" ? "Python" : "Java";

interface Pane {
  index: number;
  lang: Language;
  root: HTMLElement;
  btn: HTMLButtonElement;
  code: HTMLElement;
}

const ICON_COPY = `<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>`;
const ICON_SAVE = `<svg viewBox="0 0 24 24"><path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>`;

function makePane(index: number, lang: Language): Pane {
  const root = document.createElement("section");
  root.className = "cw-pane";
  root.innerHTML = `
    <div class="cw-pane-head">
      <button class="tb lang-btn" type="button"></button>
      <div class="spacer"></div>
      <button class="tb" type="button" data-act="copy" title="Copy all the code">${ICON_COPY}<span>Copy</span></button>
      <button class="tb" type="button" data-act="save" title="Save the code to a file">${ICON_SAVE}<span>Save</span></button>
    </div>
    <div class="code-scroll"><pre class="code"><code></code></pre></div>`;
  panesEl.appendChild(root);
  const pane: Pane = { index, lang, root, btn: root.querySelector(".lang-btn")!, code: root.querySelector("code")! };
  renderLanguageButton(pane.btn, lang);
  pane.btn.addEventListener("click", () =>
    openLanguagePicker(pane.btn, pane.lang, (l) => {
      pane.lang = l;
      // The first pane shares its language with the editor's Code panel.
      if (index === 0) saveLanguage(l);
      else store(KEY_SECOND, l);
      renderLanguageButton(pane.btn, l);
      renderPane(pane);
    }),
  );
  root.querySelector('[data-act="copy"]')!.addEventListener("click", () => void copyPane(pane));
  root.querySelector('[data-act="save"]')!.addEventListener("click", () => void savePane(pane));
  return pane;
}

const panes: Pane[] = [makePane(0, first), makePane(1, second)];

function renderPane(pane: Pane): void {
  if (!program || pane.root.hidden) return;
  const err = renderCode(pane.code, program, pane.lang);
  if (err) statusMsg.textContent = `The ${pane.lang} code could not be generated.`;
}

function update(): void {
  if (!program) return;
  statusMsg.textContent = compare ? "Comparing two languages. Both update as you edit the flowchart." : "Updates automatically as you edit the flowchart.";
  statusFile.textContent = program.title;
  panes.forEach(renderPane);
}

function setCompare(on: boolean): void {
  compare = on;
  store(KEY_COMPARE, on ? "1" : "0");
  panes[1].root.hidden = !on;
  panesEl.classList.toggle("two", on);
  compareBtn.setAttribute("aria-pressed", String(on));
  update();
  if (on) void widenWindow();
}

/** Two languages need room: make the native window wider if it is narrow. */
async function widenWindow(): Promise<void> {
  if (!isTauri) return;
  try {
    const { getCurrentWindow, LogicalSize } = await import("@tauri-apps/api/window");
    const win = getCurrentWindow();
    const size = (await win.innerSize()).toLogical(await win.scaleFactor());
    if (size.width < 1100) await win.setSize(new LogicalSize(Math.min(1300, window.screen.availWidth - 40), size.height));
  } catch {
    /* not allowed or not supported: keep the current size */
  }
}

compareBtn.addEventListener("click", () => setCompare(!compare));

function codeOf(pane: Pane): string {
  return program ? generateCode(program, pane.lang) : "";
}

async function copyPane(pane: Pane): Promise<void> {
  try {
    await navigator.clipboard.writeText(codeOf(pane));
    statusMsg.textContent = `${pane.lang} code copied to the clipboard.`;
  } catch {
    // Fallback: select the text so the user can copy it.
    const range = document.createRange();
    range.selectNodeContents(pane.code);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    statusMsg.textContent = "Press Ctrl+C (⌘C on Mac) to copy the selected code.";
  }
}

async function savePane(pane: Pane): Promise<void> {
  const lang = pane.lang;
  const base = lang === "Java" ? "Main" : lang === "C#" ? "Program" : (program?.title || "program").replace(/[^\w-]+/g, "_");
  const name = `${base}.${languageExt(lang)}`;
  const content = codeOf(pane);
  if (isTauri) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const { invoke } = await import("@tauri-apps/api/core");
    const path = await save({ defaultPath: name, filters: [{ name: lang, extensions: [languageExt(lang)] }] });
    if (!path) return;
    await invoke("write_text_file", { path, contents: content });
    statusMsg.textContent = `Saved ${path.split(/[\\/]/).pop()}.`;
  } else {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
    a.download = name;
    a.click();
  }
}

setCompare(compare);

void subscribeProgram((msg) => {
  applyTheme(msg.theme as ThemeChoice, false);
  program = msg.program;
  update();
});
