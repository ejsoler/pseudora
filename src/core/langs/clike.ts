// C-family and modern compiled/scripting languages.
import type { DataType, Func } from "../model";
import type { T } from "../codegen";
import type { Expr } from "../expr";
import { C_BLOCKS, cFor, type Ctx, type LangSpec, paramIn, reserved, w, whileFor } from "../templates";


function params(f: Func, fmt: (name: string, type: DataType, isArray: boolean, assigned: boolean) => string, c: Ctx): string {
  return f.params.map((p) => fmt(p.name, p.type, p.isArray, c.assignedParams.has(p.name))).join(", ");
}

function bodyWithReturn(c: Ctx, body: string[], ret: string | null, pre: string[] = []): string[] {
  return c.engine.indent([...pre, ...body, ...(ret ? ["", ret] : [])]);
}

// ------------------------------------------------------------------ TypeScript

const tsType: Record<DataType, string> = { Integer: "number", Real: "number", String: "string", Boolean: "boolean" };
const jsDefault: Record<DataType, string> = { Integer: "0", Real: "0", String: '""', Boolean: "false" };

const jsBuiltins: LangSpec["builtins"] = {
  Abs: (a) => `Math.abs(${a[0]})`,
  Arccos: (a) => `Math.acos(${a[0]})`,
  Arcsin: (a) => `Math.asin(${a[0]})`,
  Arctan: (a) => `Math.atan(${a[0]})`,
  Cos: (a) => `Math.cos(${a[0]})`,
  Int: (a) => `Math.trunc(${a[0]})`,
  Log: (a) => `Math.log(${a[0]})`,
  Log10: (a) => `Math.log10(${a[0]})`,
  Sgn: (a) => `Math.sign(${a[0]})`,
  Sin: (a) => `Math.sin(${a[0]})`,
  Sqrt: (a) => `Math.sqrt(${a[0]})`,
  Tan: (a) => `Math.tan(${a[0]})`,
  Random: (a) => `Math.floor(Math.random() * ${w(a[0])})`,
  Len: (_a, r) => `${r}.length`,
  Char: (a, r) => `${r}.charAt(${a[1]})`,
  ToChar: (a) => `String.fromCharCode(${a[0]})`,
  ToCode: (_a, r) => `${r}.charCodeAt(0)`,
  ToInteger: (a) => `parseInt(${a[0]})`,
  ToReal: (a) => `parseFloat(${a[0]})`,
  ToString: (a) => `String(${a[0]})`,
  ToFixed: (a, r) => `${r}.toFixed(${a[1]})`,
  Size: (_a, r) => `${r}.length`,
};

export const TypeScript: LangSpec = {
  name: "TypeScript",
  toInt: (c) => `Math.trunc(${c})`,
  ext: "ts",
  comment: (t) => `// ${t}`,
  pi: "Math.PI",
  ops: { "==": "===", "!=": "!==" },
  intDiv: (l, r) => `Math.trunc(${l} / ${r})`,
  pow: (l, r) => `Math.pow(${l}, ${r})`,
  toStr: (c) => `String(${c})`,
  builtins: jsBuiltins,
  declare: (n, t, isArr, size) => (isArr ? `let ${n}: ${tsType[t]}[] = new Array(${size}).fill(${jsDefault[t]});` : `let ${n}: ${tsType[t]} = ${jsDefault[t]};`),
  assign: (t, v) => `${t} = ${v};`,
  readValue: (t) => ({ Integer: "parseInt(readLine())", Real: "parseFloat(readLine())", String: "readLine()", Boolean: 'readLine() === "true"', Unknown: "readLine()" })[t],
  output: (e, nl, t) => (nl ? `console.log(${e});` : `process.stdout.write(${t === "String" ? e : `String(${e})`});`),
  call: (code) => `${code};`,
  ...C_BLOCKS,
  forLoop: (v, s, e, st, d) => cFor(v, s, e, st, d),
  breakpoint: "debugger; // Breakpoint",
  file: {
    open: (p, mode) =>
      mode === "read"
        ? [`fileLines = fs.readFileSync(${p}, "utf8").split(/\\r?\\n/);`, `if (fileLines[fileLines.length - 1] === "") fileLines.pop();`, "filePos = 0;"]
        : [`filePath = ${p};`, `fileOut = "";`],
    readValue: (t) => ({ Integer: "parseInt(fileLines[filePos++])", Real: "parseFloat(fileLines[filePos++])", String: "fileLines[filePos++]", Boolean: 'fileLines[filePos++] === "true"', Unknown: "fileLines[filePos++]" })[t],
    write: (e, t) => `fileOut += ${t === "String" ? e : `String(${e})`} + "\\n";`,
    close: (m) => (m === "read" ? "fileLines = [];" : `fs.${m === "append" ? "appendFileSync" : "writeFileSync"}(filePath, fileOut);`),
    eof: "(filePos >= fileLines.length)",
    notEof: "filePos < fileLines.length",
  },
  func: (f, c, body) => {
    const ps = params(f, (n, t, a) => `${n}: ${tsType[t]}${a ? "[]" : ""}`, c);
    const ret = f.returnType === "None" ? "void" : tsType[f.returnType];
    return [`function ${f.name}(${ps}): ${ret} {`, ...bodyWithReturn(c, body, f.returnType === "None" ? null : `return ${f.returnVar};`), "}"];
  },
  program: (_p, x) => [
    ...x.header,
    "// Runs with Node.js (needs: npm install --save-dev typescript @types/node)",
    "",
    'import * as fs from "fs";',
    "",
    "// Reads one line typed on the keyboard.",
    "function readLine(): string {",
    "    const buffer = new Uint8Array(1);",
    '    let line = "";',
    "    while (fs.readSync(0, buffer, 0, 1, null) === 1 && buffer[0] !== 10) line += String.fromCharCode(buffer[0]);",
    '    return line.replace(/\\r$/, "");',
    "}",
    "",
    ...(x.feats.files ? ['let fileLines: string[] = [], filePos = 0, filePath = "", fileOut = "";', ""] : []),
    "function main(): void {",
    ...x.main.map((l) => (l ? "    " + l : l)),
    "}",
    ...x.funcs.flatMap((f) => ["", ...f]),
    "",
    "main();",
  ],
};

// ------------------------------------------------------------------ Kotlin

const ktType: Record<DataType, string> = { Integer: "Int", Real: "Double", String: "String", Boolean: "Boolean" };
const ktArray: Record<DataType, string> = { Integer: "IntArray", Real: "DoubleArray", String: "Array<String>", Boolean: "BooleanArray" };
const ktDefault: Record<DataType, string> = { Integer: "0", Real: "0.0", String: '""', Boolean: "false" };

export const Kotlin: LangSpec = {
  name: "Kotlin",
  toInt: (c) => `(${c}).toInt()`,
  ext: "kt",
  comment: (t) => `// ${t}`,
  pi: "Math.PI",
  str: (s) => JSON.stringify(s).replace(/\$/g, "\\$"),
  pow: (l, r, ints) => (ints ? `Math.pow(${w(l)}.toDouble(), ${w(r)}.toDouble()).toInt()` : `Math.pow(${w(l)}.toDouble(), ${w(r)}.toDouble())`),
  toReal: (c) => `${w(c)}.toDouble()`,
  concat: (l, r, lt) => `${lt === "String" ? l : `${w(l)}.toString()`} + ${r}`,
  toStr: (c) => `${w(c)}.toString()`,
  builtins: {
    Abs: (a) => `Math.abs(${a[0]})`,
    Arccos: (a) => `Math.acos(${a[0]})`,
    Arcsin: (a) => `Math.asin(${a[0]})`,
    Arctan: (a) => `Math.atan(${a[0]})`,
    Cos: (a) => `Math.cos(${a[0]})`,
    Int: (_a, r) => `${r}.toInt()`,
    Log: (a) => `Math.log(${a[0]})`,
    Log10: (a) => `Math.log10(${a[0]})`,
    Sgn: (_a, r) => `Math.signum(${r}.toDouble()).toInt()`,
    Sin: (a) => `Math.sin(${a[0]})`,
    Sqrt: (_a, r) => `Math.sqrt(${r}.toDouble())`,
    Tan: (a) => `Math.tan(${a[0]})`,
    Random: (a) => `(Math.random() * ${w(a[0])}).toInt()`,
    Len: (_a, r) => `${r}.length`,
    Char: (a, r) => `${r}[${a[1]}].toString()`,
    ToChar: (_a, r) => `${r}.toChar().toString()`,
    ToCode: (_a, r) => `${r}[0].code`,
    ToInteger: (_a, r) => `${r}.trim().toInt()`,
    ToReal: (_a, r) => `${r}.trim().toDouble()`,
    ToString: (_a, r) => `${r}.toString()`,
    ToFixed: (a) => `String.format("%." + ${a[1]} + "f", ${a[0]})`,
    Size: (_a, r) => `${r}.size`,
  },
  declare: (n, t, isArr, size) => (isArr ? (t === "String" ? `val ${n} = Array(${size}) { "" }` : `val ${n} = ${ktArray[t]}(${size})`) : `var ${n}: ${ktType[t]} = ${ktDefault[t]}`),
  readValue: (t) => ({ Integer: "readLine()!!.trim().toInt()", Real: "readLine()!!.trim().toDouble()", String: "readLine()!!", Boolean: 'readLine()!!.trim() == "true"', Unknown: "readLine()!!" })[t],
  output: (e, nl) => `${nl ? "println" : "print"}(${e})`,
  ifThen: C_BLOCKS.ifThen,
  else: C_BLOCKS.else,
  endIf: C_BLOCKS.endIf,
  whileLoop: C_BLOCKS.whileLoop,
  doLoop: (cond) => ({ start: "do {", end: `} while (${cond})` }),
  forLoop: (v, s, e, st, d) => whileFor(v, s, e, st, d, { assign: (t, x) => `${t} = ${x}`, whileStart: (c) => `while (${c}) {`, whileEnd: "}" }),
  file: {
    open: (p, mode) => (mode === "read" ? `fileReader = java.io.File(${p}).bufferedReader()` : `fileWriter = java.io.PrintWriter(java.io.FileWriter(${p}, ${mode === "append"}))`),
    readValue: (t) => ({ Integer: "fileReader!!.readLine().trim().toInt()", Real: "fileReader!!.readLine().trim().toDouble()", String: "fileReader!!.readLine()", Boolean: 'fileReader!!.readLine().trim() == "true"', Unknown: "fileReader!!.readLine()" })[t],
    write: (e) => `fileWriter!!.println(${e})`,
    close: (m) => (m === "read" ? "fileReader!!.close()" : "fileWriter!!.close()"),
    eof: "!fileReader!!.ready()",
    notEof: "fileReader!!.ready()",
  },
  func: (f, c, body) => {
    const ps = params(f, (n, t, a) => `${n}: ${a ? ktArray[t] : ktType[t]}`, c);
    const ret = f.returnType === "None" ? "" : `: ${ktType[f.returnType]}`;
    const pre = [...c.assignedParams].map((n) => `var ${n} = ${n}`);
    return [`fun ${f.name}(${ps})${ret} {`, ...bodyWithReturn(c, body, f.returnType === "None" ? null : `return ${f.returnVar}`, pre), "}"];
  },
  program: (_p, x) => [
    ...x.header,
    "",
    ...(x.feats.files ? ["var fileReader: java.io.BufferedReader? = null", "var fileWriter: java.io.PrintWriter? = null", ""] : []),
    "fun main() {",
    ...x.main.map((l) => (l ? "    " + l : l)),
    "}",
    ...x.funcs.flatMap((f) => ["", ...f]),
  ],
};

