// Patch o1: Chapter 1 stage 3 "Core-Bay" (defend the Core, 4 new enemies, boss OVERWRITE, the shockwave).
// Run ONCE from the repo root:   node tools/patch-o1.js
// Every file it edits is saved first in archive/backup-o1/. If an anchor is not found it stops and says which one
// (nothing is changed unless EVERY anchor is found: all or nothing).
// The new file src/corebay.js comes in the zip; this script only connects it to the existing files.
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const BAK = path.join(ROOT, "archive", "backup-o1");
let failed = false;
if (fs.existsSync(BAK)) {
  console.log("Patch o1 was already applied (archive/backup-o1 exists). Nothing to do.");
  process.exit(0);
}
if (!fs.existsSync(path.join(ROOT, "Tutorial/src/corebay.js"))) {
  console.error("Tutorial/src/corebay.js is missing: unzip the patch zip into the repo first.");
  process.exit(1);
}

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

// ---------------- game.html: the new script, and a new ?v= so the phone does not use cached old files ----------------
(function () {
  const file = "Tutorial/game.html";
  const p = path.join(ROOT, file);
  const old = fs.readFileSync(p, "utf8");
  let s = old;
  if (s.indexOf("src/corebay.js") === -1) {
    const a = '<script src="src/euclid-boss.js?v=m1" defer></script>';
    if (s.split(a).length - 1 !== 1) {
      console.error("ANCHOR NOT FOUND in " + file + ":\n  " + a);
      failed = true;
      return;
    }
    s = s.replace(a, () => a + '\n  <script src="src/corebay.js?v=m1" defer></script>');
  }
  s = s.split("?v=m1").join("?v=o1");
  if (s !== old) pending.push({ file: file, p: p, old: old, s: s });
})();

// ---------------- maps.js: the map Core-Bay ----------------
(function () {
  const p = path.join(ROOT, "Tutorial/src/maps.js");
  const old = fs.readFileSync(p, "utf8");
  if (old.indexOf('id: "core-bay"') !== -1) return;
  const add = `
// Core-Bay: Chapter 1 (Regular Internet), stage 3. The Core (the one that broke in the tutorial) stands in the
// middle as a solid circle: nothing passes through it. Four pylons around it are cover. The raid logic is in src/corebay.js.
GameMaps.register({
  id: "core-bay",
  name: "Core-Bay",
  type: "closed",
  width: 1700,
  height: 1700,
  start: { x: 850, y: 1580 },
  entry: { side: "bottom", x: 850 },
  core: { x: 850, y: 850, r: 62 },
  walls: [
    { t: "circle", x: 850, y: 850, r: 62, core: true },
    { t: "rect", x: 330, y: 330, w: 150, h: 150 },
    { t: "rect", x: 1220, y: 330, w: 150, h: 150 },
    { t: "rect", x: 330, y: 1220, w: 150, h: 150 },
    { t: "rect", x: 1220, y: 1220, w: 150, h: 150 }
  ],
  spawns: [
    { x: 150, y: 150 }, { x: 850, y: 60 }, { x: 1550, y: 150 },
    { x: 60, y: 850 }, { x: 1640, y: 850 },
    { x: 150, y: 1550 }, { x: 1550, y: 1550 },
    { x: 60, y: 450 }, { x: 60, y: 1250 }, { x: 1640, y: 450 }, { x: 1640, y: 1250 },
    { x: 450, y: 60 }, { x: 1250, y: 60 }
  ]
});
`;
  pending.push({ file: "Tutorial/src/maps.js", p: p, old: old, s: old.replace(/\s*$/, "\n") + add });
})();

