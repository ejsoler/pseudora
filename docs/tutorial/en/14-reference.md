---
title: "14. Reference: operators and functions"
---

<sub>[Pseudora Tutorial](index.md) · [Leer en español](../es/14-reference.md)</sub>

# 14. Reference: operators and functions

<p><img src="../../images/tutorial/14-reference.png" alt="Reference: operators and functions" style="max-width:100%;border:1px solid #d9dde5;border-radius:6px"></p>

<h4>Operators</h4>
<table>
  <tr><td><code>+ - * /</code></td><td>arithmetic (Integer / Integer drops the decimals)</td></tr>
  <tr><td><code>%</code> or <code>mod</code></td><td>remainder of a division: <code>7 % 3</code> is <code>1</code></td></tr>
  <tr><td><code>^</code></td><td>power: <code>2 ^ 10</code> is <code>1024</code></td></tr>
  <tr><td><code>&amp;</code></td><td>joins text</td></tr>
  <tr><td><code>and or not</code></td><td>logic (also <code>&amp;&amp; || !</code>)</td></tr>
</table>
<h4>Built-in functions</h4>
<table>
  <tr><td><code>Abs(x)</code> <code>Sqrt(x)</code> <code>Int(x)</code> <code>Sgn(x)</code></td><td>absolute value, square root, whole part, sign</td></tr>
  <tr><td><code>Sin</code> <code>Cos</code> <code>Tan</code> <code>Arcsin</code> <code>Arccos</code> <code>Arctan</code></td><td>trigonometry, in radians (<code>Pi</code> is 3.14159…)</td></tr>
  <tr><td><code>Log(x)</code> <code>Log10(x)</code></td><td>natural and base-10 logarithm</td></tr>
  <tr><td><code>Random(n)</code></td><td>random Integer from 0 to n − 1</td></tr>
  <tr><td><code>Len(s)</code> <code>Char(s, i)</code></td><td>length of a text, character at position i (from 0)</td></tr>
  <tr><td><code>ToInteger</code> <code>ToReal</code> <code>ToString</code></td><td>convert between types</td></tr>
  <tr><td><code>ToChar(n)</code> <code>ToCode(s)</code></td><td>character ↔ character code</td></tr>
  <tr><td><code>ToFixed(x, d)</code></td><td>a Real as text with d decimals</td></tr>
  <tr><td><code>Size(a)</code></td><td>number of elements of an array</td></tr>
  <tr><td><code>EndOfFile()</code></td><td>true when the open file has no more lines</td></tr>
</table>

---

[← Previous: Save, export and customize](13-save.md) · [All lessons](index.md) · [Next: Installing and opening Pseudora →](15-install.md)


<p style="text-align:center;margin-top:2em">If Pseudora is useful to you, you can support its development on Ko-fi:<br><a href="https://ko-fi.com/ejsoler"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" /></a></p>