// ------------------------------------------------------------------ Swift

const swType: Record<DataType, string> = { Integer: "Int", Real: "Double", String: "String", Boolean: "Bool" };
const swDefault: Record<DataType, string> = { Integer: "0", Real: "0.0", String: '""', Boolean: "false" };

export const Swift: LangSpec = {
  name: "Swift",
  toInt: (c) => `Int(${c})`,
  ext: "swift",
  comment: (t) => `// ${t}`,
  pi: "Double.pi",
  toReal: (c) => `Double(${c})`,
  mod: (l, r, ints) => (ints ? `${l} % ${r}` : `${w(l)}.truncatingRemainder(dividingBy: ${r})`),
  pow: (l, r, ints) => (ints ? `Int(pow(Double(${l}), Double(${r})))` : `pow(${l}, ${r})`),
  concat: (l, r, lt, rt) => `${lt === "String" ? l : `String(${l})`} + ${rt === "String" ? r : `String(${r})`}`,
  toStr: (c) => `String(${c})`,
  builtins: {
    Abs: (a) => `abs(${a[0]})`,
    Arccos: (a) => `acos(${a[0]})`,
    Arcsin: (a) => `asin(${a[0]})`,
    Arctan: (a) => `atan(${a[0]})`,
    Cos: (a) => `cos(${a[0]})`,
    Int: (a) => `Int(${a[0]})`,
    Log: (a) => `log(${a[0]})`,
    Log10: (a) => `log10(${a[0]})`,
    Sgn: (a, r) => `(${r} > 0 ? 1 : (${r} < 0 ? -1 : 0))`,
    Sin: (a) => `sin(${a[0]})`,
    Sqrt: (a, _r, t) => `sqrt(${t[0] === "Integer" ? `Double(${a[0]})` : a[0]})`,
    Tan: (a) => `tan(${a[0]})`,
    Random: (a) => `Int.random(in: 0..<${w(a[0])})`,
    Len: (_a, r) => `${r}.count`,
    Char: (a, r) => `String(Array(${r})[${a[1]}])`,
    ToChar: (a) => `String(UnicodeScalar(UInt8(${a[0]})))`,
    ToCode: (_a, r) => `Int(${r}.unicodeScalars.first!.value)`,
    ToInteger: (a) => `Int(${a[0]})!`,
    ToReal: (a) => `Double(${a[0]})!`,
    ToString: (a) => `String(${a[0]})`,
    ToFixed: (a) => `String(format: "%." + String(${a[1]}) + "f", ${a[0]})`,
    Size: (_a, r) => `${r}.count`,
  },
  userCall: (f, args) => `${f.name}(${args.map((a, i) => (f.params[i]?.isArray ? `&${a}` : a)).join(", ")})`,
  declare: (n, t, isArr, size) => (isArr ? `var ${n} = [${swType[t]}](repeating: ${swDefault[t]}, count: ${size})` : `var ${n}: ${swType[t]} = ${swDefault[t]}`),
  readValue: (t) => ({ Integer: "Int(readLine()!)!", Real: "Double(readLine()!)!", String: "readLine()!", Boolean: 'readLine()! == "true"', Unknown: "readLine()!" })[t],
  output: (e, nl) => (nl ? `print(${e})` : `print(${e}, terminator: "")`),
  ifThen: (c) => `if ${c} {`,
  else: "} else {",
  endIf: "}",
  whileLoop: (c) => ({ start: `while ${c} {`, end: "}" }),
  doLoop: (c) => ({ start: "repeat {", end: `} while ${c}` }),
  forLoop: (v, s, e, st, d) => whileFor(v, s, e, st, d, { assign: (t, x) => `${t} = ${x}`, whileStart: (c) => `while ${c} {`, whileEnd: "}" }),
  file: {
    open: (p, mode) =>
      mode === "read"
        ? [`fileLines = try! String(contentsOfFile: ${p}, encoding: .utf8).components(separatedBy: "\\n")`, `if fileLines.last == "" { fileLines.removeLast() }`, "filePos = 0"]
        : [`filePath = ${p}`, `fileOut = ""`],
    readStmt: (target, t) => [`${target} = ${({ Integer: "Int(fileLines[filePos])!", Real: "Double(fileLines[filePos])!", String: "fileLines[filePos]", Boolean: 'fileLines[filePos] == "true"', Unknown: "fileLines[filePos]" })[t]}`, "filePos += 1"],
    write: (e, t) => `fileOut += ${t === "String" ? e : `String(${e})`} + "\\n"`,
    close: (m) =>
      m === "read"
        ? "fileLines = []"
        : m === "append"
          ? ["if let handle = FileHandle(forWritingAtPath: filePath) {", "    handle.seekToEndOfFile()", "    handle.write(fileOut.data(using: .utf8)!)", "    handle.closeFile()", "} else {", "    try! fileOut.write(toFile: filePath, atomically: true, encoding: .utf8)", "}"]
          : "try! fileOut.write(toFile: filePath, atomically: true, encoding: .utf8)",
    eof: "(filePos >= fileLines.count)",
    notEof: "filePos < fileLines.count",
  },
  func: (f, c, body) => {
    const ps = params(f, (n, t, a) => (a ? `_ ${n}: inout [${swType[t]}]` : `_ ${n}: ${swType[t]}`), c);
    const ret = f.returnType === "None" ? "" : ` -> ${swType[f.returnType]}`;
    const pre = [...c.assignedParams].map((n) => `var ${n} = ${n}`);
    return [`func ${f.name}(${ps})${ret} {`, ...bodyWithReturn(c, body, f.returnType === "None" ? null : `return ${f.returnVar}`, pre), "}"];
  },
  program: (_p, x) => [
    ...x.header,
    "",
    "import Foundation",
    "",
    ...(x.feats.files ? ["var fileLines: [String] = []", "var filePos = 0", 'var filePath = ""', 'var fileOut = ""', ""] : []),
    ...x.funcs.flatMap((f) => [...f, ""]),
    "// Main",
    ...x.main,
  ],
};

// ------------------------------------------------------------------ Scala

const scType: Record<DataType, string> = { Integer: "Int", Real: "Double", String: "String", Boolean: "Boolean" };
const scDefault: Record<DataType, string> = { Integer: "0", Real: "0.0", String: '""', Boolean: "false" };

