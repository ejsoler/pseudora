// Classic and BASIC-family languages: Pascal, Ada 95, Fortran 2003, QBasic, Visual Basic .NET,
// VBA, Excel (VBA), Transact-SQL, NetRexx.
import type { DataType, Func } from "../model";
import type { T } from "../codegen";
import { type Ctx, doubledQuote, type LangSpec, reserved, w, whileFor } from "../templates";

const D: Record<DataType, string> = { Integer: "0", Real: "0.0", String: '""', Boolean: "False" };
const fnBody = (c: Ctx, body: string[], ret: string[] = [], pre: string[] = []) => c.engine.indent([...pre, ...body, ...(ret.length ? ["", ...ret] : [])]);

// ------------------------------------------------------------------ Pascal (Free Pascal / Delphi)

// Reserved words and names Pascal already uses (Result is the implicit function result).
const PAS_RESERVED = new Set(
  (
    "and array as begin case class const constructor destructor div do downto else end except exit file finally for function goto if implementation " +
    "in inherited inline interface is label mod nil not object of on operator or out packed procedure program property raise record repeat result " +
    "self set shl shr string then to try type unit until uses var while with xor length write writeln read readln text input output"
  ).split(" "),
);
const pasId = (n: string) => (PAS_RESERVED.has(n.toLowerCase()) ? `${n}_` : n);

const pasType: Record<DataType, string> = { Integer: "Integer", Real: "Double", String: "String", Boolean: "Boolean" };
const pasStr = (code: string, t: T) => (t === "Integer" ? `IntToStr(${code})` : t === "Real" ? `FloatToStr(${code})` : t === "Boolean" ? `BoolToStr(${code}, True)` : code);

export const Pascal: LangSpec = {
  name: "Pascal",
  toInt: (c) => `Trunc(${c})`,
  ext: "pas",
  indent: "  ",
  comment: (t) => `// ${t}`,
  pi: "Pi",
  ref: (n) => pasId(n),
  index: (n, i) => `${pasId(n)}[${i}]`,
  str: (s) => doubledQuote(s, "'"),
  and: "and",
  or: "or",
  not: (x) => `not ${x}`,
  parenLogic: true,
  ops: { "==": "=", "!=": "<>" },
  mod: (l, r, ints) => (ints ? `${l} mod ${r}` : `${l} - Int(${l} / ${r}) * ${r}`),
  intDiv: (l, r) => `${l} div ${r}`,
  pow: (l, r, ints) => (ints ? `Trunc(Power(${l}, ${r}))` : `Power(${l}, ${r})`),
  concat: (l, r, lt, rt) => `${pasStr(l, lt)} + ${pasStr(r, rt)}`,
  toStr: pasStr,
  builtins: {
    Abs: (a) => `Abs(${a[0]})`,
    Arccos: (a) => `ArcCos(${a[0]})`,
    Arcsin: (a) => `ArcSin(${a[0]})`,
    Arctan: (a) => `ArcTan(${a[0]})`,
    Cos: (a) => `Cos(${a[0]})`,
    Int: (a) => `Trunc(${a[0]})`,
    Log: (a) => `Ln(${a[0]})`,
    Log10: (a) => `Log10(${a[0]})`,
    Sgn: (a) => `Sign(${a[0]})`,
    Sin: (a) => `Sin(${a[0]})`,
    Sqrt: (a) => `Sqrt(${a[0]})`,
    Tan: (a) => `Tan(${a[0]})`,
    Random: (a, _r, _t, c) => {
      c.uses.add("random");
      return `Random(${a[0]})`;
    },
    Len: (a) => `Length(${a[0]})`,
    Char: (a) => `Copy(${a[0]}, ${w(a[1])} + 1, 1)`,
    ToChar: (a) => `Chr(${a[0]})`,
    ToCode: (_a, r) => `Ord(${r}[1])`,
    ToInteger: (a) => `StrToInt(Trim(${a[0]}))`,
    ToReal: (a) => `StrToFloat(Trim(${a[0]}))`,
    ToString: (a, _r, t) => pasStr(a[0], t[0]),
    ToFixed: (a) => `FloatToStrF(${a[0]}, ffFixed, 15, ${a[1]})`,
    Size: (a) => `Length(${a[0]})`,
  },
  hoist: (n, t, isArr) => `${pasId(n)}: ${isArr ? `array of ${pasType[t]}` : pasType[t]};`,
  declare: (n, t, isArr, size) => (isArr ? `SetLength(${pasId(n)}, ${size});` : `${pasId(n)} := ${({ Integer: "0", Real: "0.0", String: "''", Boolean: "False" } as Record<DataType, string>)[t]};`),
  assign: (t, v) => `${t} := ${v};`,
  inputStmt: (target, t, c) => {
    if (t !== "Boolean") return `ReadLn(${target});`;
    c.uses.add("inputLine");
    return ["ReadLn(inputLine);", `${target} := LowerCase(Trim(inputLine)) = 'true';`];
  },
  output: (e, nl) => `${nl ? "WriteLn" : "Write"}(${e});`,
  call: (code) => `${code};`,
  ifThen: (c) => [`if ${c} then`, "begin"],
  else: ["end", "else", "begin"],
  endIf: "end;",
  whileLoop: (c) => ({ start: [`while ${c} do`, "begin"], end: "end;" }),
  doLoop: (c) => ({ start: "repeat", end: `until not (${c});` }),
  forLoop: (v, s, e, st, d) =>
    st === null
      ? { start: [`for ${v} := ${s} ${d ? "downto" : "to"} ${e} do`, "begin"], end: "end;" }
      : whileFor(v, s, e, st, d, { assign: (t, x) => `${t} := ${x};`, whileStart: (c) => `while ${c} do\nbegin`, whileEnd: "end;" }),
  file: {
    open: (p, mode) => [`AssignFile(dataFile, ${p});`, `${({ read: "Reset", write: "Rewrite", append: "Append" } as Record<string, string>)[mode]}(dataFile);`],
    readStmt: (target, t, c) => {
      if (t !== "Boolean") return `ReadLn(dataFile, ${target});`;
      c.uses.add("inputLine");
      return ["ReadLn(dataFile, inputLine);", `${target} := LowerCase(Trim(inputLine)) = 'true';`];
    },
    write: (e) => `WriteLn(dataFile, ${e});`,
    close: () => "CloseFile(dataFile);",
    eof: "Eof(dataFile)",
  },
  func: (f, c, body, hoisted) => {
    const ps = f.params.map((p) => (p.isArray ? `var ${pasId(p.name)}: array of ${pasType[p.type]}` : `${pasId(p.name)}: ${pasType[p.type]}`)).join("; ");
    const head = f.returnType === "None" ? `procedure ${f.name}(${ps});` : `function ${f.name}(${ps}): ${pasType[f.returnType]};`;
    return [head, ...(hoisted.length ? ["var", ...c.engine.indent(hoisted)] : []), "begin", ...fnBody(c, body, f.returnType === "None" ? [] : [`${f.name} := ${pasId(f.returnVar)};`]), "end;"];
  },
  program: (_p, x) => {
    const globals = [...(x.uses.has("inputLine") ? ["inputLine: String;"] : []), ...(x.feats.files ? ["dataFile: TextFile;"] : [])];
    return [
      ...x.header,
      "program Main;",
      "{$mode objfpc}{$H+}",
      "",
      "uses SysUtils, Math;",
      "",
      ...(globals.length ? ["var", ...globals.map((g) => "  " + g), ""] : []),
      ...x.funcs.flatMap((f) => [...f, ""]),
      ...(x.mainHoisted.length ? ["var", ...x.mainHoisted.map((h) => "  " + h)] : []),
      "begin",
      ...(x.uses.has("random") ? ["  Randomize;"] : []),
      ...x.main.map((l) => (l ? "  " + l : l)),
      "end.",
    ];
  },
};

