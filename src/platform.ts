// Thin layer over the desktop shell (Tauri). Falls back to browser APIs so the UI
// can also be developed and tested in a normal browser with `npm run dev`.
import type { Program } from "./core/model";

export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export type FileFormat = "pseudora" | "fprg" | "rap";
const FORMAT_FILTERS: Record<FileFormat, { name: string; extensions: string[] }> = {
  pseudora: { name: "Pseudora Flowchart", extensions: ["pseudora"] },
  fprg: { name: "Flowgorithm Program", extensions: ["fprg"] },
  rap: { name: "RAPTOR Flowchart", extensions: ["rap"] },
};
// .cgm is the extension used before the app was renamed to Pseudora; those files still open.
const OPEN_FILTERS = [
  { name: "Flowcharts (Pseudora, Flowgorithm, RAPTOR)", extensions: ["pseudora", "cgm", "fprg", "rap", "oldrap"] },
  FORMAT_FILTERS.pseudora,
  FORMAT_FILTERS.fprg,
  { name: "RAPTOR Flowchart", extensions: ["rap", "oldrap"] },
];

export function formatOf(name: string): FileFormat {
  return /\.fprg$/i.test(name) ? "fprg" : /\.(rap|oldrap)$/i.test(name) ? "rap" : "pseudora";
}

export interface OpenedFile {
  path: string | null;
  name: string;
  content: string;
  /** The file's bytes, for RAPTOR files (older ones are binary). */
  bytes?: Uint8Array;
}

export async function openFile(): Promise<OpenedFile | null> {
  if (isTauri) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const { invoke } = await import("@tauri-apps/api/core");
    const path = await open({ multiple: false, directory: false, filters: OPEN_FILTERS });
    if (!path || Array.isArray(path)) return null;
    if (formatOf(path) === "rap") {
      const bytes = new Uint8Array(await invoke<ArrayBuffer>("read_binary_file", { path }));
      return { path, name: baseName(path), content: "", bytes };
    }
    const content = await invoke<string>("read_text_file", { path });
    return { path, name: baseName(path), content };
  }
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".pseudora,.cgm,.fprg,.rap,.oldrap,application/json,text/xml";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      if (formatOf(file.name) === "rap") return resolve({ path: null, name: file.name, content: "", bytes: new Uint8Array(await file.arrayBuffer()) });
      resolve({ path: null, name: file.name, content: await file.text() });
    };
    input.click();
  });
}

/**
 * Saves to `path`, or asks for a location when `path` is null. The file's extension picks the
 * format (.pseudora or .fprg); `render` produces the content for it. Returns the path and format used.
 */