export const Scala: LangSpec = {
  name: "Scala",
  toInt: (c) => `(${c}).toInt`,
  ext: "scala",
  comment: (t) => `// ${t}`,
  pi: "math.Pi",
  index: (n, i) => `${n}(${i})`,
  pow: (l, r, ints) => (ints ? `math.pow(${l}, ${r}).toInt` : `math.pow(${l}, ${r})`),
  concat: (l, r, lt) => `${lt === "String" ? l : `${w(l)}.toString`} + ${r}`,
  toStr: (c) => `${w(c)}.toString`,
  builtins: {
    Abs: (a) => `math.abs(${a[0]})`,
    Arccos: (a) => `math.acos(${a[0]})`,
    Arcsin: (a) => `math.asin(${a[0]})`,
    Arctan: (a) => `math.atan(${a[0]})`,
    Cos: (a) => `math.cos(${a[0]})`,
    Int: (_a, r) => `${r}.toInt`,
    Log: (a) => `math.log(${a[0]})`,
    Log10: (a) => `math.log10(${a[0]})`,
    Sgn: (_a, r) => `math.signum(${r}.toDouble).toInt`,
    Sin: (a) => `math.sin(${a[0]})`,
    Sqrt: (a) => `math.sqrt(${a[0]})`,
    Tan: (a) => `math.tan(${a[0]})`,
    Random: (a) => `scala.util.Random.nextInt(${a[0]})`,
    Len: (_a, r) => `${r}.length`,
    Char: (a, r) => `${r}(${a[1]}).toString`,
    ToChar: (_a, r) => `${r}.toChar.toString`,
    ToCode: (_a, r) => `${r}(0).toInt`,
    ToInteger: (_a, r) => `${r}.trim.toInt`,
    ToReal: (_a, r) => `${r}.trim.toDouble`,
    ToString: (_a, r) => `${r}.toString`,
    ToFixed: (a) => `("%." + ${a[1]} + "f").format(${a[0]})`,
    Size: (_a, r) => `${r}.length`,
  },
  declare: (n, t, isArr, size) => (isArr ? (t === "String" ? `val ${n} = Array.fill(${size})("")` : `val ${n} = new Array[${scType[t]}](${size})`) : `var ${n}: ${scType[t]} = ${scDefault[t]}`),
  readValue: (t) => ({ Integer: "scala.io.StdIn.readLine().trim.toInt", Real: "scala.io.StdIn.readLine().trim.toDouble", String: "scala.io.StdIn.readLine()", Boolean: 'scala.io.StdIn.readLine().trim == "true"', Unknown: "scala.io.StdIn.readLine()" })[t],
  output: (e, nl) => `${nl ? "println" : "print"}(${e})`,
  ifThen: C_BLOCKS.ifThen,
  else: C_BLOCKS.else,
  endIf: C_BLOCKS.endIf,
  whileLoop: C_BLOCKS.whileLoop,
  // Scala has no do-while: the body runs inside the condition block.
  doLoop: (cond) => ({ start: "while ({", inside: cond, end: "}) ()" }),
  forLoop: (v, s, e, st, d) => whileFor(v, s, e, st, d, { assign: (t, x) => `${t} = ${x}`, whileStart: (c) => `while (${c}) {`, whileEnd: "}" }),
  file: {
    open: (p, mode) => (mode === "read" ? `fileReader = new java.io.BufferedReader(new java.io.FileReader(${p}))` : `fileWriter = new java.io.PrintWriter(new java.io.FileWriter(${p}, ${mode === "append"}))`),
    readValue: (t) => ({ Integer: "fileReader.readLine().trim.toInt", Real: "fileReader.readLine().trim.toDouble", String: "fileReader.readLine()", Boolean: 'fileReader.readLine().trim == "true"', Unknown: "fileReader.readLine()" })[t],
    write: (e) => `fileWriter.println(${e})`,
    close: (m) => (m === "read" ? "fileReader.close()" : "fileWriter.close()"),
    eof: "!fileReader.ready()",
    notEof: "fileReader.ready()",
  },
  func: (f, c, body) => {
    const ps = params(f, (n, t, a, assigned) => `${assigned ? `${n}0` : n}: ${a ? `Array[${scType[t]}]` : scType[t]}`, c);
    const ret = f.returnType === "None" ? "Unit" : scType[f.returnType];
    const pre = [...c.assignedParams].map((n) => `var ${n} = ${n}0`);
    return [`def ${f.name}(${ps}): ${ret} = {`, ...bodyWithReturn(c, body, f.returnType === "None" ? null : f.returnVar, pre), "}"];
  },
  program: (_p, x) => [
    ...x.header,
    "",
    "object Main {",
    ...(x.feats.files ? ["    var fileReader: java.io.BufferedReader = null", "    var fileWriter: java.io.PrintWriter = null", ""] : []),
    "    def main(args: Array[String]): Unit = {",
    ...x.main.map((l) => (l ? "        " + l : l)),
    "    }",
    ...x.funcs.flatMap((f) => ["", ...f.map((l) => (l ? "    " + l : l))]),
    "}",
  ],
};

// ------------------------------------------------------------------ Groovy

const grType: Record<DataType, string> = { Integer: "int", Real: "double", String: "String", Boolean: "boolean" };

export const Groovy: LangSpec = {
  name: "Groovy",
  toInt: (c) => `(int) (${c})`,
  ext: "groovy",
  comment: (t) => `// ${t}`,
  str: (s) => JSON.stringify(s).replace(/\$/g, "\\$"),
  pi: "Math.PI",
  intDiv: (l, r) => `${w(l)}.intdiv(${r})`,
  pow: (l, r, ints) => (ints ? `(int) (${l} ** ${r})` : `${w(l)} ** ${w(r)}`),
  concat: (l, r, lt) => `${lt === "String" ? l : `String.valueOf(${l})`} + ${r}`,
  toStr: (c) => `String.valueOf(${c})`,
  builtins: {
    Abs: (a) => `Math.abs(${a[0]})`,
    Arccos: (a) => `Math.acos(${a[0]})`,
    Arcsin: (a) => `Math.asin(${a[0]})`,
    Arctan: (a) => `Math.atan(${a[0]})`,
    Cos: (a) => `Math.cos(${a[0]})`,
    Int: (a) => `(int) ${w(a[0])}`,
    Log: (a) => `Math.log(${a[0]})`,
    Log10: (a) => `Math.log10(${a[0]})`,
    Sgn: (a) => `(int) Math.signum(${a[0]})`,
    Sin: (a) => `Math.sin(${a[0]})`,
    Sqrt: (a) => `Math.sqrt(${a[0]})`,
    Tan: (a) => `Math.tan(${a[0]})`,
    Random: (a) => `(int) (Math.random() * ${w(a[0])})`,
    Len: (_a, r) => `${r}.length()`,
    Char: (a, r) => `${r}[${a[1]}]`,
    ToChar: (a) => `((char) ${w(a[0])}).toString()`,
    ToCode: (_a, r) => `(int) ${r}.charAt(0)`,
    ToInteger: (_a, r) => `${r}.trim().toInteger()`,
    ToReal: (_a, r) => `${r}.trim().toDouble()`,
    ToString: (a) => `String.valueOf(${a[0]})`,
    ToFixed: (a) => `String.format("%." + ${a[1]} + "f", ${a[0]})`,
    Size: (_a, r) => `${r}.length`,
  },
  declare: (n, t, isArr, size) => (isArr ? `${grType[t]}[] ${n} = new ${grType[t]}[${size}]` : `${grType[t]} ${n} = ${({ Integer: "0", Real: "0.0", String: '""', Boolean: "false" })[t]}`),
  readValue: (t) => ({ Integer: "stdin.readLine().trim().toInteger()", Real: "stdin.readLine().trim().toDouble()", String: "stdin.readLine()", Boolean: 'stdin.readLine().trim() == "true"', Unknown: "stdin.readLine()" })[t],
  output: (e, nl) => `${nl ? "println" : "print"}(${e})`,
  ...C_BLOCKS,
  doLoop: (cond) => ({ start: "do {", end: `} while (${cond})` }),
  forLoop: (v, s, e, st, d) => cFor(v, s, e, st, d),
  file: {
    open: (p, mode) => (mode === "read" ? `fileReader = new File(${p}).newReader()` : `fileWriter = new PrintWriter(new FileWriter(${p}, ${mode === "append"}))`),
    readValue: (t) => ({ Integer: "fileReader.readLine().trim().toInteger()", Real: "fileReader.readLine().trim().toDouble()", String: "fileReader.readLine()", Boolean: 'fileReader.readLine().trim() == "true"', Unknown: "fileReader.readLine()" })[t],
    write: (e) => `fileWriter.println(${e})`,
    close: (m) => (m === "read" ? "fileReader.close()" : "fileWriter.close()"),
    eof: "!fileReader.ready()",
    notEof: "fileReader.ready()",
  },
  func: (f, c, body) => {
    const ps = params(f, (n, t, a) => `${grType[t]}${a ? "[]" : ""} ${n}`, c);
    const ret = f.returnType === "None" ? "void" : grType[f.returnType];
    return [`${ret} ${f.name}(${ps}) {`, ...bodyWithReturn(c, body, f.returnType === "None" ? null : `return ${f.returnVar}`), "}"];
  },
  program: (_p, x) => [
    ...x.header,
    "",
    "@groovy.transform.Field BufferedReader stdin = new BufferedReader(new InputStreamReader(System.in))",
    ...(x.feats.files ? ["@groovy.transform.Field BufferedReader fileReader", "@groovy.transform.Field PrintWriter fileWriter"] : []),
    "",
    ...x.funcs.flatMap((f) => [...f, ""]),
    "// Main",
    ...x.main,
  ],
};

// ------------------------------------------------------------------ Rust

const rsType: Record<DataType, string> = { Integer: "i64", Real: "f64", String: "String", Boolean: "bool" };
const rsDefault: Record<DataType, string> = { Integer: "0", Real: "0.0", String: "String::new()", Boolean: "false" };
const isPlainRef = (v: string) => /^[A-Za-z_]\w*(\[[^\]]+\])?$/.test(v);

