import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { LESSONS, SHOTS } from "../src/ui/tutorial-content";
import { EXAMPLES } from "../src/ui/examples";
import { Interpreter } from "../src/core/interpreter";

describe("tutorial", () => {
  it("has every lesson in English and Spanish", () => {
    for (const l of LESSONS) {
      expect(l.title.en && l.title.es, l.id).toBeTruthy();
      expect(l.body.en.length, l.id).toBeGreaterThan(200);
      expect(l.body.es.length, l.id).toBeGreaterThan(200);
    }
  });
  it("uses American English spelling in the English lessons", () => {
    const british = /colour|behaviour|organis|centre|catalogue|cancelled|normalis|licence|favour|grey\b|analyse|programme/i;
    for (const l of LESSONS) {
      expect(l.title.en, l.id).not.toMatch(british);
      expect(l.body.en.replace(/<[^>]+>/g, " "), l.id).not.toMatch(british);
    }
  });
  it("uses only pictures that exist, with a description in both languages", () => {
    const used = new Set<string>();
    for (const l of LESSONS) {
      for (const lang of ["en", "es"] as const) {
        for (const m of l.body[lang].matchAll(/\{\{shot:([\w-]+)\}\}/g)) {
          used.add(m[1]);
          expect(SHOTS[m[1]]?.alt[lang], `${l.id} ${m[1]} ${lang}`).toBeTruthy();
          expect(SHOTS[m[1]]?.width, `${m[1]} width`).toBeGreaterThan(0);
        }
      }
    }
    expect(used.size).toBeGreaterThan(0);
    for (const name of used) expect(existsSync(`public/tutorial/${name}.png`), name).toBe(true);
  });
  it("README and the website only show pictures that exist", () => {
    for (const file of ["README.md", "docs/index.md"]) {
      for (const m of readFileSync(file, "utf8").matchAll(/src="((?:docs\/)?images\/[^"]+)"/g)) {
        const path = file === "README.md" ? m[1] : `docs/${m[1]}`;
        expect(existsSync(path), `${file}: ${path}`).toBe(true);
      }
    }
  });
  it("links only to examples that exist", () => {
    for (const l of LESSONS.filter((x) => x.example)) {
      expect(EXAMPLES.map((e) => e.name), l.id).toContain(l.example);
    }
  });
  it("uses the same block icons in both languages", () => {
    const icons = (s: string) => (s.match(/\{\{\w+\}\}/g) ?? []).sort().join();
    for (const l of LESSONS) expect(icons(l.body.es), l.id).toBe(icons(l.body.en));
  });
  it("runs every example without errors", () => {
    for (const ex of EXAMPLES) {
      const it = new Interpreter(ex.build(), { output: () => {} }).run();
      let r = it.next();
      let steps = 0;
      while (!r.done && steps++ < 100000) {
        const ev = r.value;
        if (ev.type === "input") r = it.next(ev.varType === "Integer" ? "3" : ev.varType === "Real" ? "2.5" : "x");
        else if (ev.type === "file-read") r = it.next("10\n20\n");
        else r = it.next();
      }
    }
  });
});
