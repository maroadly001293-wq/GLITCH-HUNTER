#!/usr/bin/env node
// Patch d1: the Browser app (glitch.net). New file: Tutorial/src/os/apps/browser.js (comes in the zip).
// This script wires it in. Run from the repo root:   node tools/patch-d1.js
// Safe to run twice. If any edit can not be matched, NOTHING is written and the problem is printed.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(process.cwd(), 'Tutorial');
if (!fs.existsSync(ROOT)) {
  console.error('Run this from the repo root (the folder that contains Tutorial/).');
  process.exit(1);
}
if (!fs.existsSync(path.join(ROOT, 'src/os/apps/browser.js'))) {
  console.error('Tutorial/src/os/apps/browser.js is missing. Unzip the d1 zip in the repo root first.');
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

// game.html: load browser.js (before desktop.js) and bump the cache version
edit('game.html', 'load browser.js', 'apps/browser.js',
  '  <script src="src/os/apps/viewer.js?v=c2" defer></script>\n',
  '  <script src="src/os/apps/viewer.js?v=c2" defer></script>\n  <script src="src/os/apps/browser.js?v=c2" defer></script>\n');
editAll('game.html', 'cache version c2 -> d1', '?v=c2', '?v=d1');

// locked.js: the Browser is not a locked placeholder anymore
edit('src/os/apps/locked.js', 'remove the locked Browser placeholder', 'BROWSER_DONE',
  'OSApps.register({\n  id: "browser",\n  title: "Browser",\n  locked: true,\n  lockedText: "No connection yet."\n});\n\n',
  '// BROWSER_DONE: the Browser lives in apps/browser.js now.\n\n');

// os.css: the browser look
append('styles/os.css', 'browser styles', '/* d1: Browser (glitch.net) */', String.raw`/* d1: Browser (glitch.net) */
.br { --bg: #0a0f0a; --sf: #121a12; --tx: #d8f5d8; --sb: #7f9a7f; --ln: #1f2e1f; --ac: #39ff14; --oc: #04120a; --dg: #ff5a4d; position: relative; margin: -10px; min-height: 440px; display: flex; flex-direction: column; background: var(--bg); color: var(--tx); font-family: monospace; font-size: 13px; }
.br.br-light { --bg: #f4f6f4; --sf: #ffffff; --tx: #14211a; --sb: #5b6b60; --ln: #d5ddd6; --ac: #0f8a2f; --oc: #ffffff; --dg: #c23b30; }
.br-bar { display: flex; align-items: center; gap: 6px; padding: 8px; background: var(--sf); border-bottom: 1px solid var(--ln); }
.br-nav { position: relative; flex: none; width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; border: 1px solid var(--ln); border-radius: 6px; background: var(--bg); color: var(--tx); }
.br-nav.br-off { opacity: .35; }
.br-addr { flex: 1; min-width: 0; height: 34px; display: flex; align-items: center; gap: 4px; padding: 0 10px; border: 1px solid var(--ln); border-radius: 17px; background: var(--bg); }
.br-lock { white-space: nowrap; font-size: 12px; color: var(--ac); }
.br-input { flex: 1; min-width: 0; font: inherit; color: var(--tx); background: transparent; border: 0; outline: 0; user-select: text; -webkit-user-select: text; }
.br-badge { display: none; position: absolute; top: -5px; right: -5px; min-width: 16px; padding: 0 4px; border-radius: 8px; background: var(--dg); color: #fff; font-size: 10px; line-height: 16px; text-align: center; }
.br-hints { display: none; position: absolute; top: 50px; left: 8px; right: 8px; z-index: 5; overflow: hidden; background: var(--sf); border: 1px solid var(--ac); border-radius: 8px; }
.br-hints.br-open { display: block; }
.br-hint { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--ln); }
.br-hint:last-child { border-bottom: 0; }
.br-hint small { color: var(--sb); }
.br-toast { position: absolute; top: 50px; left: 8px; right: 8px; z-index: 6; padding: 10px 12px; background: var(--sf); border: 1px solid var(--ac); border-radius: 8px; opacity: 0; transform: translateY(-8px); transition: opacity .25s, transform .25s; pointer-events: none; }
.br-toast.br-show { opacity: 1; transform: none; }
.br-view { flex: 1; min-height: 360px; }
.br-page { padding: 12px; }
.br-logo { margin: 14px 0 2px; text-align: center; font-size: 24px; letter-spacing: 2px; color: var(--ac); }
.br-sub { margin-bottom: 14px; text-align: center; color: var(--sb); }
.br-note { margin: 0 0 8px; color: var(--sb); }
.br-tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.br-tile { display: flex; flex-direction: column; gap: 4px; padding: 12px; border: 1px solid var(--ln); border-radius: 8px; background: var(--sf); }
.br-tile small { color: var(--sb); }
.br-h { margin: 2px 0 10px; font-size: 16px; }
.br-card { margin-bottom: 10px; padding: 10px; border: 1px solid var(--ln); border-radius: 8px; background: var(--sf); }
.br-dim { color: var(--sb); }
.br-row { display: flex; gap: 8px; margin-top: 8px; }
.br-btn { display: inline-block; margin-top: 8px; padding: 8px 14px; border: 1px solid var(--ln); border-radius: 6px; background: var(--bg); text-align: center; }
.br-row .br-btn { flex: 1; margin-top: 0; }
.br-btn.br-on { background: var(--ac); border-color: var(--ac); color: var(--oc); font-weight: 700; }
.br-loading { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 70px 20px; }
.br-ltitle { font-size: 20px; letter-spacing: 2px; color: var(--ac); }
.br-lmsg { color: var(--sb); }
.br-track { width: 80%; height: 8px; overflow: hidden; border: 1px solid var(--ln); border-radius: 4px; background: var(--sf); }
.br-fill { width: 0; height: 100%; background: var(--ac); }
.br-404 { margin-top: 10px; text-align: center; font-size: 48px; color: var(--dg); animation: br-glitch 1.2s steps(2) infinite; }
@keyframes br-glitch { 50% { transform: translateX(3px); opacity: .7; } }
.br .os-hover { background: rgba(57, 255, 20, .15); border-color: var(--ac); box-shadow: 0 0 0 2px var(--ac) inset; }`);

console.log(log.join('\n'));
if (failed) {
  console.error('\n' + failed + ' edit(s) failed. Nothing was written. Send me this output.');
  process.exit(1);
}
Object.keys(files).forEach((rel) => fs.writeFileSync(path.join(ROOT, rel), files[rel]));
console.log('\nDONE. Now clear the browser cache and test.');