export const Rust: LangSpec = {
  name: "Rust",
  toInt: (c) => `(${c}) as i64`,
  ext: "rs",
  comment: (t) => `// ${t}`,
  pi: "std::f64::consts::PI",
  str: (s) => `String::from(${JSON.stringify(s)})`,
  index: (n, i) => `${n}[${/^\w+$/.test(i) ? i : `(${i})`} as usize]`,
  toReal: (c) => `(${c} as f64)`,
  pow: (l, r, ints) => (ints ? `(${l} as i64).pow(${w(r)} as u32)` : `(${l} as f64).powf(${r} as f64)`),
  concat: (l, r) => `format!("{}{}", ${l}, ${r})`,
  toStr: (c) => `${w(c)}.to_string()`,
  builtins: {
    Abs: (_a, r, t) => `(${r} as ${t[0] === "Real" ? "f64" : "i64"}).abs()`,
    Arccos: (_a, r) => `(${r} as f64).acos()`,
    Arcsin: (_a, r) => `(${r} as f64).asin()`,
    Arctan: (_a, r) => `(${r} as f64).atan()`,
    Cos: (_a, r) => `(${r} as f64).cos()`,
    Int: (_a, r) => `(${r} as i64)`,
    Log: (_a, r) => `(${r} as f64).ln()`,
    Log10: (_a, r) => `(${r} as f64).log10()`,
    Sgn: (_a, r, t) => (t[0] === "Real" ? `(if ${r} > 0.0 { 1 } else if ${r} < 0.0 { -1 } else { 0 })` : `(${r} as i64).signum()`),
    Sin: (_a, r) => `(${r} as f64).sin()`,
    Sqrt: (_a, r) => `(${r} as f64).sqrt()`,
    Tan: (_a, r) => `(${r} as f64).tan()`,
    Random: (a, _r, _t, c) => {
      c.uses.add("random");
      return `random(${a[0]})`;
    },
    Len: (_a, r) => `(${r}.chars().count() as i64)`,
    Char: (a, r) => `${r}.chars().nth(${w(a[1])} as usize).unwrap().to_string()`,
    ToChar: (_a, r) => `((${r} as u8) as char).to_string()`,
    ToCode: (_a, r) => `(${r}.chars().next().unwrap() as i64)`,
    ToInteger: (_a, r) => `${r}.trim().parse::<i64>().unwrap()`,
    ToReal: (_a, r) => `${r}.trim().parse::<f64>().unwrap()`,
    ToString: (_a, r) => `${r}.to_string()`,
    ToFixed: (a) => `format!("{:.*}", ${w(a[1])} as usize, ${a[0]})`,
    Size: (_a, r) => `(${r}.len() as i64)`,
  },
  userCall: (f, args, c, _s, argExprs) =>
    `${f.name}(${args
      .map((a, i) => {
        const p = f.params[i];
        if (p?.isArray) return c.func.params.some((q) => q.name === a && q.isArray) ? a : `&mut ${a}`;
        if (p?.type === "String" && argExprs[i] && isPlainRef(a)) return `${a}.clone()`;
        return a;
      })
      .join(", ")})`,
  declare: (n, t, isArr, size) => (isArr ? `let mut ${n}: Vec<${rsType[t]}> = vec![${rsDefault[t]}; (${size}) as usize];` : `let mut ${n}: ${rsType[t]} = ${rsDefault[t]};`),
  assign: (t, v, _c, tt) => `${t} = ${tt === "String" && isPlainRef(v) ? `${v}.clone()` : v};`,
  readValue: (t, c) => {
    c.uses.add("readline");
    return ({ Integer: "read_line().trim().parse::<i64>().unwrap()", Real: "read_line().trim().parse::<f64>().unwrap()", String: "read_line()", Boolean: 'read_line().trim() == "true"', Unknown: "read_line()" })[t];
  },
  output: (e, nl) => (nl ? `println!("{}", ${e});` : [`print!("{}", ${e});`, "std::io::stdout().flush().unwrap();"]),
  call: (code) => `${code};`,
  ifThen: (c) => `if ${c} {`,
  else: "} else {",
  endIf: "}",
  whileLoop: (c) => ({ start: `while ${c} {`, end: "}" }),
  doLoop: (c) => ({ start: "loop {", inside: `if !(${c}) { break; }`, end: "}" }),
  forLoop: (v, s, e, st, d) => whileFor(v, s, e, st, d, { assign: (t, x) => `${t} = ${x};`, whileStart: (c) => `while ${c} {`, whileEnd: "}" }),
  file: {
    open: (p, mode) =>
      mode === "read"
        ? [`let file_lines: Vec<String> = std::fs::read_to_string(${p}).unwrap().lines().map(String::from).collect();`, "let mut file_pos: usize = 0;"]
        : [`let file_path = ${p};`, "let mut file_out = String::new();"],
    readStmt: (target, t) => [`${target} = ${({ Integer: "file_lines[file_pos].trim().parse::<i64>().unwrap()", Real: "file_lines[file_pos].trim().parse::<f64>().unwrap()", String: "file_lines[file_pos].clone()", Boolean: 'file_lines[file_pos].trim() == "true"', Unknown: "file_lines[file_pos].clone()" })[t]};`, "file_pos += 1;"],
    write: (e) => `file_out.push_str(&format!("{}\\n", ${e}));`,
    close: (m) =>
      m === "read"
        ? "// file closed"
        : m === "append"
          ? "std::io::Write::write_all(&mut std::fs::OpenOptions::new().create(true).append(true).open(&file_path).unwrap(), file_out.as_bytes()).unwrap();"
          : "std::fs::write(&file_path, &file_out).unwrap();",
    eof: "(file_pos >= file_lines.len())",
    notEof: "file_pos < file_lines.len()",
  },
  func: (f, c, body) => {
    const ps = params(f, (n, t, a) => `${n}: ${a ? `&mut Vec<${rsType[t]}>` : rsType[t]}`, c);
    const ret = f.returnType === "None" ? "" : ` -> ${rsType[f.returnType]}`;
    const pre = [...c.assignedParams].map((n) => `let mut ${n} = ${n};`);
    return [`fn ${f.name}(${ps})${ret} {`, ...bodyWithReturn(c, body, f.returnType === "None" ? null : f.returnVar, pre), "}"];
  },
  program: (_p, x) => [
    ...x.header,
    "",
    "#![allow(unused_mut, unused_assignments, unused_variables, unused_imports, non_snake_case)]",
    "use std::io::Write;",
    "",
    ...(x.uses.has("readline")
      ? ["fn read_line() -> String {", "    let mut line = String::new();", "    std::io::stdin().read_line(&mut line).unwrap();", '    line.trim_end_matches(&[\'\\r\', \'\\n\'][..]).to_string()', "}", ""]
      : []),
    ...(x.uses.has("random")
      ? [
          "fn random(n: i64) -> i64 {",
          "    // Simple pseudo-random number from the clock (no external crates needed).",
          "    let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().subsec_nanos() as i64;",
          "    nanos % n",
          "}",
          "",
        ]
      : []),
    "fn main() {",
    ...x.main.map((l) => (l ? "    " + l : l)),
    "}",
    ...x.funcs.flatMap((f) => ["", ...f]),
  ],
};

// ------------------------------------------------------------------ Go

const goType: Record<DataType, string> = { Integer: "int", Real: "float64", String: "string", Boolean: "bool" };

