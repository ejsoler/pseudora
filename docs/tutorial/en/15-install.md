---
title: "15. Installing and opening Pseudora"
---

<sub>[Pseudora Tutorial](index.md) · [Leer en español](../es/15-install.md)</sub>

# 15. Installing and opening Pseudora

<p>Pseudora is free and open source, but its installers are not signed by Apple or Microsoft (signing costs money every year). So your computer shows a warning the first time you open it. The app is safe if you downloaded it from the <a href="https://github.com/ejsoler/pseudora/releases/latest">official release page</a>. This is how to allow it. On a Mac you repeat these steps for every new version you install.</p>
<h4>On a Mac</h4>
<ol>
  <li>Open the downloaded <code>.dmg</code> and drag <b>Pseudora</b> onto <b>Applications</b>.</li>
  <li>Open Pseudora from Applications. macOS says <b>“Pseudora.app” Not Opened</b>. Click <b>Done</b> (not <b>Move to Trash</b>).
    <img src="../../images/open/macos-not-opened.png" width="280" alt="The macOS warning: “Pseudora.app” Not Opened, with the buttons Move to Trash and Done" style="max-width:100%;border:1px solid #d9dde5;border-radius:10px"></li>
  <li>Open <b>System Settings → Privacy &amp; Security</b> and scroll down to <b>Security</b>. Next to <i>“Pseudora.app” was blocked to protect your Mac</i>, click <b>Open Anyway</b>.
    <img src="../../images/open/macos-open-anyway.png" width="490" alt="System Settings, Privacy & Security, Security: “Pseudora.app” was blocked to protect your Mac, with the Open Anyway button" style="max-width:100%;border:1px solid #d9dde5;border-radius:10px"></li>
  <li>macOS asks for your password or Touch ID, and may ask you to confirm once more. Then Pseudora opens, and from then on it opens normally.</li>
</ol>
<p>Right-click → <b>Open</b> used to work for this, but macOS 15 (Sequoia) and later no longer allow it. Use <b>Open Anyway</b> as shown above.</p>
<h4>On Windows</h4>
<ol>
  <li>Run the setup file you downloaded. Windows may show <b>Windows protected your PC</b>.</li>
  <li>Click <b>More info</b>, then <b>Run anyway</b>.</li>
</ol>
<h4>On Linux</h4>
<ul>
  <li><b>.AppImage</b>: make it executable (right-click → Properties → allow executing, or <code>chmod +x Pseudora_*.AppImage</code>) and run it.</li>
  <li><b>.deb</b> or <b>.rpm</b>: open it with your software installer, or on Debian and Ubuntu run <code>sudo apt install ./Pseudora_*.deb</code>.</li>
</ul>
<p>When a new version is out, the <b>Updates</b> window downloads the installer for you. Opening it brings you back to these steps.</p>

---

[← Previous: Reference: operators and functions](14-reference.md) · [All lessons](index.md)


<p style="text-align:center;margin-top:2em">If Pseudora is useful to you, you can support its development on Ko-fi:<br><a href="https://ko-fi.com/ejsoler"><img src="https://ko-fi.com/img/githubbutton_sm.svg" alt="Support me on Ko-fi" /></a></p>
