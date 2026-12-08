// Built-in example programs, shown in the Examples menu.
import { newFunction, newProgram, newStmt, type Program, type Stmt } from "../core/model";

function s<K extends Stmt["kind"]>(kind: K, props: Partial<Extract<Stmt, { kind: K }>>): Stmt {
  return Object.assign(newStmt(kind), props) as Stmt;
}

function hello(): Program {
  const p = newProgram();
  p.title = "Hello";
  p.functions[0].body = [
    s("declare", { names: "name", type: "String" }),
    s("output", { expression: '"What is your name?"' }),
    s("input", { variable: "name" }),
    s("output", { expression: '"Hello, " & name & "!"' }),
  ];
  return p;
}

function guess(): Program {
  const p = newProgram();
  p.title = "Guess the number";
  p.functions[0].body = [
    s("comment", { text: "The computer picks a number from 1 to 100." }),
    s("declare", { names: "secret, guess, tries", type: "Integer" }),
    s("assign", { variable: "secret", expression: "Random(100) + 1" }),
    s("assign", { variable: "tries", expression: "0" }),
    s("do", {
      condition: "guess != secret",
      body: [
        s("input", { variable: "guess", prompt: '"Your guess (1-100): "' }),
        s("assign", { variable: "tries", expression: "tries + 1" }),
        s("if", {
          condition: "guess < secret",
          then: [s("output", { expression: '"Higher!"' })],
          else: [s("if", { condition: "guess > secret", then: [s("output", { expression: '"Lower!"' })], else: [] })],
        }),
      ],
    }),
    s("output", { expression: '"Correct! You needed " & tries & " tries."' }),
  ];
  return p;
}

function factorial(): Program {
  const p = newProgram();
  p.title = "Factorial (recursion)";
  const f = newFunction("Factorial");
  f.params = [{ name: "n", type: "Integer", isArray: false }];
  f.returnType = "Integer";
  f.returnVar = "result";
  f.body = [
    s("declare", { names: "result", type: "Integer" }),
    s("if", {
      condition: "n <= 1",
      then: [s("assign", { variable: "result", expression: "1" })],
      else: [s("assign", { variable: "result", expression: "n * Factorial(n - 1)" })],
    }),
  ];
  p.functions.push(f);
  p.functions[0].body = [
    s("declare", { names: "i", type: "Integer" }),
    s("for", { variable: "i", start: "1", end: "10", body: [s("output", { expression: 'i & "! = " & Factorial(i)' })] }),
  ];
  return p;
}

function average(): Program {
  const p = newProgram();
  p.title = "Average of an array";
  const avg = newFunction("Average");
  avg.params = [{ name: "values", type: "Real", isArray: true }];
  avg.returnType = "Real";
  avg.returnVar = "total";
  avg.body = [
    s("declare", { names: "total", type: "Real" }),
    s("declare", { names: "i", type: "Integer" }),
    s("assign", { variable: "total", expression: "0" }),
    s("for", { variable: "i", start: "0", end: "Size(values) - 1", body: [s("assign", { variable: "total", expression: "total + values[i]" })] }),
    s("assign", { variable: "total", expression: "total / Size(values)" }),
  ];
  p.functions.push(avg);
  p.functions[0].body = [
    s("declare", { names: "count, i", type: "Integer" }),
    s("output", { expression: '"How many numbers?"' }),
    s("input", { variable: "count" }),
    s("declare", { names: "numbers", type: "Real", isArray: true, size: "count" }),
    s("for", {
      variable: "i",
      start: "0",
      end: "count - 1",
      body: [s("input", { variable: "numbers[i]", prompt: '"Number " & (i + 1) & ": "' })],
    }),
    s("output", { expression: '"The average is " & ToFixed(Average(numbers), 2)' }),
  ];
  return p;
}