export const Go: LangSpec = {
  name: "Go",
  toInt: (c) => `int(${c})`,
  ext: "go",
  indent: "\t",
  comment: (t) => `// ${t}`,
  pi: "math.Pi",
  toReal: (c) => `float64(${c})`,
  mod: (l, r, ints) => (ints ? `${l} % ${r}` : `math.Mod(${l}, ${r})`),
  pow: (l, r, ints) => (ints ? `int(math.Pow(float64(${l}), float64(${r})))` : `math.Pow(${l}, ${r})`),
  concat: (l, r, lt, rt) => `${lt === "String" ? l : `fmt.Sprint(${l})`} + ${rt === "String" ? r : `fmt.Sprint(${r})`}`,
  toStr: (c) => `fmt.Sprint(${c})`,
  builtins: {
    Abs: (a, _r, t) => (t[0] === "Integer" ? `int(math.Abs(float64(${a[0]})))` : `math.Abs(${a[0]})`),
    Arccos: (a, _r, t) => `math.Acos(${t[0] === "Integer" ? `float64(${a[0]})` : a[0]})`,
    Arcsin: (a, _r, t) => `math.Asin(${t[0] === "Integer" ? `float64(${a[0]})` : a[0]})`,
    Arctan: (a, _r, t) => `math.Atan(${t[0] === "Integer" ? `float64(${a[0]})` : a[0]})`,
    Cos: (a, _r, t) => `math.Cos(${t[0] === "Integer" ? `float64(${a[0]})` : a[0]})`,
    Int: (a) => `int(${a[0]})`,
    Log: (a, _r, t) => `math.Log(${t[0] === "Integer" ? `float64(${a[0]})` : a[0]})`,
    Log10: (a, _r, t) => `math.Log10(${t[0] === "Integer" ? `float64(${a[0]})` : a[0]})`,
    Sgn: (a, _r, _t, c) => {
      c.uses.add("sgn");
      return `sgn(float64(${a[0]}))`;
    },
    Sin: (a, _r, t) => `math.Sin(${t[0] === "Integer" ? `float64(${a[0]})` : a[0]})`,
    Sqrt: (a, _r, t) => `math.Sqrt(${t[0] === "Integer" ? `float64(${a[0]})` : a[0]})`,
    Tan: (a, _r, t) => `math.Tan(${t[0] === "Integer" ? `float64(${a[0]})` : a[0]})`,
    Random: (a) => `rand.Intn(${a[0]})`,
    Len: (a) => `len(${a[0]})`,
    Char: (a, r) => `string(${r}[${a[1]}])`,
    ToChar: (a) => `string(rune(${a[0]}))`,
    ToCode: (_a, r) => `int(${r}[0])`,
    ToInteger: (a, _r, _t, c) => {
      c.uses.add("toInteger");
      return `toInteger(${a[0]})`;
    },
    ToReal: (a, _r, _t, c) => {
      c.uses.add("toReal");
      return `toReal(${a[0]})`;
    },
    ToString: (a) => `fmt.Sprint(${a[0]})`,
    ToFixed: (a) => `strconv.FormatFloat(${a[0]}, 'f', ${a[1]}, 64)`,
    Size: (a) => `len(${a[0]})`,
  },
  declare: (n, t, isArr, size) => (isArr ? [`${n} := make([]${goType[t]}, ${size})`, `_ = ${n}`] : [`var ${n} ${goType[t]}`, `_ = ${n}`]),
  inputStmt: (target) => `fmt.Scan(&${target})`,
  output: (e, nl) => `fmt.${nl ? "Println" : "Print"}(${e})`,
  ifThen: (c) => `if ${c} {`,
  else: "} else {",
  endIf: "}",
  whileLoop: (c) => ({ start: `for ${c} {`, end: "}" }),
  doLoop: (c) => ({ start: "for {", inside: [`if !(${c}) {`, "\tbreak", "}"], end: "}" }),
  forLoop: (v, s, e, st, d) => {
    const cmp = d ? ">=" : "<=";
    const inc = d ? (st ? `${v} -= ${st}` : `${v}--`) : st ? `${v} += ${st}` : `${v}++`;
    return { start: `for ${v} = ${s}; ${v} ${cmp} ${e}; ${inc} {`, end: "}" };
  },
  file: {
    open: (p, mode, c) => {
      c.uses.add("files");
      return mode === "read" ? `openRead(${p})` : `openWrite(${p}, ${mode === "append"})`;
    },
    readValue: (t, c) => {
      if (t === "Integer") c.uses.add("toInteger");
      if (t === "Real") c.uses.add("toReal");
      return ({ Integer: "toInteger(readLine())", Real: "toReal(readLine())", String: "readLine()", Boolean: 'readLine() == "true"', Unknown: "readLine()" })[t];
    },
    write: (e) => `writeLine(fmt.Sprint(${e}))`,
    close: (m) => (m === "read" ? "fileLines = nil" : "closeWrite()"),
    eof: "(filePos >= len(fileLines))",
    notEof: "filePos < len(fileLines)",
  },
  func: (f, c, body) => {
    const ps = params(f, (n, t, a) => `${n} ${a ? "[]" : ""}${goType[t]}`, c);
    const ret = f.returnType === "None" ? "" : ` ${goType[f.returnType]}`;
    return [`func ${f.name}(${ps})${ret} {`, ...bodyWithReturn(c, body, f.returnType === "None" ? null : `return ${f.returnVar}`), "}"];
  },
  program: (_p, x) => {
    const all = [...x.main, ...x.funcs.flat()].join("\n");
    const imports = ["fmt"];
    if (/\bmath\./.test(all)) imports.push("math");
    if (/\brand\./.test(all)) imports.push("math/rand");
    if (/\bstrconv\./.test(all) || x.uses.has("toInteger") || x.uses.has("toReal")) imports.push("strconv");
    if (x.uses.has("files")) imports.push("os", "strings");
    if (x.uses.has("toInteger") || x.uses.has("toReal")) {
      if (!imports.includes("strings")) imports.push("strings");
    }
    const helpers: string[] = [];
    if (x.uses.has("sgn")) helpers.push("func sgn(x float64) int {", "\tif x > 0 {", "\t\treturn 1", "\t} else if x < 0 {", "\t\treturn -1", "\t}", "\treturn 0", "}", "");
    if (x.uses.has("toInteger")) helpers.push("func toInteger(s string) int {", "\tn, _ := strconv.Atoi(strings.TrimSpace(s))", "\treturn n", "}", "");
    if (x.uses.has("toReal")) helpers.push("func toReal(s string) float64 {", "\tn, _ := strconv.ParseFloat(strings.TrimSpace(s), 64)", "\treturn n", "}", "");
    if (x.uses.has("files")) {
      helpers.push(
        "var fileLines []string",
        "var filePos int",
        "var filePath string",
        "var fileAppend bool",
        "var fileOut strings.Builder",
        "",
        "func openRead(path string) {",
        "\tdata, _ := os.ReadFile(path)",
        '\tfileLines = strings.Split(strings.TrimRight(string(data), "\\n"), "\\n")',
        '\tif len(data) == 0 {',
        "\t\tfileLines = nil",
        "\t}",
        "\tfilePos = 0",
        "}",
        "",
        "func readLine() string {",
        "\tfilePos++",
        '\treturn strings.TrimRight(fileLines[filePos-1], "\\r")',
        "}",
        "",
        "func openWrite(path string, appendMode bool) {",
        "\tfilePath, fileAppend = path, appendMode",
        "\tfileOut.Reset()",
        "}",
        "",
        "func writeLine(s string) {",
        '\tfileOut.WriteString(s + "\\n")',
        "}",
        "",
        "func closeWrite() {",
        "\tflags := os.O_CREATE | os.O_WRONLY | os.O_TRUNC",
        "\tif fileAppend {",
        "\t\tflags = os.O_CREATE | os.O_WRONLY | os.O_APPEND",
        "\t}",
        "\tf, _ := os.OpenFile(filePath, flags, 0644)",
        "\tf.WriteString(fileOut.String())",
        "\tf.Close()",
        "}",
        "",
      );
    }
    return [
      ...x.header,
      "",
      "package main",
      "",
      imports.length === 1 ? `import "${imports[0]}"` : `import (\n${imports.map((i) => `\t"${i}"`).join("\n")}\n)`,
      "",
      ...helpers,
      "func main() {",
      ...x.main.map((l) => (l ? "\t" + l : l)),
      "}",
      ...x.funcs.flatMap((f) => ["", ...f]),
    ];
  },
};

// ------------------------------------------------------------------ PHP

const phpBool = (code: string, t: T) => (t === "Boolean" ? `(${code} ? "true" : "false")` : code);

export const PHP: LangSpec = {
  name: "PHP",
  toInt: (c) => `intval(${c})`,
  ext: "php",
  comment: (t) => `// ${t}`,
  pi: "M_PI",
  str: (s) => JSON.stringify(s).replace(/\$/g, "\\$"),
  ref: (n) => `$${n}`,
  index: (n, i) => `$${n}[${i}]`,
  intDiv: (l, r) => `intdiv(${l}, ${r})`,
  mod: (l, r, ints) => (ints ? `${l} % ${r}` : `fmod(${l}, ${r})`),
  pow: (l, r) => `${l} ** ${r}`,
  concat: (l, r, lt, rt) => `${phpBool(l, lt)} . ${phpBool(r, rt)}`,
  toStr: (c, t) => (t === "Boolean" ? phpBool(c, t) : `strval(${c})`),
  builtins: {
    Abs: (a) => `abs(${a[0]})`,
    Arccos: (a) => `acos(${a[0]})`,
    Arcsin: (a) => `asin(${a[0]})`,
    Arctan: (a) => `atan(${a[0]})`,
    Cos: (a) => `cos(${a[0]})`,
    Int: (a) => `intval(${a[0]})`,
    Log: (a) => `log(${a[0]})`,
    Log10: (a) => `log10(${a[0]})`,
    Sgn: (a) => `(${a[0]} <=> 0)`,
    Sin: (a) => `sin(${a[0]})`,
    Sqrt: (a) => `sqrt(${a[0]})`,
    Tan: (a) => `tan(${a[0]})`,
    Random: (a) => `rand(0, ${a[0]} - 1)`,
    Len: (a) => `strlen(${a[0]})`,
    Char: (a, r) => `${r}[${a[1]}]`,
    ToChar: (a) => `chr(${a[0]})`,
    ToCode: (a) => `ord(${a[0]})`,
    ToInteger: (a) => `intval(${a[0]})`,
    ToReal: (a) => `floatval(${a[0]})`,
    ToString: (a, _r, t) => (t[0] === "Boolean" ? phpBool(a[0], "Boolean") : `strval(${a[0]})`),
    ToFixed: (a) => `number_format(${a[0]}, ${a[1]}, ".", "")`,
    Size: (a) => `count(${a[0]})`,
  },
  declare: (n, t, isArr, size) => (isArr ? `$${n} = array_fill(0, ${size}, ${({ Integer: "0", Real: "0.0", String: '""', Boolean: "false" })[t]});` : `$${n} = ${({ Integer: "0", Real: "0.0", String: '""', Boolean: "false" })[t]};`),
  assign: (t, v) => `${t} = ${v};`,
  readValue: (t) => ({ Integer: "(int) trim(fgets(STDIN))", Real: "(float) trim(fgets(STDIN))", String: 'rtrim(fgets(STDIN), "\\r\\n")', Boolean: 'trim(fgets(STDIN)) === "true"', Unknown: "trim(fgets(STDIN))" })[t],
  output: (e, nl, t) => `echo ${phpBool(e, t)}${nl ? ' . "\\n"' : ""};`,
  call: (code) => `${code};`,
  ...C_BLOCKS,
  forLoop: (v, s, e, st, d) => cFor(v, s, e, st, d),
  breakpoint: "// Breakpoint",
  file: {
    open: (p, mode) =>
      mode === "read" ? [`$GLOBALS["fileLines"] = file(${p}, FILE_IGNORE_NEW_LINES);`, `$GLOBALS["filePos"] = 0;`] : `$GLOBALS["file"] = fopen(${p}, "${mode === "append" ? "a" : "w"}");`,
    readValue: (t) => {
      const r = '$GLOBALS["fileLines"][$GLOBALS["filePos"]++]';
      return ({ Integer: `(int) ${r}`, Real: `(float) ${r}`, String: r, Boolean: `${r} === "true"`, Unknown: r })[t];
    },
    write: (e, t) => `fwrite($GLOBALS["file"], ${phpBool(e, t)} . "\\n");`,
    close: (m) => (m === "read" ? `$GLOBALS["fileLines"] = [];` : `fclose($GLOBALS["file"]);`),
    eof: '($GLOBALS["filePos"] >= count($GLOBALS["fileLines"]))',
    notEof: '$GLOBALS["filePos"] < count($GLOBALS["fileLines"])',
  },
  func: (f, c, body) => {
    const ps = params(f, (n, _t, a) => `${a ? "&" : ""}$${n}`, c);
    return [`function ${f.name}(${ps}) {`, ...bodyWithReturn(c, body, f.returnType === "None" ? null : `return $${f.returnVar};`), "}"];
  },
  program: (_p, x) => ["<?php", ...x.header, "", ...x.funcs.flatMap((f) => [...f, ""]), "// Main", ...x.main],
};

