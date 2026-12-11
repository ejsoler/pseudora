// Shared source-code view: language choice and syntax highlighting.
// Used by the Source Code window and by the Code panel of the editor.
import { generateCode, LANGUAGES, type Language } from "../core/codegen";
import type { Program } from "../core/model";
import { TEMPLATE_SPECS } from "../core/langs";

const BASE_EXT: Record<string, string> = { Python: "py", JavaScript: "js", Java: "java", "C++": "cpp", "C#": "cs", COBOL: "cob", Pseudocode: "txt" };
export function languageExt(lang: Language): string {
  return TEMPLATE_SPECS[lang]?.ext ?? BASE_EXT[lang] ?? "txt";
}
const KEY = "pseudora.language";

export function loadLanguage(): Language {
  try {
    const saved = localStorage.getItem(KEY) as Language | null;
    if (saved && (LANGUAGES as readonly string[]).includes(saved)) return saved;
  } catch {
    /* storage unavailable */
  }
  return "Python";
}

export function saveLanguage(lang: Language): void {
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    /* ignore */
  }
}

const KEYWORDS: Partial<Record<Language, string[]>> = {
  Python: ["def", "return", "if", "else", "elif", "while", "for", "in", "range", "and", "or", "not", "True", "False", "import", "break", "pass", "print", "input"],
  JavaScript: ["function", "return", "if", "else", "while", "for", "do", "let", "const", "new", "true", "false", "debugger"],
  Java: ["public", "private", "static", "class", "void", "return", "if", "else", "while", "for", "do", "new", "true", "false", "import", "throws"],
  "C++": ["return", "if", "else", "while", "for", "do", "true", "false", "using", "namespace", "include"],
  C: ["return", "if", "else", "while", "for", "do", "true", "false", "static", "void", "const", "break", "continue", "sizeof", "include", "define"],
  COBOL: [
    "IDENTIFICATION", "DIVISION", "PROGRAM-ID", "ENVIRONMENT", "DATA", "PROCEDURE", "SECTION", "WORKING-STORAGE", "LOCAL-STORAGE", "LINKAGE",
    "FILE-CONTROL", "INPUT-OUTPUT", "FILE", "FD", "SELECT", "ASSIGN", "TO", "ORGANIZATION", "IS", "LINE", "SEQUENTIAL", "STATUS", "RECURSIVE",
    "PIC", "USAGE", "VALUE", "OCCURS", "TIMES", "MOVE", "COMPUTE", "DISPLAY", "ACCEPT", "IF", "ELSE", "END-IF", "EVALUATE", "WHEN", "OTHER",
    "END-EVALUATE", "PERFORM", "UNTIL", "VARYING", "FROM", "BY", "TEST", "AFTER", "EXIT", "END-PERFORM", "CALL", "USING", "CONTENT", "REFERENCE",
    "STOP", "RUN", "GOBACK", "OPEN", "CLOSE", "READ", "WRITE", "INTO", "AT", "END", "END-READ", "END-COMPUTE", "ON", "SIZE", "ERROR", "NOT", "AND",
    "OR", "ADD", "SUBTRACT", "FUNCTION", "ROUNDED", "WITH", "NO", "ADVANCING", "PROGRAM", "CONTINUE", "OUTPUT", "INPUT", "EXTEND", "TRUE",
  ],
  "C#": ["public", "private", "static", "class", "void", "return", "if", "else", "while", "for", "do", "new", "true", "false", "using"],
  Pseudocode: ["Module", "Function", "End", "Declare", "Set", "Input", "Output", "If", "Then", "Else", "While", "For", "To", "Down", "Step", "Do", "Loop", "Call", "Return", "Array", "and", "or", "not", "mod", "Open", "Read", "Write", "Close", "Reading", "Writing", "Appending"],
};

