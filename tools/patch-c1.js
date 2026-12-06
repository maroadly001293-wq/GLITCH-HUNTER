#!/usr/bin/env node
// Patch c1: cmd.exe (codes) + commands.js memory file + SANDBOX ZONE.
// Run from the repo root:   node tools/patch-c1.js
// New files (already in this zip): src/os/commands.js, src/os/apps/cmd.js, src/sandbox.js
// Safe to run twice: every edit is skipped if it is already applied.
// If any edit can not be matched, NOTHING is written and the problem is printed.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(process.cwd(), 'Tutorial');
if (!fs.existsSync(ROOT)) {
  console.error('Run this from the repo root (the folder that contains Tutorial/).');
  process.exit(1);
}
['src/os/commands.js', 'src/os/apps/cmd.js', 'src/sandbox.js'].forEach((f) => {
  if (!fs.existsSync(path.join(ROOT, f))) {
    console.error('Missing new file Tutorial/' + f + ' (unzip the c1 zip into the repo root first).');
    process.exit(1);
  }
});

const files = {};
const log = [];
let failed = 0;

function load(rel) {
  if (!files[rel]) files[rel] = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  return files[rel];
}

// skipIf : text that proves the edit is already there
// from/to: exact text replaced once
function edit(rel, label, skipIf, from, to) {
  let s = load(rel);
  if (s.includes(skipIf)) { log.push('skip  ' + label + ' (already applied)'); return; }
  const i = s.indexOf(from);
  if (i === -1) { failed++; log.push('FAIL  ' + label + '  [' + rel + ']: text not found'); return; }
  if (s.indexOf(from, i + 1) !== -1) { failed++; log.push('FAIL  ' + label + ': text found twice'); return; }
  files[rel] = s.slice(0, i) + to + s.slice(i + from.length);
  log.push('ok    ' + label);
}

// replaces every occurrence
function editAll(rel, label, from, to) {
  let s = load(rel);
  if (!s.includes(from)) { log.push('skip  ' + label + ' (already applied)'); return; }
  files[rel] = s.split(from).join(to);
  log.push('ok    ' + label);
}

// adds text at the end of a file (skipped if the marker is already there)
function append(rel, label, marker, text) {
  let s = load(rel);
  if (s.includes(marker)) { log.push('skip  ' + label + ' (already applied)'); return; }
  files[rel] = s.replace(/\s*$/, '\n') + '\n' + text;
  log.push('ok    ' + label);
}

// ---------------- game.html ----------------
// new version number so the phone loads the new files instead of the cached ones
editAll('game.html', 'cache version b12 -> c1', '?v=b12', '?v=c1');

edit('game.html', 'scripts: commands + sandbox', 'src/sandbox.js',
  '  <script src="src/player/inventory.js?v=c1" defer></script>',
  '  <script src="src/player/inventory.js?v=c1" defer></script>\n' +
  '  <script src="src/os/commands.js?v=c1" defer></script>\n' +
  '  <script src="src/sandbox.js?v=c1" defer></script>');

edit('game.html', 'script: cmd app', 'apps/cmd.js',
  '  <script src="src/os/apps/locked.js?v=c1" defer></script>',
  '  <script src="src/os/apps/locked.js?v=c1" defer></script>\n' +
  '  <script src="src/os/apps/cmd.js?v=c1" defer></script>');

// ---------------- inventory.js ----------------
edit('src/player/inventory.js', 'sandbox: snapshot variable', 'let snap = null;',
  '  let ram = [1, 0, 0, 0];',
  '  let ram = [1, 0, 0, 0];\n  let snap = null; // the real build, kept while the sandbox zone is open');

