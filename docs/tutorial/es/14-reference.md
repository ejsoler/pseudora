---
title: "14. Referencia: operadores y functions"
---

<sub>[Tutorial de Pseudora](index.md) · [Read in English](../en/14-reference.md)</sub>

# 14. Referencia: operadores y functions

<p><img src="../../images/tutorial/14-reference.png" alt="Referencia: operadores y functions" style="max-width:100%;border:1px solid #d9dde5;border-radius:6px"></p>

<h4>Operadores</h4>
<table>
  <tr><td><code>+ - * /</code></td><td>aritmética (Integer / Integer descarta los decimales)</td></tr>
  <tr><td><code>%</code> o <code>mod</code></td><td>resto de una división: <code>7 % 3</code> es <code>1</code></td></tr>
  <tr><td><code>^</code></td><td>potencia: <code>2 ^ 10</code> es <code>1024</code></td></tr>
  <tr><td><code>&amp;</code></td><td>une texto</td></tr>
  <tr><td><code>and or not</code></td><td>lógica (también <code>&amp;&amp; || !</code>)</td></tr>
</table>
<h4>Functions incluidas</h4>
<table>
  <tr><td><code>Abs(x)</code> <code>Sqrt(x)</code> <code>Int(x)</code> <code>Sgn(x)</code></td><td>valor absoluto, raíz cuadrada, parte entera, signo</td></tr>
  <tr><td><code>Sin</code> <code>Cos</code> <code>Tan</code> <code>Arcsin</code> <code>Arccos</code> <code>Arctan</code></td><td>trigonometría, en radianes (<code>Pi</code> es 3.14159…)</td></tr>
  <tr><td><code>Log(x)</code> <code>Log10(x)</code></td><td>logaritmo natural y en base 10</td></tr>
  <tr><td><code>Random(n)</code></td><td>Integer al azar de 0 a n − 1</td></tr>
  <tr><td><code>Len(s)</code> <code>Char(s, i)</code></td><td>largo de un texto, carácter en la posición i (desde 0)</td></tr>
  <tr><td><code>ToInteger</code> <code>ToReal</code> <code>ToString</code></td><td>convierten entre tipos</td></tr>
  <tr><td><code>ToChar(n)</code> <code>ToCode(s)</code></td><td>carácter ↔ código del carácter</td></tr>
  <tr><td><code>ToFixed(x, d)</code></td><td>un Real como texto con d decimales</td></tr>
  <tr><td><code>Size(a)</code></td><td>cantidad de elementos de un array</td></tr>
  <tr><td><code>EndOfFile()</code></td><td>true cuando el archivo abierto no tiene más líneas</td></tr>
</table>

---

[← Anterior: Guardar, exportar y personalizar](13-save.md) · [Todas las lecciones](index.md) · [Siguiente: Instalar y abrir Pseudora →](15-install.md)


<p style="text-align:center;margin-top:2em">Si Pseudora te es útil, puedes apoyar su desarrollo en Ko-fi:<br><a href="https://ko-fi.com/ejsoler"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" /></a></p>
