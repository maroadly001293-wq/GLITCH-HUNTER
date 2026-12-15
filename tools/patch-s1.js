// Patch s1: Chapter 1 stage 5 "THE-HAKER" (the last fight of the demo) + the Arabic language (Start menu > Language).
// Run ONCE from the repo root:   node tools/patch-s1.js
// Every file it edits is saved first in archive/backup-s1/. If an anchor is not found it stops and says which one
// (nothing is changed unless EVERY anchor is found: all or nothing).
// The new files (Tutorial/src/haker.js, Tutorial/src/lang.js, Tutorial/styles/haker.css, Tutorial/assets/haker/*) come in the zip;
// this script only connects them to the existing files.
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const BAK = path.join(ROOT, "archive", "backup-s1");
let failed = false;
if (fs.existsSync(BAK)) {
  console.log("Patch s1 was already applied (archive/backup-s1 exists). Nothing to do.");
  process.exit(0);
}
for (const f of ["Tutorial/src/haker.js", "Tutorial/src/lang.js", "Tutorial/styles/haker.css", "Tutorial/assets/haker/spritev-mask.png", "Tutorial/assets/haker/with-love.jpg"]) {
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
    const want = e.count || 1;
    if (n !== want) {
      console.error("ANCHOR " + (n ? "FOUND " + n + " TIMES (wanted " + want + ")" : "NOT FOUND") + " in " + file + ":\n  " + e.find.split("\n")[0]);
      failed = true;
      return;
    }
    s = s.split(e.find).join(e.replace);
  }
  if (s !== old) pending.push({ file: file, p: p, old: old, s: s });
}
const T = "Tutorial/";

// ---------------- game.html: lang.js first, haker.js after disk.js, the style, and a new ?v= (phone cache) ----------------
(function () {
  const file = T + "game.html";
  const p = path.join(ROOT, file);
  const old = fs.readFileSync(p, "utf8");
  let s = old;
  if (s.indexOf("src/haker.js") === -1) {
    const a = s.match(/<script src="src\/disk\.js\?v=[a-z0-9]+" defer><\/script>/);
    const b = s.match(/<link rel="stylesheet" href="styles\/disk\.css\?v=[a-z0-9]+">/);
    const c = s.match(/<script src="src\/player\/ships\.js\?v=[a-z0-9]+" defer><\/script>/);
    if (!a || !b || !c) {
      console.error("ANCHOR NOT FOUND in " + file + " (disk.js / disk.css / ships.js line)");
      failed = true;
      return;
    }
    s = s.replace(a[0], () => a[0] + '\n  <script src="src/haker.js?v=s1" defer></script>');
    s = s.replace(b[0], () => b[0] + '\n  <link rel="stylesheet" href="styles/haker.css?v=s1">');
    s = s.replace(c[0], () => '<script src="src/lang.js?v=s1" defer></script>\n  ' + c[0]);
  }
  s = s.replace(/\?v=[a-z]\d/g, "?v=s1");
  if (s !== old) pending.push({ file: file, p: p, old: old, s: s });
})();

// ---------------- maps.js: the map Haker-Hall ----------------
(function () {
  const p = path.join(ROOT, T + "src/maps.js");
  const old = fs.readFileSync(p, "utf8");
  if (old.indexOf('id: "haker-hall"') !== -1) return;
  const add = `
// Haker-Hall: Chapter 1 (Regular Internet), stage 5 (THE-HAKER). A huge hall with a few pillars: the swarm fights here.
// For the boss fight src/haker.js clears the pillars and builds new cover every attack (the map "keeps changing").
GameMaps.register({
  id: "haker-hall",
  name: "Haker-Hall",
  type: "closed",
  width: 2600,
  height: 2200,
  start: { x: 1300, y: 2078 },
  entry: { side: "bottom", x: 1300 },
  walls: [
    { t: "circle", x: 700, y: 600, r: 90 },
    { t: "circle", x: 1900, y: 600, r: 90 },
    { t: "rect", x: 1150, y: 950, w: 300, h: 160 },
    { t: "circle", x: 450, y: 1400, r: 70 },
    { t: "circle", x: 2150, y: 1400, r: 70 },
    { t: "rect", x: 780, y: 1560, w: 160, h: 160 },
    { t: "rect", x: 1660, y: 1560, w: 160, h: 160 }
  ],
  spawns: [
    { x: 150, y: 150 }, { x: 1300, y: 80 }, { x: 2450, y: 150 },
    { x: 80, y: 700 }, { x: 80, y: 1200 }, { x: 80, y: 1700 },
    { x: 2520, y: 700 }, { x: 2520, y: 1200 }, { x: 2520, y: 1700 },
    { x: 300, y: 2100 }, { x: 2300, y: 2100 }, { x: 1300, y: 600 }, { x: 600, y: 1000 }, { x: 2000, y: 1000 }
  ]
});
`;
  pending.push({ file: T + "src/maps.js", p: p, old: old, s: old.replace(/\s*$/, "\n") + add });
})();

