// "Check for Updates": compares this version with the latest GitHub release and
// sends the user to the download page. Nothing is downloaded or installed here.
import { compareVersions, fetchLatestRelease, RELEASES_PAGE, type ReleaseInfo } from "../core/updates";
import { appVersion, openExternal } from "../platform";
import { esc, openDialog } from "./dialogs";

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

/** Markdown release notes → short plain text for the dialog. */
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
const saveAuto = (root: HTMLElement) => set(AUTO_KEY, (root.querySelector("#f-auto") as HTMLInputElement).checked ? "1" : "0");

function showAvailable(release: ReleaseInfo, onClose: () => void): void {
  const notes = plainNotes(release.notes);
  openDialog({
    title: "Update available",
    bodyHtml: `
      <p>A new version of Pseudora is available: <strong>${esc(release.version)}</strong>. You have version ${esc(appVersion())}.</p>
      ${notes ? `<div class="update-notes">${esc(notes)}</div>` : ""}
      <p class="help">Download opens the release page in your browser. Install the new version over this one; your flowcharts are not affected.</p>
      ${autoCheckbox()}`,
    okLabel: "Download",
    cancelLabel: "Later",
    wide: true,
    onCancel: onClose,
    onOk: (root) => {
      saveAuto(root);
      void openExternal(release.url);
      onClose();
      return null;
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
  let release: ReleaseInfo;
  try {
    release = await fetchLatestRelease();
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
  if (compareVersions(release.version, appVersion()) > 0) {
    hooks.onResult(release.version);
    showAvailable(release, () => set(NOTIFIED_KEY, release.version));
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
  // A version already found stays visible on the toolbar without asking GitHub again.
  if (notified && compareVersions(notified, appVersion()) > 0) hooks.onResult(notified);
  if (Date.now() - last < DAY) return;
  let release: ReleaseInfo;
  try {
    release = await fetchLatestRelease();
  } catch {
    return;
  }
  set(LAST_KEY, String(Date.now()));
  if (compareVersions(release.version, appVersion()) <= 0) {
    hooks.onResult(null);
    return;
  }
  hooks.onResult(release.version);
  if (notified !== release.version && canShowDialog()) showAvailable(release, () => set(NOTIFIED_KEY, release.version));
}
