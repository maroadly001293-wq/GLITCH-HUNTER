#!/usr/bin/env node
// Patch f1: the first REAL raid - Chapter 1 "Regular Internet", stage 1 "The First Raid", wave 1 only.
//   * new map file src/maps.js (all game maps live there) + src/raid.js (raid logic)
//   * Browser > Raids page now lists the raid with an ENTER button
//   * cinematic entry: the ship pierces the neon wall (water-drop ripple), the chapter title types in
//   * big map (1500 x 1800) with hollow neon walls: they block the ship, the enemies and the bullets
//   * new enemy MISLEADING LINK (fast, dodges bullets aimed at it, weak, hurts 5-12% RAM and slows the ship;
//     it can not touch the ship while the overclock is ON)
//   * wave 1 clear = the raid ends, back to the Browser with a notification and the krept banked
// Needs e3 installed. Run from the repo root:   node tools/patch-f1.js
// Safe to run twice. If any edit can not be matched, NOTHING is written and the problem is printed.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(process.cwd(), 'Tutorial');
if (!fs.existsSync(ROOT)) {
  console.error('Run this from the repo root (the folder that contains Tutorial/).');
  process.exit(1);
}
['src/maps.js', 'src/raid.js'].forEach((f) => {
  if (!fs.existsSync(path.join(ROOT, f))) {
    console.error('Tutorial/' + f + ' is missing. Unzip the f1 zip in the repo root first.');
    process.exit(1);
  }
});
if (!fs.readFileSync(path.join(ROOT, 'src/main.js'), 'utf8').includes('OcFx.update(')) {
  console.error('Patch e3 is not installed (no OcFx.update in main.js). Run e1, e2, e3 first.');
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
function editAll(rel, label, from, to) {
  const s = load(rel);
  if (!s.includes(from)) { log.push('skip  ' + label + ' (already applied)'); return; }
  files[rel] = s.split(from).join(to);
  log.push('ok    ' + label);
}

// ---------------- game.html ----------------
edit('game.html', 'load maps.js + raid.js', 'src/raid.js',
  '  <script src="src/sandbox.js?v=e3" defer></script>\n',
  '  <script src="src/maps.js?v=e3" defer></script>\n  <script src="src/raid.js?v=e3" defer></script>\n  <script src="src/sandbox.js?v=e3" defer></script>\n');
editAll('game.html', 'cache version e3 -> f1', '?v=e3', '?v=f1');

// ---------------- main.js ----------------
const M = 'src/main.js';
const R = 'typeof Raid !== "undefined" && Raid.active';

edit(M, 'slowTime variable', 'let slowTime = 0;',
  'let freezeTime = 0;\n',
  'let freezeTime = 0;\nlet slowTime = 0; // misleading link: the ship moves slower while this is above 0\n');
edit(M, 'slowTime reset', 'slowTime = 0;\n  floats = [];',
  '  freezeTime = 0;\n  floats = [];',
  '  freezeTime = 0;\n  slowTime = 0;\n  floats = [];');

// spawn positions
edit(M, 'bug spawn at map spawns', 'const rp = ' + R,
  '  const x = player.x + Math.cos(spawnAngle) * spawnDist;\n  const y = player.y + Math.sin(spawnAngle) * spawnDist;\n',
  '  const rp = ' + R + ' ? Raid.spawnPos(player, cam, width, height) : null;\n  const x = rp ? rp.x : player.x + Math.cos(spawnAngle) * spawnDist;\n  const y = rp ? rp.y : player.y + Math.sin(spawnAngle) * spawnDist;\n');
edit(M, 'special spawn at map spawns', 'const rps = ' + R,
  '  const d = Math.hypot(width, height) / 2 + 40;\n\n  const b = {\n    kind: kind,\n    x: player.x + Math.cos(a) * d,\n    y: player.y + Math.sin(a) * d,\n',
  '  const d = Math.hypot(width, height) / 2 + 40;\n  const rps = ' + R + ' ? Raid.spawnPos(player, cam, width, height) : null;\n\n  const b = {\n    kind: kind,\n    x: rps ? rps.x : player.x + Math.cos(a) * d,\n    y: rps ? rps.y : player.y + Math.sin(a) * d,\n');

// bugs: no re-teleport in raids, steer around walls, collide
edit(M, 'bugs stay on the map', '!(' + R + ') && dist >',
  '    if (dist > (Math.hypot(width, height) / 2 + 40) * 1.25) {',
  '    if (!(' + R + ') && dist > (Math.hypot(width, height) / 2 + 40) * 1.25) {');
edit(M, 'bugs slide around walls', 'Raid.steerDir(b, ux, uy',
  '    const ux = dx / dist;\n    const uy = dy / dist;\n\n    const weave',
  '    let ux = dx / dist;\n    let uy = dy / dist;\n    if (' + R + ') {\n      const st = Raid.steerDir(b, ux, uy, player.x, player.y);\n      ux = st.x;\n      uy = st.y;\n    }\n\n    const weave');
edit(M, 'bugs stopped by walls', 'Raid.collide(b, b.r);\n    b.anim',
  '    b.x += vx * dt;\n    b.y += vy * dt;\n',
  '    b.x += vx * dt;\n    b.y += vy * dt;\n    if (' + R + ') Raid.collide(b, b.r);\n');

// raid wave rules
edit(M, 'raid max bugs', 'Raid.maxBugs(wave',
  'function waveMaxBugs() {\n',
  'function waveMaxBugs() {\n  if (' + R + ') return Raid.maxBugs(wave, waveTime);\n');
edit(M, 'raid spawn gap', 'Raid.spawnGap(wave',
  'function waveSpawnGap() {\n',
  'function waveSpawnGap() {\n  if (' + R + ') return Raid.spawnGap(wave, waveTime);\n');
edit(M, 'raid tier pick', 'Raid.pickTier(wave',
  'function pickTier() {\n',
  'function pickTier() {\n  if (' + R + ') return Raid.pickTier(wave);\n');
edit(M, 'raid specials', 'Raid.specialTick(dt',
  '  if (freezeTime > 0) freezeTime = Math.max(0, freezeTime - dt);\n  if (!waveSpawning) return;\n',
  '  if (freezeTime > 0) freezeTime = Math.max(0, freezeTime - dt);\n  if (' + R + ') {\n    Raid.specialTick(dt);\n    return;\n  }\n  if (!waveSpawning) return;\n');

// link enemy hooks
edit(M, 'link krept drops', 'Raid.LINK_DROPS',
  '  if (b.kind === "popup") return POPUP_DROPS;\n',
  '  if (b.kind === "popup") return POPUP_DROPS;\n  if (b.kind === "link") return Raid.LINK_DROPS;\n');
edit(M, 'link movement + walls for specials', 'Raid.stepLink(b, dt',
  'function stepSpecial(b, dt, dx, dy, dist) {\n  b.x += (dx / dist) * b.speed * dt;\n  b.y += (dy / dist) * b.speed * dt;\n',
  'function stepSpecial(b, dt, dx, dy, dist) {\n  if (b.kind === "link") {\n    Raid.stepLink(b, dt, dx, dy, dist);\n    return;\n  }\n  let sdx = dx / dist;\n  let sdy = dy / dist;\n  if (' + R + ') {\n    const st = Raid.steerDir(b, sdx, sdy, player.x, player.y);\n    sdx = st.x;\n    sdy = st.y;\n  }\n  b.x += sdx * b.speed * dt;\n  b.y += sdy * b.speed * dt;\n  if (' + R + ') Raid.collide(b, b.r);\n');
edit(M, 'link drawing', 'Raid.drawLink(ctx, b)',
  'function drawSpecial(b) {\n',
  'function drawSpecial(b) {\n  if (b.kind === "link") {\n    Raid.drawLink(ctx, b);\n    return;\n  }\n');
edit(M, 'glitch teleport stays on the map', 'Raid.collide(b, b.r);\n  impact(nx',
  '  b.x = nx;\n  b.y = ny;\n  impact(nx, ny, "#00f0ff", 6);\n',
  '  b.x = nx;\n  b.y = ny;\n  if (' + R + ') Raid.collide(b, b.r);\n  impact(nx, ny, "#00f0ff", 6);\n');

// shooting: no target behind a wall, bullets die on walls
edit(M, 'no target behind walls', 'Raid.blocked(player.x',
  '    const d = Math.hypot(b.x - player.x, b.y - player.y);\n    if (d < bestD) {\n      bestD = d;\n      best = b;\n    }\n  }\n  if (boss && wavePhase === "boss_fight") {',
  '    if (' + R + ' && Raid.blocked(player.x, player.y, b.x, b.y)) continue;\n    const d = Math.hypot(b.x - player.x, b.y - player.y);\n    if (d < bestD) {\n      bestD = d;\n      best = b;\n    }\n  }\n  if (boss && wavePhase === "boss_fight") {');
edit(M, 'bullets die on walls', 'Raid.hitsWall(bl.px',
  '      bl.life = 0;\n      continue;\n    }\n\n    if (wavePhase === "boss_fight" && boss) {',
  '      bl.life = 0;\n      continue;\n    }\n\n    if (' + R + ' && Raid.hitsWall(bl.px, bl.py, bl.x, bl.y)) {\n      impact(bl.x, bl.y, bl.c, 5);\n      bl.life = 0;\n      continue;\n    }\n\n    if (wavePhase === "boss_fight" && boss) {');

// the raid ends after its last wave
edit(M, 'raid ends after the last wave', 'Raid.lastWave(wave)',
  '    if (breakTime >= WAVE_BREAK) {\n',
  '    if (breakTime >= WAVE_BREAK) {\n      if (' + R + ' && Raid.lastWave(wave)) {\n        finishRaid();\n        return;\n      }\n');

// quit + retry
edit(M, 'quit leaves the raid', 'leaveRaid();\n    OS.showDesktop({ openApp: "browser"',
  'function returnToMenu() {\n',
  'function returnToMenu() {\n  if (' + R + ') {\n    leaveRaid();\n    OS.showDesktop({ openApp: "browser", result: { page: "raids" } });\n    return;\n  }\n');
edit(M, 'tap to retry in a raid', 'startRaid(Raid.id, true)',
  '  else if (fight) startGalleryFight(fight.bossId);\n  else startRun();',
  '  else if (fight) startGalleryFight(fight.bossId);\n  else if (' + R + ') startRaid(Raid.id, true);\n  else startRun();');

// start / leave / finish functions
edit(M, 'startRaid / leaveRaid / finishRaid', 'function startRaid(',
  '// ===== SANDBOX ZONE (src/sandbox.js) =====\n',
  `// ===== RAIDS (src/raid.js, src/maps.js) =====
// Browser > Raids > ENTER. retry = true (tap to retry after game over) skips the opening cinematic.
function startRaid(raidId, retry) {
  document.getElementById("game").classList.remove("os-active");
  fight = null;
  paused = false;
  pauseScreen.classList.add("hidden");
  quitButton.textContent = "QUIT TO DESKTOP";
  quitButton.classList.remove("hidden");
  menu.classList.add("hidden");
  cinematic.classList.add("hidden");
  hitFlash = 0;
  shockwave = 0;
  resetRun();
  if (
    !Raid.begin(raidId, {
      skipIntro: !!retry,
      onIntroDone: () => {
        hud.classList.remove("hidden");
        refreshHardwareHud();
      }
    })
  ) {
    return;
  }
  player.visible = true;
  Raid.placePlayer(player, cam, width, height);
  if (retry) hud.classList.remove("hidden");
  else hud.classList.add("hidden");
  refreshHardwareHud();
  statusText.textContent = "RAID ACTIVE";
  mode = "game";
}

function leaveRaid() {
  Raid.end();
  paused = false;
  pauseScreen.classList.add("hidden");
  quitButton.textContent = QUIT_LABEL_MENU;
  resetJoystick();
  bankRun();
  resetRun();
  shockwave = 0;
  hitFlash = 0;
  player.visible = false;
  hud.classList.add("hidden");
  refreshHardwareHud();
  statusText.textContent = "SYSTEM ONLINE";
}

function finishRaid() {
  const earned = runKrept;
  const def = Raid.def;
  leaveRaid();
  if (typeof BrowserNotify !== "undefined" && def) {
    BrowserNotify.push("Raid cleared: Chapter " + def.chapter + " - " + def.stageName + " (wave " + def.lastWave + "). +" + earned + " krept");
  }
  OS.showDesktop({ openApp: "browser", result: { page: "raids" } });
}

// ===== SANDBOX ZONE (src/sandbox.js) =====
`);

// the main update loop
edit(M, 'update: slow, raid intro, walls, camera', 'Raid.updateIntro(dt',
  '  if (mode === "game") {\n    const shipSpeed = freezeTime > 0 ? 0 : Loadout.ship().speed * Hardware.speedMult();\n',
  '  if (mode === "game" && ' + R + ') Raid.tick(dt);\n  if (mode === "game" && ' + R + ' && Raid.introActive()) {\n    Raid.updateIntro(dt, player, cam, width, height);\n  } else if (mode === "game") {\n    if (slowTime > 0) slowTime = Math.max(0, slowTime - dt);\n    const shipSpeed = freezeTime > 0 ? 0 : Loadout.ship().speed * Hardware.speedMult() * (slowTime > 0 ? 0.6 : 1);\n');
edit(M, 'update: raid camera', 'Raid.updateCamera(dt',
  '    if (arena) clampToArena(player, 14);\n    updateCamera(dt);\n',
  '    if (arena) clampToArena(player, 14);\n    if (' + R + ') {\n      Raid.collide(player, 12);\n      Raid.updateCamera(dt, player, cam, width, height);\n    } else updateCamera(dt);\n');

// drawing
edit(M, 'draw the raid world', 'Raid.drawWorld(ctx',
  '    drawBugs();\n    drawBossWorld();\n',
  '    if (' + R + ') Raid.drawWorld(ctx, cam, width, height, elapsed);\n    drawBugs();\n    drawBossWorld();\n');
edit(M, 'draw the raid title', 'Raid.drawScreen(ctx',
  '    drawWaveBanner();\n    drawBossHud();\n',
  '    if (!(' + R + ' && Raid.introActive())) drawWaveBanner();\n    drawBossHud();\n    if (' + R + ') Raid.drawScreen(ctx, width, height);\n');

// ---------------- desktop.js ----------------
edit('src/os/desktop.js', 'raid start from the browser', 'raid: startRaidRun',
  'def.open(api, { result: result, fight: startFight, sandbox: startSandboxRun, openApp: openApp });',
  'def.open(api, { result: result, fight: startFight, sandbox: startSandboxRun, raid: startRaidRun, openApp: openApp });');
edit('src/os/desktop.js', 'startRaidRun function', 'function startRaidRun(',
  '  // cmd.exe code "hot-banana": leave the desktop and open the sandbox zone\n',
  '  // Browser > Raids > ENTER: leave the desktop and start a raid\n  function startRaidRun(raidId) {\n    running = false;\n    desk.classList.add("hidden");\n    closeAllWindows();\n    closeMenu();\n    closeConfirm();\n    hideBubble();\n    startRaid(raidId);\n  }\n\n  // cmd.exe code "hot-banana": leave the desktop and open the sandbox zone\n');

// ---------------- browser.js ----------------
const B = 'src/os/apps/browser.js';
edit(B, 'browser gets the start context', 'open(win, ctx) {',
  '  maximized: true,\n  open(win) {\n',
  '  maximized: true,\n  open(win, ctx) {\n');
edit(B, 'browser api: startRaid', 'startRaid: function',
  '      onLeave: function (fn) {\n        leaveFn = fn;\n      },\n      root: root\n',
  '      onLeave: function (fn) {\n        leaveFn = fn;\n      },\n      startRaid: function (raidId) {\n        if (ctx && ctx.raid) ctx.raid(raidId);\n      },\n      root: root\n');
edit(B, 'browser opens on the requested page', 'ctx.result.page',
  '    go("home");\n',
  '    go(ctx && ctx.result && ctx.result.page ? ctx.result.page : "home");\n');
edit(B, 'Raids page lists the raid', 'Raid.list()',
  '      page.appendChild(b.el("div", "br-h", "Raid center"));\n      page.appendChild(b.el("div", "br-card br-dim", "No raids are open yet. They will be listed here when the center is built."));\n',
  `      page.appendChild(b.el("div", "br-h", "Raid center"));
      const raids = typeof Raid !== "undefined" ? Raid.list() : [];
      if (!raids.length) {
        page.appendChild(b.el("div", "br-card br-dim", "No raids are open yet."));
        return;
      }
      raids.forEach((r) => {
        const c = b.el("div", "br-card");
        c.appendChild(b.el("b", "", "Chapter " + r.chapter + ": " + r.chapterName));
        c.appendChild(b.el("div", "", "Stage " + r.stage + " - " + r.stageName));
        c.appendChild(b.el("small", "br-dim", "Wave 1 is open. The rest of the raid is coming."));
        const go = b.el("div", "br-btn", "ENTER RAID");
        b.hot(go, () => b.startRaid(r.id));
        c.appendChild(go);
        page.appendChild(c);
      });
`);

// ---------------- write ----------------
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
  const bak = full.replace(/(\.[a-z]+)$/, '.before-f1-' + stamp + '$1');
  fs.writeFileSync(bak, old);
  fs.writeFileSync(full, files[rel]);
});
console.log('\nDONE. Clear the browser cache and run: npx http-server -p 8080 -c-1');
