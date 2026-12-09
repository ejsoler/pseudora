// Takes the screenshots used by the README and the tutorial pages, from the real UI.
//
//   npm run docs:shots                 all screenshots, written to docs/images
//   npm run docs:shots -- readme       only the README ones (docs/images/*.png)
//   npm run docs:shots -- tutorial     only the tutorial ones (docs/images/tutorial/*.png)
//   npm run docs:shots -- all some/dir write somewhere else (to compare before replacing)
//
// Needs Google Chrome or Chromium; set CHROME_PATH if it is not found. It starts its own
// Vite server on port 1421 and stops it at the end. Afterwards run `npm run docs` if lesson
// titles changed (the pages only link to the images).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 1421;
const BASE = `http://localhost:${PORT}`;
const what = process.argv[2] ?? "all";
const OUT = resolve(process.argv[3] ?? join(ROOT, "docs", "images"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!["all", "readme", "tutorial"].includes(what)) {
  console.error('Usage: npm run docs:shots -- [all|readme|tutorial] [output folder]');
  process.exit(1);
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  ];
  const found = candidates.find((p) => p && existsSync(p));
  if (!found) throw new Error("Chrome not found. Install it or set CHROME_PATH to its executable.");
  return found;
}

async function startServer() {
  const win = process.platform === "win32";
  // Own process group on macOS/Linux, so stopping it also stops Vite behind npx.
  const server = spawn("npx", ["vite", "--port", String(PORT), "--strictPort"], { cwd: ROOT, stdio: "ignore", shell: win, detached: !win });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(BASE + "/")).ok) return server;
    } catch {
      /* not ready yet */
    }
    await sleep(500);
  }
  stopServer(server);
  throw new Error(`The Vite server did not start on port ${PORT} (is it already in use?).`);
}

let browser;

function stopServer(server) {
  try {
    if (process.platform === "win32") spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"]);
    else process.kill(-server.pid);
  } catch {
    /* already stopped */
  }
}

/** A fresh page with the app's settings preset (localStorage is cleared first). */
async function newPage(settings, viewport, scale) {
  const page = await browser.newPage();
  await page.setViewport({ ...viewport, deviceScaleFactor: scale });
  await page.evaluateOnNewDocument((s) => {
    localStorage.clear();
    localStorage.setItem("pseudora.tutorial.seen", "1");
    localStorage.setItem("pseudora.updates.auto", "0");
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
    window.confirm = () => true;
  }, settings);
  return page;
}

async function openApp(page) {
  await page.goto(BASE + "/", { waitUntil: "networkidle0" });
  await sleep(300);
}

async function loadExample(page, name) {
  await page.evaluate((n) => {
    document.querySelector('[data-cmd="examples"]').click();
    [...document.querySelectorAll(".popup .menu-item")].find((b) => b.textContent.includes(n)).click();
  }, name);
  await sleep(300);
}

/** Answers the console's input prompt, if there is one. Returns true when it did. */
async function answer(page, value) {
  if (!(await page.evaluate(() => !!document.querySelector(".console-in input")))) return false;
  await page.evaluate((v) => {
    const i = document.querySelector(".console-in input");
    i.value = v;
    document.querySelector(".console-in").requestSubmit();
  }, value);
  await sleep(350);
  return true;
}

/** Runs at top speed, answers the prompts in order, then waits for the output to settle. */
async function run(page, inputs = [], settle = 900) {
  await page.evaluate(() => {
    const r = document.querySelector('[data-cmd="speed"]');
    r.value = "4";
    r.dispatchEvent(new Event("input"));
    document.querySelector('[data-cmd="run"]').click();
  });
  await sleep(500);
  for (const v of inputs) if (!(await answer(page, v))) break;
  await sleep(settle);
  await page.evaluate(() => document.activeElement?.blur?.());
}

