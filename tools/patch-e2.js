#!/usr/bin/env node
// Patch e2: background music (needs patch e1 installed first).
//   calm loop for normal play, action loop when the action rises (crossfade on the beat),
//   boss loop from the BOSS IS COMING warning through the boss fight. Not on the desktop / DOOM.EXE.
// New / replaced files (come in the zip): src/music.js, src/audio.js (adds context()),
//   assets/music/calm.mp3, action.mp3, boss.mp3.
// Edits: game.html (loads music.js), src/main.js (one call per frame), src/os/apps/browser.js
//   (Settings > "Music" On/Off, saved).
// Run from the repo root:   node tools/patch-e2.js
// Safe to run twice. If any edit can not be matched, NOTHING is written and the problem is printed.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(process.cwd(), 'Tutorial');
if (!fs.existsSync(ROOT)) {
  console.error('Run this from the repo root (the folder that contains Tutorial/).');
  process.exit(1);
}
['src/music.js', 'src/audio.js', 'assets/music/calm.mp3', 'assets/music/action.mp3', 'assets/music/boss.mp3'].forEach((f) => {
  if (!fs.existsSync(path.join(ROOT, f))) {
    console.error('Tutorial/' + f + ' is missing. Unzip the e2 zip in the repo root first (overwrite).');
    process.exit(1);
  }
});
if (!fs.readFileSync(path.join(ROOT, 'src/audio.js'), 'utf8').includes('context()')) {
  console.error('Tutorial/src/audio.js is the old version. Unzip the e2 zip in the repo root first (overwrite).');
  process.exit(1);
}
if (!fs.readFileSync(path.join(ROOT, 'src/os/apps/browser.js'), 'utf8').includes('Sound effects')) {
  console.error('Patch e1 is not installed (no "Sound effects" in browser.js). Run tools/patch-e1.js first.');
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
edit('game.html', 'load music.js', 'src/music.js',
  '  <script src="src/audio.js?v=e1" defer></script>\n',
  '  <script src="src/audio.js?v=e1" defer></script>\n  <script src="src/music.js?v=e1" defer></script>\n');
editAll('game.html', 'cache version e1 -> e2', '?v=e1', '?v=e2');

// ---------------- main.js: tell the music what is happening, every frame ----------------
edit('src/main.js', 'music hook in the loop', 'Music.update(',
  '    render();\n  }\n\n  requestAnimationFrame(loop);\n}',
  '    render();\n  }\n\n' +
  '  // background music (src/music.js) decides by itself what to play\n' +
  '  if (typeof Music !== "undefined") {\n' +
  '    Music.update({ mode: mode, paused: paused, phase: wavePhase, bugs: bugs.length, ram: ram });\n' +
  '  }\n\n' +
  '  requestAnimationFrame(loop);\n}');

// ---------------- browser.js: Settings > Music ----------------
edit('src/os/apps/browser.js', 'settings search word music', '"music"',
  '"sound", "sfx", "mute", "volume"],',
  '"sound", "sfx", "mute", "volume", "music"],');
edit('src/os/apps/browser.js', 'Music switch', 'Music.isOn()',
  '        sd.appendChild(sb);\n        page.appendChild(sd);\n      }\n',
  '        sd.appendChild(sb);\n        page.appendChild(sd);\n      }\n\n' +
  '      if (typeof Music !== "undefined") {\n' +
  '        const md = b.el("div", "br-card");\n' +
  '        md.appendChild(b.el("div", "", "Music"));\n' +
  '        const mb = b.el("div", "br-btn" + (Music.isOn() ? " br-on" : ""), Music.isOn() ? "On" : "Off");\n' +
  '        b.hot(mb, () => {\n' +
  '          Music.setOn(!Music.isOn());\n' +
  '          b.reload(true);\n' +
  '        });\n' +
  '        md.appendChild(mb);\n' +
  '        page.appendChild(md);\n' +
  '      }\n');

console.log(log.join('\n'));
if (failed) {
  console.error('\n' + failed + ' edit(s) failed. Nothing was written. Send me this output.');
  process.exit(1);
}
Object.keys(files).forEach((rel) => fs.writeFileSync(path.join(ROOT, rel), files[rel]));
console.log('\nDONE. Clear the browser cache. Start a run: calm music; many enemies: action music; boss: boss music.');
console.log('Turn it off: Browser > Settings > Music.');
