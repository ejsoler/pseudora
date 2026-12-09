---
title: "11. Leer y escribir archivos"
---

<sub>[Tutorial de Pseudora](index.md) · [Read in English](../en/11-files.md)</sub>

# 11. Leer y escribir archivos

<p><img src="../../images/tutorial/11-files.png" alt="Leer y escribir archivos" style="max-width:100%;border:1px solid #d9dde5;border-radius:6px"></p>

<p>Los programas pueden guardar datos en archivos de texto y leerlos después, una línea a la vez.</p>
<ol>
  <li><img src="../../images/blocks/open.svg" alt="Open" width="24" height="17" style="vertical-align:-3px"> <b>Open</b> abre un archivo por nombre, por ejemplo <code>"scores.txt"</code>, en modo <b>Read</b>, <b>Write</b> (reemplaza el archivo) o <b>Append</b> (agrega al final).</li>
  <li><img src="../../images/blocks/write.svg" alt="Write" width="24" height="17" style="vertical-align:-3px"> <b>Write</b> agrega una línea; <img src="../../images/blocks/read.svg" alt="Read" width="24" height="17" style="vertical-align:-3px"> <b>Read</b> lee la siguiente línea en una variable.</li>
  <li><img src="../../images/blocks/close.svg" alt="Close" width="24" height="17" style="vertical-align:-3px"> <b>Close</b> cierra el archivo cuando terminas.</li>
</ol>
<p>Para leer un archivo completo, usa un loop con <code>While not EndOfFile()</code>.</p>
<p>Un nombre sin carpeta se busca junto a tu flowchart guardado (o en Documentos si todavía no lo guardaste). Solo puede haber un archivo abierto a la vez.</p>

<p>💡 Pruébalo en Pseudora: abre <b>Examples → Save and read a file</b> y presiona <kbd>Run</kbd>.</p>

---

[← Anterior: Dibujar con Turtle Graphics](10-turtle.md) · [Todas las lecciones](index.md) · [Siguiente: Del flowchart al código →](12-code.md)


<p style="text-align:center;margin-top:2em">Si Pseudora te es útil, puedes apoyar su desarrollo en Ko-fi:<br><a href="https://ko-fi.com/O8O227N74P"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" /></a></p>