// ---------------- raid.js ----------------
edit(T + "src/raid.js", [
  {
    skipIf: 'RAIDS["ch1-s5"]',
    find: "  // Raid 1: every wave adds +10% chance of double krept (wave 1 = 0%, wave 6 = 50%)",
    replace: `  // Chapter 1, stage 5: THE-HAKER, the last fight of the demo. One "wave" of \\"duration\\" seconds: the SWARM (src/haker.js sends
  // hundreds of simple shapes), then everything freezes (STOP!!!...) and the boss THE-HAKER / "Spritev" comes. ONE difficulty only.
  RAIDS["ch1-s5"] = {
    id: "ch1-s5",
    chapter: 1,
    stage: 5,
    chapterName: "Regular Internet",
    stageName: "THE-HAKER",
    mapId: "haker-hall",
    title: ["Chapter 1: Regular Internet", "...THE-HAKER"],
    lastWave: 1,
    boss: "spritev",
    bossName: "THE-HAKER",
    survival: true,
    haker: true,
    single: true,
    duration: 75,
    blurb: "THE HALL OF THE HAKER: a huge swarm of simple shapes, then the boss THE-HAKER (\\"Spritev\\"). One difficulty. Reward: 200,000 krept.",
    bonus: (wave, t) => Math.min(0.5, Math.floor(t / 10) * 0.05),
    waves: {
      1: { banner: "THE SWARM", speed: 1.0, maxBugs: () => 0, gap: () => 999, tiers: [1, 0, 0], specials: [] }
    }
  };
  // Raid 1: every wave adds +10% chance of double krept (wave 1 = 0%, wave 6 = 50%)`
  },
  // the Euclid survival code must not run in this raid
  { skipIf: "!cur.haker", count: 5, find: "cur.survival && !cur.corebay &&", replace: "cur.survival && !cur.corebay && !cur.haker &&" },
  {
    skipIf: "Haker.begin(M)",
    find: '    if (cur.disk && typeof DiskMaze !== "undefined") DiskMaze.begin(M);',
    replace: '    if (cur.disk && typeof DiskMaze !== "undefined") DiskMaze.begin(M);\n    if (cur.haker && typeof Haker !== "undefined") Haker.begin(M);'
  },
  {
    skipIf: "Haker.end()",
    find: '    if (typeof DiskMaze !== "undefined") DiskMaze.end();',
    replace: '    if (typeof DiskMaze !== "undefined") DiskMaze.end();\n    if (typeof Haker !== "undefined") Haker.end();'
  },
  {
    skipIf: "Haker.tick(",
    find: '    if (cur && cur.disk && typeof DiskMaze !== "undefined") DiskMaze.tick(dt, intro !== null);',
    replace: '    if (cur && cur.disk && typeof DiskMaze !== "undefined") DiskMaze.tick(dt, intro !== null);\n    if (cur && cur.haker && typeof Haker !== "undefined") Haker.tick(dt, intro !== null);'
  },
  {
    skipIf: "Haker.drawBack(",
    find: '    if (cur && cur.disk && typeof DiskMaze !== "undefined") DiskMaze.drawBack(ctx, cam, vw, vh, time);',
    replace: '    if (cur && cur.disk && typeof DiskMaze !== "undefined") DiskMaze.drawBack(ctx, cam, vw, vh, time);\n    if (cur && cur.haker && typeof Haker !== "undefined") Haker.drawBack(ctx, cam, vw, vh, time);'
  }
]);

