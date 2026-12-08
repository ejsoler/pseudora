// Scripting languages: Ruby, Lua, Bash, AppleScript, MATLAB, Nim, Smalltalk.
import type { DataType } from "../model";
import { precedence } from "../codegen";
import { type Expr, findBuiltin } from "../expr";
import { type Ctx, type LangSpec, reserved, w, whileFor } from "../templates";

const fnBody = (c: Ctx, body: string[], ret: string | null, pre: string[] = []) => c.engine.indent([...pre, ...body, ...(ret ? ["", ret] : [])]);

// ------------------------------------------------------------------ Ruby

const rbDefault: Record<DataType, string> = { Integer: "0", Real: "0.0", String: '""', Boolean: "false" };

export const Ruby: LangSpec = {
  name: "Ruby",
  toInt: (c) => `(${c}).to_i`,
  ext: "rb",
  indent: "  ",
  comment: (t) => `# ${t}`,
  pi: "Math::PI",
  str: (s) => JSON.stringify(s).replace(/#\{/g, "\\#{"),
  intDiv: (l, r) => `${w(l)}.fdiv(${r}).truncate`,
  mod: (l, r) => `${w(l)}.remainder(${r})`,
  pow: (l, r) => `${w(l)} ** ${w(r)}`,
  concat: (l, r, lt, rt) => `${lt === "String" ? l : `${w(l)}.to_s`} + ${rt === "String" ? r : `${w(r)}.to_s`}`,
  toStr: (c) => `${w(c)}.to_s`,
  builtins: {
    Abs: (_a, r) => `${r}.abs`,
    Arccos: (a) => `Math.acos(${a[0]})`,
    Arcsin: (a) => `Math.asin(${a[0]})`,
    Arctan: (a) => `Math.atan(${a[0]})`,
    Cos: (a) => `Math.cos(${a[0]})`,
    Int: (_a, r) => `${r}.to_i`,
    Log: (a) => `Math.log(${a[0]})`,
    Log10: (a) => `Math.log10(${a[0]})`,
    Sgn: (_a, r) => `(${r} <=> 0)`,
    Sin: (a) => `Math.sin(${a[0]})`,
    Sqrt: (a) => `Math.sqrt(${a[0]})`,
    Tan: (a) => `Math.tan(${a[0]})`,
    Random: (a) => `rand(${a[0]})`,
    Len: (_a, r) => `${r}.length`,
    Char: (a, r) => `${r}[${a[1]}]`,
    ToChar: (_a, r) => `${r}.chr`,
    ToCode: (_a, r) => `${r}.ord`,
    ToInteger: (_a, r) => `${r}.to_i`,
    ToReal: (_a, r) => `${r}.to_f`,
    ToString: (_a, r) => `${r}.to_s`,
    ToFixed: (a) => `format("%." + ${w(a[1])}.to_s + "f", ${a[0]})`,
    Size: (_a, r) => `${r}.length`,
  },
  declare: (n, t, isArr, size) => (isArr ? `${n} = Array.new(${size}, ${rbDefault[t]})` : `${n} = ${rbDefault[t]}`),
  readValue: (t) => ({ Integer: "gets.to_i", Real: "gets.to_f", String: "gets.chomp", Boolean: 'gets.chomp == "true"', Unknown: "gets.chomp" })[t],
  output: (e, nl) => `${nl ? "puts" : "print"} ${e}`,
  ifThen: (c) => `if ${c}`,
  else: "else",
  endIf: "end",
  whileLoop: (c) => ({ start: `while ${c}`, end: "end" }),
  doLoop: (c) => ({ start: "begin", end: `end while ${c}` }),
  forLoop: (v, s, e, st, d) => whileFor(v, s, e, st, d, { assign: (t, x) => `${t} = ${x}`, whileStart: (c) => `while ${c}`, whileEnd: "end" }),
  breakpoint: "binding.irb # Breakpoint",
  file: {
    open: (p, mode) => `$file = File.open(${p}, "${({ read: "r", write: "w", append: "a" } as Record<string, string>)[mode]}")`,
    readValue: (t) => ({ Integer: "$file.gets.to_i", Real: "$file.gets.to_f", String: "$file.gets.chomp", Boolean: '$file.gets.chomp == "true"', Unknown: "$file.gets.chomp" })[t],
    write: (e) => `$file.puts(${e})`,
    close: () => "$file.close",
    eof: "$file.eof?",
  },
  func: (f, c, body) => [`def ${f.name}(${f.params.map((p) => p.name).join(", ")})`, ...fnBody(c, body, f.returnType === "None" ? null : `return ${f.returnVar}`), "end"],
  program: (_p, x) => [...x.header, "", ...x.funcs.flatMap((f) => [...f, ""]), "# Main", ...x.main],
};

// ------------------------------------------------------------------ Lua

const luaDefault: Record<DataType, string> = { Integer: "0", Real: "0.0", String: '""', Boolean: "false" };

export const Lua: LangSpec = {
  name: "Lua",
  toInt: (c) => `math.tointeger(${c} >= 0 and math.floor(${c}) or math.ceil(${c}))`,
  ext: "lua",
  comment: (t) => `-- ${t}`,
  pi: "math.pi",
  oneBased: true,
  and: "and",
  or: "or",
  not: (x) => `not ${x}`,
  ops: { "!=": "~=" },
  intDiv: (l, r) => `${l} // ${r}`,
  pow: (l, r, ints) => (ints ? `math.floor(${l} ^ ${r})` : `${l} ^ ${r}`),
  concat: (l, r, lt, rt) => `${lt === "String" ? l : `tostring(${l})`} .. ${rt === "String" ? r : `tostring(${r})`}`,
  toStr: (c) => `tostring(${c})`,
  builtins: {
    Abs: (a) => `math.abs(${a[0]})`,
    Arccos: (a) => `math.acos(${a[0]})`,
    Arcsin: (a) => `math.asin(${a[0]})`,
    Arctan: (a) => `math.atan(${a[0]})`,
    Cos: (a) => `math.cos(${a[0]})`,
    Int: (_a, r) => `(${r} >= 0 and math.floor(${r}) or math.ceil(${r}))`,
    Log: (a) => `math.log(${a[0]})`,
    Log10: (a) => `math.log(${a[0]}, 10)`,
    Sgn: (_a, r) => `(${r} > 0 and 1 or (${r} < 0 and -1 or 0))`,
    Sin: (a) => `math.sin(${a[0]})`,
    Sqrt: (a) => `math.sqrt(${a[0]})`,
    Tan: (a) => `math.tan(${a[0]})`,
    Random: (a) => `math.random(0, ${a[0]} - 1)`,
    Len: (_a, r) => `#${r}`,
    Char: (a) => `string.sub(${a[0]}, ${w(a[1])} + 1, ${w(a[1])} + 1)`,
    ToChar: (a) => `string.char(${a[0]})`,
    ToCode: (a) => `string.byte(${a[0]})`,
    ToInteger: (a) => `math.tointeger(tonumber(${a[0]}))`,
    ToReal: (a) => `tonumber(${a[0]})`,
    ToString: (a) => `tostring(${a[0]})`,
    ToFixed: (a) => `string.format("%." .. ${a[1]} .. "f", ${a[0]})`,
    Size: (_a, r) => `#${r}`,
  },
  declare: (n, t, isArr, size) => (isArr ? [`local ${n} = {}`, `for k = 1, ${size} do ${n}[k] = ${luaDefault[t]} end`] : `local ${n} = ${luaDefault[t]}`),
  readValue: (t) => ({ Integer: "math.tointeger(tonumber(io.read()))", Real: "tonumber(io.read())", String: "io.read()", Boolean: 'io.read() == "true"', Unknown: "io.read()" })[t],
  output: (e, nl, t) => (nl ? `print(${e})` : `io.write(${t === "String" ? e : `tostring(${e})`})`),
  ifThen: (c) => `if ${c} then`,
  else: "else",
  endIf: "end",
  whileLoop: (c) => ({ start: `while ${c} do`, end: "end" }),
  doLoop: (c) => ({ start: "repeat", end: `until not (${c})` }),
  forLoop: (v, s, e, st, d) => ({ start: `for ${v} = ${s}, ${e}${d ? `, -${w(st ?? "1")}` : st ? `, ${st}` : ""} do`, end: "end" }),
  file: {
    open: (p, mode) =>
      mode === "read" ? [`fileLines = {}`, `for line in io.lines(${p}) do fileLines[#fileLines + 1] = line end`, "filePos = 1"] : `dataFile = io.open(${p}, "${mode === "append" ? "a" : "w"}")`,
    readStmt: (target, t) => [`${target} = ${({ Integer: "math.tointeger(tonumber(fileLines[filePos]))", Real: "tonumber(fileLines[filePos])", String: "fileLines[filePos]", Boolean: 'fileLines[filePos] == "true"', Unknown: "fileLines[filePos]" })[t]}`, "filePos = filePos + 1"],
    write: (e) => `dataFile:write(tostring(${e}), "\\n")`,
    close: (m) => (m === "read" ? "fileLines = {}" : "dataFile:close()"),
    eof: "(filePos > #fileLines)",
    notEof: "filePos <= #fileLines",
  },
  func: (f, c, body) => [`function ${f.name}(${f.params.map((p) => p.name).join(", ")})`, ...fnBody(c, body, f.returnType === "None" ? null : `return ${f.returnVar}`), "end"],
  program: (_p, x) => [...x.header, "", ...x.funcs.flatMap((f) => [...f, ""]), "-- Main", ...x.main],
};

// ------------------------------------------------------------------ Bash

const bashStr = (s: string) => `"${s.replace(/[\\"$`]/g, (m) => "\\" + m)}"`;
/** "${x}" -> x and $(( e )) -> (e), for use inside arithmetic. */
const unq = (word: string) =>
  word
    .replace(/^"\$\{(\w+)\}"$/, "$1")
    .replace(/^\$\(\( (.*) \)\)$/, "($1)")
    .replace(/^"(\$\(.*\))"$/, "$1");

