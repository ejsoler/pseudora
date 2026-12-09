---
title: "10. Dibujar con Turtle Graphics"
---

<sub>[Tutorial de Pseudora](index.md) · [Read in English](../en/10-turtle.md)</sub>

# 10. Dibujar con Turtle Graphics

<p><img src="../../images/tutorial/10-turtle.png" alt="Dibujar con Turtle Graphics" style="max-width:100%;border:1px solid #d9dde5;border-radius:6px"></p>

<p>Imagina una tortuga que sostiene un lápiz. Le das órdenes y dibuja mientras se mueve. El dibujo aparece en el panel <b>Graphics</b>.</p>
<ul>
  <li><img src="../../images/blocks/forward.svg" alt="Forward" width="24" height="17" style="vertical-align:-3px"> <b>Forward</b>: avanza una distancia, por ejemplo <code>100</code>.</li>
  <li><img src="../../images/blocks/turn.svg" alt="Turn" width="24" height="17" style="vertical-align:-3px"> <b>Turn</b>: gira a la derecha o a la izquierda unos grados (<code>90</code> es una esquina).</li>
  <li><img src="../../images/blocks/pen.svg" alt="Pen" width="24" height="17" style="vertical-align:-3px"> <b>Pen</b>: <b>Up</b> se mueve sin dibujar, <b>Down</b> dibuja. También elige el color y el grosor.</li>
  <li><img src="../../images/blocks/home.svg" alt="Home" width="24" height="17" style="vertical-align:-3px"> <b>Home</b>: vuelve al centro, mirando hacia arriba.</li>
  <li><img src="../../images/blocks/clear.svg" alt="Clear" width="24" height="17" style="vertical-align:-3px"> <b>Clear</b>: borra el dibujo.</li>
</ul>
<p>El lienzo mide 400 × 400 con (0, 0) en el centro. Prueba un cuadrado: un loop For que repite 4 veces <code>Forward 100</code> y <code>Turn right 90</code>.</p>

<p>💡 Pruébalo en Pseudora: abre <b>Examples → Turtle star</b> y presiona <kbd>Run</kbd>.</p>

---

[← Anterior: Arrays](09-arrays.md) · [Todas las lecciones](index.md) · [Siguiente: Leer y escribir archivos →](11-files.md)


<p style="text-align:center;margin-top:2em">Si Pseudora te es útil, puedes apoyar su desarrollo en Ko-fi:<br><a href="https://ko-fi.com/O8O227N74P"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" /></a></p>