// ---------------- main.js ----------------
edit(T + "src/main.js", [
  {
    skipIf: "Haker.frozen()",
    find: '  if (typeof CoreBay !== "undefined" && CoreBay.frozen()) return;\n  const ramBefore = ram;',
    replace: '  if (typeof CoreBay !== "undefined" && CoreBay.frozen()) return;\n  if (typeof Haker !== "undefined" && Haker.frozen()) return;\n  const ramBefore = ram;'
  },
  {
    skipIf: "Haker.drops(b)",
    find: '  if (typeof CoreBay !== "undefined" && CoreBay.owns(b.kind)) return CoreBay.drops(b);',
    replace: '  if (typeof Haker !== "undefined" && Haker.owns(b.kind)) return Haker.drops(b);\n  if (typeof CoreBay !== "undefined" && CoreBay.owns(b.kind)) return CoreBay.drops(b);'
  },
  {
    skipIf: "Haker.step(b",
    find: "function stepSpecial(b, dt, dx, dy, dist) {\n",
    replace: "function stepSpecial(b, dt, dx, dy, dist) {\n  if (typeof Haker !== \"undefined\" && Haker.owns(b.kind)) {\n    Haker.step(b, dt, dx, dy, dist);\n    return;\n  }\n"
  },
  {
    skipIf: "Haker.draw(ctx, b)",
    find: "function drawSpecial(b) {\n",
    replace: "function drawSpecial(b) {\n  if (typeof Haker !== \"undefined\" && Haker.owns(b.kind)) {\n    Haker.draw(ctx, b);\n    return;\n  }\n"
  },
  {
    skipIf: "Haker.shipTint()",
    find: "      : ship.color;\n  ctx.shadowColor = shipColor;",
    replace: '      : (typeof Haker !== "undefined" && Haker.shipTint()) || ship.color;\n  ctx.shadowColor = shipColor;'
  },
  {
    skipIf: 'id: "haker"',
    find: '  { id: "disk", name: "DYING-DISK", raid: "ch1-s4" }\n];',
    replace: '  { id: "disk", name: "DYING-DISK", raid: "ch1-s4" },\n  { id: "haker", name: "HAKER-HALL", raid: "ch1-s5" }\n];'
  }
]);

// ---------------- euclid-boss.js: his sentences follow the game language ----------------
edit(T + "src/euclid-boss.js", [
  {
    skipIf: "Lang.get()",
    find: "    return e[CFG.lang] || e.en;",
    replace: '    return e[typeof Lang !== "undefined" ? Lang.get() : CFG.lang] || e.en;'
  }
]);

// ---------------- sandbox.js: the swarm shapes and the boss card ----------------
edit(T + "src/sandbox.js", [
  {
    skipIf: 'id: "hkq"',
    find: '    { id: "breaker", label: "RAM-BREAKER", raid: true, spawn: () => CoreBay.spawnEnemy("breaker") }\n  ];',
    replace: '    { id: "breaker", label: "RAM-BREAKER", raid: true, spawn: () => CoreBay.spawnEnemy("breaker") },\n    { id: "hkq", label: "SQUARE", raid: true, spawn: () => Haker.spawnEnemy("hkq") },\n    { id: "hkc", label: "CIRCLE", raid: true, spawn: () => Haker.spawnEnemy("hkc") },\n    { id: "hkt", label: "TRIANGLE", raid: true, spawn: () => Haker.spawnEnemy("hkt") }\n  ];'
  },
  {
    skipIf: 'id: "raid5"',
    find: '    { id: "raid3", title: "CORE-BAY", kinds: ["leech", "splicer", "trojan", "breaker"] }\n  ];',
    replace: '    { id: "raid3", title: "CORE-BAY", kinds: ["leech", "splicer", "trojan", "breaker"] },\n    { id: "raid5", title: "THE-HAKER SWARM", kinds: ["hkq", "hkc", "hkt"] }\n  ];'
  },
  { skipIf: "raid5: false", find: "let openGroup = { raid1: false, raid2: false, raid3: false };", replace: "let openGroup = { raid1: false, raid2: false, raid3: false, raid5: false };" },
  {
    skipIf: "Haker.sandboxBoss",
    find: '    panel.appendChild(bossCard(CoreBay.pic(), "OVERWRITE", "CORE-BAY", () => fightOn("corebay", CoreBay.sandboxBoss)));',
    replace: '    panel.appendChild(bossCard(CoreBay.pic(), "OVERWRITE", "CORE-BAY", () => fightOn("corebay", CoreBay.sandboxBoss)));\n    panel.appendChild(bossCard(Haker.pic(), "THE-HAKER", "HAKER-HALL", () => fightOn("haker", Haker.sandboxBoss)));'
  }
]);

