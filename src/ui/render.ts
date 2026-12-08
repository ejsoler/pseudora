// Auto-layout and SVG rendering of a structured flowchart.
// Every connector between blocks is a "slot" where a new block can be inserted.
import type { Func, Stmt } from "../core/model";
import { splitNames } from "../core/model";
import { endBlockId, startBlockId } from "../core/interpreter";

const GAP = 38; // connector length between blocks
const H = 40; // height of simple blocks
const DH = 56; // diamond height
const FONT = "13px ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

export interface Slot {
  list: Stmt[];
  index: number;
}

export interface RenderResult {
  svg: string;
  width: number;
  height: number;
  slots: Slot[];
}

interface Layout {
  lw: number; // extent left of the center line
  rw: number; // extent right of the center line
  h: number;
  draw(cx: number, y: number, out: string[]): void;
}

let measureCtx: CanvasRenderingContext2D | null = null;
function textWidth(text: string): number {
  if (!measureCtx) {
    measureCtx = document.createElement("canvas").getContext("2d");
    if (measureCtx) measureCtx.font = FONT;
  }
  return measureCtx ? measureCtx.measureText(text).width : text.length * 7.5;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function blockLabel(s: Stmt): string {
  switch (s.kind) {
    case "declare": {
      const names = splitNames(s.names);
      if (!names.length) return `${s.type} ?`;
      return s.isArray ? `${s.type} Array ${names.map((n) => `${n}[${s.size || "?"}]`).join(", ")}` : `${s.type} ${names.join(", ")}`;
    }
    case "assign":
      return `${s.variable || "?"} = ${s.expression || "?"}`;
    case "input":
      return s.prompt?.trim() ? `Input ${s.prompt} → ${s.variable || "?"}` : `Input ${s.variable || "?"}`;
    case "output":
      return `Output ${s.expression || "?"}`;
    case "if":
    case "while":
    case "do":
      return s.condition || "?";
    case "for": {
      const step = s.step.trim() && s.step.trim() !== "1" ? ` step ${s.step}` : "";
      return `${s.variable || "?"} = ${s.start || "?"} ${s.descending ? "down to" : "to"} ${s.end || "?"}${step}`;
    }
    case "call":
      return `Call ${s.expression || "?"}`;
    case "comment":
      return s.text || "Comment";
    case "forward":
      return `${s.move ? "Move" : "Forward"} ${s.distance || "?"}`;
    case "turn":
      return `Turn ${s.direction} ${s.angle || "?"}°`;
    case "clear":
      return "Clear";
    case "home":
      return "Home";
    case "pen":
      return `Pen ${s.down ? "down" : "up"}, ${s.color || "black"}, ${s.width || "1"}`;
    case "open":
      return `Open ${s.path || "?"} for ${{ read: "reading", write: "writing", append: "appending" }[s.mode]}`;
    case "read":
      return `Read ${s.variable || "?"}`;
    case "write":
      return `Write ${s.expression || "?"}`;
    case "close":
      return "Close file";
    case "breakpoint":
      return s.when?.trim() ? `Breakpoint if ${s.when}` : "Breakpoint";
  }
}

function arrow(x: number, y: number, out: string[], dir: "down" | "right" | "left" = "down"): void {
  const a = 5;
  const pts =
    dir === "down" ? `${x - a},${y - a * 1.6} ${x + a},${y - a * 1.6} ${x},${y}` : dir === "right" ? `${x - a * 1.6},${y - a} ${x - a * 1.6},${y + a} ${x},${y}` : `${x + a * 1.6},${y - a} ${x + a * 1.6},${y + a} ${x},${y}`;
  out.push(`<polygon class="arrow" points="${pts}"/>`);
}

function line(out: string[], pts: [number, number][]): void {
  out.push(`<polyline class="wire" points="${pts.map((p) => p.join(",")).join(" ")}"/>`);
}

function label(out: string[], x: number, y: number, text: string, cls = "label", anchor = "middle"): void {
  out.push(`<text class="${cls}" x="${x}" y="${y}" text-anchor="${anchor}" dominant-baseline="central">${esc(text)}</text>`);
}

export class Renderer {
  slots: Slot[] = [];

  render(func: Func, isMain: boolean): RenderResult {
    this.slots = [];
    const body = this.seq(func.body);
    const startText = isMain ? "Main" : `${func.name}(${func.params.map((p) => `${p.type}${p.isArray ? "[]" : ""} ${p.name}`).join(", ")})`;
    const endText = isMain || func.returnType === "None" ? "End" : `Return ${func.returnVar || "?"}`;
    const sw = Math.max(100, textWidth(startText) + 44);
    const ew = Math.max(100, textWidth(endText) + 44);
    const lw = Math.max(body.lw, sw / 2, ew / 2);
    const rw = Math.max(body.rw, sw / 2, ew / 2);
    const margin = 40;
    const width = lw + rw + margin * 2;
    const cx = margin + lw;
    const out: string[] = [];
    let y = 24;
    this.terminal(out, cx, y, sw, startText, startBlockId(func), "k-start");
    y += H;
    body.draw(cx, y, out);
    y += body.h;
    this.terminal(out, cx, y, ew, endText, endBlockId(func), "k-end");
    y += H + 30;
    return { svg: out.join(""), width, height: y, slots: this.slots };
  }

  private terminal(out: string[], cx: number, y: number, w: number, text: string, id: string, cls: string): void {
    out.push(`<g class="block ${cls}" data-id="${esc(id)}">`);
    out.push(`<rect class="shape" x="${cx - w / 2}" y="${y}" width="${w}" height="${H}" rx="${H / 2}"/>`);
    label(out, cx, y + H / 2, text);
    out.push(`</g>`);
  }

  /** A vertical list of blocks with a slot on every connector. */
  private seq(list: Stmt[]): Layout {
    const items = list.map((s) => this.stmt(s));
    const slotIds = Array.from({ length: list.length + 1 }, (_, i) => this.slots.push({ list, index: i }) - 1);
    const lw = Math.max(14, ...items.map((l) => l.lw));
    const rw = Math.max(14, ...items.map((l) => l.rw));
    const h = items.reduce((a, l) => a + l.h, 0) + GAP * (items.length + 1);
    return {
      lw,
      rw,
      h,
      draw: (cx, y, out) => {
        for (let i = 0; i <= items.length; i++) {
          const hasNext = i < items.length;
          line(out, [
            [cx, y],
            [cx, y + GAP],
          ]);
          if (hasNext) arrow(cx, y + GAP, out);
          out.push(
            `<g class="slot" data-slot="${slotIds[i]}"><rect class="slot-hit" x="${cx - 40}" y="${y + 4}" width="80" height="${GAP - 10}"/><circle class="slot-dot" cx="${cx}" cy="${y + GAP / 2 - 1}" r="8"/><path class="slot-plus" d="M${cx - 4},${y + GAP / 2 - 1}h8M${cx},${y + GAP / 2 - 5}v8"/></g>`,
          );
          y += GAP;
          if (hasNext) {
            items[i].draw(cx, y, out);
            y += items[i].h;
          }
        }
      },
    };
  }

  private stmt(s: Stmt): Layout {
    switch (s.kind) {
      case "if":
        return this.ifLayout(s);
      case "while":
      case "for":
        return this.loopLayout(s);
      case "do":
        return this.doLayout(s);
      default:
        return this.simple(s);
    }
  }

  private open(s: Stmt, out: string[]): void {
    out.push(`<g class="block k-${s.kind}" data-id="${s.id}">`);
  }

  private simple(s: Stmt): Layout {
    const text = blockLabel(s);
    const slant = s.kind === "input" || s.kind === "output" || s.kind === "read" || s.kind === "write" ? 14 : ["forward", "turn", "pen"].includes(s.kind) ? 10 : 0;
    const lines = s.kind === "comment" ? text.split("\n") : [text];
    const tw = Math.max(...lines.map(textWidth));
    const w = Math.max(110, tw + 34 + slant * 2);
    const h = s.kind === "comment" ? Math.max(H, lines.length * 17 + 16) : H;
    return {
      lw: w / 2,
      rw: w / 2,
      h,
      draw: (cx, y, out) => {
        const x = cx - w / 2;
        this.open(s, out);
        switch (s.kind) {
          case "input":
          case "output":
            out.push(`<polygon class="shape" points="${x + slant},${y} ${x + w},${y} ${x + w - slant},${y + h} ${x},${y + h}"/>`);
            break;
          case "declare":
            out.push(`<rect class="shape" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`);
            out.push(`<path class="inner" d="M${x + 7},${y}v${h}M${x},${y + 7}h${w}"/>`);
            break;
          case "call":
            out.push(`<rect class="shape" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`);
            out.push(`<path class="inner" d="M${x + 9},${y}v${h}M${x + w - 9},${y}v${h}"/>`);
            break;
          case "comment":
            out.push(`<path class="shape" d="M${x},${y}h${w - 12}l12,12v${h - 12}h${-w}z"/>`);
            out.push(`<path class="inner" d="M${x + w - 12},${y}v12h12"/>`);
            break;
          case "forward": // arrow pointing ahead
            out.push(`<polygon class="shape" points="${x},${y} ${x + w - 16},${y} ${x + w},${y + h / 2} ${x + w - 16},${y + h} ${x},${y + h}"/>`);
            break;
          case "turn": // chevron
            out.push(`<polygon class="shape" points="${x},${y} ${x + w - 16},${y} ${x + w},${y + h / 2} ${x + w - 16},${y + h} ${x},${y + h} ${x + 14},${y + h / 2}"/>`);
            break;
          case "pen": // pencil
            out.push(`<polygon class="shape" points="${x},${y} ${x + w - 18},${y} ${x + w},${y + h / 2} ${x + w - 18},${y + h} ${x},${y + h}"/>`);
            out.push(`<path class="inner" d="M${x + 9},${y}v${h}M${x + w - 18},${y}v${h}"/>`);
            break;
          case "home": // house
            out.push(`<polygon class="shape" points="${x},${y + 9} ${cx},${y - 3} ${x + w},${y + 9} ${x + w},${y + h} ${x},${y + h}"/>`);
            break;
          case "clear": // rectangle with an eraser band
            out.push(`<rect class="shape" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`);
            out.push(`<path class="inner" d="M${x + w - 14},${y}v${h}M${x + w - 9},${y}v${h}"/>`);
            break;
          case "open": // folder
            out.push(`<path class="shape" d="M${x},${y + h}V${y}h${Math.min(46, w * 0.35)}l7,7H${x + w}V${y + h}z"/>`);
            out.push(`<path class="inner" d="M${x},${y + 7}H${x + w}"/>`);
            break;
          case "close": // sheet with a folded corner
            out.push(`<path class="shape" d="M${x},${y}H${x + w}V${y + h - 12}L${x + w - 12},${y + h}H${x}z"/>`);
            out.push(`<path class="inner" d="M${x + w},${y + h - 12}h-12v12"/>`);
            break;
          case "read":
          case "write": // stored data
            out.push(`<path class="shape" d="M${x + 12},${y}H${x + w}Q${x + w - 14},${y + h / 2} ${x + w},${y + h}H${x + 12}Q${x - 4},${y + h / 2} ${x + 12},${y}z"/>`);
            break;
          case "breakpoint": { // stop sign
            const c = 11;
            out.push(`<polygon class="shape" points="${x + c},${y} ${x + w - c},${y} ${x + w},${y + c} ${x + w},${y + h - c} ${x + w - c},${y + h} ${x + c},${y + h} ${x},${y + h - c} ${x},${y + c}"/>`);
            break;
          }
          default:
            out.push(`<rect class="shape" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`);
        }
        if (lines.length > 1) {
          lines.forEach((t, i) => label(out, cx, y + 8 + 17 * i + 8.5, t));
        } else {
          const dx = s.kind === "declare" ? 3 : s.kind === "turn" ? 6 : s.kind === "forward" || s.kind === "pen" ? -5 : 0;
          const dy = s.kind === "declare" || s.kind === "open" ? 3 : s.kind === "home" ? 2 : 0;
          label(out, cx + dx, y + h / 2 + dy, text);
        }
        out.push(`</g>`);
      },
    };
  }

  private diamond(s: Stmt, cx: number, y: number, w: number, out: string[]): void {
    this.open(s, out);
    out.push(`<polygon class="shape" points="${cx},${y} ${cx + w / 2},${y + DH / 2} ${cx},${y + DH} ${cx - w / 2},${y + DH / 2}"/>`);
    label(out, cx, y + DH / 2, blockLabel(s));
    out.push(`</g>`);
  }

  private ifLayout(s: Stmt & { kind: "if" }): Layout {
    const dw = Math.max(120, textWidth(blockLabel(s)) * 1.25 + 56);
    const left = this.seq(s.else);
    const right = this.seq(s.then);
    const L = Math.max(dw / 2 + 12, left.rw + 22);
    const R = Math.max(dw / 2 + 12, right.rw + 22);
    const bh = Math.max(left.h, right.h);
    const h = DH / 2 + bh + 14;
    return {
      lw: L + left.lw,
      rw: R + right.rw,
      h,
      draw: (cx, y, out) => {
        const arm = y + DH / 2;
        const merge = arm + bh + 14;
        line(out, [
          [cx - dw / 2, arm],
          [cx - L, arm],
          [cx - L, arm],
        ]);
        line(out, [
          [cx + dw / 2, arm],
          [cx + R, arm],
        ]);
        label(out, cx - dw / 2 - 6, arm - 10, "False", "branch", "end");
        label(out, cx + dw / 2 + 6, arm - 10, "True", "branch", "start");
        left.draw(cx - L, arm, out);
        right.draw(cx + R, arm, out);
        line(out, [
          [cx - L, arm + left.h],
          [cx - L, merge],
          [cx + R, merge],
          [cx + R, arm + right.h],
        ]);
        out.push(`<circle class="joint" cx="${cx}" cy="${merge}" r="3.5"/>`);
        this.diamond(s, cx, y, dw, out);
      },
    };
  }

  private loopLayout(s: Stmt & { kind: "while" | "for" }): Layout {
    const text = blockLabel(s);
    const isFor = s.kind === "for";
    const dw = isFor ? Math.max(130, textWidth(text) + 48) : Math.max(120, textWidth(text) * 1.25 + 56);
    const dh = isFor ? 44 : DH;
    const body = this.seq(s.body);
    const LL = Math.max(dw / 2, body.lw) + 26;
    const RR = Math.max(dw / 2, body.rw) + 26;
    const h = dh + body.h + 30;
    return {
      lw: LL,
      rw: RR,
      h,
      draw: (cx, y, out) => {
        const mid = y + dh / 2;
        const bodyEnd = y + dh + body.h;
        const back = bodyEnd + 12;
        const end = back + 18;
        body.draw(cx, y + dh, out);
        label(out, cx + 8, y + dh + 10, "True", "branch", "start");
        // loop back on the left
        line(out, [
          [cx, bodyEnd],
          [cx, back],
          [cx - LL, back],
          [cx - LL, mid],
          [cx - dw / 2, mid],
        ]);
        arrow(cx - dw / 2, mid, out, "right");
        // exit on the right
        line(out, [
          [cx + dw / 2, mid],
          [cx + RR, mid],
          [cx + RR, end],
          [cx, end],
        ]);
        label(out, cx + dw / 2 + 6, mid - 10, isFor ? "Done" : "False", "branch", "start");
        this.open(s, out);
        if (isFor) {
          const k = 16;
          out.push(
            `<polygon class="shape" points="${cx - dw / 2 + k},${y} ${cx + dw / 2 - k},${y} ${cx + dw / 2},${mid} ${cx + dw / 2 - k},${y + dh} ${cx - dw / 2 + k},${y + dh} ${cx - dw / 2},${mid}"/>`,
          );
          label(out, cx, mid, text);
        } else {
          out.push(`<polygon class="shape" points="${cx},${y} ${cx + dw / 2},${mid} ${cx},${y + dh} ${cx - dw / 2},${mid}"/>`);
          label(out, cx, mid, text);
        }
        out.push(`</g>`);
      },
    };
  }

  private doLayout(s: Stmt & { kind: "do" }): Layout {
    const dw = Math.max(120, textWidth(blockLabel(s)) * 1.25 + 56);
    const body = this.seq(s.body);
    const LL = Math.max(dw / 2, body.lw) + 26;
    const top = 10;
    const h = top + body.h + DH;
    return {
      lw: LL,
      rw: Math.max(dw / 2 + 40, body.rw),
      h,
      draw: (cx, y, out) => {
        line(out, [
          [cx, y],
          [cx, y + top],
        ]);
        out.push(`<circle class="joint" cx="${cx}" cy="${y + top / 2}" r="3.5"/>`);
        body.draw(cx, y + top, out);
        const dy = y + top + body.h;
        const mid = dy + DH / 2;
        line(out, [
          [cx - dw / 2, mid],
          [cx - LL, mid],
          [cx - LL, y + top / 2],
          [cx, y + top / 2],
        ]);
        arrow(cx - 4, y + top / 2, out, "right");
        label(out, cx - dw / 2 - 6, mid - 10, "True", "branch", "end");
        label(out, cx + 8, dy + DH + 10, "False", "branch", "start");
        this.diamond(s, cx, dy, dw, out);
      },
    };
  }
}

/** A miniature of a block's real shape, for menus. Uses the same colour classes as the chart. */
export function shapeIcon(kind: Stmt["kind"]): string {
  const W = 30;
  const H = 20;
  let body: string;
  switch (kind) {
    case "declare":
      body = `<rect class="shape" x="1" y="3" width="28" height="14" rx="1.5"/><path class="inner" d="M4.5 3v14M1 6.5h28"/>`;
      break;
    case "assign":
      body = `<rect class="shape" x="1" y="3" width="28" height="14" rx="1.5"/>`;
      break;
    case "input":
    case "output":
      body = `<polygon class="shape" points="6,3 29,3 24,17 1,17"/>`;
      break;
    case "if":
    case "while":
    case "do":
      body = `<polygon class="shape" points="15,1 29,10 15,19 1,10"/>`;
      break;
    case "for":
      body = `<polygon class="shape" points="7,3 23,3 29,10 23,17 7,17 1,10"/>`;
      break;
    case "call":
      body = `<rect class="shape" x="1" y="3" width="28" height="14" rx="1.5"/><path class="inner" d="M5 3v14M25 3v14"/>`;
      break;
    case "comment":
      body = `<path class="shape" d="M1 3h22l6 5v9H1z"/><path class="inner" d="M23 3v5h6"/>`;
      break;
    case "forward":
      body = `<polygon class="shape" points="1,3 21,3 29,10 21,17 1,17"/>`;
      break;
    case "turn":
      body = `<polygon class="shape" points="1,3 21,3 29,10 21,17 1,17 7,10"/>`;
      break;
    case "pen":
      body = `<polygon class="shape" points="1,3 19,3 29,10 19,17 1,17"/><path class="inner" d="M5 3v14M19 3v14"/>`;
      break;
    case "home":
      body = `<polygon class="shape" points="1,8 15,1 29,8 29,18 1,18"/>`;
      break;
    case "clear":
      body = `<rect class="shape" x="1" y="3" width="28" height="14" rx="1.5"/><path class="inner" d="M21 3v14M24.5 3v14"/>`;
      break;
    case "open":
      body = `<path class="shape" d="M1 18V3h10l3 3h15v12z"/><path class="inner" d="M1 6h28"/>`;
      break;
    case "close":
      body = `<path class="shape" d="M1 3h28v9l-6 6H1z"/><path class="inner" d="M29 12h-6v6"/>`;
      break;
    case "read":
    case "write":
      body = `<path class="shape" d="M7 3h22q-6 7 0 14H7q-9-7 0-14z"/>`;
      break;
    case "breakpoint":
      body = `<polygon class="shape" points="10,1 20,1 27,6 27,14 20,19 10,19 3,14 3,6"/>`;
      break;
  }
  return `<svg class="shape-icon k-${kind}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${body}</svg>`;
}
