#!/usr/bin/env node
// Patch g3: THE-WORM redone (bigger, calmer speed, smarter, epic scene, 500 krept). Needs g1 and g2 installed.
// New file in the zip: src/worm.js. Edit here: src/main.js (slow push-in zoom during the scene).
// Run from the repo root:   node tools/patch-g3.js      (safe to run twice)
const fs = require('fs');
const path = require('path');
const ROOT = path.join(process.cwd(), 'Tutorial');
const F = path.join(ROOT, 'src/main.js');
if (!fs.existsSync(F) || !fs.readFileSync(F, 'utf8').includes('Worm.shake()')) {
  console.error('Run from the repo root, after tools/patch-g1.js and tools/patch-g2.js.');
  process.exit(1);
}
if (!fs.readFileSync(path.join(ROOT, 'src/worm.js'), 'utf8').includes('zoom()')) {
  console.error('Unzip the g3 zip in the repo root first (overwrite).');
  process.exit(1);
}
let s = fs.readFileSync(F, 'utf8');
if (s.includes('Worm.zoom()')) {
  console.log('skip  scene zoom (already applied)');
} else {
  const from = '    ctx.translate(Math.round(width / 2 - cam.x + (wsh ? wsh.x : 0)), Math.round(height / 2 - cam.y + (wsh ? wsh.y : 0)));';
  const to = '    const wz = typeof Worm !== "undefined" ? Worm.zoom() : 1;\n    ctx.translate(Math.round(width / 2), Math.round(height / 2));\n    if (wz !== 1) ctx.scale(wz, wz);\n    ctx.translate(Math.round(-cam.x + (wsh ? wsh.x : 0)), Math.round(-cam.y + (wsh ? wsh.y : 0)));';
  const i = s.indexOf(from);
  if (i === -1 || s.indexOf(from, i + 1) !== -1) {
    console.error('FAIL  scene zoom: text not found. NOTHING was written.');
    process.exit(1);
  }
  s = s.slice(0, i) + to + s.slice(i + from.length);
  fs.writeFileSync(F, s);
  console.log('ok    scene zoom');
}
console.log('\nDONE. Clear the browser cache.');
