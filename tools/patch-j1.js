// Patch j1: Chapter 1 stage 2 "Euclid's Rage" (survival raid, new map, 4 new enemies) + the krept bonus.
// Run ONCE from the repo root:   node tools/patch-j1.js
// Every file it edits is saved first in archive/backup-j1/. If an anchor is not found it stops and says which one.
// (The new file src/euclid.js comes in the zip; this script only connects it to the existing files.)
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const BAK = path.join(ROOT, "archive", "backup-j1");
let failed = false;
if (fs.existsSync(BAK)) {
  console.log("Patch j1 was already applied (archive/backup-j1 exists). Nothing to do.");
  process.exit(0);
}
if (!fs.existsSync(path.join(ROOT, "Tutorial/src/euclid.js"))) {
  console.error("Tutorial/src/euclid.js is missing: unzip the patch zip into the repo first.");
  process.exit(1);
}

// all edits are computed first, written only if EVERY anchor was found (all or nothing)
const pending = [];
function edit(file, edits) {
  const p = path.join(ROOT, file);
  const old = fs.readFileSync(p, "utf8");
  let s = old;
  for (const e of edits) {
    if (e.skipIf && s.indexOf(e.skipIf) !== -1) continue;
    const n = s.split(e.find).length - 1;
    if (n !== 1) {
      console.error("ANCHOR " + (n ? "FOUND " + n + " TIMES" : "NOT FOUND") + " in " + file + ":\n  " + e.find.split("\n")[0]);
      failed = true;
      return;
    }
    s = s.replace(e.find, () => e.replace);
  }
  if (s !== old) pending.push({ file: file, p: p, old: old, s: s });
}

// ---------------- game.html: the new script + a new ?v= so the phone does not use old cached files ----------------
edit("Tutorial/game.html", [
  {
    skipIf: "src/euclid.js",
    find: '<script src="src/raid.js?v=i1" defer></script>',
    replace: '<script src="src/raid.js?v=i1" defer></script>\n  <script src="src/euclid.js?v=i1" defer></script>'
  }
]);

// ---------------- maps.js: the map Euclid's-rage ----------------
(function () {
  const p = path.join(ROOT, "Tutorial/src/maps.js");
  const old = fs.readFileSync(p, "utf8");
  if (old.indexOf('id: "euclids-rage"') !== -1) return;
  const add = `
// Euclid's-rage: Chapter 1 (Regular Internet), stage 2. A big, EMPTY square: nowhere to hide.
// The border is a row of red spikes (touching them hurts, see src/euclid.js). Walls open at random,
// enemies come out, the wall closes. No inner walls, so the survival fight is all about moving.
GameMaps.register({
  id: "euclids-rage",
  name: "Euclid's-rage",
  type: "closed",
  width: 1600,
  height: 1600,
  start: { x: 800, y: 1480 },
  entry: { side: "bottom", x: 800 },
  walls: [],
  spawns: [{ x: 200, y: 200 }, { x: 1400, y: 200 }, { x: 200, y: 1400 }, { x: 1400, y: 1400 }],
  theme: { border: "#ff2d2d" }
});
`;
  pending.push({ file: "Tutorial/src/maps.js", p: p, old: old, s: old.replace(/\s*$/, "\n") + add });
})();

