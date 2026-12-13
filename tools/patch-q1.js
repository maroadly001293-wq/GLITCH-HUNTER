// Patch q1: Chapter 1 stage 4 "Dying Disk" (a huge round maze: find one file in 20 minutes, then escape in 5 while the disk collapses).
// Run ONCE from the repo root:   node tools/patch-q1.js
// Every file it edits is saved first in archive/backup-q1/. If an anchor is not found it stops and says which one
// (nothing is changed unless EVERY anchor is found: all or nothing).
// The new files src/disk.js and styles/disk.css come in the zip; this script only connects them to the existing files.
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const BAK = path.join(ROOT, "archive", "backup-q1");
let failed = false;
if (fs.existsSync(BAK)) {
  console.log("Patch q1 was already applied (archive/backup-q1 exists). Nothing to do.");
  process.exit(0);
}
for (const f of ["Tutorial/src/disk.js", "Tutorial/styles/disk.css"]) {
  if (!fs.existsSync(path.join(ROOT, f))) {
    console.error(f + " is missing: unzip the patch zip into the repo first.");
    process.exit(1);
  }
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

// ---------------- game.html: the new script + style, and a new ?v= so the phone does not use cached old files ----------------
(function () {
  const file = "Tutorial/game.html";
  const p = path.join(ROOT, file);
  const old = fs.readFileSync(p, "utf8");
  let s = old;
  if (s.indexOf("src/disk.js") === -1) {
    const a = '<script src="src/corebay.js?v=p1" defer></script>';
    if (s.split(a).length - 1 !== 1) {
      console.error("ANCHOR NOT FOUND in " + file + ":\n  " + a);
      failed = true;
      return;
    }
    s = s.replace(a, () => a + '\n  <script src="src/disk.js?v=p1" defer></script>');
  }
  if (s.indexOf("styles/disk.css") === -1) {
    const b = '<link rel="stylesheet" href="styles/partart.css?v=p1">';
    if (s.split(b).length - 1 !== 1) {
      console.error("ANCHOR NOT FOUND in " + file + ":\n  " + b);
      failed = true;
      return;
    }
    s = s.replace(b, () => b + '\n  <link rel="stylesheet" href="styles/disk.css?v=p1">');
  }
  s = s.split("?v=p1").join("?v=q1");
  if (s !== old) pending.push({ file: file, p: p, old: old, s: s });
})();

// ---------------- maps.js: the map Dying-Disk ----------------
(function () {
  const p = path.join(ROOT, "Tutorial/src/maps.js");
  const old = fs.readFileSync(p, "utf8");
  if (old.indexOf('id: "dying-disk"') !== -1) return;
  const add = `
// Dying-Disk: Chapter 1 (Regular Internet), stage 4. The map is only a big square: src/disk.js builds a NEW round maze
// inside it every run (the disk is a circle of radius 1700 in the middle) and fixes the start (the disk gate) itself.
GameMaps.register({
  id: "dying-disk",
  name: "Dying-Disk",
  type: "maze",
  width: 3600,
  height: 3600,
  start: { x: 1800, y: 3400 },
  entry: { side: "bottom", x: 1800 },
  walls: [],
  spawns: [{ x: 1800, y: 1500 }, { x: 1500, y: 1800 }, { x: 2100, y: 1800 }, { x: 1800, y: 2100 }]
});
`;
  pending.push({ file: "Tutorial/src/maps.js", p: p, old: old, s: old.replace(/\s*$/, "\n") + add });
})();

// ---------------- raid.js: the raid itself and the hooks ----------------
edit("Tutorial/src/raid.js", [
  {
    skipIf: 'RAIDS["ch1-s4"]',
    find: "  // Raid 1: every wave adds +10% chance of double krept (wave 1 = 0%, wave 6 = 50%)",
    replace: `  // Chapter 1, stage 4: THE DYING DISK. No enemies, no UI: only the joystick. src/disk.js builds a new round maze every run,
  // keeps its own clock (20:00, HACKER 15:00, then 5:00 to escape) and ends the raid itself. "duration" is only a huge
  // number so that the normal wave timer never ends the raid.
  RAIDS["ch1-s4"] = {
    id: "ch1-s4",
    chapter: 1,
    stage: 4,
    chapterName: "Regular Internet",
    stageName: "Dying Disk",
    mapId: "dying-disk",
    title: ["Chapter 1: Regular Internet", "...Dying Disk"],
    lastWave: 1,
    boss: null,
    disk: true,
    duration: 99999,
    doneText: "file recovered",
    blurb: "NO COMBAT. An old disk is dying: find ONE file in a huge maze before time runs out (20 min, HACKER 15 min), then escape in 5 min while it collapses. Reward: 20,000 krept.",
    waves: {
      1: { banner: "FIND THE FILE", speed: 1.0, maxBugs: () => 0, gap: () => 999, tiers: [1, 0, 0], specials: [] }
    }
  };
  // Raid 1: every wave adds +10% chance of double krept (wave 1 = 0%, wave 6 = 50%)`
  },
  {
    skipIf: "cur.disk ? { t: 0",
    find: "    intro = opts.skipIntro ? null : { t: 0, hit: false };",
    replace: "    intro = opts.skipIntro ? null : cur.disk ? { t: 0, hit: true, disk: true } : { t: 0, hit: false };"
  },
  {
    skipIf: "DiskMaze.begin(M)",
    find: '    if (cur.corebay && typeof CoreBay !== "undefined") CoreBay.begin(M);',
    replace: '    if (cur.corebay && typeof CoreBay !== "undefined") CoreBay.begin(M);\n    if (cur.disk && typeof DiskMaze !== "undefined") DiskMaze.begin(M);'
  },
  {
    skipIf: "DiskMaze.end()",
    find: '    if (typeof CoreBay !== "undefined") CoreBay.end();',
    replace: '    if (typeof CoreBay !== "undefined") CoreBay.end();\n    if (typeof DiskMaze !== "undefined") DiskMaze.end();'
  },
  {
    skipIf: "!(cur && cur.disk)) {",
    find: "    if (intro) {\n      player.x = M.entry.x;",
    replace: "    if (intro && !(cur && cur.disk)) {\n      player.x = M.entry.x;"
  },
  {
    skipIf: "DiskMaze.updateIntro(",
    find: "    const it = intro;\n    if (!it) return;\n    it.t += dt;",
    replace: `    const it = intro;
    if (!it) return;
    if (it.disk) {
      DiskMaze.updateIntro(dt, it, player, cam, vw, vh, () => {
        intro = null;
        blend = 0;
        ship.v = 0;
        if (onIntroDone) onIntroDone();
      });
      return;
    }
    it.t += dt;`
  },
  {
    skipIf: "DiskMaze.tick(",
    find: '    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.tick(dt, intro !== null);',
    replace: '    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.tick(dt, intro !== null);\n    if (cur && cur.disk && typeof DiskMaze !== "undefined") DiskMaze.tick(dt, intro !== null);'
  },
  {
    skipIf: "DiskMaze.collide(",
    find: "  function collide(o, rad) {\n    const R = rad || o.r || 10;",
    replace: '  function collide(o, rad) {\n    if (cur && cur.disk && typeof DiskMaze !== "undefined") {\n      DiskMaze.collide(o, rad || o.r || 10);\n      return;\n    }\n    const R = rad || o.r || 10;'
  },
  {
    skipIf: "DiskMaze.drawBack(",
    find: '    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.drawBack(ctx, cam, vw, vh, time);',
    replace: '    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.drawBack(ctx, cam, vw, vh, time);\n    if (cur && cur.disk && typeof DiskMaze !== "undefined") DiskMaze.drawBack(ctx, cam, vw, vh, time);'
  },
  {
    skipIf: "if (!(cur && cur.disk)) drawBorder",
    find: "    drawBorder(ctx, pulse);",
    replace: "    if (!(cur && cur.disk)) drawBorder(ctx, pulse);"
  },
  {
    skipIf: "DiskMaze.drawFront(",
    find: '    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.drawFront(ctx, cam, vw, vh, time);',
    replace: '    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.drawFront(ctx, cam, vw, vh, time);\n    if (cur && cur.disk && typeof DiskMaze !== "undefined") DiskMaze.drawFront(ctx, cam, vw, vh, time);'
  },
  {
    skipIf: "DiskMaze.drawScreen(",
    find: '    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.drawScreen(ctx, vw, vh);',
    replace: '    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.drawScreen(ctx, vw, vh);\n    if (cur && cur.disk && typeof DiskMaze !== "undefined") DiskMaze.drawScreen(ctx, vw, vh);'
  }
]);

// ---------------- main.js: music stays silent, the sandbox map, the text of the "raid cleared" message ----------------
edit("Tutorial/src/main.js", [
  {
    skipIf: "DiskMaze.silenceMusic()",
    find: "Music.update({ mode: mode, paused: paused,",
    replace: 'Music.update({ mode: typeof DiskMaze !== "undefined" && DiskMaze.silenceMusic() ? "disk" : mode, paused: paused,'
  },
  {
    skipIf: 'id: "disk"',
    find: '  { id: "corebay", name: "CORE-BAY", raid: "ch1-s3" }\n];',
    replace: '  { id: "corebay", name: "CORE-BAY", raid: "ch1-s3" },\n  { id: "disk", name: "DYING-DISK", raid: "ch1-s4" }\n];'
  },
  {
    skipIf: "def.doneText",
    find: '(opts.boss ? "boss " + opts.boss : def.survival ? "survived "',
    replace: '(opts.boss ? "boss " + opts.boss : def.doneText ? def.doneText : def.survival ? "survived "'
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
console.log("Patch q1 applied. Files changed: " + pending.map((f) => f.file).join(", "));
console.log("Backups: archive/backup-q1/   (to undo: copy them back, or use the git tag you made before)");