// ------------------------------------------------------------------ Perl

function perlIsParamArray(name: string, c: Ctx): boolean {
  return c.func.params.some((p) => p.name === name && p.isArray);
}
const perlBool = (code: string, t: T) => (t === "Boolean" ? `(${code} ? "true" : "false")` : code);

export const Perl: LangSpec = {
  name: "Perl",
  toInt: (c) => `int(${c})`,
  ext: "pl",
  comment: (t) => `# ${t}`,
  pi: "3.14159265358979",
  str: (s) => JSON.stringify(s).replace(/[$@]/g, (m) => "\\" + m),
  bool: ["1", "0"],
  ref: (n, c) => {
    const v = c.scope.vars.get(n);
    if (v?.isArray) return perlIsParamArray(n, c) ? `@$${n}` : `@${n}`;
    return `$${n}`;
  },
  lhs: (n) => `$${n}`,
  index: (n, i, c) => (perlIsParamArray(n, c) ? `$${n}->[${i}]` : `$${n}[${i}]`),
  strCmp: (l, op, r) => `${l} ${({ "==": "eq", "!=": "ne", "<": "lt", "<=": "le", ">": "gt", ">=": "ge" } as Record<string, string>)[op]} ${r}`,
  intDiv: (l, r) => `int(${l} / ${r})`,
  pow: (l, r) => `${l} ** ${r}`,
  concat: (l, r, lt, rt) => `${perlBool(l, lt)} . ${perlBool(r, rt)}`,
  builtins: {
    Abs: (a) => `abs(${a[0]})`,
    Arccos: (a) => `POSIX::acos(${a[0]})`,
    Arcsin: (a) => `POSIX::asin(${a[0]})`,
    Arctan: (a) => `atan2(${a[0]}, 1)`,
    Cos: (a) => `cos(${a[0]})`,
    Int: (a) => `int(${a[0]})`,
    Log: (a) => `log(${a[0]})`,
    Log10: (a) => `(log(${a[0]}) / log(10))`,
    Sgn: (a) => `(${a[0]} <=> 0)`,
    Sin: (a) => `sin(${a[0]})`,
    Sqrt: (a) => `sqrt(${a[0]})`,
    Tan: (a) => `(sin(${a[0]}) / cos(${a[0]}))`,
    Random: (a) => `int(rand(${a[0]}))`,
    Len: (a) => `length(${a[0]})`,
    Char: (a) => `substr(${a[0]}, ${a[1]}, 1)`,
    ToChar: (a) => `chr(${a[0]})`,
    ToCode: (a) => `ord(${a[0]})`,
    ToInteger: (a) => `int(${a[0]})`,
    ToReal: (a) => `(${a[0]} + 0)`,
    ToString: (a, _r, t) => (t[0] === "Boolean" ? perlBool(a[0], "Boolean") : `"" . ${a[0]}`),
    ToFixed: (a) => `sprintf("%." . ${a[1]} . "f", ${a[0]})`,
    Size: (a) => `scalar(${a[0]})`,
  },
  userCall: (f, args) => `${f.name}(${args.map((a, i) => (f.params[i]?.isArray ? (a.startsWith("@$") ? a.slice(1) : `\\${a}`) : a)).join(", ")})`,
  declare: (n, t, isArr, size) => (isArr ? `my @${n} = (${({ Integer: "0", Real: "0.0", String: '""', Boolean: "0" })[t]}) x (${size});` : `my $${n} = ${({ Integer: "0", Real: "0.0", String: '""', Boolean: "0" })[t]};`),
  assign: (t, v) => `${t} = ${v};`,
  readValue: (t) => {
    const r = "do { my $line = <STDIN>; chomp $line; $line }";
    return ({ Integer: `int(${r})`, Real: `(${r}) + 0`, String: r, Boolean: `(${r}) eq "true"`, Unknown: r })[t];
  },
  output: (e, nl, t) => `print(${perlBool(e, t)}${nl ? ', "\\n"' : ""});`,
  call: (code) => `${code};`,
  ...C_BLOCKS,
  forLoop: (v, s, e, st, d) => cFor(v, s, e, st, d),
  file: {
    open: (p, mode) => `open(FILE, "${({ read: "<", write: ">", append: ">>" } as Record<string, string>)[mode]}", ${p}) or die "Cannot open file: $!";`,
    readValue: (t) => {
      const r = "do { my $line = <FILE>; chomp $line; $line }";
      return ({ Integer: `int(${r})`, Real: `(${r}) + 0`, String: r, Boolean: `(${r}) eq "true"`, Unknown: r })[t];
    },
    write: (e, t) => `print(FILE ${perlBool(e, t)}, "\\n");`,
    close: () => "close(FILE);",
    eof: "eof(FILE)",
    notEof: "!eof(FILE)",
  },
  func: (f, c, body) => {
    const names = f.params.map((p) => `$${p.name}`).join(", ");
    const pre = f.params.length ? [`my (${names}) = @_;`] : [];
    return [`sub ${f.name} {`, ...bodyWithReturn(c, body, f.returnType === "None" ? null : `return $${f.returnVar};`, pre), "}"];
  },
  program: (_p, x) => {
    const all = [...x.main, ...x.funcs.flat()].join("\n");
    return ["#!/usr/bin/perl", ...x.header, "", "use strict;", "use warnings;", ...(/POSIX::/.test(all) ? ["use POSIX ();"] : []), "", "# Main", ...x.main, ...x.funcs.flatMap((f) => ["", ...f])];
  },
};

// ------------------------------------------------------------------ PowerShell

const psType: Record<DataType, string> = { Integer: "int", Real: "double", String: "string", Boolean: "bool" };

export const PowerShell: LangSpec = {
  name: "PowerShell",
  toInt: (c) => `[int][math]::Truncate(${c})`,
  ext: "ps1",
  comment: (t) => `# ${t}`,
  pi: "[math]::PI",
  str: (s) => `"${s.replace(/[`"$]/g, (m) => "`" + m)}"`,
  bool: ["$true", "$false"],
  ref: (n) => `$${n}`,
  index: (n, i) => `$${n}[${i}]`,
  and: "-and",
  or: "-or",
  not: (x) => `-not ${w(x)}`,
  ops: { "==": "-eq", "!=": "-ne", "<": "-lt", "<=": "-le", ">": "-gt", ">=": "-ge" },
  intDiv: (l, r) => `[int][math]::Truncate(${l} / ${r})`,
  pow: (l, r, ints) => (ints ? `[int][math]::Pow(${l}, ${r})` : `[math]::Pow(${l}, ${r})`),
  concat: (l, r) => `[string]${w(l)} + [string]${w(r)}`,
  toStr: (c) => `[string]${w(c)}`,
  builtins: {
    Abs: (a) => `[math]::Abs(${a[0]})`,
    Arccos: (a) => `[math]::Acos(${a[0]})`,
    Arcsin: (a) => `[math]::Asin(${a[0]})`,
    Arctan: (a) => `[math]::Atan(${a[0]})`,
    Cos: (a) => `[math]::Cos(${a[0]})`,
    Int: (a) => `[int][math]::Truncate(${a[0]})`,
    Log: (a) => `[math]::Log(${a[0]})`,
    Log10: (a) => `[math]::Log10(${a[0]})`,
    Sgn: (a) => `[math]::Sign(${a[0]})`,
    Sin: (a) => `[math]::Sin(${a[0]})`,
    Sqrt: (a) => `[math]::Sqrt(${a[0]})`,
    Tan: (a) => `[math]::Tan(${a[0]})`,
    Random: (a) => `(Get-Random -Maximum ${w(a[0])})`,
    Len: (_a, r) => `${r}.Length`,
    Char: (a, r) => `[string]${r}[${a[1]}]`,
    ToChar: (a) => `[string][char]${w(a[0])}`,
    ToCode: (_a, r) => `[int][char]${r}[0]`,
    ToInteger: (a) => `[int]${w(a[0])}`,
    ToReal: (a) => `[double]${w(a[0])}`,
    ToString: (a) => `[string]${w(a[0])}`,
    ToFixed: (a, r) => `${r}.ToString("F" + ${a[1]})`,
    Size: (_a, r) => `${r}.Length`,
  },
  userCall: (f, args, _c, asStatement) => {
    const call = [f.name, ...args.map((a) => w(a))].join(" ");
    return asStatement ? call : `(${call})`;
  },
  declare: (n, t, isArr, size) =>
    isArr ? `$${n} = New-Object ${psType[t]}[] ${w(size)}` : `[${psType[t]}]$${n} = ${({ Integer: "0", Real: "0.0", String: '""', Boolean: "$false" })[t]}`,
  readValue: (t) => ({ Integer: "[int](Read-Host)", Real: "[double](Read-Host)", String: "Read-Host", Boolean: '((Read-Host) -eq "true")', Unknown: "Read-Host" })[t],
  output: (e, nl) => `Write-Host ${w(e)}${nl ? "" : " -NoNewline"}`,
  ...C_BLOCKS,
  doLoop: (cond) => ({ start: "do {", end: `} while (${cond})` }),
  forLoop: (v, s, e, st, d) => {
    const cmp = d ? "-ge" : "-le";
    const inc = d ? (st ? `${v} -= ${st}` : `${v}--`) : st ? `${v} += ${st}` : `${v}++`;
    return { start: `for (${v} = ${s}; ${v} ${cmp} ${e}; ${inc}) {`, end: "}" };
  },
  file: {
    open: (p, mode) =>
      mode === "read" ? [`$script:fileLines = @(Get-Content -Path ${p})`, "$script:filePos = 0"] : [`$script:filePath = ${p}`, `$script:fileAppend = $${mode === "append" ? "true" : "false"}`, "$script:fileOut = @()"],
    readValue: (t) => {
      const r = "$script:fileLines[$script:filePos++]";
      return ({ Integer: `[int]${r}`, Real: `[double]${r}`, String: r, Boolean: `(${r} -eq "true")`, Unknown: r })[t];
    },
    write: (e) => `$script:fileOut += [string]${w(e)}`,
    close: (m) => (m === "read" ? "$script:fileLines = @()" : "if ($script:fileAppend) { Add-Content -Path $script:filePath -Value $script:fileOut } else { Set-Content -Path $script:filePath -Value $script:fileOut }"),
    eof: "($script:filePos -ge $script:fileLines.Count)",
    notEof: "$script:filePos -lt $script:fileLines.Count",
  },
  func: (f, c, body) => {
    const ps = params(f, (n, t, a) => `[${psType[t]}${a ? "[]" : ""}]$${n}`, c);
    return [`function ${f.name}(${ps}) {`, ...bodyWithReturn(c, body, f.returnType === "None" ? null : `return $${f.returnVar}`), "}"];
  },
  program: (_p, x) => [...x.header, "", ...x.funcs.flatMap((f) => [...f, ""]), "# Main", ...x.main],
};

