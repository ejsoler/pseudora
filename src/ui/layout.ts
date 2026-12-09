// Window layouts: which panels are shown beside the flowchart.

export type PanelName = "vars" | "graphics" | "code" | "console";

export interface LayoutDef {
  id: string;
  label: string;
  panels: PanelName[]; // top to bottom
}

export const LAYOUTS: LayoutDef[] = [
  { id: "chart", label: "Chart Only", panels: [] },
  { id: "vars", label: "Variables", panels: ["vars"] },
  { id: "turtle", label: "Turtle Graphics", panels: ["graphics"] },
  { id: "code", label: "Code", panels: ["code"] },
  { id: "console", label: "Console", panels: ["console"] },
  { id: "vars-console", label: "Variables & Console", panels: ["vars", "console"] },
  { id: "turtle-console", label: "Turtle Graphics & Console", panels: ["graphics", "console"] },
  { id: "code-console", label: "Code & Console", panels: ["code", "console"] },
];

const KEY = "pseudora.layout";
export const DEFAULT_LAYOUT = "vars-console";

export function findLayout(id: string): LayoutDef {
  return LAYOUTS.find((l) => l.id === id) ?? LAYOUTS.find((l) => l.id === DEFAULT_LAYOUT)!;
}

export function loadLayout(): string {
  try {
    const v = localStorage.getItem(KEY);
    if (v && LAYOUTS.some((l) => l.id === v)) return v;
  } catch {
    /* ignore */
  }
  return DEFAULT_LAYOUT;
}

export function saveLayout(id: string): void {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* ignore */
  }
}

/** The closest layout that also shows the given panel (used when a running program needs it). */
export function layoutWith(id: string, panel: "console" | "graphics"): string {
  const current = findLayout(id);
  if (current.panels.includes(panel)) return current.id;
  if (panel === "console") return { chart: "console", vars: "vars-console", turtle: "turtle-console", code: "code-console" }[current.id] ?? current.id;
  return current.panels.includes("console") ? "turtle-console" : "turtle";
}

// ------------------------------------------------------------ thumbnails

function chartGlyph(x: number, w: number): string {
  const cx = x + w / 2;
  return `
    <rect x="${cx - 11}" y="10" width="22" height="7" rx="3.5" fill="var(--start-f)" stroke="var(--start-s)"/>
    <path d="M${cx} 17v5M${cx} 29v5" class="wire"/>
    <rect x="${cx - 12}" y="22" width="24" height="7" fill="var(--declare-f)" stroke="var(--declare-s)"/>
    <polygon points="${cx},34 ${cx + 12},41 ${cx},48 ${cx - 12},41" fill="var(--if-f)" stroke="var(--if-s)"/>
    <path d="M${cx - 12} 41h-6v8M${cx + 12} 41h6v8M${cx - 18} 56v4h36v-4M${cx} 60v6" class="wire"/>
    <polygon points="${cx - 22},49 ${cx - 12},49 ${cx - 14},56 ${cx - 24},56" fill="var(--output-f)" stroke="var(--output-s)"/>
    <polygon points="${cx + 14},49 ${cx + 24},49 ${cx + 22},56 ${cx + 12},56" fill="var(--input-f)" stroke="var(--input-s)"/>`;
}

