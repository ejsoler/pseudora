// Turns the flowchart into a standalone image: SVG (vector) or PNG (bitmap).
import type { Func } from "../core/model";
import { Renderer } from "./render";

// Presentation properties copied from the live CSS into the exported file,
// so it looks the same without the app's stylesheet.
const PROPS = [
  "fill",
  "stroke",
  "stroke-width",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-anchor",
  "dominant-baseline",
];

export interface ChartImage {
  svg: string;
  width: number;
  height: number;
}

/** Renders a clean copy of the chart (no + markers, no selection) with inline styles. */
export function chartSvg(func: Func, isMain: boolean): ChartImage {
  const r = new Renderer().render(func, isMain);
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-100000px;top:0;pointer-events:none;";
  host.innerHTML = `<svg class="chart" xmlns="http://www.w3.org/2000/svg" width="${r.width}" height="${r.height}" viewBox="0 0 ${r.width} ${r.height}"><g class="root">${r.svg}</g></svg>`;
  document.body.appendChild(host);
  try {
    const svg = host.querySelector("svg")!;
    svg.querySelectorAll(".slot").forEach((el) => el.remove());
    // Read every element's style first: removing a parent's class would change its children's styles.
    const elements = [...svg.querySelectorAll("g.root *")];
    const styles = elements.map((el) => {
      const cs = getComputedStyle(el);
      return PROPS.map((p) => `${p}:${cs.getPropertyValue(p)}`).join(";");
    });
    elements.forEach((el, i) => {
      el.setAttribute("style", styles[i]);
      el.removeAttribute("class");
      el.removeAttribute("data-id");
    });
    svg.querySelectorAll("[class]").forEach((el) => el.removeAttribute("class"));
    const bg = getComputedStyle(document.documentElement).getPropertyValue("--canvas").trim() || "#ffffff";
    svg.insertAdjacentHTML("afterbegin", `<rect width="100%" height="100%" fill="${bg}"/>`);
    svg.removeAttribute("class");
    const xml = new XMLSerializer().serializeToString(svg);
    return { svg: `<?xml version="1.0" encoding="UTF-8"?>\n${xml}`, width: r.width, height: r.height };
  } finally {
    host.remove();
  }
}

/** Rasterises the SVG. `scale` 2 gives a sharp image on high-density screens and in documents. */
export async function chartPng(img: ChartImage, scale = 2): Promise<Blob> {
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(img.svg);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(img.width * scale);
  canvas.height = Math.ceil(img.height * scale);
  const g = canvas.getContext("2d")!;
  g.scale(scale, scale);
  g.drawImage(image, 0, 0, img.width, img.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not create the image."))), "image/png"));
}

/** Copies a PNG to the system clipboard. Must be called from a click handler. */
export async function copyPng(blob: Promise<Blob>): Promise<void> {
  if (!navigator.clipboard || typeof ClipboardItem === "undefined") {
    throw new Error("This system does not allow copying images. Use Export Image instead.");
  }
  // Passing the promise keeps the click's permission while the image is being made (Safari/WebKit).
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}
