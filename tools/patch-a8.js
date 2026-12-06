#!/usr/bin/env node
// Patch a8: wires the hardware rules into the game.
// Run from the repo root:   node tools/patch-a8.js
// Safe to run twice: every edit is skipped if it is already applied.
// If any edit can not be matched, NOTHING is written and the problem is printed.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(process.cwd(), 'Tutorial');
if (!fs.existsSync(ROOT)) {
  console.error('Run this from the repo root (the folder that contains Tutorial/).');
  process.exit(1);
}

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

// regex variant: replaces the first match of `re` (skip if skipIf already present)
function editRe(rel, label, skipIf, re, to) {
  let s = load(rel);
  if (s.includes(skipIf)) { log.push('skip  ' + label + ' (already applied)'); return; }
  if (!re.test(s)) { failed++; log.push('FAIL  ' + label + '  [' + rel + ']: text not found'); return; }
  files[rel] = s.replace(re, function () { return to; });
  log.push('ok    ' + label);
}

// ---------------- game.html ----------------
edit('game.html', 'parts scripts', 'parts-data.js',
  '  <script src="src/hardware.js?v=b10" defer></script>',
  '  <script src="../parts/parts-data.js?v=b10" defer></script>\n' +
  '  <script src="../parts/parts-api.js?v=b10" defer></script>\n' +
  '  <script src="src/hardware.js?v=b10" defer></script>');

edit('game.html', 'HUD: CPU name slot', 'id="cpuName"',
  '<span>CPU</span>', '<span id="cpuName">CPU</span>');

edit('game.html', 'HUD: overclock button', 'id="ocButton"',
  '<button id="pauseButton" class="back-button">II PAUSE</button>',
  '<button id="pauseButton" class="back-button">II PAUSE</button>\n' +
  '      <button id="ocButton" class="back-button" type="button">OVERCLOCK</button>');

// ---------------- main.js ----------------
// bullet speed from the CPU cores (a no-op if the old sed already did it)
edit('src/main.js', 'bullet speed', 'bulletSpeedMult',
  '    vx: Math.cos(angle) * weapon.speed,\n    vy: Math.sin(angle) * weapon.speed,',
  '    vx: Math.cos(angle) * weapon.speed * Hardware.bulletSpeedMult(),\n' +
  '    vy: Math.sin(angle) * weapon.speed * Hardware.bulletSpeedMult(),');

edit('src/main.js', 'HUD: CPU name', 'cpuName',
  '  cpuEl.textContent = Hardware.cpu().label;\n  gpuEl.textContent = Hardware.gpu().label;\n}',
  '  cpuEl.textContent = Hardware.cpu().label;\n  gpuEl.textContent = Hardware.gpu().label;\n' +
  '  const cpuNameEl = document.getElementById("cpuName");\n' +
  '  if (cpuNameEl) cpuNameEl.textContent = Hardware.cpu().short || "CPU";\n}');

edit('src/main.js', 'RAM = health (endurance)', 'enduranceMult',
  '  ram = Math.min(100, ram + amount);',
  '  ram = Math.min(100, ram + amount / Hardware.enduranceMult(Inventory.ram()));');

edit('src/main.js', 'overclock button + heat', 'ocButton',
  'const hintEl = document.querySelector(".hud-hint");',
  'const hintEl = document.querySelector(".hud-hint");\n\n' +
  '// ===== OVERCLOCK ("speed breaker") + DEVICE HEAT =====\n' +
  '// +20% to fire rate, damage, bullet speed and endurance while ON. Heat rises while ON and falls\n' +
  '// by itself over time; at 100% = OVERHEAT (locked until cooled). Times come from Hardware.overclock.\n' +
  '// Tap the button again to switch it off early. Resets at the start of each run.\n' +
  'const ocBtn = document.getElementById("ocButton");\n' +
  'function updateOcButton() {\n' +
  '  if (!ocBtn) return;\n' +
  '  const o = Hardware.oc;\n' +
  '  ocBtn.classList.toggle("oc-on", o.state === "on");\n' +
  '  ocBtn.classList.toggle("oc-hot", o.state === "overheat");\n' +
  '  hud.classList.toggle("oc-active", o.state === "on");\n' +
  '  ocBtn.style.setProperty("--heat", Math.round(o.heat) + "%");\n' +
  '  ocBtn.textContent =\n' +
  '    o.state === "on" ? "OC " + Math.ceil(o.remaining()) + "s  " + Math.round(o.heat) + "\\u00B0" :\n' +
  '    o.state === "overheat" ? "OVERHEAT " + Math.ceil(o.remaining()) + "s" :\n' +
  '    o.heat >= 1 ? "OVERCLOCK  " + Math.round(o.heat) + "\\u00B0" : "OVERCLOCK";\n' +
  '}\n' +
  'if (ocBtn) {\n' +
  '  ocBtn.addEventListener("click", () => {\n' +
  '    if (mode !== "game" || paused) return;\n' +
  '    if (Hardware.oc.state === "on") {\n' +
  '      Hardware.oc.stop();\n' +
  '    } else if (Hardware.oc.start()) {\n' +
  '      if (navigator.vibrate) navigator.vibrate([40, 30, 40]);\n' +
  '    }\n' +
  '    updateOcButton();\n' +
  '  });\n' +
  '}');

