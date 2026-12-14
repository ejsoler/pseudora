---
title: "15. Instalar y abrir Pseudora"
---

<sub>[Tutorial de Pseudora](index.md) · [Read in English](../en/15-install.md)</sub>

# 15. Instalar y abrir Pseudora

<p>Pseudora es gratis y de código abierto, pero sus instaladores no están firmados por Apple ni por Microsoft (firmar cuesta dinero cada año). Por eso tu computadora muestra una advertencia la primera vez que lo abres. La app es segura si la descargaste de la <a href="https://github.com/ejsoler/pseudora/releases/latest">página oficial de versiones</a>. Así se permite. En una Mac repites estos pasos con cada versión nueva que instales.</p>
<h4>En una Mac</h4>
<ol>
  <li>Abre el <code>.dmg</code> descargado y arrastra <b>Pseudora</b> a <b>Applications</b>.</li>
  <li>Abre Pseudora desde Applications. macOS dice <b>“Pseudora.app” Not Opened</b>. Haz clic en <b>Done</b> (no en <b>Move to Trash</b>).
    <img src="../../images/open/macos-not-opened.png" width="280" alt="La advertencia de macOS: “Pseudora.app” Not Opened, con los botones Move to Trash y Done" style="max-width:100%;border:1px solid #d9dde5;border-radius:10px"></li>
  <li>Abre <b>System Settings → Privacy &amp; Security</b> y baja hasta <b>Security</b>. Junto a <i>“Pseudora.app” was blocked to protect your Mac</i>, haz clic en <b>Open Anyway</b>.
    <img src="../../images/open/macos-open-anyway.png" width="490" alt="System Settings, Privacy & Security, Security: “Pseudora.app” was blocked to protect your Mac, con el botón Open Anyway" style="max-width:100%;border:1px solid #d9dde5;border-radius:10px"></li>
  <li>macOS te pide tu contraseña o Touch ID, y puede pedirte confirmar una vez más. Luego Pseudora se abre, y desde ese momento se abre normalmente.</li>
</ol>
<p>Si tu Mac está en español, esos nombres aparecen traducidos, en el mismo orden. Antes funcionaba clic derecho → <b>Open</b>, pero macOS 15 (Sequoia) y posteriores ya no lo permiten. Usa <b>Open Anyway</b> como se ve arriba.</p>
<h4>En Windows</h4>
<ol>
  <li>Ejecuta el archivo de instalación que descargaste. Windows puede mostrar <b>Windows protected your PC</b> (<b>Windows protegió tu PC</b>).</li>
  <li>Haz clic en <b>More info</b> (<b>Más información</b>) y luego en <b>Run anyway</b> (<b>Ejecutar de todos modos</b>).</li>
</ol>
<h4>En Linux</h4>
<ul>
  <li><b>.AppImage</b>: hazlo ejecutable (clic derecho → Propiedades → permitir ejecutar, o <code>chmod +x Pseudora_*.AppImage</code>) y ejecútalo.</li>
  <li><b>.deb</b> o <b>.rpm</b>: ábrelo con tu instalador de software, o en Debian y Ubuntu ejecuta <code>sudo apt install ./Pseudora_*.deb</code>.</li>
</ul>
<p>Cuando hay una versión nueva, la ventana <b>Updates</b> descarga el instalador por ti. Al abrirlo vuelves a estos pasos.</p>

---

[← Anterior: Referencia: operadores y functions](14-reference.md) · [Todas las lecciones](index.md)


<p style="text-align:center;margin-top:2em">Si Pseudora te es útil, puedes apoyar su desarrollo en Ko-fi:<br><a href="https://ko-fi.com/ejsoler"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" /></a></p>