// ------------------------------------------------------------------ Ada 95

const adaType: Record<DataType, string> = { Integer: "Integer", Real: "Long_Float", String: "Unbounded_String", Boolean: "Boolean" };
const adaArray: Record<DataType, string> = { Integer: "Integer_Array", Real: "Real_Array", String: "String_Array", Boolean: "Boolean_Array" };
const adaDefault: Record<DataType, string> = { Integer: "0", Real: "0.0", String: "Null_Unbounded_String", Boolean: "False" };
const adaStr = (code: string, t: T) =>
  t === "String" ? code : t === "Integer" ? `To_Unbounded_String(Ada.Strings.Fixed.Trim(Integer'Image(${code}), Ada.Strings.Left))` : t === "Real" ? `To_Unbounded_String(Long_Float'Image(${code}))` : t === "Boolean" ? `To_Unbounded_String(Boolean'Image(${code}))` : code;
const adaReal = (code: string, t: T) => (t === "Integer" ? `Long_Float(${code})` : code);

export const Ada: LangSpec = {
  name: "Ada 95",
  toInt: (c) => `Integer(Long_Float'Truncation(${c}))`,
  ext: "adb",
  indent: "   ",
  ident: reserved(
    "abort abs abstract accept access aliased all and array at begin body case constant declare delay delta digits do else elsif end entry exception " +
      "exit for function generic goto if in interface is limited loop mod new not null of or others out overriding package pragma private procedure " +
      "protected raise range record rem renames requeue return reverse select separate some subtype synchronized tagged task terminate then type " +
      "until use when while with xor",
    "_Var",
  ),
  index: (n, i) => `${n}(${i})`,
  comment: (t) => `-- ${t}`,
  pi: "Ada.Numerics.Pi",
  str: (s) => `To_Unbounded_String(${doubledQuote(s)})`,
  bool: ["True", "False"],
  and: "and then",
  or: "or else",
  not: (x) => `not ${x}`,
  parenLogic: true,
  ops: { "==": "=", "!=": "/=" },
  toReal: (c) => `Long_Float(${c})`,
  mod: (l, r, ints) => (ints ? `${l} mod ${r}` : `${l} - Long_Float'Truncation(${l} / ${r}) * ${r}`),
  pow: (l, r) => `${l} ** ${r}`,
  concat: (l, r, lt, rt) => `${adaStr(l, lt)} & ${adaStr(r, rt)}`,
  toStr: adaStr,
  builtins: {
    Abs: (_a, r) => `abs ${r}`,
    Arccos: (a, _r, t) => `Arccos(${adaReal(a[0], t[0])})`,
    Arcsin: (a, _r, t) => `Arcsin(${adaReal(a[0], t[0])})`,
    Arctan: (a, _r, t) => `Arctan(${adaReal(a[0], t[0])})`,
    Cos: (a, _r, t) => `Cos(${adaReal(a[0], t[0])})`,
    Int: (a, _r, t) => (t[0] === "Integer" ? a[0] : `Integer(Long_Float'Truncation(${a[0]}))`),
    Log: (a, _r, t) => `Log(${adaReal(a[0], t[0])})`,
    Log10: (a, _r, t) => `Log(${adaReal(a[0], t[0])}, 10.0)`,
    Sgn: (a, _r, t, c) => {
      c.uses.add("sign");
      return `Sign_Of(${adaReal(a[0], t[0])})`;
    },
    Sin: (a, _r, t) => `Sin(${adaReal(a[0], t[0])})`,
    Sqrt: (a, _r, t) => `Sqrt(${adaReal(a[0], t[0])})`,
    Tan: (a, _r, t) => `Tan(${adaReal(a[0], t[0])})`,
    Random: (a, _r, _t, c) => {
      c.uses.add("random");
      return `Random_Int(${a[0]})`;
    },
    Len: (a) => `Length(${a[0]})`,
    Char: (a) => `To_Unbounded_String(Slice(${a[0]}, ${w(a[1])} + 1, ${w(a[1])} + 1))`,
    ToChar: (a) => `To_Unbounded_String((1 => Character'Val(${a[0]})))`,
    ToCode: (a) => `Character'Pos(Element(${a[0]}, 1))`,
    ToInteger: (a) => `Integer'Value(To_String(${a[0]}))`,
    ToReal: (a) => `Long_Float'Value(To_String(${a[0]}))`,
    ToString: (a, _r, t) => adaStr(a[0], t[0]),
    ToFixed: (a, _r, t) => adaStr(a[0], t[0]),
    Size: (_a, r) => `${r}'Length`,
  },
  hoist: (n, t, isArr, size, c) => {
    if (isArr) {
      c.uses.add(`array:${t}`);
      return [`${n} : ${adaArray[t]} (0 .. ${size} - 1);  -- the size is taken when the subprogram starts`];
    }
    return `${n} : ${adaType[t]} := ${adaDefault[t]};`;
  },
  declare: () => "",
  assign: (t, v) => `${t} := ${v};`,
  readValue: (t) => ({ Integer: "Integer'Value(Get_Line)", Real: "Long_Float'Value(Get_Line)", String: "To_Unbounded_String(Get_Line)", Boolean: '(Get_Line = "true")', Unknown: "To_Unbounded_String(Get_Line)" })[t],
  output: (e, nl, t) => `${nl ? "Put_Line" : "Put"}(To_String(${adaStr(e, t)}));`,
  call: (code) => `${code};`,
  ifThen: (c) => `if ${c} then`,
  else: "else",
  endIf: "end if;",
  whileLoop: (c) => ({ start: `while ${c} loop`, end: "end loop;" }),
  doLoop: (c) => ({ start: "loop", inside: `exit when not (${c});`, end: "end loop;" }),
  forLoop: (v, s, e, st, d) => whileFor(v, s, e, st, d, { assign: (t, x) => `${t} := ${x};`, whileStart: (c) => `while ${c} loop`, whileEnd: "end loop;" }),
  file: {
    open: (p, mode) =>
      mode === "write" ? `Create(Data_File, Out_File, To_String(${p}));` : `Open(Data_File, ${mode === "read" ? "In_File" : "Append_File"}, To_String(${p}));`,
    readValue: (t) => ({ Integer: "Integer'Value(Get_Line(Data_File))", Real: "Long_Float'Value(Get_Line(Data_File))", String: "To_Unbounded_String(Get_Line(Data_File))", Boolean: '(Get_Line(Data_File) = "true")', Unknown: "To_Unbounded_String(Get_Line(Data_File))" })[t],
    write: (e, t) => `Put_Line(Data_File, To_String(${adaStr(e, t)}));`,
    close: () => "Close(Data_File);",
    eof: "End_Of_File(Data_File)",
  },
  func: (f, c, body, hoisted) => {
    const ps = f.params
      .map((p) => (p.isArray ? `${p.name} : in out ${adaArray[p.type]}` : `${c.assignedParams.has(p.name) ? `${p.name}_In` : p.name} : ${adaType[p.type]}`))
      .join("; ");
    f.params.filter((p) => p.isArray).forEach((p) => c.uses.add(`array:${p.type}`));
    const paramHoist = [...c.assignedParams].map((n) => `${n} : ${adaType[f.params.find((p) => p.name === n)!.type]} := ${n}_In;`);
    const sig = `${f.name}${ps ? ` (${ps})` : ""}`;
    const head = f.returnType === "None" ? `procedure ${sig} is` : `function ${sig} return ${adaType[f.returnType]} is`;
    const decls = [...paramHoist, ...hoisted];
    return [head, ...c.engine.indent(decls), "begin", ...fnBody(c, body.length ? body : ["null;"], f.returnType === "None" ? [] : [`return ${f.returnVar};`]), `end ${f.name};`];
  },
  program: (_p, x) => {
    const arrays = (["Integer", "Real", "String", "Boolean"] as DataType[]).filter((t) => x.uses.has(`array:${t}`));
    const all = [...x.main, ...x.funcs.flat()].join("\n");
    const math = /\b(Sqrt|Cos|Sin|Tan|Log|Arccos|Arcsin|Arctan)\(|\*\*/.test(all);
    const ind = (l: string) => (l ? "   " + l : l);
    return [
      ...x.header,
      "with Ada.Text_IO; use Ada.Text_IO;",
      "with Ada.Strings.Unbounded; use Ada.Strings.Unbounded;",
      "with Ada.Strings; with Ada.Strings.Fixed;",
      ...(math ? ["with Ada.Numerics.Long_Elementary_Functions; use Ada.Numerics.Long_Elementary_Functions;"] : []),
      ...(x.uses.has("random") ? ["with Ada.Numerics.Float_Random;"] : []),
      "",
      "procedure Main is",
      ...arrays.map((t) => ind(`type ${adaArray[t]} is array (Natural range <>) of ${adaType[t]};`)),
      ...(x.feats.files ? [ind("Data_File : File_Type;")] : []),
      ...(x.uses.has("random")
        ? [
            ind("Gen : Ada.Numerics.Float_Random.Generator;"),
            "",
            ind("function Random_Int (N : Integer) return Integer is"),
            ind("begin"),
            ind("   return Integer (Long_Float'Floor (Long_Float (Ada.Numerics.Float_Random.Random (Gen)) * Long_Float (N))) mod N;"),
            ind("end Random_Int;"),
          ]
        : []),
      ...(x.uses.has("sign")
        ? ["", ind("function Sign_Of (X : Long_Float) return Integer is"), ind("begin"), ind("   if X > 0.0 then return 1; elsif X < 0.0 then return -1; else return 0; end if;"), ind("end Sign_Of;")]
        : []),
      ...x.mainHoisted.map(ind),
      ...x.funcs.flatMap((f) => ["", ...f.map(ind)]),
      "",
      "begin",
      ...(x.uses.has("random") ? [ind("Ada.Numerics.Float_Random.Reset (Gen);")] : []),
      ...(x.main.length ? x.main.map(ind) : [ind("null;")]),
      "end Main;",
    ];
  },
};

// ------------------------------------------------------------------ Fortran 2003

const fType: Record<DataType, string> = { Integer: "integer", Real: "real(8)", String: "character(len=:), allocatable", Boolean: "logical" };
const fStr = (code: string, t: T, c?: Ctx) => {
  if (t === "String") return code;
  const fn = t === "Real" ? "str_r" : t === "Boolean" ? "str_l" : "str_i";
  c?.uses.add(fn);
  return `${fn}(${code})`;
};

export const Fortran: LangSpec = {
  name: "Fortran 2003",
  toInt: (c) => `int(${c})`,
  ext: "f90",
  comment: (t) => `! ${t}`,
  index: (n, i) => `${n}(${i})`,
  pi: "acos(-1.0d0)",
  str: (s) => doubledQuote(s),
  bool: [".true.", ".false."],
  real: (v) => `${Number.isInteger(v) ? v.toFixed(1) : String(v)}d0`,
  and: ".and.",
  or: ".or.",
  not: (x) => `.not. ${x}`,
  parenLogic: true,
  ops: { "!=": "/=" },
  mod: (l, r) => `mod(${l}, ${r})`,
  pow: (l, r) => `${l} ** ${r}`,
  concat: (l, r, lt, rt, c) => `${fStr(l, lt, c)} // ${fStr(r, rt, c)}`,
  toStr: (code, t, c) => fStr(code, t, c),
  builtins: {
    Abs: (a) => `abs(${a[0]})`,
    Arccos: (a) => `acos(dble(${a[0]}))`,
    Arcsin: (a) => `asin(dble(${a[0]}))`,
    Arctan: (a) => `atan(dble(${a[0]}))`,
    Cos: (a) => `cos(dble(${a[0]}))`,
    Int: (a) => `int(${a[0]})`,
    Log: (a) => `log(dble(${a[0]}))`,
    Log10: (a) => `log10(dble(${a[0]}))`,
    Sgn: (a) => `merge(1, merge(-1, 0, ${a[0]} < 0), ${a[0]} > 0)`,
    Sin: (a) => `sin(dble(${a[0]}))`,
    Sqrt: (a) => `sqrt(dble(${a[0]}))`,
    Tan: (a) => `tan(dble(${a[0]}))`,
    Random: (a, _r, _t, c) => {
      c.uses.add("random_int");
      return `random_int(${a[0]})`;
    },
    Len: (a) => `len(${a[0]})`,
    Char: (a) => `${a[0]}(${w(a[1])} + 1:${w(a[1])} + 1)`,
    ToChar: (a) => `achar(${a[0]})`,
    ToCode: (a) => `iachar(${a[0]}(1:1))`,
    ToInteger: (a, _r, _t, c) => {
      c.uses.add("to_int");
      return `to_int(${a[0]})`;
    },
    ToReal: (a, _r, _t, c) => {
      c.uses.add("to_real");
      return `to_real(${a[0]})`;
    },
    ToString: (a, _r, t, c) => fStr(a[0], t[0], c),
    ToFixed: (a, _r, _t, c) => {
      c.uses.add("str_fixed");
      return `str_fixed(dble(${a[0]}), ${a[1]})`;
    },
    Size: (a) => `size(${a[0]})`,
  },
  hoist: (n, t, isArr) => (isArr ? `${t === "String" ? "character(len=256)" : fType[t]}, allocatable :: ${n}(:)` : `${fType[t]} :: ${n}`),
  declare: (n, t, isArr, size) => (isArr ? `allocate(${n}(0:${size} - 1))` : `${n} = ${({ Integer: "0", Real: "0.0d0", String: '""', Boolean: ".false." } as Record<DataType, string>)[t]}`),
  inputStmt: (target, t, c) => {
    if (t === "String" || t === "Boolean" || t === "Unknown") {
      c.uses.add("read_line");
      return t === "Boolean" ? `${target} = read_line(5) == "true"` : `${target} = read_line(5)`;
    }
    return `read(*, *) ${target}`;
  },
  output: (e, nl, t, c) => `write(*, '(a)'${nl ? "" : ", advance='no'"}) ${fStr(e, t, c)}`,
  call: (code) => `call ${code}`,
  ifThen: (c) => `if (${c}) then`,
  else: "else",
  endIf: "end if",
  whileLoop: (c) => ({ start: `do while (${c})`, end: "end do" }),
  doLoop: (c) => ({ start: "do", inside: `if (.not. (${c})) exit`, end: "end do" }),
  forLoop: (v, s, e, st, d) => ({ start: `do ${v} = ${s}, ${e}${d ? `, -${w(st ?? "1")}` : st ? `, ${st}` : ""}`, end: "end do" }),
  file: {
    open: (p, mode) =>
      `open(unit=10, file=${p}, ${({ read: 'status="old", action="read"', write: 'status="replace", action="write"', append: 'status="unknown", position="append", action="write"' } as Record<string, string>)[mode]})`,
    readStmt: (target, t, c) => {
      if (t === "String" || t === "Boolean" || t === "Unknown") {
        c.uses.add("read_line");
        return t === "Boolean" ? `${target} = read_line(10) == "true"` : `${target} = read_line(10)`;
      }
      return `read(10, *) ${target}`;
    },
    write: (e, t, c) => `write(10, '(a)') ${fStr(e, t, c)}`,
    close: () => "close(10)",
    eof: "at_eof()",
  },
  func: (f, c, body, hoisted) => {
    const ps = f.params.map((p) => p.name).join(", ");
    const pdecl = f.params.map((p) => (p.isArray ? `${p.type === "String" ? "character(len=*)" : fType[p.type]}, intent(inout) :: ${p.name}(0:)` : (p.type === "String" ? `character(len=*), intent(in) :: ${p.name}` : `${fType[p.type]}, value :: ${p.name}`)));
    const head = f.returnType === "None" ? `subroutine ${f.name}(${ps})` : `function ${f.name}(${ps}) result(${f.returnVar})`;
    const tail = f.returnType === "None" ? `end subroutine ${f.name}` : `end function ${f.name}`;
    return [head, ...c.engine.indent([...pdecl, ...hoisted, ...(pdecl.length || hoisted.length ? [""] : []), ...body]), tail];
  },
  program: (_p, x) => {
    const helpers: string[] = [];
    const u = x.uses;
    if (x.feats.eof) u.add("at_eof");
    if (u.has("str_i")) helpers.push("function str_i(i) result(s)", "    integer, intent(in) :: i", "    character(len=:), allocatable :: s", "    character(len=32) :: buf", "    write(buf, '(i0)') i", "    s = trim(buf)", "end function str_i");
    if (u.has("str_r")) helpers.push("function str_r(r) result(s)", "    real(8), intent(in) :: r", "    character(len=:), allocatable :: s", "    character(len=64) :: buf", "    write(buf, '(g0)') r", "    s = trim(adjustl(buf))", "end function str_r");
    if (u.has("str_l")) helpers.push("function str_l(b) result(s)", "    logical, intent(in) :: b", "    character(len=:), allocatable :: s", '    s = merge("true ", "false", b)', "    s = trim(s)", "end function str_l");
    if (u.has("str_fixed")) helpers.push("function str_fixed(r, d) result(s)", "    real(8), intent(in) :: r", "    integer, intent(in) :: d", "    character(len=:), allocatable :: s", "    character(len=64) :: buf, fmt", "    write(fmt, '(a, i0, a)') '(f0.', d, ')'", "    write(buf, fmt) r", "    s = trim(adjustl(buf))", "end function str_fixed");
    if (u.has("read_line")) helpers.push("function read_line(unit) result(s)", "    integer, intent(in) :: unit", "    character(len=:), allocatable :: s", "    character(len=1024) :: buf", "    read(unit, '(a)') buf", "    s = trim(buf)", "end function read_line");
    if (u.has("to_int")) helpers.push("integer function to_int(s)", "    character(len=*), intent(in) :: s", "    read(s, *) to_int", "end function to_int");
    if (u.has("to_real")) helpers.push("real(8) function to_real(s)", "    character(len=*), intent(in) :: s", "    read(s, *) to_real", "end function to_real");
    if (u.has("random_int")) helpers.push("integer function random_int(n)", "    integer, intent(in) :: n", "    real(8) :: r", "    call random_number(r)", "    random_int = int(r * n)", "end function random_int");
    if (u.has("at_eof")) helpers.push("logical function at_eof()", "    integer :: ios", "    character(len=1) :: ch", "    read(10, '(a)', iostat=ios) ch", "    at_eof = ios /= 0", "    if (.not. at_eof) backspace(10)", "end function at_eof");
    const ind = (l: string) => (l ? "    " + l : l);
    const contained = [...x.funcs.flatMap((f) => ["", ...f]), ...(helpers.length ? ["", ...helpers] : [])];
    return [
      ...x.header,
      "program main",
      "    implicit none",
      ...x.mainHoisted.map(ind),
      "",
      ...x.main.map(ind),
      ...(contained.length ? ["", "contains", ...contained.map(ind)] : []),
      "end program main",
    ];
  },
};

// ------------------------------------------------------------------ BASIC family helpers

function basicFor(v: string, s: string, e: string, st: string | null, d: boolean, next: string) {
  const step = d ? ` Step -${w(st ?? "1")}` : st ? ` Step ${st}` : "";
  return { start: `For ${v} = ${s} To ${e}${step}`, end: next };
}

// ------------------------------------------------------------------ Visual Basic .NET

const vbType: Record<DataType, string> = { Integer: "Integer", Real: "Double", String: "String", Boolean: "Boolean" };
const vbBuiltins = (rnd: string): LangSpec["builtins"] => ({
  Abs: (a) => `Math.Abs(${a[0]})`,
  Arccos: (a) => `Math.Acos(${a[0]})`,
  Arcsin: (a) => `Math.Asin(${a[0]})`,
  Arctan: (a) => `Math.Atan(${a[0]})`,
  Cos: (a) => `Math.Cos(${a[0]})`,
  Int: (a) => `CInt(Fix(${a[0]}))`,
  Log: (a) => `Math.Log(${a[0]})`,
  Log10: (a) => `Math.Log10(${a[0]})`,
  Sgn: (a) => `Math.Sign(${a[0]})`,
  Sin: (a) => `Math.Sin(${a[0]})`,
  Sqrt: (a) => `Math.Sqrt(${a[0]})`,
  Tan: (a) => `Math.Tan(${a[0]})`,
  Random: (a, _r, _t, c) => {
    c.uses.add("random");
    return `${rnd}.Next(${a[0]})`;
  },
  Len: (_a, r) => `${r}.Length`,
  Char: (a, r) => `${r}.Chars(${a[1]}).ToString()`,
  ToChar: (a) => `ChrW(${a[0]}).ToString()`,
  ToCode: (a) => `AscW(${a[0]})`,
  ToInteger: (a) => `Integer.Parse(${a[0]})`,
  ToReal: (a) => `Double.Parse(${a[0]})`,
  ToString: (a) => `CStr(${a[0]})`,
  ToFixed: (a, r) => `${r}.ToString("F" & ${a[1]})`,
  Size: (_a, r) => `${r}.Length`,
});

export const VBNet: LangSpec = {
  name: "Visual Basic .NET",
  toInt: (c) => `CInt(Fix(${c}))`,
  ext: "vb",
  comment: (t) => `' ${t}`,
  pi: "Math.PI",
  str: (s) => doubledQuote(s),
  bool: ["True", "False"],
  index: (n, i) => `${n}(${i})`,
  and: "AndAlso",
  or: "OrElse",
  not: (x) => `Not ${x}`,
  ops: { "==": "=", "!=": "<>" },
  mod: (l, r) => `${l} Mod ${r}`,
  intDiv: (l, r) => `${l} \\ ${r}`,
  pow: (l, r, ints) => (ints ? `CInt(${l} ^ ${r})` : `${l} ^ ${r}`),
  concat: (l, r) => `${l} & ${r}`,
  toStr: (c) => `CStr(${c})`,
  builtins: vbBuiltins("rnd"),
  declare: (n, t, isArr, size) => (isArr ? `Dim ${n}(${size} - 1) As ${vbType[t]}` : `Dim ${n} As ${vbType[t]} = ${t === "Boolean" ? "False" : D[t]}`),
  readValue: (t) => ({ Integer: "Integer.Parse(Console.ReadLine())", Real: "Double.Parse(Console.ReadLine())", String: "Console.ReadLine()", Boolean: "Boolean.Parse(Console.ReadLine())", Unknown: "Console.ReadLine()" })[t],
  output: (e, nl) => `Console.${nl ? "WriteLine" : "Write"}(${e})`,
  ifThen: (c) => `If ${c} Then`,
  else: "Else",
  endIf: "End If",
  whileLoop: (c) => ({ start: `While ${c}`, end: "End While" }),
  doLoop: (c) => ({ start: "Do", end: `Loop While ${c}` }),
  forLoop: (v, s, e, st, d) => basicFor(v, s, e, st, d, "Next"),
  breakpoint: "Stop ' Breakpoint",
  file: {
    open: (p, mode) => (mode === "read" ? `fileReader = New IO.StreamReader(${p})` : `fileWriter = New IO.StreamWriter(${p}, ${mode === "append" ? "True" : "False"})`),
    readValue: (t) => ({ Integer: "Integer.Parse(fileReader.ReadLine())", Real: "Double.Parse(fileReader.ReadLine())", String: "fileReader.ReadLine()", Boolean: "Boolean.Parse(fileReader.ReadLine())", Unknown: "fileReader.ReadLine()" })[t],
    write: (e) => `fileWriter.WriteLine(${e})`,
    close: (m) => (m === "read" ? "fileReader.Close()" : "fileWriter.Close()"),
    eof: "fileReader.EndOfStream",
  },
  func: (f, c, body) => {
    const ps = f.params.map((p) => `${p.name}${p.isArray ? "()" : ""} As ${vbType[p.type]}`).join(", ");
    return f.returnType === "None"
      ? [`Sub ${f.name}(${ps})`, ...fnBody(c, body), "End Sub"]
      : [`Function ${f.name}(${ps}) As ${vbType[f.returnType]}`, ...fnBody(c, body, [`Return ${f.returnVar}`]), "End Function"];
  },
  program: (_p, x) => {
    const ind = (n: number) => (l: string) => (l ? "    ".repeat(n) + l : l);
    return [
      ...x.header,
      "Imports System",
      "",
      "Module Program",
      ...(x.uses.has("random") ? ["    Private rnd As New Random()"] : []),
      ...(x.feats.files ? ["    Private fileReader As IO.StreamReader", "    Private fileWriter As IO.StreamWriter"] : []),
      "",
      "    Sub Main()",
      ...x.main.map(ind(2)),
      "    End Sub",
      ...x.funcs.flatMap((f) => ["", ...f.map(ind(1))]),
      "End Module",
    ];
  },
};

// ------------------------------------------------------------------ VBA / Excel (VBA)

const vbaType: Record<DataType, string> = { Integer: "Long", Real: "Double", String: "String", Boolean: "Boolean" };

const vbaIdent = reserved(
  "name input print open close get put line len mid left right date time string error end next step to each in is like mod and or not xor eqv imp " +
    "set let call sub function dim redim as type then else elseif while wend loop do until for if select case with exit goto on resume stop option " +
    "private public static const global new nothing null empty true false me debug property byval byref integer long double boolean variant object " +
    "write seek lock unlock width kill rem data",
  "_",
);

function vbaSpec(excel: boolean): LangSpec {
  return {
    name: excel ? "Excel (VBA)" : "VBA",
    toInt: (c) => `Fix(${c})`,
    ext: "bas",
    ident: vbaIdent,
    comment: (t) => `' ${t}`,
    pi: "(4 * Atn(1))",
    str: (s) => doubledQuote(s),
    bool: ["True", "False"],
    index: (n, i) => `${n}(${i})`,
    and: "And",
    or: "Or",
    not: (x) => `Not ${x}`,
    ops: { "==": "=", "!=": "<>" },
    mod: (l, r) => `${l} Mod ${r}`,
    intDiv: (l, r) => `${l} \\ ${r}`,
    pow: (l, r, ints) => (ints ? `CLng(${l} ^ ${r})` : `${l} ^ ${r}`),
    concat: (l, r) => `${l} & ${r}`,
    toStr: (c) => `CStr(${c})`,
    builtins: {
      Abs: (a) => `Abs(${a[0]})`,
      Arccos: (a, r) => `(Atn(-${r} / Sqr(-${r} * ${r} + 1)) + 2 * Atn(1))`,
      Arcsin: (a, r) => `Atn(${r} / Sqr(-${r} * ${r} + 1))`,
      Arctan: (a) => `Atn(${a[0]})`,
      Cos: (a) => `Cos(${a[0]})`,
      Int: (a) => `Fix(${a[0]})`,
      Log: (a) => `Log(${a[0]})`,
      Log10: (a) => `(Log(${a[0]}) / Log(10))`,
      Sgn: (a) => `Sgn(${a[0]})`,
      Sin: (a) => `Sin(${a[0]})`,
      Sqrt: (a) => `Sqr(${a[0]})`,
      Tan: (a) => `Tan(${a[0]})`,
      Random: (a, _r, _t, c) => {
        c.uses.add("random");
        return `Int(Rnd * ${w(a[0])})`;
      },
      Len: (a) => `Len(${a[0]})`,
      Char: (a) => `Mid(${a[0]}, ${w(a[1])} + 1, 1)`,
      ToChar: (a) => `Chr(${a[0]})`,
      ToCode: (a) => `Asc(${a[0]})`,
      ToInteger: (a) => `CLng(${a[0]})`,
      ToReal: (a) => `CDbl(${a[0]})`,
      ToString: (a) => `CStr(${a[0]})`,
      ToFixed: (a) => `Format(${a[0]}, "0." & String(${a[1]}, "0"))`,
      Size: (_a, r) => `(UBound(${r}) - LBound(${r}) + 1)`,
    },
    userCall: (f, args, _c, asStatement) => (asStatement ? `Call ${f.name}(${args.join(", ")})` : `${f.name}(${args.join(", ")})`),
    declare: (n, t, isArr, size) => (isArr ? [`Dim ${n}() As ${vbaType[t]}`, `ReDim ${n}(0 To ${size} - 1)`] : `Dim ${n} As ${vbaType[t]}`),
    inlinePrompt: true,
    readValue: (t, _c, prompt) => {
      const box = `InputBox(${prompt ?? '"Enter a value"'})`;
      return ({ Integer: `CLng(${box})`, Real: `CDbl(${box})`, String: box, Boolean: `(LCase(${box}) = "true")`, Unknown: box })[t];
    },
    output: (e, nl) => (excel ? `WriteOutput ${e}, ${nl ? "True" : "False"}` : `Debug.Print ${e}${nl ? "" : ";"}`),
    ifThen: (c) => `If ${c} Then`,
    else: "Else",
    endIf: "End If",
    whileLoop: (c) => ({ start: `Do While ${c}`, end: "Loop" }),
    doLoop: (c) => ({ start: "Do", end: `Loop While ${c}` }),
    forLoop: (v, s, e, st, d) => basicFor(v, s, e, st, d, `Next ${v}`),
    breakpoint: "Stop ' Breakpoint",
    file: {
      open: (p, mode) => `Open ${p} For ${({ read: "Input", write: "Output", append: "Append" } as Record<string, string>)[mode]} As #1`,
      readStmt: (target, t) => ["Line Input #1, fileLine", `${target} = ${({ Integer: "CLng(fileLine)", Real: "CDbl(fileLine)", String: "fileLine", Boolean: '(LCase(fileLine) = "true")', Unknown: "fileLine" })[t]}`],
      write: (e) => `Print #1, ${e}`,
      close: () => "Close #1",
      eof: "EOF(1)",
    },
    func: (f: Func, c: Ctx, body: string[]) => {
      const ps = f.params.map((p) => (p.isArray ? `${p.name}() As ${vbaType[p.type]}` : `ByVal ${p.name} As ${vbaType[p.type]}`)).join(", ");
      return f.returnType === "None"
        ? [`Sub ${f.name}(${ps})`, ...fnBody(c, body), "End Sub"]
        : [`Function ${f.name}(${ps}) As ${vbaType[f.returnType]}`, ...fnBody(c, body, [`${f.name} = ${f.returnVar}`]), "End Function"];
    },
    program: (_p, x) => {
      const ind = (l: string) => (l ? "    " + l : l);
      return [
        ...x.header,
        "Option Explicit",
        ...(x.feats.files ? ["Private fileLine As String"] : []),
        ...(excel ? ["Private outRow As Long", "", "' Output goes to column A of the active sheet, one line per row."] : []),
        "",
        "Sub Main()",
        ...(excel ? ["    outRow = 1"] : []),
        ...(x.uses.has("random") ? ["    Randomize"] : []),
        ...x.main.map(ind),
        "End Sub",
        ...x.funcs.flatMap((f) => ["", ...f]),
        ...(excel
          ? [
              "",
              "Private Sub WriteOutput(ByVal text As Variant, ByVal newLine As Boolean)",
              "    ActiveSheet.Cells(outRow, 1).Value = ActiveSheet.Cells(outRow, 1).Value & CStr(text)",
              "    If newLine Then outRow = outRow + 1",
              "End Sub",
            ]
          : []),
      ];
    },
  };
}

export const VBA = vbaSpec(false);
export const ExcelVBA = vbaSpec(true);

// ------------------------------------------------------------------ QBasic

const qbType: Record<DataType, string> = { Integer: "LONG", Real: "DOUBLE", String: "STRING", Boolean: "INTEGER" };
const qbSuffix: Record<DataType, string> = { Integer: "&", Real: "#", String: "$", Boolean: "%" };
const qbStr = (s: string) => (s.includes('"') ? s.split('"').map((p) => `"${p}"`).join(" + CHR$(34) + ") : `"${s}"`);
const qbToStr = (c: string, t: T) => (t === "String" ? c : `LTRIM$(STR$(${c}))`);

// QBasic names cannot contain "_", so reserved words get a "Var" suffix.
const qbIdent = reserved(
  "abs access and as asc atn beep binary bload bsave call case cdbl chain chdir chr cint circle clear clng close cls color com common const cos " +
    "csng csrlin cvd cvi cvl cvs data date declare def defdbl defint deflng defsng defstr dim do double draw else elseif end environ eof eqv erase " +
    "erdev erl err error exit exp field files fix for fre free function get gosub goto hex if imp inkey inp input instr int integer ioctl is key kill " +
    "lbound lcase left len let line list loc locate lock lof log long loop lpos lprint lset ltrim mid mkdir mod name next not oct off on open option " +
    "or out output paint palette pcopy peek pen play pmap point poke pos preset print pset put random randomize read redim rem reset restore resume " +
    "return right rmdir rnd rset rtrim run screen seek select sgn shared shell sin single sleep sound space spc sqr static step stick stop str strig " +
    "string sub swap system tab tan then time timer to troff tron type ubound ucase unlock until using val varptr view wait wend while width window " +
    "write xor",
  "Var",
);

export const QBasic: LangSpec = {
  name: "QBasic",
  toInt: (c) => `FIX(${c})`,
  ext: "bas",
  ident: qbIdent,
  comment: (t) => `' ${t}`,
  pi: "3.141592653589793#",
  str: qbStr,
  bool: ["-1", "0"],
  index: (n, i) => `${n}(${i})`,
  and: "AND",
  or: "OR",
  not: (x) => `NOT ${x}`,
  ops: { "==": "=", "!=": "<>" },
  mod: (l, r) => `${l} MOD ${r}`,
  intDiv: (l, r) => `${l} \\ ${r}`,
  pow: (l, r, ints) => (ints ? `INT(${l} ^ ${r})` : `${l} ^ ${r}`),
  concat: (l, r, lt, rt) => `${qbToStr(l, lt)} + ${qbToStr(r, rt)}`,
  toStr: qbToStr,
  builtins: {
    Abs: (a) => `ABS(${a[0]})`,
    Arccos: (_a, r) => `(ATN(-${r} / SQR(-${r} * ${r} + 1)) + 2 * ATN(1))`,
    Arcsin: (_a, r) => `ATN(${r} / SQR(-${r} * ${r} + 1))`,
    Arctan: (a) => `ATN(${a[0]})`,
    Cos: (a) => `COS(${a[0]})`,
    Int: (a) => `FIX(${a[0]})`,
    Log: (a) => `LOG(${a[0]})`,
    Log10: (a) => `(LOG(${a[0]}) / LOG(10))`,
    Sgn: (a) => `SGN(${a[0]})`,
    Sin: (a) => `SIN(${a[0]})`,
    Sqrt: (a) => `SQR(${a[0]})`,
    Tan: (a) => `TAN(${a[0]})`,
    Random: (a, _r, _t, c) => {
      c.uses.add("random");
      return `INT(RND * ${w(a[0])})`;
    },
    Len: (a) => `LEN(${a[0]})`,
    Char: (a) => `MID$(${a[0]}, ${w(a[1])} + 1, 1)`,
    ToChar: (a) => `CHR$(${a[0]})`,
    ToCode: (a) => `ASC(${a[0]})`,
    ToInteger: (a) => `VAL(${a[0]})`,
    ToReal: (a) => `VAL(${a[0]})`,
    ToString: (a, _r, t) => qbToStr(a[0], t[0]),
    ToFixed: (a) => `LTRIM$(STR$(INT(${a[0]} * 10 ^ ${a[1]} + .5) / 10 ^ ${a[1]}))`,
    Size: (a) => `(UBOUND(${a[0]}) + 1)`,
  },
  // QBasic passes variables by reference: wrapping them in parentheses passes a copy.
  userCall: (f, args, _c, asStatement, exprs) => {
    const list = args.map((a, i) => (f.params[i]?.isArray ? `${a}()` : exprs[i]?.k === "var" ? `(${a})` : a)).join(", ");
    return asStatement ? `CALL ${f.name}(${list})` : `${f.name}${f.returnType === "None" ? "" : qbSuffix[f.returnType]}(${list})`;
  },
  declare: (n, t, isArr, size) => (isArr ? `DIM ${n}(0 TO ${size} - 1) AS ${qbType[t]}` : `DIM ${n} AS ${qbType[t]}`),
  // INPUT only accepts a literal text as its prompt; anything else is printed first.
  inlinePrompt: true,
  inputStmt: (target, t, c, prompt) => {
    const literal = !prompt || /^"[^"]*"$/.test(prompt);
    const before = literal ? [] : [`PRINT ${prompt};`];
    const p = literal && prompt ? prompt : '""';
    if (t !== "Boolean") return [...before, `INPUT ${p}, ${target}`];
    c.uses.add("inputLine");
    return [...before, `LINE INPUT ${p}, inputLine$`, `${target} = (LCASE$(inputLine$) = "true")`];
  },
  output: (e, nl) => `PRINT ${e}${nl ? "" : ";"}`,
  ifThen: (c) => `IF ${c} THEN`,
  else: "ELSE",
  endIf: "END IF",
  whileLoop: (c) => ({ start: `DO WHILE ${c}`, end: "LOOP" }),
  doLoop: (c) => ({ start: "DO", end: `LOOP WHILE ${c}` }),
  forLoop: (v, s, e, st, d) => {
    const step = d ? ` STEP -${w(st ?? "1")}` : st ? ` STEP ${st}` : "";
    return { start: `FOR ${v} = ${s} TO ${e}${step}`, end: `NEXT ${v}` };
  },
  file: {
    open: (p, mode) => `OPEN ${p} FOR ${({ read: "INPUT", write: "OUTPUT", append: "APPEND" } as Record<string, string>)[mode]} AS #1`,
    readStmt: (target, t) => (t === "String" ? `LINE INPUT #1, ${target}` : `INPUT #1, ${target}`),
    write: (e) => `PRINT #1, ${e}`,
    close: () => "CLOSE #1",
    eof: "EOF(1)",
  },
  func: (f, c, body) => {
    const ps = f.params.map((p) => `${p.name}${p.isArray ? "()" : ""} AS ${qbType[p.type]}`).join(", ");
    return f.returnType === "None"
      ? [`SUB ${f.name} (${ps})`, ...fnBody(c, body), "END SUB"]
      : [`FUNCTION ${f.name}${qbSuffix[f.returnType]} (${ps})`, ...fnBody(c, body, [`${f.name}${qbSuffix[f.returnType]} = ${f.returnVar}`]), "END FUNCTION"];
  },
  program: (p, x) => {
    const decls = p.functions.slice(1).map((f) => {
      const ps = f.params.map((q) => `${qbIdent(q.name)}${q.isArray ? "()" : ""} AS ${qbType[q.type]}`).join(", ");
      return f.returnType === "None" ? `DECLARE SUB ${f.name} (${ps})` : `DECLARE FUNCTION ${f.name}${qbSuffix[f.returnType]} (${ps})`;
    });
    return [
      ...x.header,
      ...decls,
      ...(x.uses.has("inputLine") ? ["DIM SHARED inputLine$"] : []),
      "",
      ...(x.uses.has("random") ? ["RANDOMIZE TIMER"] : []),
      ...x.main,
      "END",
      ...x.funcs.flatMap((f) => ["", ...f]),
    ];
  },
};