function bashArith(e: Expr, c: Ctx): string {
  const sub = (x: Expr, min: number) => {
    const s = bashArith(x, c);
    return precedence(x) < min ? `(${s})` : s;
  };
  switch (e.k) {
    case "num":
      return String(e.v);
    case "bool":
      return e.v ? "1" : "0";
    case "var":
      return e.name;
    case "index":
      return `${e.name}[${bashArith(e.index, c)}]`;
    case "paren":
      return `(${bashArith(e.e, c)})`;
    case "un":
      return e.op === "-" ? `-${sub(e.e, 8)}` : `!${sub(e.e, 10)}`;
    case "bin": {
      const p = precedence(e);
      const op = e.op === "^" ? "**" : e.op === "and" ? "&&" : e.op === "or" ? "||" : e.op;
      return `${sub(e.l, p)} ${op} ${sub(e.r, p + 1)}`;
    }
    default:
      return unq(bashWord(e, c));
  }
}

function bashWord(e: Expr, c: Ctx): string {
  const S = c.scope;
  switch (e.k) {
    case "num":
      return String(e.v);
    case "str":
      return bashStr(e.v);
    case "bool":
      return e.v ? "true" : "false";
    case "var":
      return `"\${${e.name}}"`;
    case "index":
      return `"\${${e.name}[${bashArith(e.index, c)}]}"`;
    case "paren":
      return bashWord(e.e, c);
    case "call": {
      const user = S.userFunc(e.name);
      if (user) return `"$(${user.name} ${e.args.map((a) => bashWord(a, c)).join(" ")})"`;
      const b = findBuiltin(e.name)?.name;
      const a = e.args.map((x) => bashWord(x, c));
      const bc = (fn: string) => `"$(echo "${fn}" | bc -l)"`;
      switch (b) {
        case "Len":
          return e.args[0].k === "var" ? `"\${#${e.args[0].name}}"` : `"$(printf %s ${a[0]} | wc -m | tr -d ' ')"`;
        case "Size":
          return e.args[0].k === "var" ? `"\${#${e.args[0].name}[@]}"` : "0";
        case "Char":
          return e.args[0].k === "var" ? `"\${${e.args[0].name}:${bashArith(e.args[1], c)}:1}"` : `"$(printf %s ${a[0]} | cut -c$(( ${bashArith(e.args[1], c)} + 1 )))"`;
        case "Random":
          return `$(( RANDOM % ${w(bashArith(e.args[0], c))} ))`;
        case "Abs":
          return `$(( ${w(bashArith(e.args[0], c))} < 0 ? -${w(bashArith(e.args[0], c))} : ${w(bashArith(e.args[0], c))} ))`;
        case "Sgn":
          return `$(( (${bashArith(e.args[0], c)} > 0) - (${bashArith(e.args[0], c)} < 0) ))`;
        case "Int":
        case "ToInteger":
        case "ToReal":
        case "ToString":
          return a[0];
        case "Sqrt":
          return bc(`sqrt(${unq(a[0]).replace(/^(\w+)$/, "$${$1}")})`);
        case "Sin":
        case "Cos":
        case "Arctan":
        case "Log": {
          const fn = { Sin: "s", Cos: "c", Arctan: "a", Log: "l" }[b];
          return bc(`${fn}(${a[0].replace(/^"|"$/g, "")})`);
        }
        case "ToChar":
          return `"$(printf "\\\\$(printf '%03o' ${a[0]})")"`;
        case "ToCode":
          return `"$(printf '%d' "'${a[0].replace(/^"|"$/g, "")}")"`;
        case "ToFixed":
          return `"$(printf "%.\${${unq(a[1])}}f" ${a[0]})"`;
        case "EndOfFile":
          return "false";
        default:
          return `"${b ?? e.name}(…)"`;
      }
    }
    case "un":
      if (e.op === "-") return `$(( ${bashArith(e, c)} ))`;
      return `"$(if ${bashCond(e, c)}; then echo true; else echo false; fi)"`;
    case "bin": {
      const lt = S.typeOf(e.l);
      const rt = S.typeOf(e.r);
      if (e.op === "&" || (e.op === "+" && (lt === "String" || rt === "String"))) return `${bashWord(e.l, c)}${bashWord(e.r, c)}`;
      if (["+", "-", "*", "/", "%", "^"].includes(e.op)) return `$(( ${bashArith(e, c)} ))`;
      return `"$(if ${bashCond(e, c)}; then echo true; else echo false; fi)"`;
    }
  }
}