function star(): Program {
  const p = newProgram();
  p.title = "Turtle star";
  p.functions[0].body = [
    s("comment", { text: "Draws a five-pointed star, then a coloured spiral." }),
    s("declare", { names: "i", type: "Integer" }),
    s("pen", { down: true, color: "#e0a100", width: "3" }),
    s("for", { variable: "i", start: "1", end: "5", body: [s("forward", { distance: "150" }), s("turn", { angle: "144", direction: "right" })] }),
    s("pen", { down: false, color: "black", width: "2" }),
    s("home", {}),
    s("pen", { down: true, color: "royalblue", width: "2" }),
    s("for", { variable: "i", start: "1", end: "36", body: [s("forward", { distance: "i * 4" }), s("turn", { angle: "61", direction: "left" })] }),
  ];
  return p;
}

function scores(): Program {
  const p = newProgram();
  p.title = "Save and read a file";
  p.functions[0].body = [
    s("comment", { text: "Writes three numbers to scores.txt, then reads them back." }),
    s("declare", { names: "i, value, total", type: "Integer" }),
    s("open", { path: '"scores.txt"', mode: "write" }),
    s("for", { variable: "i", start: "1", end: "3", body: [s("write", { expression: "i * 10" })] }),
    s("close", {}),
    s("assign", { variable: "total", expression: "0" }),
    s("open", { path: '"scores.txt"', mode: "read" }),
    s("while", {
      condition: "not EndOfFile()",
      body: [s("read", { variable: "value" }), s("output", { expression: '"Read " & value' }), s("assign", { variable: "total", expression: "total + value" })],
    }),
    s("close", {}),
    s("output", { expression: '"Total: " & total' }),
  ];
  return p;
}

function rectangle(): Program {
  const p = newProgram();
  p.title = "Area of a rectangle";
  p.functions[0].body = [
    s("comment", { text: "Variables store values. Declare them first, then give them a value." }),
    s("declare", { names: "width, height, area", type: "Real" }),
    s("assign", { variable: "width", expression: "4.5" }),
    s("assign", { variable: "height", expression: "2" }),
    s("assign", { variable: "area", expression: "width * height" }),
    s("output", { expression: '"The area is " & area' }),
  ];
  return p;
}

function evenOdd(): Program {
  const p = newProgram();
  p.title = "Even or odd";
  p.functions[0].body = [
    s("declare", { names: "number", type: "Integer" }),
    s("input", { variable: "number", prompt: '"Type a whole number: "' }),
    s("if", {
      condition: "number % 2 == 0",
      then: [s("output", { expression: 'number & " is even"' })],
      else: [s("output", { expression: 'number & " is odd"' })],
    }),
  ];
  return p;
}

function countdown(): Program {
  const p = newProgram();
  p.title = "Loops";
  p.functions[0].body = [
    s("declare", { names: "i, total", type: "Integer" }),
    s("comment", { text: "For: counts from a start value to an end value." }),
    s("for", { variable: "i", start: "10", end: "1", descending: true, body: [s("output", { expression: 'i & " "', newline: false })] }),
    s("output", { expression: '"Lift off!"' }),
    s("comment", { text: "While: repeats while the condition is true." }),
    s("assign", { variable: "total", expression: "0" }),
    s("assign", { variable: "i", expression: "1" }),
    s("while", {
      condition: "total < 50",
      body: [s("assign", { variable: "total", expression: "total + i" }), s("assign", { variable: "i", expression: "i + 1" })],
    }),
    s("output", { expression: '"Added " & (i - 1) & " numbers to pass 50: " & total' }),
  ];
  return p;
}

export const EXAMPLES: { name: string; build: () => Program }[] = [
  { name: "Hello", build: hello },
  { name: "Area of a rectangle", build: rectangle },
  { name: "Even or odd", build: evenOdd },
  { name: "Loops", build: countdown },
  { name: "Guess the number", build: guess },
  { name: "Factorial (recursion)", build: factorial },
  { name: "Average of an array", build: average },
  { name: "Turtle star", build: star },
  { name: "Save and read a file", build: scores },
];