// ------------------------------------------------------------------ AutoHotkey (v2)

export const AutoHotkey: LangSpec = {
  name: "AutoHotkey",
  toInt: (c) => `Integer(${c})`,
  ext: "ahk",
  comment: (t) => `; ${t}`,
  pi: "3.141592653589793",
  str: (s) => `"${s.replace(/`/g, "``").replace(/"/g, '`"')}"`,
  oneBased: true,
  ops: { "==": "=" },
  strCmp: (l, op, r) => `${l} ${op === "==" ? "==" : op} ${r}`,
  mod: (l, r) => `Mod(${l}, ${r})`,
  intDiv: (l, r) => `${l} // ${r}`,
  pow: (l, r) => `${l} ** ${r}`,
  concat: (l, r) => `${l} . ${r}`,
  toStr: (c) => `String(${c})`,
  builtins: {
    Abs: (a) => `Abs(${a[0]})`,
    Arccos: (a) => `ACos(${a[0]})`,
    Arcsin: (a) => `ASin(${a[0]})`,
    Arctan: (a) => `ATan(${a[0]})`,
    Cos: (a) => `Cos(${a[0]})`,
    Int: (a) => `Integer(${a[0]})`,
    Log: (a) => `Ln(${a[0]})`,
    Log10: (a) => `Log(${a[0]})`,
    Sgn: (a, r) => `((${r} > 0) - (${r} < 0))`,
    Sin: (a) => `Sin(${a[0]})`,
    Sqrt: (a) => `Sqrt(${a[0]})`,
    Tan: (a) => `Tan(${a[0]})`,
    Random: (a) => `Random(0, ${a[0]} - 1)`,
    Len: (a) => `StrLen(${a[0]})`,
    Char: (a) => `SubStr(${a[0]}, ${a[1]} + 1, 1)`,
    ToChar: (a) => `Chr(${a[0]})`,
    ToCode: (a) => `Ord(${a[0]})`,
    ToInteger: (a) => `Integer(${a[0]})`,
    ToReal: (a) => `Float(${a[0]})`,
    ToString: (a) => `String(${a[0]})`,
    ToFixed: (a) => `Format("{:." ${a[1]} "f}", ${a[0]})`,
    Size: (_a, r) => `${r}.Length`,
  },
  declare: (n, t, isArr, size) => (isArr ? [`${n} := []`, `Loop ${size}`, `    ${n}.Push(${({ Integer: "0", Real: "0.0", String: '""', Boolean: "false" })[t]})`] : `${n} := ${({ Integer: "0", Real: "0.0", String: '""', Boolean: "false" })[t]}`),
  assign: (t, v) => `${t} := ${v}`,
  inlinePrompt: true,
  readValue: (t, _c, prompt) => {
    const box = `InputBox(${prompt ?? '"Enter a value"'}).Value`;
    return ({ Integer: `Integer(${box})`, Real: `Float(${box})`, String: box, Boolean: `(${box} = "true")`, Unknown: box })[t];
  },
  output: (e, nl) => `FileAppend(${e}${nl ? ' . "`n"' : ""}, "*")`,
  ...C_BLOCKS,
  doLoop: (cond) => ({ start: "Loop {", inside: [`if !(${cond})`, "    break"], end: "}" }),
  forLoop: (v, s, e, st, d) => whileFor(v, s, e, st, d, { assign: (t, x) => `${t} := ${x}`, whileStart: (c) => `while (${c}) {`, whileEnd: "}" }),
  func: (f, c, body) => {
    const ps = f.params.map((p) => (p.isArray ? `${p.name}` : p.name)).join(", ");
    return [`${f.name}(${ps}) {`, ...bodyWithReturn(c, body, f.returnType === "None" ? null : `return ${f.returnVar}`), "}"];
  },
  program: (_p, x) => ["#Requires AutoHotkey v2.0", ...x.header, "", "; Main", ...x.main, ...x.funcs.flatMap((f) => ["", ...f])],
};

// ------------------------------------------------------------------ C

const cType: Record<DataType, string> = { Integer: "long long", Real: "double", String: "char", Boolean: "bool" };
const cRet = (t: Func["returnType"]) => (t === "None" ? "void" : t === "String" ? "const char *" : cType[t]);

/** C keywords and library names a variable must not use, plus the names of the helpers below. */
const C_WORDS =
  "auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while " +
  "bool true false null main file eof stdin stdout stderr " +
  "printf scanf puts fputs fprintf fscanf snprintf sprintf strlen strcmp strcpy strcat memset malloc calloc free exit abort abs labs llabs fabs sqrt pow fmod sin cos tan asin acos atan log log10 exp floor ceil round " +
  "rand srand time atoi atoll atof fopen fclose fgets fgetc ungetc feof remove rename system " +
  "cat str_i str_d str_b ring char_at char_of to_fixed ret_str read_line read_file_line file_eof sgn";

/** A String value as text, for joining with &. */
const cStr = (code: string, t: T): string => (t === "Integer" ? `str_i(${code})` : t === "Real" ? `str_d(${code})` : t === "Boolean" ? `str_b(${code})` : code);

const isPlainName = (code: string) => /^[A-Za-z_]\w*(\[[^\]]*\])?$/.test(code);
/** Integer expressions are cast so printf always receives a long long. */
const cInt = (code: string) => (isPlainName(code) ? code : `(long long)${w(code)}`);

/** printf-style output of one value to a stream (stdout or the open file). */
function cPrint(stream: string | null, e: string, nl: boolean, t: T): string {
  const end = nl ? "\\n" : "";
  const to = stream ?? "stdout";
  if (t === "Integer") return stream ? `fprintf(${to}, "%lld${end}", ${cInt(e)});` : `printf("%lld${end}", ${cInt(e)});`;
  const text = t === "Boolean" ? `${w(e)} ? "true" : "false"` : t === "Real" ? `str_d(${e})` : e;
  if (stream) return `fprintf(${to}, "%s${end}", ${text});`;
  return nl ? `puts(${text});` : `fputs(${text}, stdout);`;
}

/** Length of an array argument: arrays that arrive as parameters carry a hidden `_len` parameter. */
function cArrayLen(name: string, c: Ctx): string {
  const isParam = c.func.params.some((p) => p.isArray && c.engine.id(p.name) === name);
  return isParam ? `${name}_len` : `(long long)(sizeof(${name}) / sizeof(${name}[0]))`;
}

function cParams(f: Func, c: Ctx): string {
  if (!f.params.length) return "void";
  return f.params
    .flatMap((p) => {
      if (p.isArray) return [p.type === "String" ? `char ${p.name}[][STR_MAX]` : `${cType[p.type]} ${p.name}[]`, `long long ${p.name}_len`];
      if (p.type === "String") return [`const char *${c.assignedParams.has(p.name) ? paramIn(p.name) : p.name}`];
      return [`${cType[p.type]} ${p.name}`];
    })
    .join(", ");
}

const cReadValue = (t: T, read: string) =>
  ({ Integer: `atoll(${read})`, Real: `atof(${read})`, String: `${read}`, Boolean: `(strcmp(${read}, "true") == 0)`, Unknown: `${read}` })[t];

