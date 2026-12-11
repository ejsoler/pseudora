// "Check for Updates". In the desktop app a new version is downloaded, checked against the
// release signature, installed and the app restarts, all from the dialog. In a browser (or if the
// automatic install is not possible) the dialog sends the user to the release page instead.
import { compareVersions, fetchLatestRelease, RELEASES_PAGE, type ReleaseInfo } from "../core/updates";
import { appVersion, isTauri, openExternal } from "../platform";
import { esc, KEEP_OPEN, openDialog } from "./dialogs";

const AUTO_KEY = "pseudora.updates.auto";
const LAST_KEY = "pseudora.updates.lastCheck";
const NOTIFIED_KEY = "pseudora.updates.notified";
const DAY = 24 * 60 * 60 * 1000;

function get(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function set(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
}

export const autoCheckEnabled = () => get(AUTO_KEY) !== "0";

/** A newer version. `install` is present when the app can install it by itself. */
export interface FoundUpdate {
  version: string;
  notes: string;
  url: string;
  install?: (onProgress: (done: number, total: number | null) => void) => Promise<void>;
}

/** Asks for the newest version. Returns null when this one is up to date. */
async function findUpdate(): Promise<FoundUpdate | null> {
  if (isTauri) {
    try {
      const { check } = await import("@tauri-apps/plugin-updater");
      const update = await check();
      if (!update) return null;
      return {
        version: update.version,
        notes: update.body ?? "",
        url: RELEASES_PAGE,
        install: async (onProgress) => {
          let done = 0;
          let total: number | null = null;
          await update.downloadAndInstall((event) => {
            if (event.event === "Started") total = event.data.contentLength ?? null;
            else if (event.event === "Progress") {
              done += event.data.chunkLength;
              onProgress(done, total);
            } else if (event.event === "Finished") onProgress(total ?? done, total);
          });
          const { relaunch } = await import("@tauri-apps/plugin-process");
          await relaunch();
        },
      };
    } catch {
      // The updater could not answer (no signed release yet, offline): ask GitHub so the user still hears about it.
    }
  }
  const release: ReleaseInfo = await fetchLatestRelease();
  if (compareVersions(release.version, appVersion()) <= 0) return null;
  return { version: release.version, notes: release.notes, url: release.url };
}

/** Markdown release notes to short plain text for the dialog. */
function plainNotes(md: string): string {
  const text = md
    .replace(/\r/g, "")
    .replace(/\*\*|`/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#+\s*/gm, "")
    .replace(/^\|.*\|$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text.length > 900 ? text.slice(0, 900).trimEnd() + "…" : text;
}

const autoCheckbox = () =>
  `<label class="field check"><input id="f-auto" type="checkbox"${autoCheckEnabled() ? " checked" : ""}><span>Check for updates when Pseudora starts</span></label>`;
const saveAuto = (root: HTMLElement) => {
  const box = root.querySelector("#f-auto") as HTMLInputElement | null;
  if (box) set(AUTO_KEY, box.checked ? "1" : "0");
};

const megabytes = (n: number) => (n / 1048576).toFixed(1);

/** Shows the progress of the download and installation inside the open dialog. */
async function runInstall(root: HTMLElement, found: FoundUpdate, setInstalling: (on: boolean) => void): Promise<void> {
  const body = root.querySelector(".modal-body") as HTMLElement;
  const status = root.querySelector(".update-status") as HTMLElement;
  const bar = root.querySelector(".update-bar") as HTMLProgressElement;
  const actions = root.querySelector(".modal-actions") as HTMLElement;
  body.classList.add("installing");
  actions.hidden = true;
  status.textContent = "Downloading the update…";
  try {
    await found.install!((done, total) => {
      if (total) {
        bar.max = total;
        bar.value = done;
        status.textContent = done >= total ? "Installing…" : `Downloading the update… ${Math.round((done / total) * 100)}% (${megabytes(done)} of ${megabytes(total)} MB)`;
      } else status.textContent = `Downloading the update… ${megabytes(done)} MB`;
    });
    status.textContent = "Restarting Pseudora…";
  } catch (e) {
    setInstalling(false);
    body.classList.remove("installing");
    bar.hidden = true;
    status.textContent = `Pseudora could not install the update by itself (${(e as Error).message}). You can download it from the release page instead.`;
    status.classList.add("failed");
    actions.hidden = false;
    const ok = actions.querySelector(".btn.primary") as HTMLButtonElement;
    ok.textContent = "Open releases page";
    ok.onclick = (ev) => {
      ev.preventDefault();
      void openExternal(found.url);
      (root.closest(".modal-backdrop") as HTMLElement).remove();
    };
  }
}

function showAvailable(found: FoundUpdate, onClosed: () => void): void {
  const notes = plainNotes(found.notes);
  const auto = !!found.install;
  let installing = false;
  openDialog({
    title: "Update available",
    bodyHtml: `
      <p>A new version of Pseudora is available: <strong>${esc(found.version)}</strong>. You have version ${esc(appVersion())}.</p>
      ${notes ? `<div class="update-notes">${esc(notes)}</div>` : ""}
      <div class="update-progress" aria-live="polite">
        <progress class="update-bar" value="0" max="1"></progress>
        <p class="update-status"></p>
      </div>
      <p class="help update-help">${
        auto
          ? "Install downloads the update, installs it and restarts Pseudora. Your flowcharts are not affected, so save any open work first."
          : "Download opens the release page in your browser. Install the new version over this one; your flowcharts are not affected."
      }</p>
      ${autoCheckbox()}`,
    okLabel: auto ? "Install and restart" : "Download",
    cancelLabel: "Later",
    wide: true,
    canCancel: () => !installing,
    onCancel: onClosed,
    onOk: (root) => {
      saveAuto(root);
      if (!found.install) {
        void openExternal(found.url);
        onClosed();
        return null;
      }
      installing = true;
      onClosed();
      void runInstall(root, found, (on) => (installing = on));
      return KEEP_OPEN;
    },
    onMount: (root) => root.querySelector("#f-auto")!.addEventListener("change", () => saveAuto(root)),
  });
}

export interface UpdateHooks {
  /** Called with the newer version when one exists (or null when up to date). */
  onResult: (newer: string | null) => void;
}

/** The toolbar's "Check for Updates": always shows an answer. */
export async function checkForUpdatesNow(hooks: UpdateHooks): Promise<void> {
  let found: FoundUpdate | null;
  try {
    found = await findUpdate();
  } catch (e) {
    openDialog({
      title: "Check for updates",
      bodyHtml: `<p>Pseudora could not reach GitHub to check for updates. Check your internet connection and try again.</p>
        <p class="help">${esc((e as Error).message)}</p>`,
      okLabel: "Open releases page",
      cancelLabel: "Close",
      onOk: () => {
        void openExternal(RELEASES_PAGE);
        return null;
      },
    });
    return;
  }
  set(LAST_KEY, String(Date.now()));
  if (found) {
    hooks.onResult(found.version);
    const version = found.version;
    showAvailable(found, () => set(NOTIFIED_KEY, version));
  } else {
    hooks.onResult(null);
    openDialog({
      title: "Check for updates",
      bodyHtml: `<p>You have the latest version of Pseudora (${esc(appVersion())}).</p>${autoCheckbox()}`,
      cancelLabel: null,
      onOk: (root) => {
        saveAuto(root);
        return null;
      },
    });
  }
}

/**
 * The quiet check when the app starts: at most once a day, never shows errors, and opens the
 * dialog only the first time a given version is found. After that, only the toolbar shows it.
 */
export async function checkForUpdatesOnStart(hooks: UpdateHooks, canShowDialog: () => boolean): Promise<void> {
  if (!autoCheckEnabled()) return;
  const notified = get(NOTIFIED_KEY);
  const last = Number(get(LAST_KEY)) || 0;
  // A version already found stays visible on the toolbar without asking again.
  if (notified && compareVersions(notified, appVersion()) > 0) hooks.onResult(notified);
  if (Date.now() - last < DAY) return;
  let found: FoundUpdate | null;
  try {
    found = await findUpdate();
  } catch {
    return;
  }
  set(LAST_KEY, String(Date.now()));
  if (!found) {
    hooks.onResult(null);
    return;
  }
  hooks.onResult(found.version);
  const version = found.version;
  if (notified !== version && canShowDialog()) showAvailable(found, () => set(NOTIFIED_KEY, version));
}