edit('src/main.js', 'overclock timer', 'Hardware.oc.tick',
  'function updateWeapons(dt) {\n  const ship = Loadout.ship();',
  'function updateWeapons(dt) {\n  Hardware.oc.tick(dt);\n  updateOcButton();\n  const ship = Loadout.ship();');

edit('src/main.js', 'overclock reset per run', 'Hardware.oc.reset',
  'function resetRun() {\n  bugs = [];',
  'function resetRun() {\n  Hardware.oc.reset();\n  updateOcButton();\n  bugs = [];');

// ---------------- main.css ----------------
edit('styles/main.css', 'HUD css', '/* a6: hardware HUD */',
  '.hud-hint {',
  '/* a6: hardware HUD */\n' +
  '.stat { flex: 1 1 0; min-width: 0; }\n' +
  '.stat span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n' +
  '.hud #ocButton { position: absolute; bottom: 78px; left: 20px; pointer-events: auto; }\n' +
  '.hud #ocButton { background: linear-gradient(90deg, rgba(255,110,0,0.5) var(--heat, 0%), transparent var(--heat, 0%)); }\n' +
  '.hud #ocButton.oc-on { border-color: #ff9d00; color: #ff9d00; box-shadow: 0 0 12px #ff9d00; }\n' +
  '.hud #ocButton.oc-hot { border-color: #ff003c; color: #ff003c; opacity: 0.8; }\n' +
  '.hud.oc-active .stat { border-color: #ff9d00; }\n' +
  '.hud.oc-active .stat strong { color: #ff9d00; }\n\n' +
  '.hud-hint {');

// ---------------- computer.js (parts.txt) ----------------
edit('src/os/apps/computer.js', 'parts.txt: RAM', 'health only',
  '      "  raises endurance (Health/Overload limit)",\n      "  shortens the freeze caused by Glitch enemies",',
  '      "  health only: raises the endurance (Overload limit)",');

edit('src/os/apps/computer.js', 'parts.txt: CPU', 'bullet speed',
  '      "  raises auto fire rate and target processing speed",',
  '      "  clock: +0.1 GHz = +10% fire rate",\n      "  cores: +5% bullet speed per core",');

edit('src/os/apps/computer.js', 'parts.txt: GPU', 'MARKSMAN',
  '      "  raises damage",',
  '      "  sets the damage (more video memory = more damage)",\n' +
  '      "  styles: ASSAULT = weaker hits, faster fire / MARKSMAN = stronger hits, slower fire",');

edit('src/os/apps/computer.js', 'parts.txt: speed breaker', 'SPEED BREAKER',
  '      "HDD / SSD",',
  '      "SPEED BREAKER (overclock)",\n' +
  '      "  +20% to everything for a while, then Overheat",\n' +
  '      "  time and cooldown depend on the GPU and how well it fits the board",\n' +
  '      "",\n' +
  '      "HDD / SSD",');