/** Keywords shared by most other languages (matched case-insensitively for BASIC-like ones). */
const GENERIC_KEYWORDS = new Set(
  (
    "if then else elif elsif end endif fi while wend do done loop repeat until for to downto step next in by from " +
    "function func fn fun def proc procedure sub method on return returns result begin is var let val my local dim redim as " +
    "and or not xor mod div true false nil null none new class module program import use uses using package with " +
    "break exit continue declare set input output display print puts echo say call exec go contains implicit " +
    "public private static void const mut loop_ select case of type record array integer real string boolean " +
    "andalso orelse print_line writeln write readln read open close create append option explicit shared subroutine"
  ).split(" "),
);
const CASE_INSENSITIVE = /^(Ada 95|COBOL|Pascal|Fortran 2003|QBasic|VBA|Excel \(VBA\)|Visual Basic \.NET|Transact-SQL|NetRexx|AppleScript|Gaddis Pseudocode|IBO Pseudocode|MATLAB|Nim|Lua)$/;

const TYPES = new Set(["int", "double", "bool", "boolean", "string", "String", "vector", "Scanner", "Integer", "Real", "Boolean", "Math", "Console", "Random", "System", "char", "long", "FILE", "BINARY-DOUBLE", "FLOAT-LONG"]);

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Small tokenizer-based highlighter: comments, strings, numbers, keywords, types, calls. */
const COMMENT: Record<string, string> = {
  Python: "#",
  Ruby: "#",
  Perl: "#",
  Bash: "#",
  PowerShell: "#",
  Nim: "#",
  Lua: "--",
  "Ada 95": "--",
  AppleScript: "--",
  "Transact-SQL": "--",
  NetRexx: "--",
  MATLAB: "%",
  COBOL: "*>",
  "Fortran 2003": "!",
  AutoHotkey: ";",
  QBasic: "'",
  VBA: "'",
  "Excel (VBA)": "'",
  "Visual Basic .NET": "'",
};

