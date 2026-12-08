#!/usr/bin/env node
// Patch e1: click sound for the whole interface (menus, desktop, Start menu, windows, Browser, My Computer ...).
// New files (come in the zip): src/audio.js, assets/sounds/click1.mp3, assets/sounds/click2.mp3.
// Edits: game.html (loads audio.js), src/os/desktop.js (ship-cursor clicks make the sound),
//        src/os/apps/browser.js (Settings > "Sound effects" On/Off, saved).
// Not played in the fight and not inside DOOM.EXE.
// Run from the repo root:   node tools/patch-e1.js
// Safe to run twice. If any edit can not be matched, NOTHING is written and the problem is printed.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(process.cwd(), 'Tutorial');
if (!fs.existsSync(ROOT)) {
  console.error('Run this from the repo root (the folder that contains Tutorial/).');
  process.exit(1);
}
['src/audio.js', 'assets/sounds/click1.mp3', 'assets/sounds/click2.mp3', 'src/os/apps/doom.js'].forEach((f) => {
  if (!fs.existsSync(path.join(ROOT, f))) {
    console.error('Tutorial/' + f + ' is missing. Unzip the e1 zip in the repo root first (and make sure d4 is installed).');
    process.exit(1);
  }
});

const files = {};
const log = [];
let failed = 0;

function load(rel) {
  if (!files[rel]) files[rel] = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  return files[rel];
}
function edit(rel, label, skipIf, from, to) {
  let s = load(rel);
  if (s.includes(skipIf)) { log.push('skip  ' + label + ' (already applied)'); return; }
  const i = s.indexOf(from);
  if (i === -1) { failed++; log.push('FAIL  ' + label + '  [' + rel + ']: text not found'); return; }
  if (s.indexOf(from, i + 1) !== -1) { failed++; log.push('FAIL  ' + label + ': text found twice'); return; }
  files[rel] = s.slice(0, i) + to + s.slice(i + from.length);
  log.push('ok    ' + label);
}
function editAll(rel, label, from, to) {
  let s = load(rel);
  if (!s.includes(from)) { log.push('skip  ' + label + ' (already applied)'); return; }
  files[rel] = s.split(from).join(to);
  log.push('ok    ' + label);
}

// ---------------- game.html ----------------
edit('game.html', 'load audio.js', 'src/audio.js',
  '  <script src="src/os/commands.js?v=d4" defer></script>\n',
  '  <script src="src/audio.js?v=d4" defer></script>\n  <script src="src/os/commands.js?v=d4" defer></script>\n');
editAll('game.html', 'cache version d4 -> e1', '?v=d4', '?v=e1');

// ---------------- desktop.js: clicks made by the ship cursor ----------------
edit('src/os/desktop.js', 'ship-cursor click sound', 'GHAudio.click()',
  '    if (navigator.vibrate) navigator.vibrate(15);\n    if (grab) {\n',
  '    if (navigator.vibrate) navigator.vibrate(15);\n' +
  '    // touch mode plays the click on the finger itself (src/audio.js); the ship makes it here\n' +
  '    if (ctrl === "ship" && typeof GHAudio !== "undefined" && !(hot && hot.closest && hot.closest(".dm"))) GHAudio.click();\n' +
  '    if (grab) {\n');

// ---------------- browser.js: Settings > Sound effects ----------------
edit('src/os/apps/browser.js', 'settings search words', '"sound"',
  'words: ["theme", "options", "dark", "white", "light", "cache", "popup"],',
  'words: ["theme", "options", "dark", "white", "light", "cache", "popup", "sound", "sfx", "mute", "volume"],');

edit('src/os/apps/browser.js', 'Sound effects switch', 'Sound effects',
  '      p.appendChild(pb);\n      page.appendChild(p);\n',
  '      p.appendChild(pb);\n      page.appendChild(p);\n\n' +
  '      if (typeof GHAudio !== "undefined") {\n' +
  '        const sd = b.el("div", "br-card");\n' +
  '        sd.appendChild(b.el("div", "", "Sound effects"));\n' +
  '        const sb = b.el("div", "br-btn" + (GHAudio.isOn() ? " br-on" : ""), GHAudio.isOn() ? "On" : "Off");\n' +
  '        b.hot(sb, () => {\n' +
  '          GHAudio.setOn(!GHAudio.isOn());\n' +
  '          b.reload(true);\n' +
  '        });\n' +
  '        sd.appendChild(sb);\n' +
  '        page.appendChild(sd);\n' +
  '      }\n');

console.log(log.join('\n'));
if (failed) {
  console.error('\n' + failed + ' edit(s) failed. Nothing was written. Send me this output.');
  process.exit(1);
}
Object.keys(files).forEach((rel) => fs.writeFileSync(path.join(ROOT, rel), files[rel]));
console.log('\nDONE. Clear the browser cache, tap once, then tap any icon. Turn it off: Browser > Settings > Sound effects.');
