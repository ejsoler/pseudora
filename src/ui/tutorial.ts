// The tutorial window: a list of lessons, an English/Spanish switch and "open example" buttons.
import type { StmtKind } from "../core/model";
import { shapeIcon } from "./render";
import { LESSONS, SHOTS, type TutorialLang, UI_TEXT } from "./tutorial-content";

const KEY_LANG = "pseudora.tutorial.lang";
const KEY_LESSON = "pseudora.tutorial.lesson";
const KEY_SEEN = "pseudora.tutorial.seen";

function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

function defaultLang(): TutorialLang {
  const saved = load(KEY_LANG);
  if (saved === "en" || saved === "es") return saved;
  return navigator.language.toLowerCase().startsWith("es") ? "es" : "en";
}

/** True the first time the app runs, so the tutorial can greet new users once. */
export function isFirstRun(): boolean {
  return load(KEY_SEEN) !== "1";
}

/** Replaces {{if}}-style markers with the block's shape and {{shot:name}} with a picture. */
function withIcons(html: string, lang: TutorialLang): string {
  return html
    .replace(/\{\{shot:([\w-]+)\}\}/g, (_m, name: string) => {
      const shot = SHOTS[name];
      return `<img class="tut-shot" src="tutorial/${name}.png" style="width:min(100%,${shot?.width ?? 400}px)" alt="${(shot?.alt[lang] ?? name).replace(/"/g, "&quot;")}">`;
    })
    .replace(/\{\{(\w+)\}\}/g, (_m, kind: string) => shapeIcon(kind as StmtKind).replace('class="shape-icon', 'class="shape-icon inline'));
}

export interface TutorialHooks {
  /** Opens an example by name. Resolves false if the user canceled (unsaved changes). */
  openExample(name: string): Promise<boolean>;
}

export function openTutorial(hooks: TutorialHooks, startAt?: string): void {
  if (document.querySelector(".tutorial-modal")) return;
  store(KEY_SEEN, "1");
  let lang = defaultLang();
  let index = Math.max(0, LESSONS.findIndex((l) => l.id === (startAt ?? load(KEY_LESSON))));

  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `
    <div class="modal tutorial-modal" role="dialog" aria-modal="true" aria-labelledby="tut-title">
      <header class="tut-head">
        <h2 id="tut-title"></h2>
        <div class="tut-lang" role="group" aria-label="Language / Idioma">
          <button type="button" data-lang="en">English</button>
          <button type="button" data-lang="es">Español</button>
        </div>
        <button type="button" class="btn icon tut-close" data-act="close">✕</button>
      </header>
      <div class="tut-main">
        <nav class="tut-nav" aria-label="Lessons"></nav>
        <article class="tut-body" tabindex="0"></article>
      </div>
      <footer class="tut-foot">
        <span class="tut-count"></span>
        <div class="tut-buttons">
          <button type="button" class="btn" data-act="prev"></button>
          <button type="button" class="btn primary" data-act="next"></button>
        </div>
      </footer>
    </div>`;
  document.body.appendChild(backdrop);
  const root = backdrop.querySelector(".tutorial-modal") as HTMLElement;
  const nav = root.querySelector(".tut-nav") as HTMLElement;
  const body = root.querySelector(".tut-body") as HTMLElement;

  const render = () => {
    const t = UI_TEXT[lang];
    const lesson = LESSONS[index];
    root.setAttribute("lang", lang);
    (root.querySelector("#tut-title") as HTMLElement).textContent = t.title;
    root.querySelectorAll<HTMLButtonElement>("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
    (root.querySelector(".tut-close") as HTMLElement).setAttribute("aria-label", t.close);
    (root.querySelector(".tut-close") as HTMLElement).title = t.close;
    nav.setAttribute("aria-label", t.lessons);
    nav.innerHTML = `<div class="tut-nav-title">${t.lessons}</div>${LESSONS.map(
      (l, i) => `<button type="button" class="tut-lesson${i === index ? " current" : ""}" data-index="${i}"${i === index ? ' aria-current="step"' : ""}><span class="num">${i + 1}</span><span>${l.title[lang]}</span></button>`,
    ).join("")}`;
    const example = lesson.example
      ? `<div class="tut-example"><button type="button" class="btn primary small" data-act="example">${t.openExample}: ${lesson.example}</button><p>${t.exampleHint}</p></div>`
      : "";
    body.innerHTML = `<h3>${lesson.title[lang]}</h3>${withIcons(lesson.body[lang], lang)}${example}`;
    body.scrollTop = 0;
    (root.querySelector(".tut-count") as HTMLElement).textContent = `${index + 1} ${t.of} ${LESSONS.length}`;
    const prev = root.querySelector('[data-act="prev"]') as HTMLButtonElement;
    const next = root.querySelector('[data-act="next"]') as HTMLButtonElement;
    prev.textContent = `← ${t.previous}`;
    prev.disabled = index === 0;
    next.textContent = index === LESSONS.length - 1 ? t.finish : `${t.next} →`;
    store(KEY_LESSON, lesson.id);
  };

  const close = () => {
    backdrop.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const go = (i: number) => {
    index = Math.min(LESSONS.length - 1, Math.max(0, i));
    render();
    (nav.querySelector(".current") as HTMLElement | null)?.scrollIntoView({ block: "nearest" });
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    } else if (e.key === "ArrowRight" && !(e.target as HTMLElement).matches("input, textarea")) {
      e.stopPropagation();
      go(index + 1);
    } else if (e.key === "ArrowLeft" && !(e.target as HTMLElement).matches("input, textarea")) {
      e.stopPropagation();
      go(index - 1);
    }
  };
  document.addEventListener("keydown", onKey, true);
  backdrop.addEventListener("mousedown", (e) => {
    if (e.target === backdrop) close();
  });
  root.addEventListener("click", async (e) => {
    const el = e.target as HTMLElement;
    const langBtn = el.closest<HTMLElement>("[data-lang]");
    if (langBtn) {
      lang = langBtn.dataset.lang as TutorialLang;
      store(KEY_LANG, lang);
      render();
      return;
    }
    const lessonBtn = el.closest<HTMLElement>("[data-index]");
    if (lessonBtn) return go(Number(lessonBtn.dataset.index));
    const act = el.closest<HTMLElement>("[data-act]")?.dataset.act;
    if (act === "close") close();
    if (act === "prev") go(index - 1);
    if (act === "next") {
      if (index === LESSONS.length - 1) close();
      else go(index + 1);
    }
    if (act === "example" && LESSONS[index].example) {
      // Close first so a "discard changes?" question is not hidden behind the tutorial.
      close();
      await hooks.openExample(LESSONS[index].example!);
    }
  });
  render();
  (root.querySelector('[data-act="next"]') as HTMLElement).focus();
}
