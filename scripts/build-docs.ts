// Builds the tutorial web pages in docs/ from the same lessons the app shows.
// Run with: npm run docs
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LESSONS, SHOTS, type TutorialLang } from "../src/ui/tutorial-content";
import { EXAMPLES } from "../src/ui/examples";
import { shapeIcon } from "../src/ui/render";
import type { StmtKind } from "../src/core/model";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "docs");

// Block colors of the light theme (same as src/styles.css).
const COLORS: Record<string, [string, string]> = {
  declare: ["#fff4c7", "#c49a17"],
  assign: ["#ffe3c8", "#d97a26"],
  input: ["#d9ecff", "#3a80c9"],
  output: ["#d7f4e3", "#2f9e63"],
  if: ["#fde2e5", "#d1506a"],
  while: ["#ece4ff", "#7a5bd6"],
  for: ["#ece4ff", "#7a5bd6"],
  do: ["#ece4ff", "#7a5bd6"],
  call: ["#d6f3f2", "#22948f"],
  comment: ["#f3f3f3", "#9a9a9a"],
  forward: ["#e5f5cf", "#5f9419"],
  turn: ["#e5f5cf", "#5f9419"],
  pen: ["#e5f5cf", "#5f9419"],
  home: ["#e5f5cf", "#5f9419"],
  clear: ["#e5f5cf", "#5f9419"],
  open: ["#daf0fb", "#2785b8"],
  close: ["#daf0fb", "#2785b8"],
  read: ["#daf0fb", "#2785b8"],
  write: ["#e2e7fd", "#4f63c9"],
  breakpoint: ["#ffdcd9", "#d63c35"],
};

const NAMES: Record<string, string> = { declare: "Declare", assign: "Assign", input: "Input", output: "Output", if: "If", while: "While", for: "For", do: "Do", call: "Call", comment: "Comment", forward: "Forward", turn: "Turn", pen: "Pen", home: "Home", clear: "Clear", open: "Open", close: "Close", read: "Read", write: "Write", breakpoint: "Breakpoint" };

function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

// ------------------------------------------------------------ block images

