// Updates, the way the Penumbra app does them. Pseudora asks GitHub for the newest release shortly
// after it starts and twice a day. Nothing pops up: a newer version only changes the toolbar button.
// The Updates window shows what is new and lets the user download the installer (to the Downloads
// folder, checked against its SHA-256) and open it. The builds are not signed by Apple or Microsoft,
// so the app cannot replace itself; the user finishes the install.
import { compareVersions, fetchLatestRelease, releaseNotesText } from "../core/updates";
import { appVersion, isTauri, openExternal } from "../platform";
import { esc, openDialog } from "./dialogs";

const SETTINGS_KEY = "pseudora.updates";
const LEGACY_AUTO_KEY = "pseudora.updates.auto"; // written by 0.1.2 to 0.1.4
const FIRST_CHECK_MS = 8000;
const CHECK_EVERY_MS = 12 * 60 * 60 * 1000;

export interface UpdateInfo {
  current: string;
  available: boolean;
  version?: string;
  url?: string;
  notes?: string;
  publishedAt?: string | null;
  file?: { name: string; size: number } | null;
}

export interface UpdateSettings {
  auto: boolean;
  /** A version the user chose to skip: the toolbar button does not light up for it. */
  skipped: string;
}

interface DownloadState {
  phase: "idle" | "downloading" | "done" | "error";
  got: number;
  total: number;
  file: string;
  error: string;
}

export interface UpdateState {
  settings: UpdateSettings;
  info: UpdateInfo | null;
  checking: boolean;
  error: string;
  download: DownloadState;
}

/** What the desktop app (or, for trying the window in a browser, GitHub directly) can do. */
interface Host {
  check(): Promise<UpdateInfo>;
  download?(): Promise<string>;
  cancel?(): Promise<void>;
  install?(file: string): Promise<void>;
  reveal?(): Promise<void>;
}

// ---------------------------------------------------------------- hosts

let hostPromise: Promise<Host> | null = null;
function getHost(): Promise<Host> {
  hostPromise ??= isTauri ? tauriHost() : Promise.resolve(webHost);
  return hostPromise;
}

async function tauriHost(): Promise<Host> {
  const { invoke } = await import("@tauri-apps/api/core");
  const { listen } = await import("@tauri-apps/api/event");
  await listen<{ got: number; total: number }>("update:progress", (e) => setDownload({ got: e.payload.got, total: e.payload.total || state.download.total }));
  return {
    check: () => invoke<UpdateInfo>("update_check"),
    download: () => invoke<string>("update_download"),
    cancel: () => invoke("update_cancel"),
    install: async (file) => void (await invoke("update_install", { file })),
    reveal: () => invoke("update_reveal"),
  };
}

/** In a browser there is no installer to download: it can only tell that a newer version exists. */
const webHost: Host = {
  async check() {
    const r = await fetchLatestRelease();
    return { current: appVersion(), available: compareVersions(r.version, appVersion()) > 0, version: r.version, url: r.url, notes: r.notes, file: null };
  },
};

// ---------------------------------------------------------------- state

function loadSettings(): UpdateSettings {
  const legacyOff = safeGet(LEGACY_AUTO_KEY) === "0";
  try {
    return { auto: !legacyOff, skipped: "", ...JSON.parse(safeGet(SETTINGS_KEY) || "{}") };
  } catch {
    return { auto: !legacyOff, skipped: "" };
  }
}
function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

let state: UpdateState = {
  settings: loadSettings(),
  info: null,
  checking: false,
  error: "",
  download: { phase: "idle", got: 0, total: 0, file: "", error: "" },
};
const listeners = new Set<(s: UpdateState) => void>();
function set(patch: Partial<UpdateState>): void {
  state = { ...state, ...patch };
  listeners.forEach((l) => l(state));
}
const setDownload = (patch: Partial<DownloadState>) => set({ download: { ...state.download, ...patch } });