edit('src/player/inventory.js', 'sandbox: free changes that are never saved', 'sandboxBegin',
  '    load: load\n  };\n})();',
  '    // ---- sandbox zone (src/sandbox.js): free changes that are NEVER saved ----\n' +
  '    sandboxBegin() {\n' +
  '      snap = {\n' +
  '        owned: owned.map((p) => ({ type: p.type, level: p.level })),\n' +
  '        ram: ram.slice(),\n' +
  '        installed: Object.assign({}, Hardware.installed)\n' +
  '      };\n' +
  '    },\n' +
  '    sandboxEnd() {\n' +
  '      if (!snap) return;\n' +
  '      owned = snap.owned;\n' +
  '      ram = snap.ram;\n' +
  '      Object.keys(snap.installed).forEach((t) => Hardware.install(t, snap.installed[t]));\n' +
  '      snap = null;\n' +
  '    },\n' +
  '    // slot: "cpu" | "gpu" | "mobo" | "ram0".."ram3"; level 0 empties a RAM slot. Never calls save().\n' +
  '    sandboxSet(slot, level) {\n' +
  '      if (slot.indexOf("ram") === 0) {\n' +
  '        const i = Number(slot.slice(3));\n' +
  '        if (i >= 0 && i < 4) ram[i] = level && has("ram", level) ? level : 0;\n' +
  '        return;\n' +
  '      }\n' +
  '      if (!has(slot, level)) return;\n' +
  '      Hardware.install(slot, level);\n' +
  '      if (slot === "mobo") {\n' +
  '        const n = ramSlots();\n' +
  '        ram = ram.map((l, i) => (i < n ? l : 0));\n' +
  '      }\n' +
  '    },\n\n' +
  '    load: load\n  };\n})();');

// ---------------- main.js ----------------
edit('src/main.js', 'spawnBug can force a tier', 'forceTier',
  'function spawnBug() {\n  const tier = pickTier();',
  'function spawnBug(forceTier) {\n  const tier = forceTier === undefined ? pickTier() : forceTier;');

edit('src/main.js', 'sandbox never banks krept', 'Sandbox.active) return;\n  if (runBanked)',
  'function bankRun() {\n  if (runBanked) return;',
  'function bankRun() {\n  if (typeof Sandbox !== "undefined" && Sandbox.active) return;\n  if (runBanked) return;');

edit('src/main.js', 'wave label in the sandbox', 'return "SANDBOX ZONE";',
  'function waveLabel() {\n  if (wavePhase.indexOf("boss_") === 0) {',
  'function waveLabel() {\n  if (typeof Sandbox !== "undefined" && Sandbox.active && wavePhase === "sandbox") return "SANDBOX ZONE";\n  if (wavePhase.indexOf("boss_") === 0) {');

edit('src/main.js', 'killing a boss in the sandbox', 'sandboxBossDown(def)',
  '  ram = 0;\n  setRam();\n  if (fight) {\n    beginGalleryCrumble(boss);\n    return;\n  }',
  '  ram = 0;\n  setRam();\n  if (Sandbox.active) {\n    sandboxBossDown(def);\n    return;\n  }\n  if (fight) {\n    beginGalleryCrumble(boss);\n    return;\n  }');

edit('src/main.js', 'quit from the sandbox', 'leaveSandbox();\n    OS.showDesktop',
  'function returnToMenu() {\n  if (fight) {',
  'function returnToMenu() {\n  if (Sandbox.active) {\n    leaveSandbox();\n    OS.showDesktop({ openApp: "computer" });\n    return;\n  }\n  if (fight) {');

edit('src/main.js', 'retry in the sandbox', 'if (Sandbox.active) startSandbox();',
  '  if (fight) startGalleryFight(fight.bossId);\n  else startRun();',
  '  if (Sandbox.active) startSandbox();\n  else if (fight) startGalleryFight(fight.bossId);\n  else startRun();');

edit('src/main.js', 'game over text in the sandbox (1)', '(Sandbox.active ? "SANDBOX ZONE"',
  '    ctx.fillText("WAVE " + wave + "  |  KILLS " + kills, center.x, center.y + 60);',
  '    ctx.fillText((Sandbox.active ? "SANDBOX ZONE" : "WAVE " + wave) + "  |  KILLS " + kills, center.x, center.y + 60);');

edit('src/main.js', 'game over text in the sandbox (2)', 'NOTHING IS SAVED HERE',
  '    ctx.fillText("KREPT +" + runKrept + "  (TOTAL " + Wallet.get() + ")", center.x, center.y + 90);',
  '    ctx.fillText(Sandbox.active ? "NOTHING IS SAVED HERE" : "KREPT +" + runKrept + "  (TOTAL " + Wallet.get() + ")", center.x, center.y + 90);');