for (const [kind, [fill, stroke]] of Object.entries(COLORS)) {
  const inner = /<svg[^>]*>([\s\S]*)<\/svg>/.exec(shapeIcon(kind as StmtKind))![1];
  const dash = kind === "comment" ? "stroke-dasharray:3 2;" : "";
  write(
    join(root, "images", "blocks", `${kind}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 32 22" width="32" height="22"><style>.shape{fill:${fill};stroke:${stroke};stroke-width:1.5;${dash}}.inner{fill:none;stroke:${stroke};stroke-width:1.1}</style>${inner}</svg>\n`,
  );
}

// ------------------------------------------------------------ lesson pictures
// The pictures live in public/tutorial/ (the app uses them) and are copied to the website.
for (const name of Object.keys(SHOTS)) {
  mkdirSync(join(root, "images", "open"), { recursive: true });
  copyFileSync(join(root, "..", "public", "tutorial", `${name}.png`), join(root, "images", "open", `${name}.png`));
}

// ------------------------------------------------------------ lesson pages

const KOFI = '<a href="https://ko-fi.com/ejsoler"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" /></a>';

const UI: Record<TutorialLang, { support: string; title: string; lessons: string; prev: string; next: string; index: string; example: string; other: string; otherLink: string; intro: string; app: string }> = {
  en: {
    support: "If Pseudora is useful to you, you can support its development on Ko-fi:",
    title: "Pseudora Tutorial",
    lessons: "Lessons",
    prev: "Previous",
    next: "Next",
    index: "All lessons",
    example: "Try it in Pseudora: open <b>Examples → {name}</b> and press <kbd>Run</kbd>.",
    other: "Leer en español",
    otherLink: "../es/index.md",
    intro: "Learn to program with flowcharts. These are the same lessons you find in the app under <b>Tutorial</b> (<kbd>F1</kbd>).",
    app: "Back to Pseudora",
  },
  es: {
    support: "Si Pseudora te es útil, puedes apoyar su desarrollo en Ko-fi:",
    title: "Tutorial de Pseudora",
    lessons: "Lecciones",
    prev: "Anterior",
    next: "Siguiente",
    index: "Todas las lecciones",
    example: "Pruébalo en Pseudora: abre <b>Examples → {name}</b> y presiona <kbd>Run</kbd>.",
    other: "Read in English",
    otherLink: "../en/index.md",
    intro: "Aprende a programar con flowcharts. Son las mismas lecciones que encuentras en la app en <b>Tutorial</b> (<kbd>F1</kbd>). Los términos de programación (If, While, loop, Declare…) se mantienen en inglés porque son las palabras que usan la app y el código.",
    app: "Volver a Pseudora",
  },
};

const fileName = (i: number) => `${String(i + 1).padStart(2, "0")}-${LESSONS[i].id}.md`;
const frontMatter = (title: string) => `---\ntitle: "${title.replace(/"/g, '\\"')}"\n---\n\n`;

const support = (t: { support: string }) => `\n\n<p style="text-align:center;margin-top:2em">${t.support}<br>${KOFI}</p>\n`;

for (const lang of ["en", "es"] as TutorialLang[]) {
  const t = UI[lang];
  const dir = join(root, "tutorial", lang);

  LESSONS.forEach((lesson, i) => {
    const body = lesson.body[lang]
      .trim()
      .replace(/\{\{shot:([\w-]+)\}\}/g, (_m, name: string) => {
        const shot = SHOTS[name];
        return `<img src="../../images/open/${name}.png" width="${shot?.width ?? 400}" alt="${(shot?.alt[lang] ?? name).replace(/"/g, "&quot;")}" style="max-width:100%;border:1px solid #d9dde5;border-radius:10px">`;
      })
      .replace(/\{\{(\w+)\}\}/g, (_m, kind: string) => `<img src="../../images/blocks/${kind}.svg" alt="${NAMES[kind] ?? kind}" width="24" height="17" style="vertical-align:-3px">`);
    // One screenshot per lesson (docs/images/tutorial/NN-id.png), shared by both languages.
    const shot = lesson.screenshot === false ? "" : `<p><img src="../../images/tutorial/${fileName(i).replace(/\.md$/, ".png")}" alt="${lesson.title[lang].replace(/"/g, "&quot;")}" style="max-width:100%;border:1px solid #d9dde5;border-radius:6px"></p>`;
    const example = lesson.example && EXAMPLES.some((e) => e.name === lesson.example) ? `\n\n<p>💡 ${t.example.replace("{name}", lesson.example)}</p>` : "";
    const nav = [
      i > 0 ? `[← ${t.prev}: ${LESSONS[i - 1].title[lang]}](${fileName(i - 1)})` : "",
      `[${t.index}](index.md)`,
      i < LESSONS.length - 1 ? `[${t.next}: ${LESSONS[i + 1].title[lang]} →](${fileName(i + 1)})` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const other = `${t.otherLink.replace("index.md", "")}${fileName(i)}`;
    write(
      join(dir, fileName(i)),
      `${frontMatter(`${i + 1}. ${lesson.title[lang]}`)}<sub>[${t.title}](index.md) · [${t.other}](${other})</sub>\n\n# ${i + 1}. ${lesson.title[lang]}\n\n${shot ? shot + "\n\n" : ""}${body}${example}\n\n---\n\n${nav}\n${support(t)}`,
    );
  });

  const list = LESSONS.map((l, i) => `${i + 1}. [${l.title[lang]}](${fileName(i)})`).join("\n");
  write(
    join(dir, "index.md"),
    `${frontMatter(t.title)}# ${t.title}\n\n${t.intro}\n\n<sub>[${t.other}](${t.otherLink})</sub>\n\n## ${t.lessons}\n\n${list}\n\n---\n\n[${t.app}](../index.md)\n${support(t)}`,
  );
}

console.log(`Wrote ${LESSONS.length * 2} lessons and ${Object.keys(COLORS).length} block images to docs/.`);
