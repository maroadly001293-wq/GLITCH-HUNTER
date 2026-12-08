#!/usr/bin/env node
// Patch f2: Raid 1 grows to SIX waves on the map "Sloume-A" + the new enemy SENTRY (needs patch f1 installed).
//   * map renamed to Sloume-A (src/maps.js), waves 1-6 each harder than the last (rules in src/raid.js)
//   * waves 3-4: SENTRY joins, fewer small bugs / pop-ups.  waves 5-6: CROSSFIRE, pop-ups gone
//   * wave banners come from the raid ("WAVE 3 - NEW: SENTRY"), bug speed per wave comes from the raid
// New/changed files (come in the zip): src/maps.js, src/raid.js.
// Edits here: src/main.js (5 small hooks), src/os/apps/browser.js (Raids page text).
// Run from the repo root:   node tools/patch-f2.js
// Safe to run twice. If any edit can not be matched, NOTHING is written and the problem is printed.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(process.cwd(), 'Tutorial');
if (!fs.existsSync(ROOT)) {
  console.error('Run this from the repo root (the folder that contains Tutorial/).');
  process.exit(1);
}
if (!fs.readFileSync(path.join(ROOT, 'src/raid.js'), 'utf8').includes('stepSentry')) {
  console.error('Tutorial/src/raid.js is the old one. Unzip the f2 zip in the repo root first (overwrite).');
  process.exit(1);
}
if (!fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8').includes('Raid.stepLink')) {
  console.error('Patch f1 is not installed (no Raid.stepLink in main.js). Run f1 first.');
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
  const s = load(rel);
  if (s.includes(skipIf)) { log.push('skip  ' + label + ' (already applied)'); return; }
  const i = s.indexOf(from);
  if (i === -1) { failed++; log.push('FAIL  ' + label + '  [' + rel + ']: text not found'); return; }
  if (s.indexOf(from, i + 1) !== -1) { failed++; log.push('FAIL  ' + label + ': text found twice'); return; }
  files[rel] = s.slice(0, i) + to + s.slice(i + from.length);
  log.push('ok    ' + label);
}

const M = 'src/main.js';
const R = 'typeof Raid !== "undefined" && Raid.active';

edit(M, 'raid bug speed per wave', 'Raid.speedMul(wave',
  'function waveSpeedMul() {\n',
  'function waveSpeedMul() {\n  if (' + R + ') return Raid.speedMul(wave);\n');
edit(M, 'raid wave banners', 'Raid.bannerText(n',
  'function waveBannerText(n) {\n',
  'function waveBannerText(n) {\n  if (' + R + ') return Raid.bannerText(n);\n');
edit(M, 'sentry krept drops', 'Raid.SENTRY_DROPS',
  '  if (b.kind === "link") return Raid.LINK_DROPS;\n',
  '  if (b.kind === "link") return Raid.LINK_DROPS;\n  if (b.kind === "sentry") return Raid.SENTRY_DROPS;\n');
edit(M, 'sentry movement', 'Raid.stepSentry(b',
  '    Raid.stepLink(b, dt, dx, dy, dist);\n    return;\n  }\n',
  '    Raid.stepLink(b, dt, dx, dy, dist);\n    return;\n  }\n  if (b.kind === "sentry") {\n    Raid.stepSentry(b, dt, dx, dy, dist);\n    return;\n  }\n');
edit(M, 'sentry drawing', 'Raid.drawSentry(ctx',
  '    Raid.drawLink(ctx, b);\n    return;\n  }\n',
  '    Raid.drawLink(ctx, b);\n    return;\n  }\n  if (b.kind === "sentry") {\n    Raid.drawSentry(ctx, b);\n    return;\n  }\n');

const B = 'src/os/apps/browser.js';
edit(B, 'Raids page: map name', 'r.mapName',
  '"Stage " + r.stage + " - " + r.stageName)',
  '"Stage " + r.stage + " - " + r.stageName + "  |  Map: " + r.mapName)');
edit(B, 'Raids page: waves text', 'are open. The boss',
  '"Wave 1 is open. The rest of the raid is coming."',
  '"Waves 1-" + r.lastWave + " are open. The boss is coming soon."');

console.log(log.join('\n'));
if (failed) {
  console.error('\n' + failed + ' edit(s) failed. NOTHING was written.');
  process.exit(1);
}
const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
Object.keys(files).forEach((rel) => {
  const full = path.join(ROOT, rel);
  const old = fs.readFileSync(full, 'utf8');
  if (old === files[rel]) return;
  const bak = full.replace(/(\.[a-z]+)$/, '.before-f2-' + stamp + '$1');
  fs.writeFileSync(bak, old);
  fs.writeFileSync(full, files[rel]);
});
console.log('\nDONE. Clear the browser cache and run: npx http-server -p 8080 -c-1');