export async function saveFile(
  path: string | null,
  suggestedName: string,
  render: (format: FileFormat) => string,
): Promise<{ path: string; format: FileFormat } | null> {
  if (isTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    let target = path;
    if (!target) {
      const { save } = await import("@tauri-apps/plugin-dialog");
      const first = formatOf(suggestedName);
      const all = [FORMAT_FILTERS.pseudora, FORMAT_FILTERS.fprg, FORMAT_FILTERS.rap];
      const filters = [FORMAT_FILTERS[first], ...all.filter((f) => f !== FORMAT_FILTERS[first])];
      target = await save({ defaultPath: suggestedName, filters });
      if (!target) return null;
      if (!/\.(pseudora|fprg|rap)$/i.test(target)) target += `.${first}`;
    }
    const format = formatOf(target);
    await invoke("write_text_file", { path: target, contents: render(format) });
    return { path: target, format };
  }
  const format = formatOf(suggestedName);
  const content = render(format);
  const blob = new Blob([content], { type: format === "pseudora" ? "application/json" : "text/xml" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = suggestedName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return { path: suggestedName, format };
}

export async function confirmDialog(message: string, title = "Pseudora"): Promise<boolean> {
  if (isTauri) {
    const { ask } = await import("@tauri-apps/plugin-dialog");
    return ask(message, { title, kind: "warning", okLabel: "Discard", cancelLabel: "Cancel" });
  }
  return window.confirm(message);
}

export async function showError(message: string): Promise<void> {
  if (isTauri) {
    const { message: msg } = await import("@tauri-apps/plugin-dialog");
    await msg(message, { title: "Pseudora", kind: "error" });
    return;
  }
  window.alert(message);
}

export async function setWindowTitle(title: string): Promise<void> {
  document.title = title;
  if (isTauri) {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().setTitle(title);
  }
}

/** Ask before closing the window when there are unsaved changes. */
export async function guardClose(isDirty: () => boolean): Promise<void> {
  if (isTauri) {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const win = getCurrentWindow();
    await win.onCloseRequested(async (event) => {
      if (isDirty() && !(await confirmDialog("You have unsaved changes. Close Pseudora and discard them?"))) {
        event.preventDefault();
      }
    });
  } else {
    window.addEventListener("beforeunload", (e) => {
      if (isDirty()) e.preventDefault();
    });
  }
}

function baseName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

// ------------------------------------------------------------ code window bridge

const CHANNEL = "pseudora";

export interface CodeWindowMessage {
  program: Program;
  theme: string;
}

/** Main window: open (or focus) the source code window. */
export async function openCodeWindow(): Promise<void> {
  if (isTauri) {
    const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
    const existing = await WebviewWindow.getByLabel("code");
    if (existing) {
      await existing.setFocus();
      return;
    }
    new WebviewWindow("code", { url: "code.html", title: "Pseudora — Source Code", width: 760, height: 680, minWidth: 420, minHeight: 300 });
    return;
  }
  window.open("code.html", "pseudora-code", "width=760,height=680");
}

let bc: BroadcastChannel | null = null;
function channel(): BroadcastChannel {
  bc ??= new BroadcastChannel(CHANNEL);
  return bc;
}

/** Main window: send the current program to the code window. */
export async function publishProgram(program: Program, theme: string): Promise<void> {
  if (isTauri) {
    const { emitTo } = await import("@tauri-apps/api/event");
    await emitTo("code", "program-updated", { program, theme } satisfies CodeWindowMessage).catch(() => {});
  } else {
    channel().postMessage({ type: "program-updated", program, theme });
  }
}

/** Main window: reply to the code window when it asks for the program. */
export async function onCodeWindowReady(handler: () => void): Promise<void> {
  if (isTauri) {
    const { listen } = await import("@tauri-apps/api/event");
    await listen("code-window-ready", handler);
  } else {
    channel().addEventListener("message", (e) => {
      if (e.data?.type === "code-window-ready") handler();
    });
  }
}

/** Code window: subscribe to program updates and ask for the current one. */
export async function subscribeProgram(handler: (msg: CodeWindowMessage) => void): Promise<void> {
  if (isTauri) {
    const { listen, emitTo } = await import("@tauri-apps/api/event");
    await listen<CodeWindowMessage>("program-updated", (e) => handler(e.payload));
    await emitTo("main", "code-window-ready", null);
  } else {
    channel().addEventListener("message", (e) => {
      if (e.data?.type === "program-updated") handler({ program: e.data.program, theme: e.data.theme });
    });
    channel().postMessage({ type: "code-window-ready" });
  }
}

// ------------------------------------------------------------ files used by programs (Open/Read/Write)

const VFS_KEY = "pseudora.files";

function isAbsolute(p: string): boolean {
  return p.startsWith("/") || p.startsWith("\\") || /^[A-Za-z]:[\\/]/.test(p);
}

/** Folder that relative file names refer to: next to the flowchart, or Documents if unsaved. */
export async function resolveDataPath(name: string, flowchartPath: string | null): Promise<string> {
  if (!isTauri || isAbsolute(name)) return name;
  let base: string;
  if (flowchartPath) {
    base = flowchartPath.replace(/[\\/][^\\/]*$/, "");
  } else {
    const { documentDir } = await import("@tauri-apps/api/path");
    base = await documentDir();
  }
  const sep = base.includes("\\") && !base.includes("/") ? "\\" : "/";
  return base.replace(/[\\/]$/, "") + sep + name;
}

function browserFiles(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(VFS_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export async function readDataFile(path: string): Promise<string | undefined> {
  if (isTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    try {
      return await invoke<string>("read_text_file", { path });
    } catch {
      return undefined;
    }
  }
  // In a plain browser there is no file system: files live in this browser's storage.
  return browserFiles()[path];
}

export async function writeDataFile(path: string, content: string): Promise<void> {
  if (isTauri) {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("write_text_file", { path, contents: content });
    return;
  }
  const files = browserFiles();
  files[path] = content;
  localStorage.setItem(VFS_KEY, JSON.stringify(files));
}

// ------------------------------------------------------------ exports (images, code)

/** Asks where to save and writes text or binary data. Returns the file name, or null if canceled. */
export async function exportFile(suggestedName: string, data: string | Blob, filter: { name: string; extensions: string[] }): Promise<string | null> {
  if (isTauri) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const { invoke } = await import("@tauri-apps/api/core");
    let path = await save({ defaultPath: suggestedName, filters: [filter] });
    if (!path) return null;
    const ext = filter.extensions[0];
    if (!path.toLowerCase().endsWith(`.${ext}`)) path += `.${ext}`;
    if (typeof data === "string") {
      await invoke("write_text_file", { path, contents: data });
    } else {
      const bytes = new Uint8Array(await data.arrayBuffer());
      await invoke("write_binary_file", { path, contents: Array.from(bytes) });
    }
    return baseName(path);
  }
  const blob = typeof data === "string" ? new Blob([data], { type: "image/svg+xml" }) : data;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = suggestedName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return suggestedName;
}

/** The running app's version (package.json is the single source; Tauri reads it too). */
export function appVersion(): string {
  return __APP_VERSION__;
}

/** Opens a web page in the user's default browser. */
export async function openExternal(url: string): Promise<void> {
  if (isTauri) {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } else {
    window.open(url, "_blank", "noopener");
  }
}