/** Runs `fn` now and after every change. Returns a function that stops it. */
export function subscribeUpdates(fn: (s: UpdateState) => void): () => void {
  listeners.add(fn);
  fn(state);
  return () => listeners.delete(fn);
}

/** True when the toolbar button should say there is an update. */
export const updateWaiting = (s: UpdateState): boolean => !!s.info?.available && s.info.version !== s.settings.skipped;

const cleanError = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, "");

export function setUpdateSettings(patch: Partial<UpdateSettings>): void {
  const settings = { ...state.settings, ...patch };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable */
  }
  set({ settings });
  if (patch.auto) void checkForUpdates();
}

export async function checkForUpdates(): Promise<void> {
  if (state.checking) return;
  set({ checking: true, error: "" });
  try {
    const info = await (await getHost()).check();
    // A new version starts from a clean download state.
    if (info.version !== state.info?.version) setDownload({ phase: "idle", got: 0, total: 0, file: "", error: "" });
    set({ info });
  } catch (e) {
    set({ error: cleanError(e) });
  } finally {
    set({ checking: false });
  }
}

async function downloadUpdate(): Promise<void> {
  const host = await getHost();
  if (!host.download || state.download.phase === "downloading") return;
  setDownload({ phase: "downloading", got: 0, total: state.info?.file?.size ?? 0, error: "" });
  try {
    const file = await host.download();
    setDownload({ phase: "done", file, got: state.download.total });
  } catch (e) {
    setDownload({ phase: "error", error: cleanError(e) });
  }
}

async function installUpdate(): Promise<void> {
  try {
    await (await getHost()).install?.(state.download.file);
  } catch (e) {
    setDownload({ phase: "error", error: cleanError(e) });
  }
}

let started = false;
/** Starts the quiet background check (once): shortly after launch, then twice a day. */
export function startUpdateChecks(): void {
  if (started) return;
  started = true;
  const tick = () => {
    if (state.settings.auto) void checkForUpdates();
  };
  setTimeout(tick, FIRST_CHECK_MS);
  setInterval(tick, CHECK_EVERY_MS);
}

// ---------------------------------------------------------------- the Updates window

const mb = (n: number) => `${(n / 1e6).toFixed(n >= 1e8 ? 0 : 1)} MB`;
const isMac = () => /Mac/i.test(navigator.userAgent) && !/iPhone|iPad/i.test(navigator.userAgent);
const isWindows = () => /Windows/i.test(navigator.userAgent);

function installHint(): string {
  if (isMac()) return "Opens the disk image. Quit Pseudora, then drag the new version to Applications to replace the old one. macOS may block it the first time: see the last lesson of the tutorial.";
  if (isWindows()) return "Pseudora closes so the installer can replace it. Your flowcharts and settings are kept.";
  return "Your flowcharts and settings are kept.";
}