// ---------------- gallery.js: the photo of THE-HAKER ----------------
edit(T + "src/os/apps/gallery.js", [
  {
    skipIf: '"the-haker"',
    find: '      { id: "overwrite", name: "OVERWRITE", raid: "ch1-s3", where: "Chapter 1 - Core-Bay", draw: drawOverwrite }',
    replace: '      { id: "overwrite", name: "OVERWRITE", raid: "ch1-s3", where: "Chapter 1 - Core-Bay", draw: drawOverwrite },\n      { id: "the-haker", name: "THE-HAKER", raid: "ch1-s5", where: "Chapter 1 - Haker-Hall", draw: (g, w, h) => Haker.drawPhoto(g, w, h) }'
  }
]);

// ---------------- browser.js: one difficulty for stage 5 + Arabic texts on the raid cards ----------------
edit(T + "src/os/apps/browser.js", [
  {
    skipIf: "r.single ?",
    find: "  Difficulty.ORDER.forEach(function (lv) {",
    replace: '  (r.single ? ["normal"] : Difficulty.ORDER).forEach(function (lv) {'
  },
  {
    skipIf: "r.single) {",
    find: "    const L = Difficulty.info(lv);\n    info.textContent =",
    replace: '    const L = Difficulty.info(lv);\n    if (r.single) {\n      info.textContent = Lang.t("ONE DIFFICULTY. No multipliers: this is the last fight of the demo.");\n      return;\n    }\n    info.textContent ='
  },
  {
    skipIf: 'Lang.t("Stage")',
    find: 'inner.appendChild(b.el("b", "", "Stage " + r.stage + " - " + r.stageName));',
    replace: 'inner.appendChild(b.el("b", "", Lang.t("Stage") + " " + r.stage + " - " + Lang.t(r.stageName)));'
  },
  {
    skipIf: 'Lang.t("Map:")',
    find: 'inner.appendChild(b.el("div", "", "Map: " + r.mapName));',
    replace: 'inner.appendChild(b.el("div", "", Lang.t("Map:") + " " + Lang.t(r.mapName)));'
  },
  { skipIf: "Lang.t(r.blurb)", find: "(r.blurb ? r.blurb :", replace: "(r.blurb ? Lang.t(r.blurb) :" },
  {
    skipIf: "Lang.t(L.name)",
    find: '(ok ? "" : "\\uD83D\\uDD12 ") + L.name + (done',
    replace: '(ok ? "" : "\\uD83D\\uDD12 ") + Lang.t(L.name) + (done'
  },
  {
    skipIf: 'Lang.t("ENTER RAID")',
    find: '"ENTER RAID" + (sel === "normal"',
    replace: 'Lang.t("ENTER RAID") + (sel === "normal"'
  },
  {
    skipIf: 'Lang.t("Finish it on any',
    find: '"Finish it on any difficulty to open the next raid."',
    replace: 'Lang.t("Finish it on any difficulty to open the next raid.")'
  },
  { skipIf: 'Lang.t("Raid center")', find: 'b.el("div", "br-h", "Raid center")', replace: 'b.el("div", "br-h", Lang.t("Raid center"))' },
  {
    skipIf: 'Lang.t("Chapter")',
    find: '(open ? "v " : "> ") + "Chapter " + n + ": " + ch.name',
    replace: '(open ? "v " : "> ") + Lang.t("Chapter") + " " + n + ": " + Lang.t(ch.name)'
  },
  {
    skipIf: 'Lang.t("raids")',
    find: 'ch.list.length + " raids" + (open ? "" : "  -  tap to open")',
    replace: 'ch.list.length + " " + Lang.t("raids") + (open ? "" : "  -  " + Lang.t("tap to open"))'
  },
  { skipIf: 'Lang.t("Coming soon")', count: 2, find: 'b.el("div", "br-soon", "Coming soon")', replace: 'b.el("div", "br-soon", Lang.t("Coming soon"))' }
]);