function bashCond(e: Expr, c: Ctx): string {
  const S = c.scope;
  const group = (x: Expr) => {
    const s = bashCond(x, c);
    return x.k === "bin" && (x.op === "and" || x.op === "or") ? `{ ${s}; }` : s;
  };
  if (e.k === "paren") return bashCond(e.e, c);
  if (e.k === "bool") return e.v ? "true" : "false";
  if (e.k === "un" && e.op === "not") return `! ${group(e.e)}`;
  if (e.k === "bin") {
    if (e.op === "and") return `${group(e.l)} && ${group(e.r)}`;
    if (e.op === "or") return `${group(e.l)} || ${group(e.r)}`;
    if (["==", "!=", "<", "<=", ">", ">="].includes(e.op)) {
      if (S.typeOf(e.l) === "String" || S.typeOf(e.r) === "String") {
        const l = bashWord(e.l, c);
        const r = bashWord(e.r, c);
        if (e.op === "<=") return `! [[ ${l} > ${r} ]]`;
        if (e.op === ">=") return `! [[ ${l} < ${r} ]]`;
        return `[[ ${l} ${e.op} ${r} ]]`;
      }
      return `(( ${bashArith(e, c)} ))`;
    }
  }
  return `[[ ${bashWord(e, c)} == "true" ]]`;
}