function panelGlyph(p: PanelName, x: number, y: number, w: number, h: number): string {
  const frame = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" class="pane"/>`;
  const mid = y + h / 2;
  switch (p) {
    case "vars": {
      const rows = Math.max(2, Math.min(4, Math.floor((h - 6) / 9)));
      let out = frame;
      for (let i = 0; i < rows; i++) {
        const ry = y + 5 + i * 9;
        out += `<rect x="${x + 5}" y="${ry}" width="${w * 0.35}" height="5" rx="1" fill="var(--input-s)" opacity="0.85"/><rect x="${x + 8 + w * 0.35}" y="${ry}" width="${w * 0.4}" height="5" rx="1" fill="var(--muted)" opacity="0.45"/>`;
      }
      return out;
    }
    case "graphics":
      return `${frame}<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" fill="#ffffff"/>
        <path d="M${x + w * 0.2} ${mid + 6}l${w * 0.25} -12l${w * 0.2} 10" fill="none" stroke="#e0a100" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
        <polygon points="${x + w * 0.72},${mid - 6} ${x + w * 0.8},${mid + 5} ${x + w * 0.72},${mid + 2} ${x + w * 0.64},${mid + 5}" fill="#22a06b" transform="rotate(90 ${x + w * 0.72} ${mid})"/>`;
    case "code": {
      const colors = ["var(--loop-s)", "var(--declare-s)", "var(--if-s)", "var(--output-s)", "var(--input-s)", "var(--assign-s)"];
      const indents = [0, 1, 1, 2, 1, 0];
      const lens = [0.7, 0.45, 0.55, 0.4, 0.5, 0.3];
      const lines = Math.max(3, Math.min(6, Math.floor((h - 4) / 6)));
      let out = frame;
      for (let i = 0; i < lines; i++) {
        out += `<rect x="${x + 5 + indents[i] * 5}" y="${y + 4 + i * 6}" width="${(w - 14) * lens[i]}" height="3" rx="1" fill="${colors[i]}"/>`;
      }
      return out;
    }
    case "console": {
      const lines = Math.max(2, Math.min(5, Math.floor((h - 6) / 6)));
      let out = frame;
      for (let i = 0; i < lines; i++) {
        const last = i === lines - 1;
        out += `<rect x="${x + 5}" y="${y + 5 + i * 6}" width="${last ? 8 : (w - 14) * [0.75, 0.5, 0.65, 0.4][i % 4]}" height="3" rx="1" fill="${last ? "var(--accent)" : "var(--muted)"}" opacity="${last ? 1 : 0.55}"/>`;
      }
      return out;
    }
  }
}

export function layoutThumbnail(l: LayoutDef): string {
  const W = 120;
  const H = 74;
  const gap = 4;
  const chartW = l.panels.length ? 62 : W;
  let out = `<rect x="0" y="0" width="${chartW}" height="${H}" rx="2" class="pane"/>${chartGlyph(0, chartW)}`;
  if (l.panels.length) {
    const x = chartW + gap;
    const w = W - x;
    const h = (H - gap * (l.panels.length - 1)) / l.panels.length;
    l.panels.forEach((p, i) => (out += panelGlyph(p, x, i * (h + gap), w, h)));
  }
  return `<svg class="layout-thumb" viewBox="-1 -1 ${W + 2} ${H + 2}" aria-hidden="true">${out}</svg>`;
}

// ------------------------------------------------------------ dialog

export function openLayoutPicker(current: string, onPick: (id: string) => void): void {
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `
    <div class="modal layout-modal" role="dialog" aria-modal="true" aria-label="Layout">
      <h2>Layout</h2>
      <p class="help">Choose which panels appear next to the flowchart.</p>
      <div class="layout-grid">${LAYOUTS.map(
        (l) => `<button type="button" class="layout-card${l.id === current ? " current" : ""}" data-layout="${l.id}"${l.id === current ? ' aria-current="true"' : ""}>${layoutThumbnail(l)}<span>${l.label}</span></button>`,
      ).join("")}</div>
      <div class="modal-actions"><button type="button" class="btn" data-act="cancel">Cancel</button></div>
    </div>`;
  document.body.appendChild(backdrop);
  const close = () => {
    backdrop.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
  };
  document.addEventListener("keydown", onKey, true);
  backdrop.addEventListener("mousedown", (e) => {
    if (e.target === backdrop) close();
  });
  backdrop.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-act="cancel"]')) return close();
    const card = t.closest<HTMLElement>("[data-layout]");
    if (card) {
      close();
      onPick(card.dataset.layout!);
    }
  });
  (backdrop.querySelector(".layout-card.current") as HTMLElement | null)?.focus();
}