async function dblclickBlock(page, kind) {
  const box = await page.evaluate((k) => {
    const r = document.querySelector(`.block.k-${k} .shape, .block.k-${k}`).getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, kind);
  await page.mouse.click(box.x, box.y, { clickCount: 2 });
  await sleep(400);
}

async function save(page, file, clip) {
  const path = join(OUT, `${file}.png`);
  mkdirSync(dirname(path), { recursive: true });
  await page.screenshot({ path, ...(clip ? { clip } : {}) });
  console.log("saved", path.replace(ROOT + "/", ""));
}

const rect = (page, selector) =>
  page.evaluate((s) => {
    const r = document.querySelector(s).getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  }, selector);

// ------------------------------------------------------------------- README

async function readmeShots() {
  const big = { width: 1440, height: 860 };
  const fresh = (settings, vp = big) => newPage({ "pseudora.theme": "light", ...settings }, vp, 2);

  {
    const page = await fresh({ "pseudora.layout": "vars-console" });
    await openApp(page);
    await loadExample(page, "Guess the number");
    await run(page, ["50", "25"]);
    await page.evaluate(() => document.querySelector(".console-in input")?.blur());
    await save(page, "editor");
    await page.close();
  }
  {
    const page = await fresh({ "pseudora.layout": "turtle-console" });
    await openApp(page);
    await loadExample(page, "Turtle star");
    await run(page, [], 1500);
    await save(page, "turtle");
    await page.close();
  }
  {
    const page = await fresh({ "pseudora.layout": "vars-console" });
    await openApp(page);
    await loadExample(page, "Even or odd");
    const box = await page.evaluate(() => {
      const dot = document.querySelectorAll(".slot .slot-dot")[3].getBoundingClientRect();
      return { x: dot.x + dot.width / 2, y: dot.y + dot.height / 2 };
    });
    await page.mouse.click(box.x, box.y);
    await sleep(300);
    const r = await rect(page, ".popup");
    await save(page, "insert-menu", { x: Math.max(0, r.x - 260), y: Math.max(0, r.y - 60), width: r.width + 300, height: r.height + 90 });
    await page.close();
  }
  {
    const page = await newPage({ "pseudora.theme": "dark", "pseudora.layout": "code-console", "pseudora.language": "Python" }, big, 2);
    await openApp(page);
    await loadExample(page, "Factorial");
    await run(page);
    await save(page, "dark-code");
    await page.close();
  }
  {
    const editor = await fresh({});
    await openApp(editor);
    const code = await fresh({ "pseudora.compare": "1", "pseudora.language": "Python", "pseudora.language2": "Java" }, { width: 1440, height: 820 });
    await code.goto(BASE + "/code.html", { waitUntil: "networkidle0" });
    await sleep(300);
    await loadExample(editor, "Average of an array");
    await sleep(600);
    await save(code, "compare");
    await code.evaluate(() => document.querySelector(".cw-pane .lang-btn").click());
    await sleep(300);
    const r = await rect(code, ".lang-picker");
    await save(code, "languages", { x: Math.max(0, r.x - 10), y: Math.max(0, r.y - 50), width: r.width + 20, height: r.height + 60 });
    await code.close();
    await editor.close();
  }
  {
    const page = await fresh({ "pseudora.tutorial.lang": "es", "pseudora.tutorial.lesson": "if" });
    await openApp(page);
    await loadExample(page, "Even or odd");
    await page.evaluate(() => document.querySelector('[data-cmd="tutorial"]').click());
    await sleep(400);
    await save(page, "tutorial");
    await page.close();
  }
}

// ----------------------------------------------------------------- tutorial

async function tutorialShots() {
  const vc = { "pseudora.theme": "light", "pseudora.layout": "vars-console" };
  async function lesson(file, example, settings, fn) {
    const page = await newPage({ ...vc, ...settings }, { width: 1280, height: 780 }, 1.5);
    await openApp(page);
    await loadExample(page, example);
    await fn(page);
    await save(page, `tutorial/${file}`);
    await page.close();
  }

  await lesson("01-welcome", "Hello", {}, async () => {});
  await lesson("02-first", "Hello", {}, (p) => run(p, ["Ana"]));
  await lesson("03-variables", "Area of a rectangle", {}, (p) => run(p, ["8", "5"]));
  await lesson("04-io", "Hello", {}, (p) => dblclickBlock(p, "input"));
  await lesson("05-if", "Even or odd", {}, (p) => run(p, ["7"]));
  await lesson("06-loops", "Loops", {}, (p) => run(p, ["5"]));
  await lesson("07-debug", "Guess the number", {}, async (p) => {
    // Step through the first blocks, answering the guess, so the next block is highlighted.
    for (let i = 0; i < 9; i++) {
      await p.evaluate(() => document.querySelector('[data-cmd="step"]').click());
      await sleep(250);
      await answer(p, "50");
    }
    await p.evaluate(() => document.activeElement?.blur?.());
  });
  await lesson("08-functions", "Factorial (recursion)", {}, (p) => run(p, ["5"]));
  await lesson("09-arrays", "Average of an array", {}, (p) => run(p, ["4", "10", "20", "30", "40", "50"]));
  await lesson("10-turtle", "Turtle star", { "pseudora.layout": "turtle-console" }, (p) => run(p, [], 2500));
  await lesson("11-files", "Save and read a file", {}, (p) => run(p, ["Ana", "Luis", "Eva"], 1200));
  await lesson("13-save", "Hello", {}, async (p) => {
    await p.evaluate(() => document.querySelector('[data-cmd="save-menu"]').click());
    await sleep(300);
  });
  await lesson("14-reference", "Even or odd", {}, (p) => dblclickBlock(p, "if"));

  // 12: the Source Code window, fed by the editor through the page-to-page channel.
  const editor = await newPage(vc, { width: 1280, height: 780 }, 1.5);
  await openApp(editor);
  const code = await newPage({ "pseudora.theme": "light", "pseudora.language": "Python" }, { width: 900, height: 700 }, 1.5);
  await code.goto(BASE + "/code.html", { waitUntil: "networkidle0" });
  await sleep(300);
  await loadExample(editor, "Even or odd");
  await sleep(600);
  await save(code, "tutorial/12-code");
  await code.close();
  await editor.close();
}

// --------------------------------------------------------------------- main

const server = await startServer();
try {
  browser = await puppeteer.launch({ executablePath: findChrome(), headless: true });
  if (what !== "tutorial") await readmeShots();
  if (what !== "readme") await tutorialShots();
  await browser.close();
} finally {
  stopServer(server);
}
