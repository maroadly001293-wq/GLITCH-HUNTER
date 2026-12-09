#!/usr/bin/env node
// Patch g1: wave 7 + the boss THE-WORM (needs patch f2/f3 installed).
//   * new file src/worm.js (comes in the zip), changed: src/raid.js (wave 7, boss flag, walls restored on every start)
//   * edits here: src/main.js (hooks), src/os/apps/browser.js (Raids page text), game.html (script tag + cache version)
// Run from the repo root:   node tools/patch-g1.js
// Safe to run twice. If any edit can not be matched, NOTHING is written and the problem is printed.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(process.cwd(), 'Tutorial');
if (!fs.existsSync(ROOT)) {
  console.error('Run this from the repo root (the folder that contains Tutorial/).');
  process.exit(1);
}
if (!fs.existsSync(path.join(ROOT, 'src/worm.js'))) {
  console.error('Tutorial/src/worm.js is missing. Unzip the g1 zip in the repo root first (overwrite).');
  process.exit(1);
}
if (!fs.readFileSync(path.join(ROOT, 'src/raid.js'), 'utf8').includes('hasBoss')) {
  console.error('Tutorial/src/raid.js is the old one. Unzip the g1 zip in the repo root first (overwrite).');
  process.exit(1);
}
if (!fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8').includes('Raid.stepSentry')) {
  console.error('Patch f2 is not installed (no Raid.stepSentry in main.js). Run f2 first.');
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
const W = 'typeof Worm !== "undefined"';
const R = 'typeof Raid !== "undefined" && Raid.active';

// ---- the run starts clean
edit(M, 'worm reset on every run', 'Worm.reset()',
  '  ending = null;\n  cam.x = player.x;',
  '  ending = null;\n  if (' + W + ') Worm.reset();\n  cam.x = player.x;');

// ---- HUD label
edit(M, 'worm label', 'BOSS: THE-WORM',
  'function waveLabel() {\n',
  'function waveLabel() {\n  if (' + W + ' && Worm.active()) return "BOSS: THE-WORM";\n');

// ---- wave 7 ends -> the worm scene (nobody is cleared); the tutorial boss never shows up inside a raid
edit(M, 'boss scene after the last wave', 'Worm.begin()',
  '      if (BossRegistry.isBossWave(wave) && bossDefeatedWave !== wave) {\n        // boss wave: no need to kill anyone, everything flees and the boss enters\n        startBossCinematic();',
  '      if (' + R + ' && Raid.hasBoss() && Raid.lastWave(wave)) {\n        // the raid boss: nobody is cleared, the scene starts at once (src/worm.js)\n        Worm.begin();\n      } else if (!(' + R + ') && BossRegistry.isBossWave(wave) && bossDefeatedWave !== wave) {\n        // boss wave: no need to kill anyone, everything flees and the boss enters\n        startBossCinematic();');
edit(M, 'no tutorial boss in a raid (break)', '!(' + R + ') && BossRegistry.isBossWave(wave) && bossDefeatedWave !== wave) {\n        startBossCinematic();',
  '      if (BossRegistry.isBossWave(wave) && bossDefeatedWave !== wave) {\n        startBossCinematic();',
  '      if (!(' + R + ') && BossRegistry.isBossWave(wave) && bossDefeatedWave !== wave) {\n        startBossCinematic();');

// ---- freeze
edit(M, 'freeze shots', 'Worm.frozen() ? 0 : dt',
  '  if (mode === "game" && ' + R + ') Raid.tick(dt);',
  '  if (mode === "game" && ' + R + ') Raid.tick(' + W + ' && Worm.frozen() ? 0 : dt);');
edit(M, 'freeze ship', 'freezeTime > 0 || (' + W + ' && Worm.frozen())',
  '    const shipSpeed = freezeTime > 0 ? 0 :',
  '    const shipSpeed = freezeTime > 0 || (' + W + ' && Worm.frozen()) ? 0 :');

// ---- camera
edit(M, 'scene camera', 'Worm.cameraOwned()',
  '      Raid.collide(player, 12);\n      Raid.updateCamera(dt, player, cam, width, height);',
  '      Raid.collide(player, 12);\n      if (' + W + ' && Worm.cameraOwned()) Worm.updateCamera(dt, cam);\n      else Raid.updateCamera(dt, player, cam, width, height);');

// ---- enemies / weapons freeze and the worm update
edit(M, 'worm update + freeze world', 'Worm.update(dt)',
  '    updateWaves(dt);\n    if (isBossPhase()) {\n      updateBoss(dt);\n    } else {\n      updateSpecials(dt);\n      updateBugs(dt);\n    }\n    updateWeapons(dt);\n',
  '    updateWaves(dt);\n    const wormFrozen = ' + W + ' && Worm.frozen();\n    if (isBossPhase()) {\n      updateBoss(dt);\n    } else if (!wormFrozen) {\n      updateSpecials(dt);\n      updateBugs(dt);\n    }\n    if (!wormFrozen) updateWeapons(dt);\n    if (' + W + ' && Worm.active()) Worm.update(dt);\n');

// ---- guns: bullets pass through the worm unless it is stunned; the ship aims at it only then
edit(M, 'bullets vs worm', 'Worm.bulletHit(bl)',
  '    if (wavePhase === "boss_fight" && boss) {\n      if (distToSegment(',
  '    if (' + W + ' && Worm.bulletHit(bl)) {\n      impact(bl.x, bl.y, bl.c, 6);\n      bl.life = 0;\n      continue;\n    }\n\n    if (wavePhase === "boss_fight" && boss) {\n      if (distToSegment(');
edit(M, 'aim at the stunned worm', 'Worm.target()',
  '  if (boss && wavePhase === "boss_fight") {\n    const d = Math.hypot(boss.x - player.x, boss.y - player.y);',
  '  const wt = ' + W + ' ? Worm.target() : null;\n  if (wt && Math.abs(wt.x - cam.x) < width / 2 && Math.abs(wt.y - cam.y) < height / 2) {\n    const wd = Math.hypot(wt.x - player.x, wt.y - player.y);\n    if (!(range > 0) || wd < range) best = wt;\n  }\n  if (boss && wavePhase === "boss_fight") {\n    const d = Math.hypot(boss.x - player.x, boss.y - player.y);');

// ---- drawing
edit(M, 'screen shake', 'Worm.shake()',
  '  if (mode === "game" || mode === "gameover") {\n    ctx.save();\n    ctx.translate(Math.round(width / 2 - cam.x), Math.round(height / 2 - cam.y));',
  '  if (mode === "game" || mode === "gameover") {\n    ctx.save();\n    const wsh = ' + W + ' ? Worm.shake() : null;\n    ctx.translate(Math.round(width / 2 - cam.x + (wsh ? wsh.x : 0)), Math.round(height / 2 - cam.y + (wsh ? wsh.y : 0)));');
edit(M, 'draw worm', 'Worm.drawWorld(',
  '    drawBossWorld();\n    drawWeapons();\n    drawPlayer();',
  '    drawBossWorld();\n    if (' + W + ') Worm.drawWorld(ctx, cam, width, height, elapsed);\n    drawWeapons();\n    drawPlayer();');
edit(M, 'draw worm screen effects', 'Worm.drawScreen(',
  '    if (' + R + ') Raid.drawScreen(ctx, width, height);\n  }\n\n  if (mode === "gameover") {',
  '    if (' + R + ') Raid.drawScreen(ctx, width, height);\n    if (' + W + ') Worm.drawScreen(ctx, width, height);\n  }\n\n  if (mode === "gameover") {');

// ---- music: boss track from the roar on
edit(M, 'boss music', 'Worm.bossMusic()',
  'phase: wavePhase,',
  'phase: ' + W + ' && Worm.bossMusic() ? "boss_worm" : wavePhase,');

// ---- raid end after the boss
edit(M, 'finishRaid options', 'function finishRaid(opts)',
  'function finishRaid() {\n  const earned = runKrept;',
  'function finishRaid(opts) {\n  opts = opts || {};\n  const earned = runKrept;');
edit(M, 'finishRaid text', '(opts.boss ?',
  '" (wave " + def.lastWave + "). +"',
  '" (" + (opts.boss ? "boss " + opts.boss : "wave " + def.lastWave) + "). +"');
edit(M, 'finishRaid white', 'fromWhite: !!opts.fromWhite',
  ' krept");\n  }\n  OS.showDesktop({ openApp: "browser", result: { page: "raids" } });',
  ' krept");\n  }\n  OS.showDesktop({ openApp: "browser", result: { page: "raids" }, fromWhite: !!opts.fromWhite });');

// ---- browser Raids page
edit('src/os/apps/browser.js', 'raids page text', 'r.bossName',
  '"Waves 1-" + r.lastWave + " are open. The boss is coming soon."',
  '(r.boss ? "Waves 1-" + r.lastWave + " + boss: " + (r.bossName || r.boss) + "." : "Waves 1-" + r.lastWave + " are open. The boss is coming soon.")');

// ---- game.html: load worm.js after raid.js, bump the cache version
{
  const rel = 'game.html';
  let s = load(rel);
  if (s.includes('src/worm.js')) {
    log.push('skip  worm.js script tag (already applied)');
  } else {
    const m = s.match(/(\s*)<script src="src\/raid\.js\?v=[^"]*" defer><\/script>/);
    if (!m) { failed++; log.push('FAIL  worm.js script tag: raid.js line not found in game.html'); }
    else {
      s = s.replace(m[0], m[0] + m[1] + '<script src="src/worm.js?v=g1" defer></script>');
      log.push('ok    worm.js script tag');
    }
  }
  const before = s;
  s = s.replace(/\?v=f[0-9]/g, '?v=g1');
  log.push(before === s ? 'skip  cache version (already g1)' : 'ok    cache version -> g1');
  files[rel] = s;
}

log.forEach((l) => console.log(l));
if (failed) {
  console.error('\n' + failed + ' edit(s) failed. NOTHING was written. Tell Claude the FAIL lines above.');
  process.exit(1);
}
for (const rel of Object.keys(files)) fs.writeFileSync(path.join(ROOT, rel), files[rel]);
console.log('\nDONE. Clear the browser cache. Run: npx http-server -p 8080 -c-1');
