#!/usr/bin/env node
// Patch d3: the DOOM Easter egg (type "doom" in the Browser address bar).
// New / replaced files (come in the zip): Tutorial/src/os/apps/doom.js, Tutorial/src/os/apps/browser.js
// (new version with a "page left" hook), Tutorial/assets/doom/doom.wasm and README.txt.
// Run from the repo root:   node tools/patch-d3.js
// Safe to run twice. If any edit can not be matched, NOTHING is written and the problem is printed.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(process.cwd(), 'Tutorial');
if (!fs.existsSync(ROOT)) {
  console.error('Run this from the repo root (the folder that contains Tutorial/).');
  process.exit(1);
}
['src/os/apps/doom.js', 'assets/doom/doom.wasm', 'assets/doom/README.txt'].forEach((f) => {
  if (!fs.existsSync(path.join(ROOT, f))) {
    console.error('Tutorial/' + f + ' is missing. Unzip the d3 zip in the repo root first.');
    process.exit(1);
  }
});
if (!fs.readFileSync(path.join(ROOT, 'src/os/apps/browser.js'), 'utf8').includes('onLeave')) {
  console.error('Tutorial/src/os/apps/browser.js is the old version. Unzip the d3 zip in the repo root first (answer A / overwrite).');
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

const CSS = "/* d3: DOOM Easter egg inside the Browser */\n.dm { max-width: 640px; margin: 0 auto; }\n.dm-title { margin: 2px 0; text-align: center; font-size: 26px; letter-spacing: 6px; color: var(--dg); }\n.dm-screen { position: relative; width: 100%; aspect-ratio: 8 / 5; background: #000; border: 1px solid var(--ln); }\n.dm-canvas { display: block; width: 100%; height: 100%; image-rendering: pixelated; }\n.dm-splash { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 10px; text-align: center; background: rgba(0, 0, 0, .86); color: #d8f5d8; }\n.dm-status { font-size: 13px; }\n.dm-controls { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; }\n.dm-row { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; }\n.dm-btn { display: flex; align-items: center; justify-content: center; min-width: 40px; height: 40px; padding: 0 10px; border: 1px solid var(--ln); border-radius: 8px; background: var(--sf); color: var(--tx); font-weight: bold; touch-action: none; user-select: none; -webkit-user-select: none; }\n.dm-btn.dm-down, .dm-btn.dm-on { background: var(--ac); border-color: var(--ac); color: var(--oc); }\n.dm-small { font-size: 12px; }\n.dm-pad { display: flex; align-items: center; justify-content: space-between; padding: 4px 6px; }\n.dm-joy { position: relative; flex: none; width: 128px; height: 128px; border: 2px solid var(--ln); border-radius: 50%; background: var(--sf); touch-action: none; user-select: none; }\n.dm-knob { position: absolute; left: 50%; top: 50%; width: 48px; height: 48px; margin: -24px 0 0 -24px; border-radius: 50%; background: var(--ac); opacity: .85; pointer-events: none; }\n.dm-acts { display: flex; align-items: flex-end; gap: 12px; }\n.dm-use { width: 64px; height: 64px; border-radius: 50%; }\n.dm-fire { width: 88px; height: 88px; border-radius: 50%; border-color: var(--dg); color: var(--dg); font-size: 16px; }\n.dm-fire.dm-down { background: var(--dg); color: #fff; }\n.dm-quit { display: block; margin: 12px auto 0; }\n.dm-credit { display: block; margin-top: 12px; text-align: center; }";

edit('game.html', 'load doom.js (after browser.js)', 'apps/doom.js',
  '  <script src="src/os/apps/browser.js?v=d2" defer></script>\n',
  '  <script src="src/os/apps/browser.js?v=d2" defer></script>\n  <script src="src/os/apps/doom.js?v=d2" defer></script>\n');
editAll('game.html', 'cache version d2 -> d3', '?v=d2', '?v=d3');
append('styles/os.css', 'd3 styles', '/* d3: DOOM Easter egg', CSS);

console.log(log.join('\n'));
if (failed) {
  console.error('\n' + failed + ' edit(s) failed. Nothing was written. Send me this output.');
  process.exit(1);
}
Object.keys(files).forEach((rel) => fs.writeFileSync(path.join(ROOT, rel), files[rel]));
console.log('\nDONE. Now clear the browser cache, open the Browser app and type: doom');