edit('src/main.js', 'sandbox functions', 'function startSandbox()',
  '// the tutorial is over for good: from now on every launch starts at the terminal',
  '// ===== SANDBOX ZONE (src/sandbox.js) =====\n' +
  '// A normal run with the waves switched off (wavePhase "sandbox"): nothing spawns by itself.\n' +
  '// Nothing is saved (bankRun and the saves are blocked), the real build comes back on leaving.\n' +
  'function startSandbox() {\n' +
  '  if (!Sandbox.active) Sandbox.begin();\n' +
  '  document.getElementById("game").classList.remove("os-active");\n' +
  '  fight = null;\n' +
  '  paused = false;\n' +
  '  pauseScreen.classList.add("hidden");\n' +
  '  quitButton.textContent = "QUIT TO DESKTOP";\n' +
  '  quitButton.classList.remove("hidden");\n' +
  '  menu.classList.add("hidden");\n' +
  '  cinematic.classList.add("hidden");\n' +
  '  hud.classList.remove("hidden");\n' +
  '  player.visible = true;\n' +
  '  player.x = center.x;\n' +
  '  player.y = center.y;\n' +
  '  hitFlash = 0;\n' +
  '  shockwave = 0;\n' +
  '  resetRun();\n' +
  '  refreshHardwareHud();\n' +
  '  wavePhase = "sandbox";\n' +
  '  waveSpawning = false;\n' +
  '  showBanner("SANDBOX ZONE", 2.2, "#00f0ff");\n' +
  '  statusText.textContent = "SANDBOX ZONE";\n' +
  '  mode = "game";\n' +
  '}\n\n' +
  'function leaveSandbox() {\n' +
  '  Sandbox.end();\n' +
  '  paused = false;\n' +
  '  pauseScreen.classList.add("hidden");\n' +
  '  quitButton.textContent = QUIT_LABEL_MENU;\n' +
  '  resetJoystick();\n' +
  '  resetRun();\n' +
  '  shockwave = 0;\n' +
  '  hitFlash = 0;\n' +
  '  player.visible = false;\n' +
  '  hud.classList.add("hidden");\n' +
  '  refreshHardwareHud();\n' +
  '  statusText.textContent = "SYSTEM ONLINE";\n' +
  '}\n\n' +
  '// start a boss fight (same flow as the real one: warning, intro, fight). false = a boss is already here\n' +
  'function sandboxBoss(id) {\n' +
  '  const def = BossRegistry.get(id);\n' +
  '  if (!def || boss || isBossPhase()) return false;\n' +
  '  pendingBossDef = def;\n' +
  '  wavePhase = "boss_warning";\n' +
  '  waveSpawning = false;\n' +
  '  bossTimer = 0;\n' +
  '  bossDefeatedWave = 0;\n' +
  '  showBanner("BOSS IS COMING!!!", BOSS_WARNING_TIME, "#ff003c");\n' +
  '  statusText.textContent = "DANGER DETECTED";\n' +
  '  if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 200]);\n' +
  '  return true;\n' +
  '}\n\n' +
  '// remove every creature and the boss\n' +
  'function sandboxClear() {\n' +
  '  bugs = [];\n' +
  '  enemyBullets = [];\n' +
  '  bossRings = [];\n' +
  '  if (boss || isBossPhase()) {\n' +
  '    boss = null;\n' +
  '    arena = null;\n' +
  '    pendingBossDef = null;\n' +
  '    camReturn = 0.3;\n' +
  '    wavePhase = "sandbox";\n' +
  '    waveSpawning = false;\n' +
  '    statusText.textContent = "SANDBOX ZONE";\n' +
  '  }\n' +
  '}\n\n' +
  '// a boss died inside the sandbox: no reward, no tutorial ending, back to the empty arena\n' +
  'function sandboxBossDown(def) {\n' +
  '  enemyBullets = [];\n' +
  '  bossRings = [];\n' +
  '  boss = null;\n' +
  '  arena = null;\n' +
  '  pendingBossDef = null;\n' +
  '  camReturn = 0.8;\n' +
  '  wavePhase = "sandbox";\n' +
  '  waveSpawning = false;\n' +
  '  showBanner(def.name + " DEFEATED", 3, "#39ff14");\n' +
  '  statusText.textContent = "SANDBOX ZONE";\n' +
  '  lastSec = -1;\n' +
  '}\n\n' +
  '// the tutorial is over for good: from now on every launch starts at the terminal');

