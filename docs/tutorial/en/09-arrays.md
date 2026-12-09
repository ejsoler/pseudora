---
title: "9. Arrays"
---

<sub>[Pseudora Tutorial](index.md) · [Leer en español](../es/09-arrays.md)</sub>

# 9. Arrays

<p><img src="../../images/tutorial/09-arrays.png" alt="Arrays" style="max-width:100%;border:1px solid #d9dde5;border-radius:6px"></p>

<p>An <b>array</b> stores many values of the same type under one name. In a <img src="../../images/blocks/declare.svg" alt="Declare" width="24" height="17" style="vertical-align:-3px"> <b>Declare</b> block, tick <b>Array</b> and give the <b>size</b>:</p>
<pre>Integer Array scores[5]</pre>
<p>Each element has a position called an <b>index</b>, starting at <b>0</b>: <code>scores[0]</code> is the first one and <code>scores[4]</code> the last. Using an index outside the array stops the program with an error.</p>
<p>Arrays and For loops work great together:</p>
<pre>For i = 0 to Size(scores) - 1
    scores[i] = i * 10</pre>
<p>When you pass an array to a function, the function works on the <b>same</b> array, so its changes are kept.</p>

<p>💡 Try it in Pseudora: open <b>Examples → Average of an array</b> and press <kbd>Run</kbd>.</p>

---

[← Previous: Functions](08-functions.md) · [All lessons](index.md) · [Next: Drawing with Turtle Graphics →](10-turtle.md)


<p style="text-align:center;margin-top:2em">If Pseudora is useful to you, you can support its development on Ko-fi:<br><a href="https://ko-fi.com/O8O227N74P"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" /></a></p>