// ---------------- desktop.js: Start menu > Language (English <-> Arabic) ----------------
edit(T + "src/os/desktop.js", [
  { skipIf: "Lang.t(ic.label)", find: "      label.textContent = ic.label;", replace: "      label.textContent = Lang.t(ic.label);" },
  {
    skipIf: "Lang.t(def.title)",
    find: '    el.querySelector(".os-wtitle").textContent = def.title;',
    replace: '    el.querySelector(".os-wtitle").textContent = Lang.t(def.title);'
  },
  { skipIf: "tab.textContent = Lang.t", find: "    tab.textContent = def.title;", replace: "    tab.textContent = Lang.t(def.title);" },
  {
    skipIf: "name.textContent = Lang.t(def.title)",
    find: "      name.textContent = def.title;\n      row.appendChild(pic);",
    replace: "      name.textContent = Lang.t(def.title);\n      row.appendChild(pic);"
  },
  { skipIf: 'Lang.t("LOCKED")', find: '        tag.textContent = "LOCKED";', replace: '        tag.textContent = Lang.t("LOCKED");' },
  {
    skipIf: 'Lang.t("Control")',
    find: '    cName.textContent = "Control: " + (ctrl === "touch" ? "Touch" : "Ship");',
    replace: '    cName.textContent = Lang.t("Control") + ": " + Lang.t(ctrl === "touch" ? "Touch" : "Ship");'
  },
  {
    skipIf: "lRow",
    find: '    mark(cRow, () => askConfirm("control"));\n    menuEl.appendChild(cRow);\n',
    replace: `    mark(cRow, () => askConfirm("control"));
    menuEl.appendChild(cRow);

    // Language: tap to switch English <-> Arabic (saved). The menu and the icon names are rebuilt at once.
    const lRow = document.createElement("div");
    lRow.className = "os-sm-row";
    const lPic = document.createElement("i");
    lPic.textContent = "\\u06A9";
    const lName = document.createElement("span");
    lName.textContent = Lang.t("Language") + ": " + (Lang.isAr() ? "\\u0627\\u0644\\u0639\\u0631\\u0628\\u064A\\u0629" : "English");
    lRow.appendChild(lPic);
    lRow.appendChild(lName);
    mark(lRow, () => Lang.toggle());
    if (!Lang.deskBound) {
      Lang.deskBound = true;
      Lang.onChange(() => {
        layoutIcons();
        buildMenu();
      });
    }
    menuEl.appendChild(lRow);
`
  },
  {
    skipIf: "Lang.t(p[1])",
    find: "      name.textContent = p[1];",
    replace: "      name.textContent = Lang.t(p[1]);"
  }
]);

// ---------------- PROJECT-MAP.md: where the new things live ----------------
(function () {
  const p = path.join(ROOT, "PROJECT-MAP.md");
  if (!fs.existsSync(p)) return;
  const old = fs.readFileSync(p, "utf8");
  if (old.indexOf("src/haker.js") !== -1) return;
  const add = `
## Patch s1: THE-HAKER (stage 5) + Arabic
- Tutorial/src/haker.js : the swarm, the STOP scene, the boss THE-HAKER / "Spritev" (6 attacks, 3 phases, fake desktop) and the whole finale. Everything to tune is in CFG at the top.
- Raid ch1-s5 (tools/patch-s1.js adds it to raid.js; "single: true" = one difficulty). Map "haker-hall" in maps.js.
- Tutorial/src/lang.js : the language system. Lang.t("English text"); the Arabic sentences are in the AR table at the top. Start menu > Language switches English <-> Arabic.
- Tutorial/assets/haker/ : spritev-mask.png (the boss) and with-love.jpg (end screen).
- Tutorial/styles/haker.css : button locks of the boss + Arabic text direction.
`;
  pending.push({ file: "PROJECT-MAP.md", p: p, old: old, s: old.replace(/\s*$/, "\n") + add });
})();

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
console.log("Patch s1 applied. Files changed: " + pending.map((f) => f.file).join(", "));
console.log("Backups: archive/backup-s1/   (to undo: copy them back, or use the git tag you made before)");