// ---------------- raid.js: the raid, the hooks, the krept bonus ----------------
edit("Tutorial/src/raid.js", [
  {
    skipIf: 'RAIDS["ch1-s2"]',
    find: "  // ------------------------------------------------------------------ state\n  let active = false;",
    replace: `  // Chapter 1, stage 2: SURVIVAL. One long "wave" of 5 minutes (duration, in seconds). There are no normal bugs:
  // walls of the map open and the new enemies of src/euclid.js come out. When the time is up the boss EUCLID will
  // come (not built yet: until then the raid ends when the last enemy is dead). To add the boss later: boss: "euclid".
  RAIDS["ch1-s2"] = {
    id: "ch1-s2",
    chapter: 1,
    stage: 2,
    chapterName: "Regular Internet",
    stageName: "Euclid's Rage",
    mapId: "euclids-rage",
    title: ["Chapter 1: Regular Internet", "...Euclid's Rage"],
    lastWave: 1,
    boss: null,
    bossName: "EUCLID",
    survival: true,
    duration: 300,
    // chance that a kill pays DOUBLE krept: +5% every 30 s of the raid (50% at the end)
    bonus: (wave, t) => Math.min(0.5, Math.floor(t / 30) * 0.05),
    waves: {
      1: { banner: "SURVIVE 5:00", speed: 1.0, maxBugs: () => 0, gap: () => 999, tiers: [1, 0, 0], specials: [] }
    }
  };
  // Raid 1: every wave adds +10% chance of double krept (wave 1 = 0%, wave 6 = 50%)
  RAIDS["ch1-s1"].bonus = (wave) => Math.min(0.5, (wave - 1) * 0.1);

  // ------------------------------------------------------------------ state
  let active = false;`
  },
  {
    skipIf: "Euclid.begin(M)",
    find: "    timers.sentry = 0;\n    shots = [];\n    return true;",
    replace: '    timers.sentry = 0;\n    shots = [];\n    if (cur.survival && typeof Euclid !== "undefined") Euclid.begin(M);\n    return true;'
  },
  {
    skipIf: "Euclid.end()",
    find: "  function end() {\n    active = false;",
    replace: '  function end() {\n    if (typeof Euclid !== "undefined") Euclid.end();\n    active = false;'
  },
  {
    skipIf: "Euclid.tick(",
    find: "    updateShots(dt);\n  }\n\n  // ------------------------------------------------------------------ walls",
    replace: '    if (cur && cur.survival && typeof Euclid !== "undefined") Euclid.tick(dt, intro !== null);\n    updateShots(dt);\n  }\n\n  // ------------------------------------------------------------------ walls'
  },
  {
    skipIf: "Euclid.drawBack(",
    find: "    // neon walls\n    for (const w of M.walls) {\n      if (w.hidden) continue; // the boss scene draws it",
    replace: '    if (cur && cur.survival && typeof Euclid !== "undefined") Euclid.drawBack(ctx, cam, vw, vh, time);\n\n    // neon walls\n    for (const w of M.walls) {\n      if (w.hidden) continue; // the boss scene draws it'
  },
  {
    skipIf: "Euclid.drawFront(",
    find: "    drawBorder(ctx, pulse);\n\n    // the water-drop rings",
    replace: '    drawBorder(ctx, pulse);\n    if (cur && cur.survival && typeof Euclid !== "undefined") Euclid.drawFront(ctx, cam, vw, vh, time);\n\n    // the water-drop rings'
  },
  {
    skipIf: "M.theme.border",
    find: '    ctx.strokeStyle = "#39ff14";\n    ctx.globalAlpha = 0.16 * pulse;',
    replace: '    ctx.strokeStyle = (M.theme && M.theme.border) || "#39ff14";\n    ctx.globalAlpha = 0.16 * pulse;'
  },
  {
    skipIf: "Euclid.drawScreen(",
    find: "  function drawScreen(ctx, vw, vh) {\n    if (!active) return;",
    replace: '  function drawScreen(ctx, vw, vh) {\n    if (!active) return;\n    if (cur && cur.survival && typeof Euclid !== "undefined") Euclid.drawScreen(ctx, vw, vh);'
  },
  {
    skipIf: "rollBonus(",
    find: "    LINK_DROPS: LINK_DROPS,\n    SENTRY_DROPS: SENTRY_DROPS,",
    replace: `    LINK_DROPS: LINK_DROPS,
    SENTRY_DROPS: SENTRY_DROPS,
    // length of the (only) wave in seconds when the raid has its own, else null
    duration() {
      return cur && cur.duration ? cur.duration : null;
    },
    // text of the wave timer in the HUD for a survival raid, else null
    label(wave, t) {
      if (!cur || !cur.survival) return null;
      const left = Math.max(0, Math.ceil(cur.duration - t));
      return "SURVIVE " + Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
    },
    // chance (0 to 1) that a kill pays double krept now, and the dice roll for it
    bonusChance(wave, t) {
      return cur && cur.bonus ? cur.bonus(wave, t) : 0;
    },
    rollBonus(wave, t) {
      const c = cur && cur.bonus ? cur.bonus(wave, t) : 0;
      return c > 0 && Math.random() < c;
    },`
  }
]);

