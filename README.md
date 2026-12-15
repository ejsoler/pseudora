# Pseudora

<p align="center">
  <a href="https://ko-fi.com/ejsoler"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" align="middle" /></a>
  <a href="https://gitmanual.com/ejsoler/pseudora"><img src="https://gitmanual.com/ejsoler/pseudora/badge.svg" alt="Setup manual" align="middle" /></a>
</p>

**Learn to program with flowcharts.** Build a program from blocks, run it step by step while you watch
the variables change, and see the same program in **37 programming languages**. Runs natively on
**Windows, macOS and Linux** (built with [Tauri](https://tauri.app)). Free and open source under the
[MIT License](LICENSE).

**Aprende a programar con flowcharts.** Arma programas con bloques, ejecútalos paso a paso y míralos en
37 lenguajes de programación. Incluye un tutorial en inglés y español.

> Pseudora was first published as **Codigram** (version 0.1.0). It was renamed because that name was already in use.

[**⬇ Download / Descargar**](https://github.com/ejsoler/pseudora/releases/latest) ·
[**📘 Tutorial (English)**](docs/tutorial/en/index.md) ·
[**📗 Tutorial (Español)**](docs/tutorial/es/index.md) ·
[**🌐 Website**](https://ejsoler.github.io/pseudora/)

![Pseudora running a program step by step](docs/images/editor.png)

## Screenshots

| See your flowchart in two languages at once | Turtle graphics |
|---|---|
| ![Source Code window comparing Python and Java](docs/images/compare.png) | ![Drawing a star and a spiral](docs/images/turtle.png) |
| **Dark theme with the Code panel** | **Bilingual tutorial (English / Español)** |
| ![Dark theme with the Code panel and the console](docs/images/dark-code.png) | ![The tutorial in Spanish](docs/images/tutorial.png) |
| **20 kinds of blocks** | **37 languages** |
| ![The insert menu with every block](docs/images/insert-menu.png) | ![The language picker](docs/images/languages.png) |

## Download

Get the installer for your system from the [latest release](https://github.com/ejsoler/pseudora/releases/latest):

| System | File |
| --- | --- |
| Windows | `.msi` or `-setup.exe` |
| macOS (Apple Silicon or Intel) | `universal.dmg` (works on every Mac) |
| Linux | `.AppImage`, `.deb` (Debian/Ubuntu) or `.rpm` (Fedora) |

### Opening Pseudora for the first time

The installers are not signed by Apple or Microsoft (signing costs money every year), so your computer warns you the
first time you open Pseudora. It is safe if you downloaded it from this page. On a Mac you repeat the steps for each
new version you install.

**macOS** (right-click → Open no longer works on macOS 15 and later):

1. Open the `.dmg`, drag **Pseudora** to **Applications**, and open it. macOS says it was **Not Opened**. Click
   **Done** (not **Move to Trash**).

   <img src="docs/images/open/macos-not-opened.png" width="280" alt="The macOS warning: Pseudora.app Not Opened, with the buttons Move to Trash and Done">

2. Open **System Settings → Privacy & Security** and scroll down to **Security**. Next to *"Pseudora.app" was blocked to
   protect your Mac*, click **Open Anyway**.

   <img src="docs/images/open/macos-open-anyway.png" width="490" alt="System Settings, Privacy & Security: Pseudora.app was blocked, with the Open Anyway button">

3. Enter your password or use Touch ID, and confirm once more if asked. Pseudora opens, and from then on it opens normally.

If you prefer Terminal: `xattr -dr com.apple.quarantine /Applications/Pseudora.app`

**Windows**: if you see *Windows protected your PC*, click **More info**, then **Run anyway**.

**Linux**: for the AppImage, make it executable (`chmod +x Pseudora*.AppImage`) and run it. For `.deb` or `.rpm`, open the
file with your software installer.

<details>
<summary>En español</summary>

Los instaladores no están firmados por Apple ni por Microsoft, así que la primera vez tu computadora muestra una
advertencia. Es seguro si lo descargaste de esta página. En una Mac repites los pasos con cada versión nueva.

**macOS** (clic derecho → Open ya no funciona en macOS 15 y posteriores):

1. Abre el `.dmg`, arrastra **Pseudora** a **Applications** y ábrelo. macOS dice que **Not Opened**. Haz clic en **Done**
   (no en **Move to Trash**).
2. Abre **System Settings → Privacy & Security** y baja hasta **Security**. Junto a *"Pseudora.app" was blocked to protect
   your Mac*, haz clic en **Open Anyway** (las mismas capturas de arriba).
3. Escribe tu contraseña o usa Touch ID, y confirma otra vez si te lo pide. Pseudora se abre, y desde entonces abre normal.

Si tu Mac está en español, los nombres aparecen traducidos, en el mismo orden. **Windows**: si ves *Windows protegió tu PC*,
haz clic en **Más información** y luego en **Ejecutar de todos modos**.

</details>

## Features

- **Blocks**: Declare, Assign, Input (with an optional prompt, and it can declare its own variable), Output, If, While, For, Do, Call, Comment, Breakpoint,
  turtle graphics (Forward, Turn, Pen, Home, Clear) and text files (Open, Read, Write, Close).
- **Functions** with parameters (arrays are passed by reference) and return values; recursion works.
- **Run, pause, step and stop** at 5 speeds. The current block is highlighted and the view follows calls into functions.
  Conditional breakpoints pause only when an expression is true.
- **Console** for output and keyboard input (invalid input is rejected and asked again), a **Variables** panel with the
  call stack, and a **Graphics** panel for turtle drawings. Choose how many **decimals** Real values show.
- **Clear error messages**: the block that failed is marked in red.
- **Source code in 37 languages**, live, in a separate window (with **Compare** to see two side by side) or in a panel
  next to the chart: Ada 95, AppleScript, AutoHotkey, Bash, C, C#, C++, COBOL, Fortran 2003, Go, Groovy, Java, JavaScript, Kotlin,
  Lua, MATLAB, NetRexx, Nim, Pascal, Perl, PHP, PowerShell, Python, QBasic, Ruby, Rust, Scala, Smalltalk, Swift,
  Transact-SQL, TypeScript, VBA, Excel (VBA), Visual Basic .NET and three pseudocode styles (Gaddis, IB and Pseudora's own).
- **Flowgorithm files**: open and save `.fprg` programs (see below).
- **RAPTOR files**: open and save `.rap` flowcharts, including the older binary format (see below).
- **Updates**, like in the Penumbra app: Pseudora checks GitHub quietly after it starts and twice a day, and a newer
  version only lights up the toolbar button. The **Updates** window shows what is new and downloads the installer to
  your Downloads folder, checking its SHA-256. Then you open it: on a Mac it opens the disk image and you drag the new
  version to Applications; on Windows Pseudora closes and the installer runs. You can skip a version or turn the check off.
- **Export** the chart as PNG or SVG, or copy it as an image. **Color scheme editor** with presets, light/dark theme,
  8 window **layouts**, undo/redo, cut/copy/paste, drag to move (hold Alt to copy), zoom.
- **Tutorial** in English and Spanish (`F1`), with examples you can open and run.

## Tutorial

15 short lessons, from a first program to functions, arrays, turtle graphics and files. They are inside the app
(**Tutorial** button or `F1`) and also here as web pages:

- [Tutorial in English](docs/tutorial/en/index.md)
- [Tutorial en español](docs/tutorial/es/index.md) — los términos de programación (If, While, loop, Declare…) se mantienen en inglés porque son las palabras que usan la app y el código.

The lesson text lives in `src/ui/tutorial-content.ts`; `npm run docs` regenerates the pages in `docs/`.

## Flowgorithm files (.fprg)

**Open** reads Flowgorithm programs (`.fprg`) as well as Pseudora's own `.pseudora` files (and `.cgm` files from version 0.1.0, when the app was called Codigram). **Save** keeps the
format of the file you opened, and the menu next to Save offers **Save as Flowgorithm (.fprg)…**.

- Converted both ways: Declare, Assign, Input, Output, If, While, For, Do, Call, Comment, Breakpoint
  (including conditional breakpoints), functions with parameters and return values, and the turtle
  blocks Home, Clear, Turn and Forward (draw or move).
- Flowgorithm ignores upper/lower case in names; on import every name is written the way it was declared.
- Storing a number with decimals in an Integer drops the decimals, as in Flowgorithm.
- Flowgorithm blocks Pseudora does not support are kept as notes and saved back unchanged.
- Pseudora-only blocks (Pen color/width, the file blocks, Input prompts) are exported with Flowgorithm's own blocks
  where possible (a prompt becomes an Output before the Input) or as comments, with a notice.
- The file's `created`/`edited` history is written back exactly as it was; it is never generated for new files.

## RAPTOR files (.rap)

**Open** reads RAPTOR flowcharts, both the XML format of the current RAPTOR (2022 and later) and the binary format of
older versions (which newer RAPTOR asks you to rename to `.oldrap`). The menu next to Save offers
**Save as RAPTOR (.rap)…**, which writes the XML format. Opening a RAPTOR file never overwrites it: **Save** asks where to put the Pseudora copy.

- Converted both ways: Assignment, Input, Output, Call, Selection (If), Loop, comments, procedures with parameters.
- RAPTOR has no variable types or Declare blocks. On open, Pseudora adds a Declare block per variable and guesses its
  type from how it is used (Real when it cannot tell); on save, Declare blocks become assignments (`x:=0`).
- RAPTOR's Loop stops when its condition is true, so `While c` is saved as a Loop that stops when `not c`.
- RAPTOR counts array positions from 1 and Pseudora from 0, so positions are shifted by one both ways.
- RAPTOR has no returned values: a Pseudora function that returns a value is saved as a procedure with an extra output
  parameter, and a call such as `y = F(x)` as `F(x, y)`. When opening a RAPTOR file, output parameters are read as
  ordinary parameters (the value is not sent back) and a notice says so.
- RAPTOR cannot assign a comparison to a variable (`ok = n > 5`), so that becomes an If block that sets true or false.
- RAPTOR does not accept some variable names (`number`, `pi`, `max`, `min`, `random`, `sqrt`...): they are saved with an
  underscore added (`number_`).
- Pseudora blocks and functions RAPTOR does not have (turtle, files, `EndOfFile`...) are saved as comments, with a notice.
- The file was checked with RAPTOR's own code (see `tests/raptor.test.ts`), not by opening it in its window.

## Expressions

| Kind | Syntax |
| --- | --- |
| Arithmetic | `+ - * / ^ %` (`mod` also works). Integer / Integer gives an Integer. |
| Text | Join with `&` (or `+` when one side is a String). Strings use `"..."` or `'...'`. |
| Comparison | `= == != <> < <= > >=` |
| Logic | `and or not` (`&& \|\| !` also work) |
| Arrays | `list[i]`, indices start at 0 |
| Functions | `Abs Arccos Arcsin Arctan Cos Int Log Log10 Sgn Sin Sqrt Tan Random Len Char ToChar ToCode ToInteger ToReal ToString ToFixed Size EndOfFile`, and the constant `Pi` |

## Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| New / Open / Save / Save as | Ctrl+N / Ctrl+O / Ctrl+S / Ctrl+Shift+S |
| Run / Stop / Step | F5 / Shift+F5 / F10 |
| Undo / Redo | Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z) |
| Cut / Copy / Duplicate / Delete | Ctrl+X / Ctrl+C / Ctrl+D / Delete |
| Edit selected block | Enter (or double-click) |
| Zoom | Ctrl+= / Ctrl+- / Ctrl+0, or Ctrl+mouse wheel |
| Source Code window / Copy chart as image | Ctrl+E / Ctrl+Shift+C |
| Tutorial | F1 |

On macOS use ⌘ instead of Ctrl.

## Development

Requirements: Node.js 20+ and Rust (https://rustup.rs). On Linux, also the WebKitGTK
packages listed in `.github/workflows/build.yml`.

```bash
npm install
npm run app:dev      # run the desktop app with hot reload
npm run dev          # or run only the UI in a browser at http://localhost:1420
npm test             # interpreter, code generator, Flowgorithm, RAPTOR and tutorial tests
npm run docs         # rebuild the tutorial pages in docs/
npm run docs:shots   # retake the README and tutorial screenshots (needs Chrome)
npm run app:build    # build the installer for the current OS
```

Installers end up in `src-tauri/target/release/bundle/`.

`npm run docs:shots` opens the real app in Chrome (it looks for it automatically; set `CHROME_PATH`
if needed) and saves every screenshot in `docs/images/`. Use `npm run docs:shots -- tutorial` or
`-- readme` for only one set. Retake them whenever the interface changes.

### Building for all three systems

A Tauri app is built on the system it targets. The GitHub Actions workflow in
`.github/workflows/build.yml` builds Windows (`.msi`, `.exe`), macOS (one universal `.dmg`
for Apple Silicon and Intel) and Linux (`.deb`, `.rpm`, `.AppImage`). Push a tag such as
`v0.2.0` to get a draft release with every installer attached, or run it by hand from the
Actions tab to get the installers as downloadable artifacts of the run.

### Releasing a new version

1. Raise the version in `package.json` and `src-tauri/Cargo.toml`.
2. Push a tag like `v0.2.0`. The workflow builds every installer and makes a draft release.
3. Publish the draft. GitHub records a SHA-256 for each file, and the app uses it to check downloads.

The builds are not signed by Apple or Microsoft, so Pseudora cannot replace itself: the user opens the downloaded
installer. To try the update flow without a new release, run `PSEUDORA_FAKE_VERSION=0.0.1 npm run app:dev` (the app
then thinks it is that old). `PSEUDORA_DOWNLOAD_DIR=<folder>` downloads somewhere else, and the downloads are also
covered by `cd src-tauri && cargo test live_ -- --ignored` (needs the internet).

## Project layout

```
src/core/model.ts          program model (functions and blocks)
src/core/expr.ts           expression tokenizer, parser and built-in functions
src/core/interpreter.ts    step-by-step interpreter (generator based)
src/core/codegen.ts        code generators for Python, JavaScript, Java, C++, C# and pseudocode
src/core/templates.ts      template engine for the other 29 languages
src/core/langs/            one definition per language (C-like, scripting, classic, pseudocode)
src/core/fprg.ts           Flowgorithm .fprg import and export
src/core/raptor.ts         RAPTOR .rap import (XML and binary) and export (XML)
src/ui/render.ts           flowchart auto-layout and SVG rendering
src/ui/dialogs.ts          block and function editors
src/ui/runner.ts           run / pause / step / input control
src/ui/tutorial*.ts        the tutorial window and its lessons (English and Spanish)
src/main.ts                editor window
src/code-window.ts         Source Code window
src/platform.ts            native dialogs, files and windows (Tauri), with browser fallbacks
src-tauri/                 Rust shell, app config and icons
scripts/build-docs.ts      builds the tutorial web pages in docs/
scripts/screenshots.mjs    takes the screenshots used by the README and the tutorial
docs/                      website: tutorial pages and screenshots (GitHub Pages)
```

## Support

If Pseudora is useful to you, you can support its development on Ko-fi:

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/ejsoler)

## License

[MIT](LICENSE) © 2026 Emmanuel J. Soler Méndez
