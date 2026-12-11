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

The installers are not signed yet, so the first time you open Pseudora your system may warn you:

- **macOS**: right-click Pseudora in Applications and choose **Open**, then **Open** again. If macOS says the app
  "is damaged", run `xattr -dr com.apple.quarantine /Applications/Pseudora.app` in Terminal.
- **Windows**: in the SmartScreen window choose **More info → Run anyway**.
- **Linux (AppImage)**: make the file executable (`chmod +x Pseudora*.AppImage`) and run it.

## Features

- **Blocks**: Declare, Assign, Input (with an optional prompt), Output, If, While, For, Do, Call, Comment, Breakpoint,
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
- **Updates**: Pseudora checks for a new version when it starts (and from the **Check for updates** button). In the
  desktop app it shows what is new, then downloads the update, checks its signature, installs it and restarts.
  (The Linux `.deb` and `.rpm` packages cannot update themselves; the `.AppImage` can.)
- **Export** the chart as PNG or SVG, or copy it as an image. **Color scheme editor** with presets, light/dark theme,
  8 window **layouts**, undo/redo, cut/copy/paste, drag to move (hold Alt to copy), zoom.
- **Tutorial** in English and Spanish (`F1`), with examples you can open and run.

## Tutorial

14 short lessons, from a first program to functions, arrays, turtle graphics and files. They are inside the app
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
npm test             # interpreter, code generator, Flowgorithm and tutorial tests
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

### Releasing a new version (and the signing key)

Updates are signed, so the app only installs releases made with your private key. The matching public
key is in `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`), and the app reads
`https://github.com/ejsoler/pseudora/releases/latest/download/latest.json` to find the newest version.

1. Make the key once: `npx tauri signer generate -w ~/.tauri/pseudora.key` (keep its password).
   Put the public key in `tauri.conf.json`.
2. Add two repository secrets (Settings, Secrets and variables, Actions): `TAURI_SIGNING_PRIVATE_KEY`
   (the content of the key file) and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
3. Raise the version in `package.json` and `src-tauri/Cargo.toml`, push a tag like `v0.2.0`, wait for the
   workflow, then publish the draft release. The workflow adds the signatures and `latest.json` by itself.

**Back up the private key and its password** (for example in a password manager). If they are lost, installed
apps can no longer verify new versions and users would have to download the next one by hand. Never commit
the key. Apps from before updates existed (0.1.3 and older) must be updated by hand once.

## Project layout

```
src/core/model.ts          program model (functions and blocks)
src/core/expr.ts           expression tokenizer, parser and built-in functions
src/core/interpreter.ts    step-by-step interpreter (generator based)
src/core/codegen.ts        code generators for Python, JavaScript, Java, C++, C# and pseudocode
src/core/templates.ts      template engine for the other 29 languages
src/core/langs/            one definition per language (C-like, scripting, classic, pseudocode)
src/core/fprg.ts           Flowgorithm .fprg import and export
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