// ---------------- a7: analog heat gauge (round dial with a needle) ----------------
edit('game.html', 'HUD: heat gauge', 'id="heatGauge"',
  '<button id="ocButton" class="back-button" type="button">OVERCLOCK</button>',
  '<button id="ocButton" class="back-button" type="button">OVERCLOCK</button>\n' +
  '      <div id="heatGauge" class="heat-gauge">' + "<svg viewBox=\"0 0 100 100\" xmlns=\"http://www.w3.org/2000/svg\"><circle cx=\"50\" cy=\"50\" r=\"48\" fill=\"#0a120a\" stroke=\"#c9d2da\" stroke-width=\"3\"/><circle cx=\"50\" cy=\"50\" r=\"44\" fill=\"none\" stroke=\"#3a4a3a\" stroke-width=\"1\"/><path d=\"M23.8 76.2A37 37 0 0 1 26.0 21.9\" fill=\"none\" stroke=\"#2f8bff\" stroke-width=\"6\"/><path d=\"M26.0 21.9A37 37 0 0 1 74.0 21.9\" fill=\"none\" stroke=\"#39ff14\" stroke-width=\"6\"/><path d=\"M74.0 21.9A37 37 0 0 1 86.9 52.9\" fill=\"none\" stroke=\"#ff9d00\" stroke-width=\"6\"/><path d=\"M86.9 52.9A37 37 0 0 1 76.2 76.2\" fill=\"none\" stroke=\"#ff003c\" stroke-width=\"6\"/><line x1=\"30.2\" y1=\"69.8\" x2=\"26.7\" y2=\"73.3\" stroke=\"#d8e4d8\" stroke-width=\"1.6\"/><line x1=\"21.5\" y1=\"59.3\" x2=\"18.6\" y2=\"60.2\" stroke=\"#d8e4d8\" stroke-width=\"1\"/><line x1=\"20.4\" y1=\"45.3\" x2=\"17.4\" y2=\"44.8\" stroke=\"#d8e4d8\" stroke-width=\"1\"/><line x1=\"25.7\" y1=\"32.4\" x2=\"23.3\" y2=\"30.6\" stroke=\"#d8e4d8\" stroke-width=\"1\"/><line x1=\"36.4\" y1=\"23.3\" x2=\"35.0\" y2=\"20.6\" stroke=\"#d8e4d8\" stroke-width=\"1\"/><line x1=\"50.0\" y1=\"22.0\" x2=\"50.0\" y2=\"17.0\" stroke=\"#d8e4d8\" stroke-width=\"1.6\"/><line x1=\"63.6\" y1=\"23.3\" x2=\"65.0\" y2=\"20.6\" stroke=\"#d8e4d8\" stroke-width=\"1\"/><line x1=\"74.3\" y1=\"32.4\" x2=\"76.7\" y2=\"30.6\" stroke=\"#d8e4d8\" stroke-width=\"1\"/><line x1=\"79.6\" y1=\"45.3\" x2=\"82.6\" y2=\"44.8\" stroke=\"#d8e4d8\" stroke-width=\"1\"/><line x1=\"78.5\" y1=\"59.3\" x2=\"81.4\" y2=\"60.2\" stroke=\"#d8e4d8\" stroke-width=\"1\"/><line x1=\"69.8\" y1=\"69.8\" x2=\"73.3\" y2=\"73.3\" stroke=\"#d8e4d8\" stroke-width=\"1.6\"/><text x=\"35.2\" y=\"67.3\" text-anchor=\"middle\" font-size=\"8\" font-family=\"monospace\" fill=\"#d8e4d8\">0</text><text x=\"50.0\" y=\"31.5\" text-anchor=\"middle\" font-size=\"8\" font-family=\"monospace\" fill=\"#d8e4d8\">50</text><text x=\"64.8\" y=\"67.3\" text-anchor=\"middle\" font-size=\"8\" font-family=\"monospace\" fill=\"#d8e4d8\">100</text><text x=\"50\" y=\"72\" text-anchor=\"middle\" font-size=\"8\" font-family=\"monospace\" fill=\"#8fa88f\" letter-spacing=\"1\">HEAT</text><text x=\"50\" y=\"82\" text-anchor=\"middle\" font-size=\"7\" font-family=\"monospace\" fill=\"#8fa88f\">&#176;C</text><line id=\"heatNeedle\" x1=\"50\" y1=\"50\" x2=\"50\" y2=\"17\" stroke=\"#ff3b30\" stroke-width=\"2.2\" stroke-linecap=\"round\"/><circle cx=\"50\" cy=\"50\" r=\"4\" fill=\"#c9d2da\" stroke=\"#222\" stroke-width=\"1\"/></svg>" + '</div>');

edit('src/main.js', 'heat gauge needle', 'heatNeedle',
  '  ocBtn.style.setProperty("--heat", Math.round(o.heat) + "%");',
  '  ocBtn.style.setProperty("--heat", Math.round(o.heat) + "%");\n' +
  '  const needle = document.getElementById("heatNeedle");\n' +
  '  if (needle) needle.style.transform = "rotate(" + (-135 + o.heat * 2.7) + "deg)";\n' +
  '  const gauge = document.getElementById("heatGauge");\n' +
  '  if (gauge) {\n' +
  '    gauge.classList.toggle("on", o.state === "on");\n' +
  '    gauge.classList.toggle("hot", o.state === "overheat");\n' +
  '  }');