export const Bash: LangSpec = {
  name: "Bash",
  ext: "sh",
  comment: (t) => `# ${t}`,
  render: (e, c) => (e.k === "call" && c.scope.userFunc(e.name) ? undefined : bashWord(e, c)),
  condition: (_code, _t, e, c) => bashCond(e, c),
  lhs: (n) => n,
  index: (n, i) => `${n}[${unq(i)}]`,
  userCall: (f, args, _c, asStatement) => (asStatement ? `${f.name} ${args.join(" ")}` : `"$(${f.name} ${args.join(" ")})"`),
  declare: (n, t, isArr, size, c) => {
    const local = c.isMain ? "" : "local ";
    const def = ({ Integer: "0", Real: "0", String: '""', Boolean: "false" } as Record<DataType, string>)[t];
    return isArr ? [`${local}${n}=()`, `for (( k = 0; k < ${unq(size)}; k++ )); do ${n}[k]=${def}; done`] : `${local}${n}=${def}`;
  },
  assign: (t, v) => `${t}=${v}`,
  inlinePrompt: true,
  inputStmt: (target, _t, _c, prompt) => `read -r${prompt ? ` -p ${prompt}` : ""} ${target.includes("[") ? `"${target}"` : target}`,
  output: (e, nl) => (nl ? `echo ${e}` : `printf "%s" ${e}`),
  ifThen: (c) => `if ${c}; then`,
  else: "else",
  endIf: "fi",
  whileLoop: (c) => ({ start: `while ${c}; do`, end: "done" }),
  doLoop: (c) => ({ start: "while true; do", inside: `if ! { ${c}; }; then break; fi`, end: "done" }),
  forLoop: (v, s, e, st, d) => {
    const cmp = d ? ">=" : "<=";
    const inc = d ? (st ? `${v} -= ${unq(st)}` : `${v}--`) : st ? `${v} += ${unq(st)}` : `${v}++`;
    return { start: `for (( ${v} = ${unq(s)}; ${v} ${cmp} ${unq(e)}; ${inc} )); do`, end: "done" };
  },
  func: (f, c, body) => {
    const pre = f.params.map((p, i) => (p.isArray ? `# The array parameter '${p.name}' cannot be passed in Bash` : `local ${p.name}="$${i + 1}"`));
    return [`${f.name}() {`, ...fnBody(c, body, f.returnType === "None" ? null : `echo "\${${f.returnVar}}"`, pre), "}"];
  },
  program: (_p, x) => ["#!/usr/bin/env bash", ...x.header, "# Note: Bash arithmetic only works with whole numbers.", "", ...x.funcs.flatMap((f) => [...f, ""]), "# Main", ...x.main],
};

// ------------------------------------------------------------------ AppleScript

// Words AppleScript reserves (or uses for its own classes); such names are written as |name|.
const AS_RESERVED = new Set(
  (
    "about above after against and around as at back before beginning behind below beneath beside between but by considering contain contains " +
    "continue copy div does eighth else end equal equals error every exit false fifth first for fourth from front get given global if ignoring " +
    "in into is it its last local me middle mod my ninth not of on onto or over prop property put ref reference repeat return returning script " +
    "second set seventh since sixth some tell tenth that the then third through thru timeout times to transaction true try until where while " +
    "whose with without data result text list item name count length number string integer real date character word paragraph file alias " +
    "record class id version pi space tab linefeed quote minutes hours days weeks contents values value"
  ).split(" "),
);
const asId = (n: string) => (AS_RESERVED.has(n.toLowerCase()) ? `|${n}|` : n);

