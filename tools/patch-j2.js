// Patch j2: the boss EUCLID for raid "ch1-s2" (src/euclid-boss.js) + smarter enemies (src/euclid.js, comes in the zip).
// Run ONCE from the repo root, AFTER unzipping:   node tools/patch-j2.js
// Needs patch j1 to be applied before. Files it edits are saved first in archive/backup-j2/.
// If an anchor is not found it stops and says which one (nothing is changed then).
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const BAK = path.join(ROOT, "archive", "backup-j2");
let failed = false;
if (fs.existsSync(BAK)) {
  console.log("Patch j2 was already applied (archive/backup-j2 exists). Nothing to do.");
  process.exit(0);
}
if (!fs.existsSync(path.join(ROOT, "archive", "backup-j1"))) {
  console.error("Patch j1 is not applied yet (archive/backup-j1 is missing). Apply j1 first.");
  process.exit(1);
}
if (!fs.existsSync(path.join(ROOT, "Tutorial/src/euclid-boss.js"))) {
  console.error("Tutorial/src/euclid-boss.js is missing: unzip the j2 zip into the repo first.");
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

// ---------------- game.html: the new script ----------------
edit("Tutorial/game.html", [
  {
    skipIf: "src/euclid-boss.js",
    find: '<script src="src/euclid.js?v=j1" defer></script>',
    replace: '<script src="src/euclid.js?v=j1" defer></script>\n  <script src="src/euclid-boss.js?v=j1" defer></script>'
  }
]);

// ---------------- raid.js: the raid has a boss now ----------------
edit("Tutorial/src/raid.js", [
  {
    skipIf: '    boss: "euclid",\n    bossName: "EUCLID",',
    find: '    boss: null,\n    bossName: "EUCLID",\n    survival: true,',
    replace: '    boss: "euclid",\n    bossName: "EUCLID",\n    survival: true,'
  },
  {
    skipIf: "(the boss EUCLID: src/euclid-boss.js)",
    find: '  // come (not built yet: until then the raid ends when the last enemy is dead). To add the boss later: boss: "euclid".',
    replace: "  // come (the boss EUCLID: src/euclid-boss.js). After the fight the raid ends."
  }
]);

// ---------------- main.js: the boss hooks now go through RaidBoss (it picks THE-WORM or EUCLID) ----------------
const swaps = [
  ['  if (typeof Worm !== "undefined") Worm.reset();', '  if (typeof RaidBoss !== "undefined") RaidBoss.reset();'],
  ['  const wt = typeof Worm !== "undefined" ? Worm.target() : null;', '  const wt = typeof RaidBoss !== "undefined" ? RaidBoss.target() : null;'],
  ['    if (typeof Worm !== "undefined" && Worm.bulletHit(bl)) {', '    if (typeof RaidBoss !== "undefined" && RaidBoss.bulletHit(bl)) {'],
  ['  if (typeof Worm !== "undefined" && Worm.active()) return "BOSS: THE-WORM";', '  if (typeof RaidBoss !== "undefined" && RaidBoss.active()) return "BOSS: " + RaidBoss.name();'],
  ["        Worm.begin();\n", "        RaidBoss.begin();\n"],
  ['Raid.tick(typeof Worm !== "undefined" && Worm.frozen() ? 0 : dt);', 'Raid.tick(typeof RaidBoss !== "undefined" && RaidBoss.frozen() ? 0 : dt);'],
  ['freezeTime > 0 || (typeof Worm !== "undefined" && Worm.frozen()) ? 0', 'freezeTime > 0 || (typeof RaidBoss !== "undefined" && RaidBoss.frozen()) ? 0'],
  ['      if (typeof Worm !== "undefined" && Worm.cameraOwned()) Worm.updateCamera(dt, cam);', '      if (typeof RaidBoss !== "undefined" && RaidBoss.cameraOwned()) RaidBoss.updateCamera(dt, cam);'],
  ['    const wormFrozen = typeof Worm !== "undefined" && Worm.frozen();', '    const wormFrozen = typeof RaidBoss !== "undefined" && RaidBoss.frozen();'],
  ['    if (typeof Worm !== "undefined" && Worm.active()) Worm.update(dt);', '    if (typeof RaidBoss !== "undefined" && RaidBoss.active()) RaidBoss.update(dt);'],
  ['    const wsh = typeof Worm !== "undefined" ? Worm.shake() : null;', '    const wsh = typeof RaidBoss !== "undefined" ? RaidBoss.shake() : null;'],
  ['    const wz = typeof Worm !== "undefined" ? Worm.zoom() : 1;', '    const wz = typeof RaidBoss !== "undefined" ? RaidBoss.zoom() : 1;'],
  ['    if (typeof Worm !== "undefined") Worm.drawWorld(ctx, cam, width, height, elapsed);', '    if (typeof RaidBoss !== "undefined") RaidBoss.drawWorld(ctx, cam, width, height, elapsed);'],
  ['    if (typeof Worm !== "undefined") Worm.drawScreen(ctx, width, height);', '    if (typeof RaidBoss !== "undefined") RaidBoss.drawScreen(ctx, width, height);'],
  ['phase: typeof Worm !== "undefined" && Worm.bossMusic() ? "boss_worm" : wavePhase', 'phase: typeof RaidBoss !== "undefined" && RaidBoss.bossMusic() ? "boss_worm" : wavePhase']
];
edit(
  "Tutorial/src/main.js",
  swaps.map((x) => ({ skipIf: x[1], find: x[0], replace: x[1] }))
);

// ---------------- PROJECT-MAP.md ----------------
edit("PROJECT-MAP.md", [
  {
    skipIf: "euclid-boss.js",
    find: "- `euclid.js` — raid 2",
    replace: "- `euclid-boss.js` — boss EUCLID (rulers, 3 attacks, talking, ending) + RaidBoss (main.js calls it; it picks THE-WORM or EUCLID)\n- `euclid.js` — raid 2"
  }
]);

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
  const out = s.replace(/\?v=j1/g, "?v=j2");
  if (out !== s) fs.writeFileSync(p, out);
  console.log("game.html: ?v=j2");
})();
console.log("\nPatch j2 done. Run:  npx http-server -p 8080 -c-1   then play the second raid (5 minutes, then EUCLID).");
