---
title: "3. Variables"
---

<sub>[Tutorial de Pseudora](index.md) · [Read in English](../en/03-variables.md)</sub>

# 3. Variables

<p><img src="../../images/tutorial/03-variables.png" alt="Variables" style="max-width:100%;border:1px solid #d9dde5;border-radius:6px"></p>

<p>Una <b>variable</b> es una caja con nombre que guarda un valor. Antes de usarla, créala con un bloque <img src="../../images/blocks/declare.svg" alt="Declare" width="24" height="17" style="vertical-align:-3px"> <b>Declare</b> y elige su tipo:</p>
<table>
  <tr><td><b>Integer</b></td><td>números enteros</td><td><code>7</code>, <code>-3</code></td></tr>
  <tr><td><b>Real</b></td><td>números con decimales</td><td><code>3.14</code></td></tr>
  <tr><td><b>String</b></td><td>texto</td><td><code>"Ana"</code></td></tr>
  <tr><td><b>Boolean</b></td><td>verdadero o falso</td><td><code>true</code></td></tr>
</table>
<p>Después usa un bloque <img src="../../images/blocks/assign.svg" alt="Assign" width="24" height="17" style="vertical-align:-3px"> <b>Assign</b> para darle un valor: <code>area = width * height</code>. Primero se calcula el lado derecho y el resultado se guarda en la variable de la izquierda.</p>
<p>Los nombres usan letras, dígitos y <code>_</code>, y no pueden empezar con un dígito. Puedes declarar varias a la vez: <code>width, height, area</code>.</p>
<p><b>Cuidado:</b> dividir dos Integer da un Integer: <code>7 / 2</code> es <code>3</code>. Usa <code>7.0 / 2</code> para obtener <code>3.5</code>.</p>
<p><b>Posiciones decimales:</b> usa <b>Decimals</b> arriba de la Console para elegir cuántos decimales muestran los valores Real (por ejemplo, <code>2</code> muestra <code>11.67</code>). <b>Auto</b> los muestra tal como son. El ajuste se guarda con tu programa.</p>

<p>💡 Pruébalo en Pseudora: abre <b>Examples → Area of a rectangle</b> y presiona <kbd>Run</kbd>.</p>

---

[← Anterior: Tu primer programa](02-first.md) · [Todas las lecciones](index.md) · [Siguiente: Input y Output →](04-io.md)


<p style="text-align:center;margin-top:2em">Si Pseudora te es útil, puedes apoyar su desarrollo en Ko-fi:<br><a href="https://ko-fi.com/O8O227N74P"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" /></a></p>