export const AppleScript: LangSpec = {
  name: "AppleScript",
  toInt: (c) => `(${c}) div 1`,
  ext: "applescript",
  comment: (t) => `-- ${t}`,
  pi: "pi",
  oneBased: true,
  and: "and",
  or: "or",
  not: (x) => `not ${x}`,
  ops: { "==": "=", "!=": "is not" },
  ref: (n) => asId(n),
  index: (n, i) => `item ${w(i)} of ${asId(n)}`,
  mod: (l, r) => `${l} mod ${r}`,
  intDiv: (l, r) => `${l} div ${r}`,
  pow: (l, r, ints) => (ints ? `((${l} ^ ${r}) as integer)` : `(${l} ^ ${r})`),
  concat: (l, r, lt) => `${lt === "String" ? l : `(${l} as text)`} & ${r}`,
  toStr: (c) => `(${c} as text)`,
  builtins: {
    Abs: (a, _r, _t, c) => {
      c.uses.add("abs");
      return `absValue(${a[0]})`;
    },
    Sgn: (a, _r, _t, c) => {
      c.uses.add("sgn");
      return `signOf(${a[0]})`;
    },
    Sqrt: (a) => `(${a[0]} ^ 0.5)`,
    Cos: (a) => `((do shell script "echo 'c(" & ${a[0]} & ")' | bc -l") as real)`,
    Sin: (a) => `((do shell script "echo 's(" & ${a[0]} & ")' | bc -l") as real)`,
    Arctan: (a) => `((do shell script "echo 'a(" & ${a[0]} & ")' | bc -l") as real)`,
    Log: (a) => `((do shell script "echo 'l(" & ${a[0]} & ")' | bc -l") as real)`,
    Log10: (a) => `((do shell script "echo 'l(" & ${a[0]} & ")/l(10)' | bc -l") as real)`,
    Int: (a) => `(${a[0]} div 1)`,
    Random: (a) => `(random number from 0 to (${a[0]} - 1))`,
    Len: (a) => `(length of ${a[0]})`,
    Char: (a) => `(character (${a[1]} + 1) of ${a[0]})`,
    ToChar: (a) => `(character id ${a[0]})`,
    ToCode: (a) => `(id of character 1 of ${a[0]})`,
    ToInteger: (a) => `(${a[0]} as integer)`,
    ToReal: (a) => `(${a[0]} as real)`,
    ToString: (a) => `(${a[0]} as text)`,
    ToFixed: (a) => `(do shell script "printf '%." & ${a[1]} & "f' " & ${a[0]})`,
    Size: (a) => `(count of ${a[0]})`,
  },
  declare: (n, t, isArr, size) => {
    const def = ({ Integer: "0", Real: "0.0", String: '""', Boolean: "false" } as Record<DataType, string>)[t];
    const id = asId(n);
    return isArr ? [`set ${id} to {}`, `repeat ${size} times`, `    set end of ${id} to ${def}`, "end repeat"] : `set ${id} to ${def}`;
  },
  assign: (t, v) => `set ${t} to ${v}`,
  inlinePrompt: true,
  readValue: (t, _c, prompt) => {
    const r = `(text returned of (display dialog ${prompt ? `(${prompt} as text)` : '"Enter a value"'} default answer ""))`;
    return ({ Integer: `${r} as integer`, Real: `${r} as real`, String: r, Boolean: `${r} = "true"`, Unknown: r })[t];
  },
  // `log` always ends the line, so text without a new line waits in pendingText.
  output: (e, nl, t) => {
    const text = t === "String" ? e : `(${e} as text)`;
    return nl ? [`log (pendingText & ${text})`, 'set pendingText to ""'] : `set pendingText to pendingText & ${text}`;
  },
  ifThen: (c) => `if ${c} then`,
  else: "else",
  endIf: "end if",
  whileLoop: (c) => ({ start: `repeat while ${c}`, end: "end repeat" }),
  doLoop: (c) => ({ start: "repeat", inside: `if not (${c}) then exit repeat`, end: "end repeat" }),
  forLoop: (v, s, e, st, d) => ({ start: `repeat with ${v} from ${s} to ${e}${d ? ` by -${w(st ?? "1")}` : st ? ` by ${st}` : ""}`, end: "end repeat" }),
  file: {
    open: (p, mode) =>
      mode === "read"
        ? [`set fileLines to paragraphs of (read POSIX file ${p} as «class utf8»)`, `if fileLines is not {} and last item of fileLines is "" then set fileLines to items 1 thru -2 of fileLines`, "set filePos to 1"]
        : [`set filePath to ${p}`, `set fileAppend to ${mode === "append"}`, 'set fileOut to ""'],
    readStmt: (target, t) => [`set ${target} to ${({ Integer: "(item filePos of fileLines) as integer", Real: "(item filePos of fileLines) as real", String: "item filePos of fileLines", Boolean: '(item filePos of fileLines) = "true"', Unknown: "item filePos of fileLines" })[t]}`, "set filePos to filePos + 1"],
    write: (e) => `set fileOut to fileOut & (${e} as text) & linefeed`,
    close: (m) =>
      m === "read"
        ? "set fileLines to {}"
        : ["set fileRef to open for access POSIX file filePath with write permission", "if not fileAppend then set eof of fileRef to 0", "write fileOut to fileRef starting at eof as «class utf8»", "close access fileRef"],
    eof: "(filePos > (count of fileLines))",
    notEof: "filePos ≤ (count of fileLines)",
  },
  func: (f, c, body) => [`on ${f.name}(${f.params.map((p) => asId(p.name)).join(", ")})`, ...fnBody(c, body, f.returnType === "None" ? null : `return ${asId(f.returnVar)}`), `end ${f.name}`],
  program: (_p, x) => [
    ...x.header,
    "",
    `global pendingText${x.feats.files ? ", fileLines, filePos, filePath, fileAppend, fileOut" : ""}`,
    'set pendingText to ""',
    "",
    "-- Main",
    ...x.main,
    ...x.funcs.flatMap((f) => ["", ...f]),
    ...(x.uses.has("abs") ? ["", "on absValue(x)", "    if x < 0 then return -x", "    return x", "end absValue"] : []),
    ...(x.uses.has("sgn") ? ["", "on signOf(x)", "    if x > 0 then return 1", "    if x < 0 then return -1", "    return 0", "end signOf"] : []),
  ],
};

// ------------------------------------------------------------------ MATLAB

const mlStr = (s: string) => `"${s.replace(/"/g, '""')}"`;

