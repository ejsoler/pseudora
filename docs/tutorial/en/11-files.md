---
title: "11. Reading and writing files"
---

<sub>[Pseudora Tutorial](index.md) · [Leer en español](../es/11-files.md)</sub>

# 11. Reading and writing files

<p><img src="../../images/tutorial/11-files.png" alt="Reading and writing files" style="max-width:100%;border:1px solid #d9dde5;border-radius:6px"></p>

<p>Programs can save data in text files and read it back later, one line at a time.</p>
<ol>
  <li><img src="../../images/blocks/open.svg" alt="Open" width="24" height="17" style="vertical-align:-3px"> <b>Open</b> a file by name, for example <code>"scores.txt"</code>, in mode <b>Read</b>, <b>Write</b> (replaces the file) or <b>Append</b> (adds to the end).</li>
  <li><img src="../../images/blocks/write.svg" alt="Write" width="24" height="17" style="vertical-align:-3px"> <b>Write</b> adds a line; <img src="../../images/blocks/read.svg" alt="Read" width="24" height="17" style="vertical-align:-3px"> <b>Read</b> reads the next line into a variable.</li>
  <li><img src="../../images/blocks/close.svg" alt="Close" width="24" height="17" style="vertical-align:-3px"> <b>Close</b> the file when you are done.</li>
</ol>
<p>To read a whole file, loop with <code>While not EndOfFile()</code>.</p>
<p>A name without a folder is looked up next to your saved flowchart (or in Documents if you haven't saved it yet). Only one file can be open at a time.</p>

<p>💡 Try it in Pseudora: open <b>Examples → Save and read a file</b> and press <kbd>Run</kbd>.</p>

---

[← Previous: Drawing with Turtle Graphics](10-turtle.md) · [All lessons](index.md) · [Next: From flowchart to code →](12-code.md)


<p style="text-align:center;margin-top:2em">If Pseudora is useful to you, you can support its development on Ko-fi:<br><a href="https://ko-fi.com/O8O227N74P"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" /></a></p>