// ------------------------------------------------------------------ Transact-SQL

const sqlType: Record<DataType, string> = { Integer: "INT", Real: "FLOAT", String: "NVARCHAR(MAX)", Boolean: "BIT" };
const sqlStr = (code: string, t: T) => (t === "String" ? code : `CAST(${code} AS NVARCHAR(MAX))`);
const isBoolTerm = (e: { k: string }) => ["var", "index", "call", "bool"].includes(e.k);

export const TSQL: LangSpec = {
  name: "Transact-SQL",
  toInt: (c) => `CAST(${c} AS INT)`,
  ext: "sql",
  comment: (t) => `-- ${t}`,
  pi: "PI()",
  str: (s) => `N${doubledQuote(s, "'")}`,
  bool: ["1", "0"],
  ref: (n) => `@${n}`,
  index: (n, i) => `@${n}_${i.replace(/\W+/g, "_")}`,
  and: "AND",
  or: "OR",
  not: (x) => `NOT ${x}`,
  ops: { "==": "=", "!=": "<>" },
  condition: (code, t, e) => (t === "Boolean" && isBoolTerm(e) ? `${code} = 1` : code),
  boolValue: (code) => `CASE WHEN ${code} THEN 1 ELSE 0 END`,
  pow: (l, r, ints) => (ints ? `CAST(POWER(${l}, ${r}) AS INT)` : `POWER(${l}, ${r})`),
  concat: (l, r, lt, rt) => `${sqlStr(l, lt)} + ${sqlStr(r, rt)}`,
  toStr: sqlStr,
  builtins: {
    Abs: (a) => `ABS(${a[0]})`,
    Arccos: (a) => `ACOS(${a[0]})`,
    Arcsin: (a) => `ASIN(${a[0]})`,
    Arctan: (a) => `ATAN(${a[0]})`,
    Cos: (a) => `COS(${a[0]})`,
    Int: (a) => `CAST(${a[0]} AS INT)`,
    Log: (a) => `LOG(${a[0]})`,
    Log10: (a) => `LOG10(${a[0]})`,
    Sgn: (a) => `SIGN(${a[0]})`,
    Sin: (a) => `SIN(${a[0]})`,
    Sqrt: (a) => `SQRT(${a[0]})`,
    Tan: (a) => `TAN(${a[0]})`,
    Random: (a) => `CAST(RAND() * ${w(a[0])} AS INT)`,
    Len: (a) => `LEN(${a[0]})`,
    Char: (a) => `SUBSTRING(${a[0]}, ${w(a[1])} + 1, 1)`,
    ToChar: (a) => `NCHAR(${a[0]})`,
    ToCode: (a) => `UNICODE(${a[0]})`,
    ToInteger: (a) => `CAST(${a[0]} AS INT)`,
    ToReal: (a) => `CAST(${a[0]} AS FLOAT)`,
    ToString: (a, _r, t) => sqlStr(a[0], t[0]),
    ToFixed: (a) => `LTRIM(STR(${a[0]}, 38, ${a[1]}))`,
    Size: () => "0 /* arrays are not available in T-SQL */",
  },
  userCall: (f, args, _c, asStatement) => (asStatement ? `EXEC dbo.${f.name} ${args.join(", ")};` : `dbo.${f.name}(${args.join(", ")})`),
  declare: (n, t, isArr) => (isArr ? `-- ${n}: arrays are not available in T-SQL (use a table variable)` : `DECLARE @${n} ${sqlType[t]} = ${({ Integer: "0", Real: "0.0", String: "N''", Boolean: "0" } as Record<DataType, string>)[t]};`),
  assign: (t, v) => `SET ${t} = ${v};`,
  inputStmt: (target) => [`-- Input: T-SQL cannot read the keyboard. Set the value here:`, `SET ${target} = NULL;`],
  output: (e, _nl, t) => `PRINT ${sqlStr(e, t)};`,
  call: (code) => code,
  ifThen: (c) => [`IF ${c}`, "BEGIN"],
  else: ["END", "ELSE", "BEGIN"],
  endIf: "END",
  whileLoop: (c) => ({ start: [`WHILE ${c}`, "BEGIN"], end: "END" }),
  doLoop: (c) => ({ start: ["WHILE 1 = 1", "BEGIN"], inside: `IF NOT (${c}) BREAK;`, end: "END" }),
  forLoop: (v, s, e, st, d) => whileFor(v, s, e, st, d, { assign: (t, x) => `SET ${t} = ${x};`, whileStart: (c) => `WHILE ${c}\nBEGIN`, whileEnd: "END" }),
  func: (f, c, body) => {
    const ps = f.params.map((p) => `@${p.name} ${sqlType[p.type]}`).join(", ");
    if (f.returnType === "None") return [`CREATE PROCEDURE dbo.${f.name} ${ps}`, "AS", "BEGIN", ...fnBody(c, body), "END;", "GO"];
    return [`CREATE FUNCTION dbo.${f.name}(${ps})`, `RETURNS ${sqlType[f.returnType]}`, "AS", "BEGIN", ...fnBody(c, body, [`RETURN @${f.returnVar};`]), "END;", "GO"];
  },
  program: (_p, x) => [...x.header, "", ...x.funcs.flatMap((f) => [...f, ""]), "-- Main", ...x.main],
};