// ---------------- raid.js: the raid itself and the hooks ----------------
edit("Tutorial/src/raid.js", [
  {
    skipIf: 'RAIDS["ch1-s3"]',
    find: "  // Raid 1: every wave adds +10% chance of double krept (wave 1 = 0%, wave 6 = 50%)",
    replace: `  // Chapter 1, stage 3: DEFEND THE CORE. One long "wave" (duration = seconds of repair at x1.0 speed). No normal bugs:
  // src/corebay.js sends its own enemies. The repair speed changes with the ships alive, so the real time differs.
  // The boss OVERWRITE comes at 82% of the repair; when it falls the Core fires the shockwave and the raid ends.
  RAIDS["ch1-s3"] = {
    id: "ch1-s3",
    chapter: 1,
    stage: 3,
    chapterName: "Regular Internet",
    stageName: "Core-Bay",
    mapId: "core-bay",
    title: ["Chapter 1: Regular Internet", "...Core-Bay"],
    lastWave: 1,
    boss: "overwrite",
    bossName: "OVERWRITE",
    survival: true,
    corebay: true,
    duration: 270,
    blurb: "DEFEND THE CORE: protect it and the small repair ships until the repair is complete. Then the boss: OVERWRITE.",
    // chance that a kill pays DOUBLE krept: +5% every 25 s of repair (60% at the end)
    bonus: (wave, t) => Math.min(0.6, Math.floor(t / 25) * 0.05),
    waves: {
      1: { banner: "DEFEND THE CORE", speed: 1.0, maxBugs: () => 0, gap: () => 999, tiers: [1, 0, 0], specials: [] }
    }
  };
  // Raid 1: every wave adds +10% chance of double krept (wave 1 = 0%, wave 6 = 50%)`
  },
  {
    skipIf: "CoreBay.begin(M)",
    find: '    if (cur.survival && typeof Euclid !== "undefined") Euclid.begin(M);',
    replace: '    if (cur.survival && !cur.corebay && typeof Euclid !== "undefined") Euclid.begin(M);\n    if (cur.corebay && typeof CoreBay !== "undefined") CoreBay.begin(M);'
  },
  {
    skipIf: "CoreBay.end()",
    find: '    if (typeof Euclid !== "undefined") Euclid.end();',
    replace: '    if (typeof Euclid !== "undefined") Euclid.end();\n    if (typeof CoreBay !== "undefined") CoreBay.end();'
  },
  {
    skipIf: "CoreBay.tick(",
    find: '    if (cur && cur.survival && typeof Euclid !== "undefined") Euclid.tick(dt, intro !== null);',
    replace: '    if (cur && cur.survival && !cur.corebay && typeof Euclid !== "undefined") Euclid.tick(dt, intro !== null);\n    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.tick(dt, intro !== null);'
  },
  {
    skipIf: "CoreBay.drawBack(",
    find: '    if (cur && cur.survival && typeof Euclid !== "undefined") Euclid.drawBack(ctx, cam, vw, vh, time);',
    replace: '    if (cur && cur.survival && !cur.corebay && typeof Euclid !== "undefined") Euclid.drawBack(ctx, cam, vw, vh, time);\n    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.drawBack(ctx, cam, vw, vh, time);'
  },
  {
    skipIf: "CoreBay.drawFront(",
    find: '    if (cur && cur.survival && typeof Euclid !== "undefined") Euclid.drawFront(ctx, cam, vw, vh, time);',
    replace: '    if (cur && cur.survival && !cur.corebay && typeof Euclid !== "undefined") Euclid.drawFront(ctx, cam, vw, vh, time);\n    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.drawFront(ctx, cam, vw, vh, time);'
  },
  {
    skipIf: "CoreBay.drawScreen(",
    find: '    if (cur && cur.survival && typeof Euclid !== "undefined") Euclid.drawScreen(ctx, vw, vh);',
    replace: '    if (cur && cur.survival && !cur.corebay && typeof Euclid !== "undefined") Euclid.drawScreen(ctx, vw, vh);\n    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.drawScreen(ctx, vw, vh);'
  },
  {
    skipIf: "CoreBay.label(",
    find: "      if (!cur || !cur.survival) return null;",
    replace: '      if (cur && cur.corebay && typeof CoreBay !== "undefined") return CoreBay.label();\n      if (!cur || !cur.survival) return null;'
  }
]);

// ---------------- main.js: the enemies, the hurt freeze, the sandbox map ----------------
edit("Tutorial/src/main.js", [
  {
    skipIf: "CoreBay.frozen()",
    find: '  if (typeof EuclidBoss !== "undefined" && EuclidBoss.frozen()) return;',
    replace: '  if (typeof EuclidBoss !== "undefined" && EuclidBoss.frozen()) return;\n  if (typeof CoreBay !== "undefined" && CoreBay.frozen()) return;'
  },
  {
    skipIf: "CoreBay.drops(b)",
    find: '  if (typeof Euclid !== "undefined" && Euclid.owns(b.kind)) return Euclid.drops(b);',
    replace: '  if (typeof CoreBay !== "undefined" && CoreBay.owns(b.kind)) return CoreBay.drops(b);\n  if (typeof Euclid !== "undefined" && Euclid.owns(b.kind)) return Euclid.drops(b);'
  },
  {
    skipIf: "CoreBay.step(",
    find: '  if (typeof Euclid !== "undefined" && Euclid.owns(b.kind)) {\n    Euclid.step(b, dt, dx, dy, dist);\n    return;\n  }',
    replace: '  if (typeof CoreBay !== "undefined" && CoreBay.owns(b.kind)) {\n    CoreBay.step(b, dt, dx, dy, dist);\n    return;\n  }\n  if (typeof Euclid !== "undefined" && Euclid.owns(b.kind)) {\n    Euclid.step(b, dt, dx, dy, dist);\n    return;\n  }'
  },
  {
    skipIf: "CoreBay.draw(",
    find: '  if (typeof Euclid !== "undefined" && Euclid.owns(b.kind)) {\n    Euclid.draw(ctx, b);\n    return;\n  }',
    replace: '  if (typeof CoreBay !== "undefined" && CoreBay.owns(b.kind)) {\n    CoreBay.draw(ctx, b);\n    return;\n  }\n  if (typeof Euclid !== "undefined" && Euclid.owns(b.kind)) {\n    Euclid.draw(ctx, b);\n    return;\n  }'
  },
  {
    skipIf: 'id: "corebay"',
    find: '  { id: "euclid", name: "EUCLID\'S-RAGE", raid: "ch1-s2" }\n];',
    replace: '  { id: "euclid", name: "EUCLID\'S-RAGE", raid: "ch1-s2" },\n  { id: "corebay", name: "CORE-BAY", raid: "ch1-s3" }\n];'
  }
]);

