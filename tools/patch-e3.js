#!/usr/bin/env node
// Patch e3: the Overclock ("speed breaker") aura + sounds (needs patches e1 and e2 installed first).
//   very strong explosion aura + burst sound at the moment OC turns ON, then it calms to a steady aura
//   with a hum; the flame turns orange/red as the heat climbs; OVERHEAT / switching off fades it out.
// New files (come in the zip): src/oc-fx.js, assets/fx/aura-blue.png, aura-red.png,
//   assets/sounds/oc-burst.mp3, oc-hum.mp3.
// Edits: game.html (loads oc-fx.js), src/main.js (one call per frame + the draw call before the ship).
// Run from the repo root:   node tools/patch-e3.js
// Safe to run twice. If any edit can not be matched, NOTHING is written and the problem is printed.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(process.cwd(), 'Tutorial');
if (!fs.existsSync(ROOT)) {
  console.error('Run this from the repo root (the folder that contains Tutorial/).');
  process.exit(1);
}
['src/oc-fx.js', 'assets/fx/aura-blue.png', 'assets/fx/aura-red.png', 'assets/sounds/oc-burst.mp3', 'assets/sounds/oc-hum.mp3'].forEach((f) => {
  if (!fs.existsSync(path.join(ROOT, f))) {
    console.error('Tutorial/' + f + ' is missing. Unzip the e3 zip in the repo root first.');
    process.exit(1);
  }
});
if (!fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8').includes('Music.update(')) {
  console.error('Patch e2 is not installed (no Music.update in main.js). Run e1 and e2 first.');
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

// ---------------- game.html ----------------
edit('game.html', 'load oc-fx.js', 'src/oc-fx.js',
  '  <script src="src/music.js?v=e2" defer></script>\n',
  '  <script src="src/music.js?v=e2" defer></script>\n  <script src="src/oc-fx.js?v=e2" defer></script>\n');
editAll('game.html', 'cache version e2 -> e3', '?v=e2', '?v=e3');

// ---------------- main.js ----------------
edit('src/main.js', 'OcFx update in the loop', 'OcFx.update(',
  '    Music.update({ mode: mode, paused: paused, phase: wavePhase, bugs: bugs.length, ram: ram });\n  }\n',
  '    Music.update({ mode: mode, paused: paused, phase: wavePhase, bugs: bugs.length, ram: ram });\n  }\n' +
  '  // overclock aura + sounds (src/oc-fx.js)\n' +
  '  if (typeof OcFx !== "undefined") OcFx.update({ mode: mode, paused: paused, oc: Hardware.oc }, dt);\n');

edit('src/main.js', 'OcFx draw behind the ship', 'OcFx.draw(',
  'function drawPlayer() {\n  ctx.save();\n  ctx.translate(player.x, player.y);',
  'function drawPlayer() {\n' +
  '  if (typeof OcFx !== "undefined" && mode === "game") OcFx.draw(ctx, player.x, player.y); // aura behind the ship\n' +
  '  ctx.save();\n  ctx.translate(player.x, player.y);');

console.log(log.join('\n'));
if (failed) {
  console.error('\n' + failed + ' edit(s) failed. Nothing was written. Send me this output.');
  process.exit(1);
}
Object.keys(files).forEach((rel) => fs.writeFileSync(path.join(ROOT, rel), files[rel]));
console.log('\nDONE. Clear the browser cache. Test: Sandbox (hot-banana), tap OVERCLOCK.');