// ------------------------------------------------------------------ NetRexx

const nrType: Record<DataType, string> = { Integer: "int", Real: "double", String: "Rexx", Boolean: "boolean" };

export const NetRexx: LangSpec = {
  name: "NetRexx",
  toInt: (c) => `Rexx(${c}).trunc()`,
  ext: "nrx",
  comment: (t) => `-- ${t}`,
  pi: "Math.PI",
  str: (s) => doubledQuote(s),
  bool: ["1", "0"],
  and: "&",
  or: "|",
  not: (x) => `\\${w(x)}`,
  parenLogic: true,
  ops: { "==": "=", "!=": "\\=" },
  mod: (l, r) => `${l} // ${r}`,
  intDiv: (l, r) => `${l} % ${r}`,
  pow: (l, r) => `${l} ** ${r}`,
  concat: (l, r) => `${l} || ${r}`,
  builtins: {
    Abs: (a) => `Math.abs(${a[0]})`,
    Arccos: (a) => `Math.acos(${a[0]})`,
    Arcsin: (a) => `Math.asin(${a[0]})`,
    Arctan: (a) => `Math.atan(${a[0]})`,
    Cos: (a) => `Math.cos(${a[0]})`,
    Int: (a) => `Rexx(${a[0]}).trunc()`,
    Log: (a) => `Math.log(${a[0]})`,
    Log10: (a) => `Math.log10(${a[0]})`,
    Sgn: (a) => `Rexx(${a[0]}).sign()`,
    Sin: (a) => `Math.sin(${a[0]})`,
    Sqrt: (a) => `Math.sqrt(${a[0]})`,
    Tan: (a) => `Math.tan(${a[0]})`,
    Random: (a) => `int(Math.random() * ${w(a[0])})`,
    Len: (a) => `Rexx(${a[0]}).length()`,
    Char: (a) => `Rexx(${a[0]}).substr(${w(a[1])} + 1, 1)`,
    ToChar: (a) => `Rexx(${a[0]}).d2c()`,
    ToCode: (a) => `Rexx(${a[0]}).left(1).c2d()`,
    ToInteger: (a) => `Rexx(${a[0]}).trunc()`,
    ToReal: (a) => `Rexx(${a[0]})`,
    ToString: (a) => `Rexx(${a[0]})`,
    ToFixed: (a) => `Rexx(${a[0]}).format(null, ${a[1]})`,
    Size: (_a, r) => `${r}.length`,
  },
  declare: (n, t, isArr, size) => (isArr ? `${n} = ${nrType[t]}[${size}]` : `${n} = ${nrType[t]} ${({ Integer: "0", Real: "0", String: "''", Boolean: "0" } as Record<DataType, string>)[t]}`),
  readValue: () => "ask",
  output: (e, nl) => (nl ? `say ${e}` : `System.out.print(${e})`),
  ifThen: (c) => `if ${c} then do`,
  else: ["end", "else do"],
  endIf: "end",
  whileLoop: (c) => ({ start: `loop while ${c}`, end: "end" }),
  doLoop: (c) => ({ start: `loop until \\(${c})`, end: "end" }),
  forLoop: (v, s, e, st, d) => ({ start: `loop ${v} = ${s} to ${e}${d ? ` by -${w(st ?? "1")}` : st ? ` by ${st}` : ""}`, end: "end" }),
  func: (f, c, body) => {
    const ps = f.params.map((p) => `${p.name} = ${nrType[p.type]}${p.isArray ? "[]" : ""}`).join(", ");
    const ret = f.returnType === "None" ? "" : ` returns ${nrType[f.returnType]}`;
    return [`method ${f.name}(${ps}) static${ret}`, ...fnBody(c, body, f.returnType === "None" ? [] : [`return ${f.returnVar}`])];
  },
  program: (_p, x) => [
    ...x.header,
    "class Main",
    "",
    "method main(args = String[]) static",
    ...x.main.map((l) => (l ? "    " + l : l)),
    ...x.funcs.flatMap((f) => ["", ...f]),
  ],
};

export const CLASSIC_SPECS = [Pascal, Ada, Fortran, QBasic, VBNet, VBA, ExcelVBA, TSQL, NetRexx];
