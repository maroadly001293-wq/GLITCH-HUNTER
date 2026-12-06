#!/usr/bin/env node
// Patch c2: the speed breaker (overclock) raises the CPU clock (GHz) and the GPU clock, and heals slowly.
// Run from the repo root:   node tools/patch-c2.js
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
editAll('game.html', 'cache version c1 -> c2', '?v=c1', '?v=c2');

// ---------------- hardware.js ----------------
edit('src/hardware.js', 'fire rate follows the (boosted) CPU clock', 'Hardware.cpuGhz()',
  '      return Math.max(0.1, 1 + (Hardware.cpu().ghz - base) * FIRE_PER_GHZ) * gpuRate * boost() * (1 - penalty());',
  '      // the overclock raises the CPU clock (cpuGhz), so the fire rate follows it (no separate +20% here)\n' +
  '      return Math.max(0.1, 1 + (Hardware.cpuGhz() - base) * FIRE_PER_GHZ) * gpuRate * (1 - penalty());');

edit('src/hardware.js', 'cpuGhz / cpuLabel / gpuLabel', 'cpuLabel()',
  '    gpu() {\n      return parts.gpu[installed.gpu];\n    },',
  '    gpu() {\n      return parts.gpu[installed.gpu];\n    },\n\n' +
  '    // CPU clock in GHz: +20% while the overclock is ON\n' +
  '    cpuGhz() {\n' +
  '      return Hardware.cpu().ghz * boost();\n' +
  '    },\n\n' +
  '    // HUD texts: the clock and the damage, both raised while the overclock is ON\n' +
  '    cpuLabel() {\n' +
  '      const c = Hardware.cpu();\n' +
  '      return typeof c.ghz === "number" ? Hardware.cpuGhz().toFixed(1) + " GHz" : c.label;\n' +
  '    },\n\n' +
  '    gpuLabel() {\n' +
  '      const g = Hardware.gpu();\n' +
  '      return typeof g.power === "number" ? Math.round(g.power * boost()) + "%" : g.label;\n' +
  '    },');

// ---------------- main.js ----------------
edit('src/main.js', 'HUD shows the boosted clocks', 'Hardware.cpuLabel()',
  '  cpuEl.textContent = Hardware.cpu().label;\n  gpuEl.textContent = Hardware.gpu().label;',
  '  cpuEl.textContent = Hardware.cpuLabel();\n  gpuEl.textContent = Hardware.gpuLabel();');

edit('src/main.js', 'HUD refreshes when the overclock turns on/off', 'lastOcOn',
  'function updateOcButton() {\n  if (!ocBtn) return;\n  const o = Hardware.oc;',
  'let lastOcOn = false;\nfunction updateOcButton() {\n  if (!ocBtn) return;\n  const o = Hardware.oc;\n' +
  '  if ((o.state === "on") !== lastOcOn) {\n' +
  '    lastOcOn = o.state === "on";\n' +
  '    refreshHardwareHud();\n' +
  '  }');

edit('src/main.js', 'overclock heals the RAM', 'overclock heals',
  'function updateWeapons(dt) {\n  Hardware.oc.tick(dt);\n  updateOcButton();',
  'function updateWeapons(dt) {\n  Hardware.oc.tick(dt);\n  updateOcButton();\n' +
  '  // overclock heals: -1% RAM every 2 seconds while it is ON\n' +
  '  if (Hardware.oc.state === "on" && ram > 0) {\n' +
  '    ram = Math.max(0, ram - 0.5 * dt);\n' +
  '    setRam();\n' +
  '  }');

// ---------------- parts.txt (My Computer) ----------------
edit('src/os/apps/computer.js', 'parts.txt: speed breaker text', 'also heals',
  '      "  +20% to everything for a while, then Overheat",',
  '      "  +20% to the CPU clock and the GPU clock for a while, then Overheat",\n' +
  '      "  the fire rate follows the CPU clock, the GPU clock raises the damage",\n' +
  '      "  also heals: -1% RAM every 2 seconds while it is on",');

// ---------------- write ----------------
console.log(log.join('\n'));
if (failed) {
  console.error('\n' + failed + ' edit(s) failed. Nothing was written. Send me this output.');
  process.exit(1);
}
Object.keys(files).forEach((rel) => fs.writeFileSync(path.join(ROOT, rel), files[rel]));
console.log('\nDONE. Now clear the browser cache and test.');