// ---------------- main.js: hooks ----------------
edit("Tutorial/src/main.js", [
  {
    skipIf: "function waveDur()",
    find: "const WAVE_BREAK = 3;\n",
    replace: `const WAVE_BREAK = 3;

// how long the current wave lasts: 60 s, or the raid's own length (a survival raid)
function waveDur() {
  if (typeof Raid !== "undefined" && Raid.active) {
    const d = Raid.duration();
    if (d) return d;
  }
  return WAVE_DURATION;
}
`
  },
  {
    skipIf: "waveTime >= waveDur()",
    find: "    if (waveTime >= WAVE_DURATION) {",
    replace: "    if (waveTime >= waveDur()) {"
  },
  {
    skipIf: "Raid.label(wave, waveTime)",
    find: '    return "WAVE " + wave + " - " + Math.max(0, Math.ceil(WAVE_DURATION - waveTime)) + "s";',
    replace: '    const raidLabel = typeof Raid !== "undefined" && Raid.active ? Raid.label(wave, waveTime) : null;\n    if (raidLabel) return raidLabel;\n    return "WAVE " + wave + " - " + Math.max(0, Math.ceil(waveDur() - waveTime)) + "s";'
  },
  {
    skipIf: "Euclid.step(",
    find: 'function stepSpecial(b, dt, dx, dy, dist) {\n  if (b.kind === "link") {',
    replace: 'function stepSpecial(b, dt, dx, dy, dist) {\n  if (typeof Euclid !== "undefined" && Euclid.owns(b.kind)) {\n    Euclid.step(b, dt, dx, dy, dist);\n    return;\n  }\n  if (b.kind === "link") {'
  },
  {
    skipIf: "Euclid.draw(",
    find: 'function drawSpecial(b) {\n  if (b.kind === "link") {',
    replace: 'function drawSpecial(b) {\n  if (typeof Euclid !== "undefined" && Euclid.owns(b.kind)) {\n    Euclid.draw(ctx, b);\n    return;\n  }\n  if (b.kind === "link") {'
  },
  {
    skipIf: "Euclid.drops(",
    find: 'function dropTable(b) {\n  if (b.kind === "glitch") return GLITCH_DROPS;',
    replace: 'function dropTable(b) {\n  if (typeof Euclid !== "undefined" && Euclid.owns(b.kind)) return Euclid.drops(b);\n  if (b.kind === "glitch") return GLITCH_DROPS;'
  },
  {
    skipIf: "Raid.rollBonus(",
    find: `function onKill(b) {
  const k = rollKrept(dropTable(b));
  runKrept += k;
  if (b.kind && b.kind !== "bug") impact(b.x, b.y, b.color || "#ffffff", 12);
  if (floats.length < 40) {
    floats.push({ x: b.x, y: b.y - 8, text: "+" + k, t: 0.9 });
  }
}`,
    replace: `function onKill(b) {
  let k = rollKrept(dropTable(b));
  // raids: the harder the raid gets, the more likely a kill pays DOUBLE (see "bonus" in src/raid.js)
  const bonus = typeof Raid !== "undefined" && Raid.active && !(typeof Sandbox !== "undefined" && Sandbox.active) && Raid.rollBonus(wave, waveTime);
  if (bonus) k *= 2;
  runKrept += k;
  if (b.kind && b.kind !== "bug") impact(b.x, b.y, b.color || "#ffffff", 12);
  if (floats.length < 40) {
    if (bonus) floats.push({ x: b.x, y: b.y - 8, text: "x2  +" + k, t: 1.3, c: "#ffffff" });
    else floats.push({ x: b.x, y: b.y - 8, text: "+" + k, t: 0.9 });
  }
}`
  },
  {
    skipIf: "def.survival ?",
    find: '(opts.boss ? "boss " + opts.boss : "wave " + def.lastWave)',
    replace: '(opts.boss ? "boss " + opts.boss : def.survival ? "survived " + Math.round(def.duration / 60) + " min" : "wave " + def.lastWave)'
  }
]);