edit('styles/main.css', 'heat gauge css', '/* a7: heat gauge */',
  '.hud-hint {',
  '/* a7: heat gauge */\n' +
  '.hud #ocButton { background: transparent; }\n' +
  '.heat-gauge { position: absolute; left: 20px; bottom: 126px; width: 84px; height: 84px; pointer-events: none; }\n' +
  '.heat-gauge svg { width: 100%; height: 100%; display: block; }\n' +
  '.heat-gauge #heatNeedle { transform-box: view-box; transform-origin: 50px 50px; transform: rotate(-135deg); transition: transform 0.25s linear; }\n' +
  '.heat-gauge.on { filter: drop-shadow(0 0 6px #ff9d00); }\n' +
  '.heat-gauge.hot { filter: drop-shadow(0 0 8px #ff003c); animation: heatPulse 0.6s infinite alternate; }\n' +
  '@keyframes heatPulse { from { opacity: 1; } to { opacity: 0.55; } }\n\n' +
  '.hud-hint {');

// ---------------- a8: names in the HUD, overclock rules, overheat slowdown ----------------
edit('game.html', 'HUD: RAM name slot', 'id="ramName"', '<span>RAM</span>', '<span id="ramName">RAM</span>');
edit('game.html', 'HUD: GPU name slot', 'id="gpuName"', '<span>GPU</span>', '<span id="gpuName">GPU</span>');
edit('game.html', 'gauge label LOAD', '>LOAD</text>', '>HEAT</text>', '>LOAD</text>');
edit('game.html', 'gauge unit %', 'font-size="7" font-family="monospace" fill="#8fa88f">%</text>', '&#176;C</text>', '%</text>');

edit('src/main.js', 'HUD: RAM and GPU names', 'ramName',
  '  if (cpuNameEl) cpuNameEl.textContent = Hardware.cpu().short || "CPU";\n}',
  '  if (cpuNameEl) cpuNameEl.textContent = Hardware.cpu().short || "CPU";\n' +
  '  const ramNameEl = document.getElementById("ramName");\n' +
  '  if (ramNameEl) ramNameEl.textContent = Hardware.ramLabel(Inventory.ram());\n' +
  '  const gpuNameEl = document.getElementById("gpuName");\n' +
  '  if (gpuNameEl) gpuNameEl.textContent = Hardware.gpu().short || "GPU";\n}');

editRe('src/main.js', 'overclock button text', 'Hardware.ocSupport',
  /  ocBtn\.textContent =\n[^;]*?"OVERCLOCK";/,
  '  const sup = Hardware.ocSupport();\n' +
  '  ocBtn.classList.toggle("oc-locked", o.state === "ready" && !sup.ok);\n' +
  '  ocBtn.textContent =\n' +
  '    o.state === "on" ? "OC " + Math.ceil(o.remaining()) + "s  " + Math.round(o.heat) + "%" :\n' +
  '    o.state === "overheat" ? "OVERHEAT " + Math.ceil(o.remaining()) + "s" :\n' +
  '    !sup.ok ? "LOCKED: " + sup.reason :\n' +
  '    "OVERCLOCK  " + Math.round(100 - o.heat) + "%";');

edit('src/main.js', 'overheat slows the ship', 'Hardware.speedMult',
  'const shipSpeed = freezeTime > 0 ? 0 : Loadout.ship().speed;',
  'const shipSpeed = freezeTime > 0 ? 0 : Loadout.ship().speed * Hardware.speedMult();');

edit('styles/main.css', 'a8 css', '/* a8: layout */',
  '.hud-hint {',
  '/* a8: layout */\n' +
  '.hud #ocButton { bottom: 104px; }\n' +
  '.heat-gauge { bottom: 152px; }\n' +
  '.hud #ocButton.oc-locked { color: #7d8ca3; border-color: #3a4a3a; }\n' +
  '.stat span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; white-space: normal; overflow: hidden; line-height: 1.2; min-height: 2.4em; }\n\n' +
  '.hud-hint {');

edit('src/os/apps/computer.js', 'parts.txt: overclock needs', 'unlocked CPU',
  '      "  time and cooldown depend on the GPU and how well it fits the board",',
  '      "  needs: an unlocked CPU (K / Black Edition / Ryzen), an overclock board,",\n' +
  '      "  and RAM in identical pairs (2 or 4 of the same stick)",\n' +
  '      "  load (GPU) rises while it is on and falls slowly when it is off;",\n' +
  '      "  overheat slows the ship and the fire rate until the load is back in blue",\n' +
  '      "  time and cooldown depend on the GPU and how well it fits the board",');

// ---------------- write ----------------
console.log(log.join('\n'));
if (failed) {
  console.error('\n' + failed + ' edit(s) failed. Nothing was written. Send me this output.');
  process.exit(1);
}
Object.keys(files).forEach((rel) => fs.writeFileSync(path.join(ROOT, rel), files[rel]));
console.log('\nDONE. Now clear the browser cache and test.');
