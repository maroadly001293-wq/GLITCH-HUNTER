#!/usr/bin/env node
// Patch g2: the sandbox gets MISLEADING LINK, SENTRY and the boss THE-WORM (the sandbox arena is the map Sloume-A).
// Needs g1 installed (run tools/patch-g1.js first). New/changed files come in the zip: src/sandbox.js, src/raid.js (6 waves), src/worm.js.
// Run from the repo root:   node tools/patch-g2.js
// Safe to run twice. If any edit can not be matched, NOTHING is written.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(process.cwd(), 'Tutorial');
const read = (r) => fs.readFileSync(path.join(ROOT, r), 'utf8');
if (!fs.existsSync(ROOT) || !read('src/main.js').includes('Worm.begin()')) {
  console.error('Run from the repo root and run tools/patch-g1.js first.');
  process.exit(1);
}
if (!read('src/sandbox.js').includes('sandboxWorm') || !read('src/worm.js').includes('sandboxWormDown')) {
  console.error('Unzip the g2 zip in the repo root first (overwrite).');
  process.exit(1);
}
let s = read('src/main.js');
const log = [];
let failed = 0;
function edit(label, skipIf, from, to) {
  if (s.includes(skipIf)) { log.push('skip  ' + label + ' (already applied)'); return; }
  const i = s.indexOf(from);
  if (i === -1) { failed++; log.push('FAIL  ' + label + ': text not found'); return; }
  if (s.indexOf(from, i + 1) !== -1) { failed++; log.push('FAIL  ' + label + ': text found twice'); return; }
  s = s.slice(0, i) + to + s.slice(i + from.length);
  log.push('ok    ' + label);
}
edit('sandbox arena = Sloume-A', 'Raid.begin("ch1-s1", { skipIntro: true })',
  '  resetRun();\n  refreshHardwareHud();\n  wavePhase = "sandbox";',
  '  resetRun();\n  Raid.begin("ch1-s1", { skipIntro: true }); // the arena is the raid map, but no waves\n  Raid.placePlayer(player, cam, width, height);\n  refreshHardwareHud();\n  wavePhase = "sandbox";');
edit('leave sandbox ends the map', 'if (Raid.active) Raid.end();',
  '  Sandbox.end();\n  paused = false;',
  '  Sandbox.end();\n  if (Raid.active) Raid.end();\n  paused = false;');
edit('menu return inside the sandbox', '&& !Sandbox.active) {\n    leaveRaid();',
  'function returnToMenu() {\n  if (typeof Raid !== "undefined" && Raid.active) {',
  'function returnToMenu() {\n  if (typeof Raid !== "undefined" && Raid.active && !Sandbox.active) {');
edit('sandbox clear stops the worm', 'sandboxWormStop();\n  bugs = [];',
  'function sandboxClear() {\n  bugs = [];',
  'function sandboxClear() {\n  sandboxWormStop();\n  bugs = [];');
edit('sandbox worm functions', 'function sandboxWorm()',
  '// remove every creature and the boss\n',
  `// THE-WORM in the sandbox (same scene and fight as the raid, nothing is saved)
function sandboxWorm() {
  if (boss || isBossPhase() || Worm.active() || !Raid.hasBoss()) return false;
  bugs.forEach((b) => (b.wormFlee = Math.random() < Worm.CFG.fleeShare));
  Worm.begin();
  return true;
}

// back to the empty arena: the broken box and the walls come back
function sandboxWormStop() {
  if (typeof Worm === "undefined" || !Worm.active()) return;
  Worm.reset();
  const m = Raid.map;
  if (m && m.allWalls) {
    m.walls = m.allWalls.slice();
    m.walls.forEach((w) => (w.hidden = false));
  }
  enemyBullets = [];
  wavePhase = "sandbox";
  waveSpawning = false;
  hud.classList.remove("hidden");
  statusText.textContent = "SANDBOX ZONE";
  lastSec = -1;
}

function sandboxWormDown() {
  sandboxWormStop();
  showBanner("THE-WORM DEFEATED", 3, "#39ff14");
}

// remove every creature and the boss
`);
log.forEach((l) => console.log(l));
if (failed) { console.error('\n' + failed + ' edit(s) failed. NOTHING was written.'); process.exit(1); }
fs.writeFileSync(path.join(ROOT, 'src/main.js'), s);
console.log('\nDONE. Clear the browser cache.');