// ---------------- desktop.js ----------------
edit('src/os/desktop.js', 'apps get ctx.sandbox', 'sandbox: startSandboxRun',
  'def.open(api, { result: result, fight: startFight });',
  'def.open(api, { result: result, fight: startFight, sandbox: startSandboxRun });');

edit('src/os/desktop.js', 'start the sandbox from the desktop', 'function startSandboxRun',
  '    hideBubble();\n    startGalleryFight(bossId);\n  }',
  '    hideBubble();\n    startGalleryFight(bossId);\n  }\n\n' +
  '  // cmd.exe code "hot-banana": leave the desktop and open the sandbox zone\n' +
  '  function startSandboxRun() {\n' +
  '    running = false;\n' +
  '    desk.classList.add("hidden");\n' +
  '    closeAllWindows();\n' +
  '    closeMenu();\n' +
  '    hideBubble();\n' +
  '    startSandbox();\n' +
  '  }');

// ---------------- computer.js (My Computer) ----------------
edit('src/os/apps/computer.js', 'cmd icon', '    cmd:',
  '  const ICONS = {\n',
  '  const ICONS = {\n' +
  '    cmd:\n' +
  '      \'<svg viewBox="0 0 40 40"><rect x="3" y="6" width="34" height="28" rx="3" fill="#0b0f0b" stroke="#7b8aa8" stroke-width="2"/>\' +\n' +
  '      \'<rect x="3" y="6" width="34" height="6" rx="2" fill="#4a5568"/>\' +\n' +
  '      \'<path d="M10 19l5 4-5 4" stroke="#39ff14" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>\' +\n' +
  '      \'<path d="M19 28h9" stroke="#39ff14" stroke-width="2.4" stroke-linecap="round"/></svg>\',\n');

edit('src/os/apps/computer.js', 'files: cmd.exe + commands.js', 'name: "cmd.exe"',
  '"doc:devs")\n    }\n  ];',
  '"doc:devs")\n    },\n' +
  '    { name: "cmd.exe", icon: "cmd", open: (win) => win.open("cmd", {}, "cmd") },\n' +
  '    {\n' +
  '      name: "commands.js",\n' +
  '      icon: "js",\n' +
  '      open: (win) =>\n' +
  '        win.open(\n' +
  '          "viewer",\n' +
  '          { title: "commands.js - Notepad", kind: "txt", text: Commands.fileText() },\n' +
  '          "doc:cmds:" + Commands.count()\n' +
  '        )\n' +
  '    }\n  ];');