// ---------------- sandbox.js: the 4 enemies and the boss card ----------------
edit("Tutorial/src/sandbox.js", [
  {
    skipIf: 'id: "leech"',
    find: '    { id: "compass", label: "COMPASS", raid: true, spawn: () => Euclid.spawnEnemy("compass") }\n  ];',
    replace: '    { id: "compass", label: "COMPASS", raid: true, spawn: () => Euclid.spawnEnemy("compass") },\n    { id: "leech", label: "LEECH", raid: true, spawn: () => CoreBay.spawnEnemy("leech") },\n    { id: "splicer", label: "SPLICER", raid: true, spawn: () => CoreBay.spawnEnemy("splicer") },\n    { id: "trojan", label: "TROJAN", raid: true, spawn: () => CoreBay.spawnEnemy("trojan") },\n    { id: "breaker", label: "RAM-BREAKER", raid: true, spawn: () => CoreBay.spawnEnemy("breaker") }\n  ];'
  },
  {
    skipIf: 'id: "raid3"',
    find: '    { id: "raid2", title: "EUCLID\'S RAGE", kinds: ["vertex", "ortho", "radius", "compass"] }\n  ];',
    replace: '    { id: "raid2", title: "EUCLID\'S RAGE", kinds: ["vertex", "ortho", "radius", "compass"] },\n    { id: "raid3", title: "CORE-BAY", kinds: ["leech", "splicer", "trojan", "breaker"] }\n  ];'
  },
  {
    skipIf: "raid3: false",
    find: "  let openGroup = { raid1: false, raid2: false };",
    replace: "  let openGroup = { raid1: false, raid2: false, raid3: false };"
  },
  {
    skipIf: "CoreBay.pic()",
    find: '    panel.appendChild(bossCard(euclidPic(), "EUCLID", "EUCLID\'S-RAGE", () => fightOn("euclid", sandboxEuclid)));',
    replace: '    panel.appendChild(bossCard(euclidPic(), "EUCLID", "EUCLID\'S-RAGE", () => fightOn("euclid", sandboxEuclid)));\n    panel.appendChild(bossCard(CoreBay.pic(), "OVERWRITE", "CORE-BAY", () => fightOn("corebay", CoreBay.sandboxBoss)));'
  }
]);

// ---------------- gallery.js: OVERWRITE gets its photo ----------------
edit("Tutorial/src/os/apps/gallery.js", [
  {
    skipIf: 'id: "overwrite"',
    find: '      { id: "euclid", name: "EUCLID", raid: "ch1-s2", where: "Chapter 1 - Euclid\'s Rage", draw: drawEuclid }\n    ];',
    replace: '      { id: "euclid", name: "EUCLID", raid: "ch1-s2", where: "Chapter 1 - Euclid\'s Rage", draw: drawEuclid },\n      { id: "overwrite", name: "OVERWRITE", raid: "ch1-s3", where: "Chapter 1 - Core-Bay", draw: drawOverwrite }\n    ];\n\n    function drawOverwrite(g, w, h) {\n      g.fillStyle = "#080202";\n      g.strokeStyle = "#ff3b30";\n      g.lineWidth = 3;\n      g.fillRect(w * 0.12, h * 0.2, w * 0.76, h * 0.6);\n      g.strokeRect(w * 0.12, h * 0.2, w * 0.76, h * 0.6);\n      g.fillStyle = "#ff3b30";\n      g.fillRect(w * 0.12, h * 0.2, w * 0.76, h * 0.14);\n      g.font = "bold 9px monospace";\n      g.fillText("> rm -rf core", w * 0.18, h * 0.5);\n      g.fillText("> write 0x0", w * 0.18, h * 0.64);\n      g.fillRect(w * 0.18, h * 0.68, 6, 8);\n    }'
  }
]);

// ---------------- browser.js: the description of this raid ----------------
edit("Tutorial/src/os/apps/browser.js", [
  {
    skipIf: "r.blurb ?",
    find: '(r.survival ? "SURVIVAL: stay alive for "',
    replace: '(r.blurb ? r.blurb : r.survival ? "SURVIVAL: stay alive for "'
  }
]);

// ---------------- all or nothing ----------------
if (failed) {
  console.error("\nNothing was changed. Tell Claude which anchor failed.");
  process.exit(1);
}
fs.mkdirSync(BAK, { recursive: true });
for (const f of pending) {
  const dest = path.join(BAK, f.file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, f.old);
}
for (const f of pending) fs.writeFileSync(f.p, f.s);
console.log("Patch o1 applied. Files changed: " + pending.map((f) => f.file).join(", "));
console.log("Backups: archive/backup-o1/   (to undo: copy them back, or use the git tag you made before)");
