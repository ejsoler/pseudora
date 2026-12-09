---
title: "9. Arrays"
---

<sub>[Tutorial de Pseudora](index.md) · [Read in English](../en/09-arrays.md)</sub>

# 9. Arrays

<p><img src="../../images/tutorial/09-arrays.png" alt="Arrays" style="max-width:100%;border:1px solid #d9dde5;border-radius:6px"></p>

<p>Un <b>array</b> guarda muchos valores del mismo tipo bajo un solo nombre. En un bloque <img src="../../images/blocks/declare.svg" alt="Declare" width="24" height="17" style="vertical-align:-3px"> <b>Declare</b>, marca <b>Array</b> e indica el <b>size</b> (tamaño):</p>
<pre>Integer Array scores[5]</pre>
<p>Cada elemento tiene una posición llamada <b>index</b>, que empieza en <b>0</b>: <code>scores[0]</code> es el primero y <code>scores[4]</code> el último. Usar un index fuera del array detiene el programa con un error.</p>
<p>Los arrays y los loops For funcionan muy bien juntos:</p>
<pre>For i = 0 to Size(scores) - 1
    scores[i] = i * 10</pre>
<p>Cuando pasas un array a una function, la function trabaja sobre el <b>mismo</b> array, así que sus cambios se conservan.</p>

<p>💡 Pruébalo en Pseudora: abre <b>Examples → Average of an array</b> y presiona <kbd>Run</kbd>.</p>

---

[← Anterior: Functions](08-functions.md) · [Todas las lecciones](index.md) · [Siguiente: Dibujar con Turtle Graphics →](10-turtle.md)


<p style="text-align:center;margin-top:2em">Si Pseudora te es útil, puedes apoyar su desarrollo en Ko-fi:<br><a href="https://ko-fi.com/O8O227N74P"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" /></a></p>