// ---------------- css ----------------
append('styles/main.css', 'sandbox css', '/* c1: sandbox zone */',
  '/* c1: sandbox zone */\n' +
  '.sbx-pause { display: none; justify-content: center; gap: 12px; margin: 0 0 18px; }\n' +
  '#game.sandbox-on .sbx-pause { display: flex; }\n' +
  '.sbx-b { font-family: monospace; font-weight: 700; font-size: 13px; letter-spacing: 1px; min-height: 42px; padding: 8px 14px; color: #39ff14; background: transparent; border: 1px solid #159b08; cursor: pointer; }\n' +
  '.sbx-b:active { background: rgba(57,255,20,.18); }\n' +
  '.sbx-top { min-width: 120px; color: #00f0ff; border-color: #00f0ff; }\n' +
  '.sbx-wide { width: 100%; margin: 6px 0; }\n' +
  '.sbx-red { color: #ff003c; border-color: #ff003c; }\n' +
  '.sbx-ok { background: #39ff14; color: #000; border-color: #39ff14; }\n' +
  '.sbx-sq { min-width: 44px; padding: 8px 6px; }\n' +
  '.sbx-panel { position: absolute; inset: 0; z-index: 14; display: none; flex-direction: column; background: #020804; color: #39ff14; font-family: monospace; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 56px 14px 24px; text-align: left; }\n' +
  '.sbx-panel.sbx-on { display: flex; }\n' +
  '.sbx-title { font-size: 20px; font-weight: 900; letter-spacing: 4px; text-align: center; margin-bottom: 4px; }\n' +
  '.sbx-sub { margin: 14px 0 6px; font-size: 11px; letter-spacing: 2px; color: #00f0ff; }\n' +
  '.sbx-row { display: flex; align-items: center; gap: 6px; margin: 5px 0; }\n' +
  '.sbx-name { flex: 1; font-size: 12px; letter-spacing: 1px; }\n' +
  '.sbx-num { min-width: 30px; text-align: center; font-size: 16px; }\n' +
  '.sbx-msg { margin: 10px 0 4px; font-size: 11px; letter-spacing: 1px; color: #ffd23f; text-align: center; }\n' +
  '.sbx-warn { margin: 2px 0 6px; font-size: 11px; letter-spacing: 1px; color: #ff003c; text-align: center; }\n' +
  '.sbx-acts { display: flex; gap: 8px; margin-top: 18px; }\n' +
  '.sbx-acts .sbx-b { flex: 1; }\n' +
  '.sbx-diagram { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; }\n' +
  '.sbx-ramrow, .sbx-mid { display: flex; gap: 6px; }\n' +
  '.sbx-slot { flex: 1; min-width: 0; padding: 6px 4px; border: 1px solid #159b08; font-size: 9px; text-align: center; line-height: 1.25; position: relative; word-break: break-word; }\n' +
  '.sbx-slot small { display: block; color: #8fa88f; font-size: 8px; letter-spacing: 1px; }\n' +
  '.sbx-slot b { display: block; font-size: 9px; }\n' +
  '.sbx-slot em { display: block; font-style: normal; color: #00f0ff; }\n' +
  '.sbx-locked { opacity: .45; }\n' +
  '.sbx-disk { color: #8fa88f; }\n' +
  '.sbx-bad { border-color: #ff003c; box-shadow: 0 0 8px rgba(255,0,60,.6); }\n' +
  '.sbx-unstable { display: block; font-style: normal; font-weight: 900; color: #ff003c; font-size: 8px; letter-spacing: 1px; }\n' +
  '.sbx-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }\n' +
  '.sbx-part { text-align: left; padding: 8px 8px; min-height: 48px; font-family: monospace; color: #39ff14; background: rgba(57,255,20,.05); border: 1px solid #159b08; cursor: pointer; }\n' +
  '.sbx-part b { display: block; font-size: 10px; line-height: 1.25; }\n' +
  '.sbx-part small { display: block; margin-top: 2px; font-size: 9px; color: #00f0ff; }\n' +
  '.sbx-part:active { background: rgba(57,255,20,.2); }\n' +
  '.sbx-on-slot { border-color: #00f0ff; background: rgba(0,240,255,.1); }\n' +
  '.sbx-no { opacity: .4; border-color: #3a4a3a; }\n');

append('styles/os.css', 'cmd css', '/* c1: cmd.exe */',
  '/* c1: cmd.exe */\n' +
  '.os-cmd { display: flex; flex-direction: column; min-height: 100%; background: #0b0f0b; color: #39ff14; font-family: monospace; font-size: 12px; }\n' +
  '.os-cmd-out { flex: 1; padding: 8px 10px 2px; min-height: 90px; }\n' +
  '.os-cmd-line { white-space: pre-wrap; word-break: break-word; line-height: 1.45; }\n' +
  '.os-cmd-err { color: #ff6b6b; }\n' +
  '.os-cmd-row { display: flex; align-items: stretch; gap: 6px; padding: 4px 8px 8px; }\n' +
  '.os-cmd-in { flex: 1; display: flex; align-items: center; gap: 6px; min-width: 0; padding: 4px 6px; border: 1px solid #159b08; }\n' +
  '.os-cmd-in span { white-space: nowrap; }\n' +
  '.os-cmd-in input { flex: 1; min-width: 0; font: inherit; color: #39ff14; background: transparent; border: 0; outline: 0; }\n' +
  '.os-cmd-go { padding: 6px 10px; display: flex; align-items: center; border: 1px solid #39ff14; font-weight: 700; letter-spacing: 1px; }\n' +
  '.os-cmd-go.os-hover, .os-cmd-in.os-hover { background: rgba(57,255,20,.2); }\n');

// ---------------- write ----------------
console.log(log.join('\n'));
if (failed) {
  console.error('\n' + failed + ' edit(s) failed. Nothing was written. Send me this output.');
  process.exit(1);
}
Object.keys(files).forEach((rel) => fs.writeFileSync(path.join(ROOT, rel), files[rel]));
console.log('\nDONE. Now clear the browser cache and test.');
