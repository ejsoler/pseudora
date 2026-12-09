---
title: "3. Variables"
---

<sub>[Pseudora Tutorial](index.md) · [Leer en español](../es/03-variables.md)</sub>

# 3. Variables

<p><img src="../../images/tutorial/03-variables.png" alt="Variables" style="max-width:100%;border:1px solid #d9dde5;border-radius:6px"></p>

<p>A <b>variable</b> is a named box that stores a value. Before using one, create it with a <img src="../../images/blocks/declare.svg" alt="Declare" width="24" height="17" style="vertical-align:-3px"> <b>Declare</b> block and choose its type:</p>
<table>
  <tr><td><b>Integer</b></td><td>whole numbers</td><td><code>7</code>, <code>-3</code></td></tr>
  <tr><td><b>Real</b></td><td>numbers with decimals</td><td><code>3.14</code></td></tr>
  <tr><td><b>String</b></td><td>text</td><td><code>"Ana"</code></td></tr>
  <tr><td><b>Boolean</b></td><td>true or false</td><td><code>true</code></td></tr>
</table>
<p>Then use an <img src="../../images/blocks/assign.svg" alt="Assign" width="24" height="17" style="vertical-align:-3px"> <b>Assign</b> block to give it a value: <code>area = width * height</code>. The right side is calculated first and the result is stored in the variable on the left.</p>
<p>Names use letters, digits and <code>_</code>, and cannot start with a digit. You can declare several at once: <code>width, height, area</code>.</p>
<p><b>Careful:</b> dividing two Integers gives an Integer: <code>7 / 2</code> is <code>3</code>. Use <code>7.0 / 2</code> to get <code>3.5</code>.</p>
<p><b>Decimal places:</b> use <b>Decimals</b> at the top of the Console to choose how many decimals Real values show (for example <code>2</code> shows <code>11.67</code>). <b>Auto</b> shows them as they are. The setting is saved with your program.</p>

<p>💡 Try it in Pseudora: open <b>Examples → Area of a rectangle</b> and press <kbd>Run</kbd>.</p>

---

[← Previous: Your first program](02-first.md) · [All lessons](index.md) · [Next: Input and Output →](04-io.md)


<p style="text-align:center;margin-top:2em">If Pseudora is useful to you, you can support its development on Ko-fi:<br><a href="https://ko-fi.com/O8O227N74P"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" /></a></p>