function statusHtml(s: UpdateState): string {
  const { info, download: d, settings } = s;
  if (s.error) return `<p class="update-error">Couldn't check: ${esc(s.error)}</p>`;
  if (!info) return `<p class="muted">${s.checking ? "Checking…" : "Not checked yet."}</p>`;
  if (!info.available) return "<p>You're up to date.</p>";
  const skipped = settings.skipped === info.version;
  const pct = d.total ? Math.min(100, Math.round((d.got / d.total) * 100)) : 0;
  const date = info.publishedAt ? ` · released ${esc(new Date(info.publishedAt).toLocaleDateString("en-US"))}` : "";
  const size = info.file ? ` · ${mb(info.file.size)}` : "";
  const btn = (act: string, label: string, cls = "", title = "") => `<button type="button" class="btn small ${cls}" data-act="${act}"${title ? ` title="${esc(title)}"` : ""}>${label}</button>`;
  const canDownload = !!info.file && isTauri;
  return `
    <h3>Pseudora ${esc(info.version ?? "")} is available</h3>
    <p class="muted small">You have ${esc(info.current)}${date}${size}${skipped ? " · you skipped this version" : ""}</p>
    ${
      d.phase === "downloading"
        ? `<div class="update-progress"><progress class="update-bar" value="${pct}" max="100"></progress><span class="muted small">${d.total ? `${mb(d.got)} of ${mb(d.total)}` : "Starting…"}</span></div>`
        : ""
    }
    ${d.phase === "done" ? `<p class="muted small">Saved to your Downloads folder. ${esc(installHint())}</p>` : ""}
    ${d.phase === "error" ? `<p class="update-error small">${esc(d.error)}</p>` : ""}
    ${!isTauri ? `<p class="muted small">Downloads need the desktop app. Get the new version from the release page.</p>` : !info.file ? `<p class="muted small">This release has no installer for this computer. Get it from the release page.</p>` : ""}
    <div class="update-actions">
      ${canDownload && (d.phase === "idle" || d.phase === "error") ? btn("download", d.phase === "error" ? "Try again" : "Download", "primary", info.file?.name) : ""}
      ${canDownload && d.phase === "downloading" ? btn("cancel", "Cancel") : ""}
      ${canDownload && d.phase === "done" ? btn("install", isMac() ? "Open installer" : "Install", "primary") : ""}
      ${canDownload && d.phase === "done" ? btn("reveal", "Show in folder") : ""}
      ${btn("release", "Release page")}
      <span class="update-spacer"></span>
      ${skipped ? btn("unskip", "Show the toolbar highlight again", "ghost") : btn("skip", "Skip this version", "ghost", "Stop highlighting the toolbar button until the next version")}
    </div>`;
}

function contentHtml(s: UpdateState): string {
  const { info, settings } = s;
  const notes = info?.available && info.notes ? releaseNotesText(info.notes) : "";
  return `
    <div class="updates-head">
      <p class="muted">You have Pseudora <span class="mono">${esc(info?.current ?? appVersion())}</span>.</p>
      <button type="button" class="btn small" data-act="check"${s.checking ? " disabled" : ""}>${s.checking ? "Checking…" : "Check now"}</button>
    </div>
    <section class="update-card">${statusHtml(s)}</section>
    ${notes ? `<section class="update-card"><h4>What's new in ${esc(info?.version ?? "")}</h4><div class="update-notes">${esc(notes)}</div></section>` : ""}
    <label class="field check"><input id="f-auto" type="checkbox"${settings.auto ? " checked" : ""}><span>Check for updates automatically <span class="muted">(asks GitHub for the latest release twice a day; nothing else is sent)</span></span></label>`;
}

/** Opens the Updates window (from the toolbar button). */
export function openUpdates(): void {
  openDialog({
    title: "Updates",
    bodyHtml: '<div class="updates-body"></div>',
    okLabel: "Close",
    cancelLabel: null,
    wide: true,
    onOk: () => null,
    onMount: (root) => {
      const body = root.querySelector(".updates-body") as HTMLElement;
      const stop = subscribeUpdates((s) => {
        if (!root.isConnected) return stop();
        body.innerHTML = contentHtml(s);
      });
      body.addEventListener("click", (e) => {
        const act = (e.target as HTMLElement).closest<HTMLElement>("[data-act]")?.dataset.act;
        if (!act) return;
        if (act === "check") void checkForUpdates();
        else if (act === "download") void downloadUpdate();
        else if (act === "cancel") void getHost().then((h) => h.cancel?.());
        else if (act === "install") void installUpdate();
        else if (act === "reveal") void getHost().then((h) => h.reveal?.());
        else if (act === "release" && state.info?.url) void openExternal(state.info.url);
        else if (act === "skip") setUpdateSettings({ skipped: state.info?.version ?? "" });
        else if (act === "unskip") setUpdateSettings({ skipped: "" });
      });
      body.addEventListener("change", (e) => {
        if ((e.target as HTMLElement).id === "f-auto") setUpdateSettings({ auto: (e.target as HTMLInputElement).checked });
      });
      if (!state.info && !state.checking) void checkForUpdates();
    },
  });
}