/** Helper functions, written only when the program calls them. */
const C_HELPERS: { name: string; lines: string[] }[] = [
  { name: "cat", lines: ["static const char *cat(const char *a, const char *b) {", "    char *r = ring();", '    snprintf(r, RING_SIZE, "%s%s", a, b);', "    return r;", "}"] },
  { name: "str_i", lines: ["static const char *str_i(long long v) {", "    char *r = ring();", '    snprintf(r, RING_SIZE, "%lld", v);', "    return r;", "}"] },
  {
    name: "str_d",
    lines: [
      "static const char *str_d(double v) {",
      "    char *r = ring();",
      '    snprintf(r, RING_SIZE, "%.15g", v);',
      '    if (!strpbrk(r, ".eEn")) strcat(r, ".0");   /* 9 -> 9.0 */',
      "    return r;",
      "}",
    ],
  },
  { name: "str_b", lines: ["static const char *str_b(bool v) {", '    return v ? "true" : "false";', "}"] },
  {
    name: "char_at",
    lines: [
      "static const char *char_at(const char *s, long long i) {",
      "    char *r = ring();",
      "    r[0] = (i >= 0 && i < (long long)strlen(s)) ? s[i] : '\\0';",
      "    r[1] = '\\0';",
      "    return r;",
      "}",
    ],
  },
  { name: "char_of", lines: ["static const char *char_of(long long code) {", "    char *r = ring();", "    r[0] = (char)code;", "    r[1] = '\\0';", "    return r;", "}"] },
  { name: "to_fixed", lines: ["static const char *to_fixed(double v, long long digits) {", "    char *r = ring();", '    snprintf(r, RING_SIZE, "%.*f", (int)digits, v);', "    return r;", "}"] },
  { name: "ret_str", lines: ["static const char *ret_str(const char *s) {", "    char *r = ring();", '    snprintf(r, RING_SIZE, "%s", s);', "    return r;", "}"] },
  {
    name: "read_line",
    lines: [
      "static const char *read_line(void) {",
      "    char *r = ring();",
      "    fflush(stdout);",
      "    if (!fgets(r, RING_SIZE, stdin)) r[0] = '\\0';",
      '    r[strcspn(r, "\\r\\n")] = \'\\0\';',
      "    return r;",
      "}",
    ],
  },
  { name: "sgn", lines: ["static int sgn(double x) {", "    return (x > 0) - (x < 0);", "}"] },
  {
    name: "read_file_line",
    lines: [
      "static const char *read_file_line(void) {",
      "    char *r = ring();",
      "    if (!file || !fgets(r, RING_SIZE, file)) r[0] = '\\0';",
      '    r[strcspn(r, "\\r\\n")] = \'\\0\';',
      "    return r;",
      "}",
    ],
  },
  {
    name: "file_eof",
    lines: ["static bool file_eof(void) {", "    if (!file) return true;", "    int ch = fgetc(file);", "    if (ch == EOF) return true;", "    ungetc(ch, file);", "    return false;", "}"],
  },
];
const C_RING = [
  "static char *ring(void) {",
  "    static char bufs[RING_COUNT][RING_SIZE];",
  "    static int next = 0;",
  "    char *r = bufs[next];",
  "    next = (next + 1) % RING_COUNT;",
  "    return r;",
  "}",
];

export const C: LangSpec = {
  name: "C",
  ext: "c",
  comment: (t) => `// ${t}`,
  ident: reserved(C_WORDS, "_"),
  toInt: (code) => `(long long)(${code})`,
  mod: (l, r, ints) => (ints ? `${l} % ${r}` : `fmod(${l}, ${r})`),
  pow: (l, r, ints) => (ints ? `(long long)pow(${l}, ${r})` : `pow(${l}, ${r})`),
  strCmp: (l, op, r) => `strcmp(${l}, ${r}) ${op} 0`,
  concat: (l, r, lt, rt) => `cat(${cStr(l, lt)}, ${cStr(r, rt)})`,
  toStr: (code, t) => cStr(code, t),
  builtins: {
    Abs: (a, _r, t) => (t[0] === "Integer" ? `llabs(${a[0]})` : `fabs(${a[0]})`),
    Arccos: (a) => `acos(${a[0]})`,
    Arcsin: (a) => `asin(${a[0]})`,
    Arctan: (a) => `atan(${a[0]})`,
    Cos: (a) => `cos(${a[0]})`,
    Int: (a) => `(long long)(${a[0]})`,
    Log: (a) => `log(${a[0]})`,
    Log10: (a) => `log10(${a[0]})`,
    Sgn: (a) => `sgn(${a[0]})`,
    Sin: (a) => `sin(${a[0]})`,
    Sqrt: (a) => `sqrt(${a[0]})`,
    Tan: (a) => `tan(${a[0]})`,
    Random: (a) => `(long long)(rand() % (${a[0]}))`,
    Len: (a) => `(long long)strlen(${a[0]})`,
    Char: (a) => `char_at(${a[0]}, ${a[1]})`,
    ToChar: (a) => `char_of(${a[0]})`,
    ToCode: (_a, r) => `((long long)(unsigned char)${r}[0])`,
    ToInteger: (a) => `atoll(${a[0]})`,
    ToReal: (a) => `atof(${a[0]})`,
    ToString: (a, _r, t) => cStr(a[0], t[0]),
    ToFixed: (a) => `to_fixed(${a[0]}, ${a[1]})`,
    Size: (a, _r, _t, c) => (isPlainName(a[0]) ? cArrayLen(a[0], c) : `(long long)(sizeof(${a[0]}) / sizeof(${a[0]}[0]))`),
  },
  declare: (n, t, isArr, size) => {
    if (isArr) {
      const len = size || "1";
      return t === "String" ? [`char ${n}[${len}][STR_MAX];`, `memset(${n}, 0, sizeof(${n}));`] : [`${cType[t]} ${n}[${len}];`, `memset(${n}, 0, sizeof(${n}));`];
    }
    return { Integer: `long long ${n} = 0;`, Real: `double ${n} = 0.0;`, String: `char ${n}[STR_MAX] = "";`, Boolean: `bool ${n} = false;` }[t];
  },
  assign: (target, value, _c, t) => (t === "String" ? `snprintf(${target}, STR_MAX, "%s", ${value});` : `${target} = ${value};`),
  assignIndex: (name, idx, value, c) => {
    const type = [...c.scope.vars.entries()].find(([k]) => c.engine.id(k) === name)?.[1].type;
    return type === "String" ? `snprintf(${name}[${idx}], STR_MAX, "%s", ${value});` : `${name}[${idx}] = ${value};`;
  },
  readValue: (t) => cReadValue(t, "read_line()"),
  output: (e, nl, t) => cPrint(null, e, nl, t),
  call: (code) => `${code};`,
  userCall: (f, args, c, _asStatement, argExprs: Expr[]) => {
    const out: string[] = [];
    f.params.forEach((p, i) => {
      out.push(args[i] ?? "");
      if (p.isArray) {
        const e = argExprs[i];
        out.push(e && e.k === "var" ? cArrayLen(c.engine.id(e.name), c) : "0");
      }
    });
    return `${f.name}(${out.join(", ")})`;
  },
  ...C_BLOCKS,
  ifThen: (cond) => `if (${cond}) {`,
  doLoop: (cond) => ({ start: "do {", end: `} while (${cond});` }),
  forLoop: (v, s, e, st, d) => cFor(v, s, e, st, d),
  file: {
    open: (p, mode) => `file = fopen(${p}, "${mode === "read" ? "r" : mode === "write" ? "w" : "a"}");`,
    readValue: (t) => cReadValue(t, "read_file_line()"),
    write: (e, t) => cPrint("file", e, true, t),
    close: () => ["fclose(file);", "file = NULL;"],
    eof: "file_eof()",
  },
  func: (f, c, body) => {
    const pre = f.params
      .filter((p) => !p.isArray && p.type === "String" && c.assignedParams.has(p.name))
      .flatMap((p) => [`char ${p.name}[STR_MAX];`, `snprintf(${p.name}, STR_MAX, "%s", ${paramIn(p.name)});`]);
    const ret = f.returnType === "None" ? null : f.returnType === "String" ? `return ret_str(${f.returnVar});` : `return ${f.returnVar};`;
    return [`${cRet(f.returnType)} ${f.name}(${cParams(f, c)}) {`, ...bodyWithReturn(c, body, ret, pre), "}"];
  },
  program: (_p, x) => {
    const all = [...x.main, ...x.funcs.flat()].join("\n");
    const has = (name: string) => new RegExp(`\\b${name}\\(`).test(all);
    const ringUsers = ["cat", "str_i", "str_d", "char_at", "char_of", "to_fixed", "ret_str", "read_line", "read_file_line"].some(has);
    const usesFile = /\bfile\b/.test(all);
    const math = /\b(sqrt|pow|fabs|fmod|sin|cos|tan|asin|acos|atan|log|log10)\(/.test(all);
    const rand = has("rand");
    const needStr = ringUsers || /STR_MAX/.test(all);
    const defines = [...(needStr ? ["#define STR_MAX 256"] : []), ...(ringUsers ? ["#define RING_SIZE 1024", "#define RING_COUNT 16"] : [])];
    const helpers = C_HELPERS.filter((h) => has(h.name)).flatMap((h) => [...h.lines, ""]);
    const prototypes = x.funcs.map((f) => f[0].replace(/ \{$/, ";"));
    return [
      ...x.header,
      "// Compile with: cc program.c -o program -lm",
      "",
      "#include <stdio.h>",
      "#include <stdlib.h>",
      "#include <string.h>",
      "#include <stdbool.h>",
      ...(math ? ["#include <math.h>"] : []),
      ...(rand ? ["#include <time.h>"] : []),
      "",
      ...(defines.length ? [...defines, ""] : []),
      ...(usesFile ? ["static FILE *file;", ""] : []),
      ...(ringUsers ? [...C_RING, ""] : []),
      ...helpers,
      ...(prototypes.length ? [...prototypes, ""] : []),
      "int main(void) {",
      ...(rand ? ["    srand((unsigned)time(NULL));"] : []),
      ...x.main.map((l) => (l ? "    " + l : l)),
      "    return 0;",
      "}",
      ...x.funcs.flatMap((f) => ["", ...f]),
    ];
  },
};

export const CLIKE_SPECS = [C, TypeScript, Kotlin, Swift, Scala, Groovy, Rust, Go, PHP, Perl, PowerShell, AutoHotkey];