export function highlightLine(text: string, lang: Language): string {
  const commentStart = COMMENT[lang] ?? "//";
  const own = KEYWORDS[lang];
  const ci = CASE_INSENSITIVE.test(lang);
  const isKw = (word: string) => (own ? own.includes(word) : GENERIC_KEYWORDS.has(ci ? word.toLowerCase() : word));
  let out = "";
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    if (rest.startsWith(commentStart) || ((lang === "C++" || lang === "C") && /^#(include|define)/.test(rest)) || (lang === "Smalltalk" && rest.startsWith('"'))) {
      const cls = rest.startsWith("#") ? "tok-kw" : "tok-com";
      out += `<span class="${cls}">${esc(rest)}</span>`;
      break;
    }
    const str = /^(f?"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/.exec(rest);
    if (str) {
      out += `<span class="tok-str">${esc(str[0])}</span>`;
      i += str[0].length;
      continue;
    }
    const num = /^\d+(\.\d+)?/.exec(rest);
    if (num && !/[\w.]/.test(text[i - 1] ?? "")) {
      out += `<span class="tok-num">${num[0]}</span>`;
      i += num[0].length;
      continue;
    }
    const word = (lang === "COBOL" ? /^[A-Za-z_][\w-]*/ : /^[A-Za-z_]\w*/).exec(rest);
    if (word) {
      const w = word[0];
      const after = text.slice(i + w.length);
      if (isKw(w)) out += `<span class="tok-kw">${w}</span>`;
      else if (TYPES.has(w)) out += `<span class="tok-type">${w}</span>`;
      else if (/^\s*\(/.test(after)) out += `<span class="tok-fn">${w}</span>`;
      else out += w;
      i += w.length;
      continue;
    }
    out += esc(text[i]);
    i++;
  }
  return out;
}

/** Generates and highlights the program into a <code> element. Returns an error message, if any. */
export function renderCode(el: HTMLElement, program: Program, lang: Language): string | null {
  let code: string;
  let error: string | null = null;
  try {
    code = generateCode(program, lang);
  } catch (e) {
    error = (e as Error).message;
    code = `Could not generate the code: ${error}`;
  }
  el.innerHTML = code
    .split("\n")
    .map((l) => `<span class="ln">${highlightLine(l, lang) || " "}</span>`)
    .join("");
  return error;
}

// ------------------------------------------------------------ language picker

/** Short label and hue for each language's badge (generic badges, not the languages' logos). */
const BADGES: Record<string, [string, number]> = {
  "Ada 95": ["Ada", 215],
  AppleScript: ["AS", 220],
  AutoHotkey: ["AHK", 145],
  Bash: ["$_", 95],
  C: ["C", 225],
  "C#": ["C#", 275],
  "C++": ["C++", 210],
  COBOL: ["Cbl", 75],
  "Fortran 2003": ["F", 25],
  Go: ["Go", 190],
  Groovy: ["Gy", 200],
  Java: ["Jv", 15],
  JavaScript: ["JS", 50],
  Kotlin: ["Kt", 285],
  Lua: ["Lua", 235],
  MATLAB: ["M", 28],
  NetRexx: ["NR", 330],
  Nim: ["Nim", 45],
  Pascal: ["Pas", 230],
  Perl: ["Pl", 255],
  PHP: ["PHP", 240],
  PowerShell: ["PS", 205],
  Python: ["Py", 210],
  QBasic: ["QB", 245],
  Ruby: ["Rb", 355],
  Rust: ["Rs", 20],
  Scala: ["Sc", 0],
  Smalltalk: ["St", 185],
  Swift: ["Sw", 12],
  "Transact-SQL": ["SQL", 350],
  TypeScript: ["TS", 212],
  VBA: ["VBA", 290],
  "Excel (VBA)": ["XL", 140],
  "Visual Basic .NET": ["VB", 222],
  "Gaddis Pseudocode": ["G", 120],
  "IBO Pseudocode": ["IB", 200],
  Pseudocode: ["Ps", 165],
};

export function languageBadge(lang: string): string {
  const [abbr, hue] = BADGES[lang] ?? [lang.slice(0, 2), 210];
  return `<span class="lang-badge" style="--h:${hue}" aria-hidden="true">${abbr.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</span>`;
}

/** Fills a button with the current language: badge, name and a chevron. */
export function renderLanguageButton(button: HTMLElement, lang: Language): void {
  button.innerHTML = `${languageBadge(lang)}<span class="lang-name">${lang}</span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;
  button.title = "Choose the language";
  button.setAttribute("aria-haspopup", "dialog");
}

let openPicker: HTMLElement | null = null;

export function openLanguagePicker(anchor: HTMLElement, current: Language, onPick: (lang: Language) => void): void {
  openPicker?.remove();
  const pop = document.createElement("div");
  pop.className = "popup lang-picker";
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "Choose a language");
  pop.innerHTML = `<div class="menu-title">Language</div><div class="lang-grid">${LANGUAGES.map(
    (l) => `<button type="button" class="lang-item${l === current ? " current" : ""}" data-lang="${l}">${languageBadge(l)}<span>${l}</span></button>`,
  ).join("")}</div>`;
  document.body.appendChild(pop);
  openPicker = pop;
  const r = anchor.getBoundingClientRect();
  const pr = pop.getBoundingClientRect();
  pop.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - pr.width - 8))}px`;
  pop.style.top = `${Math.max(8, Math.min(r.bottom + 4, window.innerHeight - pr.height - 8))}px`;
  const close = () => {
    pop.remove();
    if (openPicker === pop) openPicker = null;
    document.removeEventListener("mousedown", outside, true);
    document.removeEventListener("keydown", onKey, true);
  };
  const outside = (e: MouseEvent) => {
    if (!pop.contains(e.target as Node) && !anchor.contains(e.target as Node)) close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
  };
  document.addEventListener("mousedown", outside, true);
  document.addEventListener("keydown", onKey, true);
  pop.addEventListener("click", (e) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>("[data-lang]");
    if (!item) return;
    close();
    onPick(item.dataset.lang as Language);
  });
  (pop.querySelector(".lang-item.current") as HTMLElement | null)?.focus();
}