export const MATLAB: LangSpec = {
  name: "MATLAB",
  toInt: (c) => `fix(${c})`,
  ext: "m",
  comment: (t) => `% ${t}`,
  pi: "pi",
  str: mlStr,
  oneBased: true,
  index: (n, i) => `${n}(${i})`,
  not: (x) => `~${x}`,
  ops: { "!=": "~=" },
  mod: (l, r) => `mod(${l}, ${r})`,
  intDiv: (l, r) => `fix(${l} / ${r})`,
  pow: (l, r) => `${l}^${r}`,
  concat: (l, r, lt) => `${lt === "String" ? l : `string(${l})`} + ${r}`,
  toStr: (c) => `string(${c})`,
  builtins: {
    Abs: (a) => `abs(${a[0]})`,
    Arccos: (a) => `acos(${a[0]})`,
    Arcsin: (a) => `asin(${a[0]})`,
    Arctan: (a) => `atan(${a[0]})`,
    Cos: (a) => `cos(${a[0]})`,
    Int: (a) => `fix(${a[0]})`,
    Log: (a) => `log(${a[0]})`,
    Log10: (a) => `log10(${a[0]})`,
    Sgn: (a) => `sign(${a[0]})`,
    Sin: (a) => `sin(${a[0]})`,
    Sqrt: (a) => `sqrt(${a[0]})`,
    Tan: (a) => `tan(${a[0]})`,
    Random: (a) => `(randi(${a[0]}) - 1)`,
    Len: (a) => `strlength(${a[0]})`,
    Char: (a) => `extractBetween(${a[0]}, ${w(a[1])} + 1, ${w(a[1])} + 1)`,
    ToChar: (a) => `string(char(${a[0]}))`,
    ToCode: (a) => `double(char(extractBefore(${a[0]}, 2)))`,
    ToInteger: (a) => `str2double(${a[0]})`,
    ToReal: (a) => `str2double(${a[0]})`,
    ToString: (a) => `string(${a[0]})`,
    ToFixed: (a) => `string(sprintf("%.*f", ${a[1]}, ${a[0]}))`,
    Size: (a) => `numel(${a[0]})`,
  },
  declare: (n, t, isArr, size) => (isArr ? `${n} = ${({ Integer: "zeros", Real: "zeros", String: "strings", Boolean: "false" } as Record<DataType, string>)[t]}(1, ${size});` : `${n} = ${({ Integer: "0", Real: "0.0", String: '""', Boolean: "false" } as Record<DataType, string>)[t]};`),
  assign: (t, v) => `${t} = ${v};`,
  inlinePrompt: true,
  readValue: (t, _c, prompt) => {
    const p = prompt ? `char(${prompt})` : "''";
    return ({ Integer: `input(${p})`, Real: `input(${p})`, String: `string(input(${p}, 's'))`, Boolean: `string(input(${p}, 's')) == "true"`, Unknown: `string(input(${p}, 's'))` })[t];
  },
  output: (e, nl) => (nl ? `disp(${e});` : `fprintf('%s', string(${e}));`),
  call: (code) => `${code};`,
  ifThen: (c) => `if ${c}`,
  else: "else",
  endIf: "end",
  whileLoop: (c) => ({ start: `while ${c}`, end: "end" }),
  doLoop: (c) => ({ start: "while true", inside: [`if ~(${c})`, "    break;", "end"], end: "end" }),
  forLoop: (v, s, e, st, d) => ({ start: `for ${v} = ${s}:${d ? `-${w(st ?? "1")}:` : st ? `${st}:` : ""}${e}`, end: "end" }),
  breakpoint: "keyboard; % Breakpoint",
  file: {
    open: (p, mode) => `fileId = fopen(${p}, '${({ read: "r", write: "w", append: "a" } as Record<string, string>)[mode]}');`,
    readValue: (t) => ({ Integer: "str2double(fgetl(fileId))", Real: "str2double(fgetl(fileId))", String: "string(fgetl(fileId))", Boolean: 'string(fgetl(fileId)) == "true"', Unknown: "string(fgetl(fileId))" })[t],
    write: (e) => `fprintf(fileId, '%s\\n', string(${e}));`,
    close: () => "fclose(fileId);",
    eof: "feof(fileId)",
  },
  func: (f, c, body) => {
    const ps = f.params.map((p) => p.name).join(", ");
    const head = f.returnType === "None" ? `function ${f.name}(${ps})` : `function ${f.returnVar} = ${f.name}(${ps})`;
    const note = f.params.some((p) => p.isArray) ? [`% Note: MATLAB passes arrays by value; changes to them are not seen by the caller.`] : [];
    return [head, ...fnBody(c, body, null, note), "end"];
  },
  program: (_p, x) => [...x.header, "", "% Main", ...x.main, ...x.funcs.flatMap((f) => ["", ...f])],
};

// ------------------------------------------------------------------ Nim

const nimType: Record<DataType, string> = { Integer: "int", Real: "float", String: "string", Boolean: "bool" };
const nimDefault: Record<DataType, string> = { Integer: "0", Real: "0.0", String: '""', Boolean: "false" };

