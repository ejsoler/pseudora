// Custom block colours. Stored separately for the light and the dark theme, applied as
// CSS variable overrides on top of the built-in palette.
import type { StmtKind } from "../core/model";
import { openDialog } from "./dialogs";
import { shapeIcon } from "./render";

type Mode = "light" | "dark";
type Scheme = Record<string, string>; // "--declare-f" -> "#fff4c7"
interface Stored {
  light: Scheme;
  dark: Scheme;
}

const KEY = "codigram.scheme";

/** Block families that share a colour, with a representative shape for the preview. */
export const GROUPS: { token: string; label: string; icon: StmtKind | "start" }[] = [
  { token: "start", label: "Start / End", icon: "start" },
  { token: "declare", label: "Declare", icon: "declare" },
  { token: "assign", label: "Assign", icon: "assign" },
  { token: "input", label: "Input", icon: "input" },
  { token: "output", label: "Output", icon: "output" },
  { token: "if", label: "If", icon: "if" },
  { token: "loop", label: "While / For / Do", icon: "for" },
  { token: "call", label: "Call", icon: "call" },
  { token: "comment", label: "Comment", icon: "comment" },
  { token: "turtle", label: "Turtle graphics", icon: "forward" },
  { token: "file", label: "Open / Close / Read", icon: "read" },
  { token: "write", label: "Write", icon: "write" },
  { token: "bp", label: "Breakpoint", icon: "breakpoint" },
];

const PRESETS: { name: string; build: (mode: Mode) => Scheme }[] = [
  { name: "Default", build: () => ({}) },
  {
    name: "Monochrome (good for printing)",
    build: (mode) => {
      const s: Scheme = {};
      for (const g of GROUPS) {
        s[`--${g.token}-f`] = mode === "light" ? "#ffffff" : "#1d2129";
        s[`--${g.token}-s`] = mode === "light" ? "#303540" : "#c9ced8";
      }
      return s;
    },
  },
  {
    name: "Vivid",
    build: (mode) => {
      const hues: Record<string, number> = { start: 220, declare: 48, assign: 28, input: 210, output: 145, if: 350, loop: 265, call: 178, comment: 0, turtle: 95, file: 195, write: 232, bp: 4 };
      const s: Scheme = {};
      for (const g of GROUPS) {
        const h = hues[g.token];
        const sat = g.token === "comment" || g.token === "start" ? 12 : 85;
        s[`--${g.token}-f`] = hslHex(h, sat, mode === "light" ? 80 : 26);
        s[`--${g.token}-s`] = hslHex(h, sat, mode === "light" ? 38 : 66);
      }
      return s;
    },
  },
];

function hslHex(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function load(): Stored {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v && typeof v === "object") return { light: v.light ?? {}, dark: v.dark ?? {} };
  } catch {
    /* ignore */
  }
  return { light: {}, dark: {} };
}

function save(s: Stored): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

export function effectiveMode(): Mode {
  const forced = document.documentElement.dataset.theme;
  if (forced === "light" || forced === "dark") return forced;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

let applied: string[] = [];

function applyOverrides(scheme: Scheme): void {
  const root = document.documentElement.style;
  for (const k of applied) root.removeProperty(k);
  applied = Object.keys(scheme);
  for (const [k, v] of Object.entries(scheme)) root.setProperty(k, v);
}

/** Applies the saved colours for the theme currently shown. Call after any theme change. */
export function applyScheme(): void {
  applyOverrides(load()[effectiveMode()]);
}

matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyScheme);

function toHex(color: string): string {
  const c = color.trim();
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(c)) return "#" + [...c.slice(1)].map((x) => x + x).join("").toLowerCase();
  const m = /rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(c);
  return m ? "#" + m.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, "0")).join("") : "#000000";
}

function startIcon(): string {
  return `<svg class="shape-icon k-start" viewBox="0 0 30 20" width="30" height="20" aria-hidden="true"><rect class="shape" x="1" y="3" width="28" height="14" rx="7"/></svg>`;
}

export function openSchemeEditor(onChanged: () => void): void {
  const mode = effectiveMode();
  const stored = load();
  const original = { ...stored[mode] };
  let working: Scheme = { ...original };

  const current = (token: string, part: "f" | "s") => {
    const key = `--${token}-${part}`;
    return toHex(working[key] ?? getComputedStyle(document.documentElement).getPropertyValue(key));
  };

  const rows = () =>
    GROUPS.map(
      (g) => `<tr data-token="${g.token}">
        <td class="preview">${g.icon === "start" ? startIcon() : shapeIcon(g.icon)}</td>
        <td>${g.label}</td>
        <td><input type="color" data-part="f" value="${current(g.token, "f")}" aria-label="${g.label} fill"></td>
        <td><input type="color" data-part="s" value="${current(g.token, "s")}" aria-label="${g.label} border"></td>
      </tr>`,
    ).join("");

  openDialog({
    title: "Color scheme",
    help: `Choose the colours of each kind of block. Changes apply to the ${mode} theme; switch the theme to edit the other one.`,
    wide: true,
    bodyHtml: `
      <label class="field"><span>Start from a preset</span>
        <select id="f-preset"><option value="">—</option>${PRESETS.map((p, i) => `<option value="${i}">${p.name}</option>`).join("")}</select>
      </label>
      <table class="scheme-table">
        <thead><tr><th></th><th>Block</th><th>Fill</th><th>Border</th></tr></thead>
        <tbody>${rows()}</tbody>
      </table>`,
    okLabel: "Save",
    onMount: (root) => {
      const body = root.querySelector(".scheme-table tbody") as HTMLElement;
      body.addEventListener("input", (e) => {
        const input = e.target as HTMLInputElement;
        const token = input.closest("tr")!.dataset.token!;
        working[`--${token}-${input.dataset.part}`] = input.value;
        applyOverrides(working);
      });
      (root.querySelector("#f-preset") as HTMLSelectElement).addEventListener("change", (e) => {
        const i = (e.target as HTMLSelectElement).value;
        if (i === "") return;
        working = PRESETS[Number(i)].build(mode);
        applyOverrides(working);
        body.innerHTML = rows();
      });
    },
    onCancel: () => applyOverrides(original),
    onOk: () => {
      // Keep only real changes, so future default colours still come through.
      applyOverrides({});
      const defaults = getComputedStyle(document.documentElement);
      const clean: Scheme = {};
      for (const [k, v] of Object.entries(working)) if (toHex(defaults.getPropertyValue(k)) !== toHex(v)) clean[k] = v;
      stored[mode] = clean;
      save(stored);
      applyOverrides(clean);
      onChanged();
      return null;
    },
  });
}
