#!/usr/bin/env node
// Patch d4: DOOM.EXE. The code "rip&tear" in cmd.exe unlocks it: a DOOM.EXE icon (your picture)
// stays on the desktop and the game opens. It replaces the hidden "doom" page of the Browser (d3).
// New / replaced files (come in the zip): src/os/extras.js, src/os/apps/doom.js,
// src/os/apps/recycle.js, src/os/icons/doom.png.
// Run from the repo root:   node tools/patch-d4.js
// Safe to run twice. If any edit can not be matched, NOTHING is written and the problem is printed.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(process.cwd(), 'Tutorial');
if (!fs.existsSync(ROOT)) {
  console.error('Run this from the repo root (the folder that contains Tutorial/).');
  process.exit(1);
}
['src/os/extras.js', 'src/os/apps/doom.js', 'src/os/icons/doom.png', 'assets/doom/doom.wasm'].forEach((f) => {
  if (!fs.existsSync(path.join(ROOT, f))) {
    console.error('Tutorial/' + f + ' is missing. Unzip the d4 zip in the repo root first (and make sure d3 is installed).');
    process.exit(1);
  }
});
if (!fs.readFileSync(path.join(ROOT, 'src/os/apps/doom.js'), 'utf8').includes('DoomGame')) {
  console.error('Tutorial/src/os/apps/doom.js is the old version. Unzip the d4 zip in the repo root first (overwrite).');
  process.exit(1);
}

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
function append(rel, label, marker, text) {
  let s = load(rel);
  if (s.includes(marker)) { log.push('skip  ' + label + ' (already applied)'); return; }
  files[rel] = s.replace(/\s*$/, '\n') + '\n' + text;
  log.push('ok    ' + label);
}

const CSS = "/* d4: DOOM.EXE as a program (own dark colors) */\n.dm { --bg: #0a0f0a; --sf: #121a12; --tx: #d8f5d8; --sb: #7f9a7f; --ln: #1f2e1f; --ac: #39ff14; --oc: #04120a; --dg: #ff5a4d; padding: 12px; border-radius: 6px; background: var(--bg); color: var(--tx); font-family: monospace; font-size: 13px; }\n.dm-sub { margin-bottom: 10px; text-align: center; color: var(--sb); }\n.dm-dim { color: var(--sb); }\n.dm-play { padding: 10px 28px; border: 1px solid var(--ac); border-radius: 8px; background: var(--ac); color: var(--oc); font-size: 16px; font-weight: bold; letter-spacing: 2px; }\n.dm-quit { display: block; width: 130px; margin: 12px auto 0; padding: 8px 14px; border: 1px solid var(--ln); border-radius: 6px; background: var(--sf); color: var(--tx); text-align: center; }\n.dm .os-hover { box-shadow: 0 0 0 2px var(--ac) inset; }";

// ---------------- game.html: extras.js before the apps ----------------
edit('game.html', 'load extras.js', 'src/os/extras.js',
  '  <script src="src/os/apps/browser.js?v=d3" defer></script>\n',
  '  <script src="src/os/extras.js?v=d3" defer></script>\n  <script src="src/os/apps/browser.js?v=d3" defer></script>\n');
editAll('game.html', 'cache version d3 -> d4', '?v=d3', '?v=d4');

// ---------------- desktop.js ----------------
edit('src/os/desktop.js', 'extra icons are drawn after the theme icons', 'OSExtras.icons()',
  '    th.icons.forEach((ic, idx) => {\n      if (binned.indexOf(ic.id) !== -1) return;\n',
  '    const allIcons = th.icons.concat(typeof OSExtras !== "undefined" ? OSExtras.icons() : []);\n' +
  '    allIcons.forEach((ic, idx) => {\n      if (binned.indexOf(ic.id) !== -1) return;\n');

edit('src/os/desktop.js', 'apps can open other apps (ctx.openApp)', 'openApp: openApp',
  'def.open(api, { result: result, fight: startFight, sandbox: startSandboxRun });',
  'def.open(api, { result: result, fight: startFight, sandbox: startSandboxRun, openApp: openApp });');

edit('src/os/desktop.js', 'new unlocks refresh the desktop', 'OSExtras.on(function',
  '  function init() {\n',
  '  function init() {\n' +
  '    if (typeof OSExtras !== "undefined") {\n' +
  '      OSExtras.on(function () {\n' +
  '        desk.classList.remove("os-reveal");\n' +
  '        layoutIcons();\n' +
  '      });\n' +
  '    }\n');

// ---------------- commands.js: the code ----------------
edit('src/os/commands.js', 'code rip&tear', 'rip&tear',
  '  const LIST = [\n',
  '  const LIST = [\n' +
  '    {\n' +
  '      code: "rip&tear",\n' +
  '      info: "DOOM.EXE",\n' +
  '      lines: ["unpacking DOOM.EXE ...", "DOOM.EXE is now on the desktop. Starting it ..."],\n' +
  '      after: (ctx) => {\n' +
  '        if (typeof DoomGame !== "undefined") DoomGame.unlock();\n' +
  '        ctx.openApp("doom", "play");\n' +
  '      }\n' +
  '    },\n');

// ---------------- os.css ----------------
append('styles/os.css', 'd4 styles', '/* d4: DOOM.EXE', CSS);

console.log(log.join('\n'));
if (failed) {
  console.error('\n' + failed + ' edit(s) failed. Nothing was written. Send me this output.');
  process.exit(1);
}
Object.keys(files).forEach((rel) => fs.writeFileSync(path.join(ROOT, rel), files[rel]));
console.log('\nDONE. Now clear the browser cache. In cmd.exe (My Computer) type: rip&tear');