export const Nim: LangSpec = {
  name: "Nim",
  toInt: (c) => `int(${c})`,
  ext: "nim",
  indent: "  ",
  // `result` is the implicit return variable of every proc.
  ident: reserved(
    "result addr and as asm bind block break case cast concept const continue converter defer discard distinct div do elif else end enum except " +
      "export finally for from func if import in include interface is isnot iterator let macro method mixin mod nil not notin object of or out proc " +
      "ptr raise ref return shl shr static template try tuple type using var when while xor yield",
    "Var",
  ),
  comment: (t) => `# ${t}`,
  pi: "PI",
  and: "and",
  or: "or",
  not: (x) => `not ${x}`,
  toReal: (c) => `float(${c})`,
  mod: (l, r, ints) => (ints ? `${l} mod ${r}` : `${l} mod ${r}`),
  intDiv: (l, r) => `${l} div ${r}`,
  pow: (l, r, ints) => (ints ? `${l} ^ ${r}` : `pow(${l}, ${r})`),
  concat: (l, r, lt, rt) => `${lt === "String" ? l : `$${w(l)}`} & ${rt === "String" ? r : `$${w(r)}`}`,
  toStr: (c) => `$${w(c)}`,
  empty: "discard",
  builtins: {
    Abs: (a) => `abs(${a[0]})`,
    Arccos: (a) => `arccos(${a[0]})`,
    Arcsin: (a) => `arcsin(${a[0]})`,
    Arctan: (a) => `arctan(${a[0]})`,
    Cos: (a) => `cos(${a[0]})`,
    Int: (a) => `int(${a[0]})`,
    Log: (a) => `ln(${a[0]})`,
    Log10: (a) => `log10(${a[0]})`,
    Sgn: (a) => `sgn(${a[0]})`,
    Sin: (a) => `sin(${a[0]})`,
    Sqrt: (a, _r, t) => `sqrt(${t[0] === "Integer" ? `float(${a[0]})` : a[0]})`,
    Tan: (a) => `tan(${a[0]})`,
    Random: (a, _r, _t, c) => {
      c.uses.add("random");
      return `rand(${a[0]} - 1)`;
    },
    Len: (a) => `len(${a[0]})`,
    Char: (a, r) => `$${r}[${a[1]}]`,
    ToChar: (a) => `$chr(${a[0]})`,
    ToCode: (_a, r) => `ord(${r}[0])`,
    ToInteger: (_a, r) => `parseInt(${r}.strip())`,
    ToReal: (_a, r) => `parseFloat(${r}.strip())`,
    ToString: (_a, r) => `$${r}`,
    ToFixed: (a) => `formatFloat(${a[0]}, ffDecimal, ${a[1]})`,
    Size: (a) => `len(${a[0]})`,
  },
  declare: (n, t, isArr, size) => (isArr ? `var ${n} = newSeq[${nimType[t]}](${size})` : `var ${n}: ${nimType[t]} = ${nimDefault[t]}`),
  readValue: (t) => ({ Integer: "parseInt(readLine(stdin).strip())", Real: "parseFloat(readLine(stdin).strip())", String: "readLine(stdin)", Boolean: 'readLine(stdin).strip() == "true"', Unknown: "readLine(stdin)" })[t],
  output: (e, nl, t) => (nl ? `echo(${e})` : `stdout.write(${t === "String" ? e : `$${w(e)}`})`),
  ifThen: (c) => `if ${c}:`,
  else: "else:",
  endIf: "",
  whileLoop: (c) => ({ start: `while ${c}:`, end: "" }),
  doLoop: (c) => ({ start: "while true:", inside: [`if not (${c}):`, "  break"], end: "" }),
  forLoop: (v, s, e, st, d) => whileFor(v, s, e, st, d, { assign: (t, x) => `${t} = ${x}`, whileStart: (c) => `while ${c}:`, whileEnd: "" }),
  file: {
    open: (p, mode) => `dataFile = open(${p}, ${({ read: "fmRead", write: "fmWrite", append: "fmAppend" } as Record<string, string>)[mode]})`,
    readValue: (t) => ({ Integer: "parseInt(readLine(dataFile).strip())", Real: "parseFloat(readLine(dataFile).strip())", String: "readLine(dataFile)", Boolean: 'readLine(dataFile).strip() == "true"', Unknown: "readLine(dataFile)" })[t],
    write: (e) => `dataFile.writeLine(${e})`,
    close: () => "dataFile.close()",
    eof: "endOfFile(dataFile)",
  },
  func: (f, c, body) => {
    const ps = f.params.map((p) => `${p.name}: ${p.isArray ? `var seq[${nimType[p.type]}]` : nimType[p.type]}`).join(", ");
    const ret = f.returnType === "None" ? "" : `: ${nimType[f.returnType]}`;
    const pre = [...c.assignedParams].map((n) => `var ${c.engine.id(n)} = ${c.engine.id(n)}`);
    const lines = [...pre, ...body, ...(f.returnType === "None" ? [] : [`return ${f.returnVar}`])];
    return [`proc ${f.name}(${ps})${ret} =`, ...c.engine.indent(lines.length ? lines : ["discard"])];
  },
  program: (_p, x) => [
    ...x.header,
    "",
    `import std/[math, strutils${x.uses.has("random") ? ", random" : ""}]`,
    ...(x.uses.has("random") ? ["randomize()"] : []),
    ...(x.feats.files ? ["var dataFile: File"] : []),
    "",
    ...x.funcs.flatMap((f) => [...f, ""]),
    "# Main",
    ...x.main,
  ],
};

// ------------------------------------------------------------------ Smalltalk (GNU Smalltalk)

const stStr = (s: string) => `'${s.replace(/'/g, "''")}'`;