// ---------------- browser.js: the Raids page text for a survival raid ----------------
edit("Tutorial/src/os/apps/browser.js", [
  {
    skipIf: "r.survival",
    find: '(r.boss ? "Waves 1-" + r.lastWave + " + boss: " + (r.bossName || r.boss) + "." : "Waves 1-" + r.lastWave + " are open. The boss is coming soon.")',
    replace: '(r.survival ? "SURVIVAL: stay alive for " + Math.round(r.duration / 60) + " minutes. " + (r.boss ? "Then the boss: " + (r.bossName || r.boss) + "." : "The boss is coming soon.") : r.boss ? "Waves 1-" + r.lastWave + " + boss: " + (r.bossName || r.boss) + "." : "Waves 1-" + r.lastWave + " are open. The boss is coming soon.")'
  }
]);

// ---------------- sandbox.js: the 4 new enemies ----------------
edit("Tutorial/src/sandbox.js", [
  {
    skipIf: 'id: "vertex"',
    find: '    { id: "sentry", label: "SENTRY", spawn: () => Raid.spawnSentry() }\n  ];',
    replace: `    { id: "sentry", label: "SENTRY", spawn: () => Raid.spawnSentry() },
    { id: "vertex", label: "VERTEX", spawn: () => Euclid.spawnEnemy("vertex") },
    { id: "ortho", label: "ORTHO", spawn: () => Euclid.spawnEnemy("ortho") },
    { id: "radius", label: "RADIUS", spawn: () => Euclid.spawnEnemy("radius") },
    { id: "compass", label: "COMPASS", spawn: () => Euclid.spawnEnemy("compass") }
  ];`
  }
]);

// ---------------- PROJECT-MAP.md ----------------
edit("PROJECT-MAP.md", [
  {
    skipIf: "euclid.js",
    find: "- `raid.js`, `worm.js`, `maps.js` — raids, boss THE-WORM, maps (Sloume-A, The-Terminal = void)",
    replace: "- `raid.js`, `worm.js`, `maps.js` — raids, boss THE-WORM, maps (Sloume-A, Euclid's-rage, The-Terminal = void)\n- `euclid.js` — raid 2 (survival 5 min): spiked border, wall openings, enemies VERTEX / ORTHO / RADIUS / COMPASS, krept pay table"
  }
]);

// ---------------- version bump + write everything ----------------
if (failed) {
  console.error("\nNothing was changed. Send me this message.");
  process.exit(1);
}
fs.mkdirSync(BAK, { recursive: true });
for (const w of pending) {
  fs.writeFileSync(path.join(BAK, path.basename(w.file) + ".bak"), w.old);
  fs.writeFileSync(w.p, w.s);
  console.log("patched:", w.file);
}
(function bumpVersion() {
  const p = path.join(ROOT, "Tutorial/game.html");
  const s = fs.readFileSync(p, "utf8");
  const out = s.replace(/\?v=i1/g, "?v=j1");
  if (out !== s) fs.writeFileSync(p, out);
  console.log("game.html: ?v=j1");
})();
console.log("\nPatch j1 done. Run:  npx http-server -p 8080 -c-1   then open the Raids page in the Browser app.");