export const Smalltalk: LangSpec = {
  name: "Smalltalk",
  toInt: (c) => `(${c}) truncated`,
  ext: "st",
  comment: (t) => `"${t.replace(/"/g, "''")}"`,
  pi: "Float pi",
  str: stStr,
  oneBased: true,
  fullParens: true,
  index: (n, i) => `(${n} at: ${i})`,
  assignIndex: (n, i, v) => `${n} at: ${i} put: ${v}.`,
  and: "&",
  or: "|",
  not: (x) => `${w(x)} not`,
  ops: { "==": "=", "!=": "~=" },
  mod: (l, r) => `${l} \\\\ ${r}`,
  intDiv: (l, r) => `(${l} quo: ${r})`,
  pow: (l, r) => `(${l} raisedTo: ${r})`,
  concat: (l, r) => `${w(l)} displayString , ${w(r)} displayString`,
  toStr: (c) => `${w(c)} displayString`,
  render: (e, c) => (e.k === "un" && e.op === "-" ? `${w(c.engine.expr(e.e, c))} negated` : undefined),
  builtins: {
    Abs: (_a, r) => `${r} abs`,
    Arccos: (_a, r) => `${r} arcCos`,
    Arcsin: (_a, r) => `${r} arcSin`,
    Arctan: (_a, r) => `${r} arcTan`,
    Cos: (_a, r) => `${r} cos`,
    Int: (_a, r) => `${r} truncated`,
    Log: (_a, r) => `${r} ln`,
    Log10: (_a, r) => `(${r} log: 10)`,
    Sgn: (_a, r) => `${r} sign`,
    Sin: (_a, r) => `${r} sin`,
    Sqrt: (_a, r) => `${r} sqrt`,
    Tan: (_a, r) => `${r} tan`,
    Random: (a) => `(Random between: 0 and: ${w(a[0])} - 1)`,
    Len: (_a, r) => `${r} size`,
    Char: (a, r) => `(${r} at: ${w(a[1])} + 1) asString`,
    ToChar: (a) => `(Character value: ${a[0]}) asString`,
    ToCode: (_a, r) => `(${r} at: 1) value`,
    ToInteger: (_a, r) => `${r} asInteger`,
    ToReal: (_a, r) => `${r} asNumber asFloat`,
    ToString: (_a, r) => `${r} displayString`,
    ToFixed: (a) => `(${w(a[0])} roundTo: (10 raisedTo: ${w(a[1])} negated)) displayString`,
    Size: (_a, r) => `${r} size`,
  },
  userCall: (f, args) => {
    if (args.length === 0) return `(${f.name} value)`;
    if (args.length <= 4) return `(${f.name} ${args.map((a) => `value: ${w(a)}`).join(" ")})`;
    return `(${f.name} valueWithArguments: {${args.join(". ")}})`;
  },
  hoist: (n) => n,
  declare: (n, t, isArr, size) => {
    const def = ({ Integer: "0", Real: "0.0", String: "''", Boolean: "false" } as Record<DataType, string>)[t];
    return isArr ? `${n} := Array new: ${w(size)} withAll: ${def}.` : `${n} := ${def}.`;
  },
  assign: (t, v) => `${t} := ${v}.`,
  readValue: (t) => ({ Integer: "stdin nextLine asInteger", Real: "stdin nextLine asNumber asFloat", String: "stdin nextLine", Boolean: "(stdin nextLine = 'true')", Unknown: "stdin nextLine" })[t],
  output: (e, nl) => `Transcript ${nl ? "showCr:" : "show:"} ${w(e)} displayString.`,
  call: (code) => `${code}.`,
  ifThen: (c) => `${w(c)} ifTrue: [`,
  else: "] ifFalse: [",
  endIf: "].",
  whileLoop: (c) => ({ start: `[${c}] whileTrue: [`, end: "]." }),
  doLoop: (c) => ({ start: "[", inside: c, end: "] whileTrue." }),
  forLoop: (v, s, e, st, d) => whileFor(v, s, e, st, d, { assign: (t, x) => `${t} := ${x}.`, whileStart: (c) => `[${c}] whileTrue: [`, whileEnd: "]." }),
  file: {
    open: (p, mode) => `dataFile := FileStream open: ${p} mode: ${({ read: "FileStream read", write: "FileStream write", append: "FileStream append" } as Record<string, string>)[mode]}.`,
    readValue: (t) => ({ Integer: "dataFile nextLine asInteger", Real: "dataFile nextLine asNumber asFloat", String: "dataFile nextLine", Boolean: "(dataFile nextLine = 'true')", Unknown: "dataFile nextLine" })[t],
    write: (e) => `dataFile nextPutAll: ${w(e)} displayString; nl.`,
    close: () => "dataFile close.",
    eof: "dataFile atEnd",
  },
  func: (f, c, body, hoisted) => {
    const ps = f.params.map((p) => `:${c.assignedParams.has(p.name) ? `${p.name}0` : p.name}`).join(" ");
    const temps = [...new Set([...hoisted, ...c.assignedParams])];
    const pre = [...c.assignedParams].map((n) => `${n} := ${n}0.`);
    const head = `${f.name} := [${ps}${ps ? " |" : ""}${temps.length ? ` | ${temps.join(" ")} |` : ""}`;
    return [head, ...fnBody(c, body, f.returnType === "None" ? null : f.returnVar, pre), "]."];
  },
  // Functions are blocks stored in top-level variables; the main program runs in its own block
  // so its variables never clash with the functions' parameters.
  program: (p, x) => {
    const globals = [...p.functions.slice(1).map((f) => f.name), ...(x.feats.files ? ["dataFile"] : [])];
    const locals = [...new Set(x.mainHoisted)];
    return [
      ...x.header,
      "",
      ...(globals.length ? [`| ${globals.join(" ")} |`, ""] : []),
      ...x.funcs.flatMap((f) => [...f, ""]),
      '"Main"',
      `[${locals.length ? ` | ${locals.join(" ")} |` : ""}`,
      ...x.main.map((l) => (l ? "    " + l : l)),
      "] value.",
    ];
  },
};

export const SCRIPTING_SPECS = [Ruby, Lua, Bash, AppleScript, MATLAB, Nim, Smalltalk];
