// Patch i1: realistic compatibility, selling parts, unlimited copies, HDD/SSD pictures, dark build.exe,
// The-Terminal map, tidy project.  Run ONCE from the repo root:   node tools/patch-i1.js
// Every file it edits is saved first in archive/backup-i1/. If an anchor is not found it stops and says which.
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const BAK = path.join(ROOT, "archive", "backup-i1");
let failed = false;
if (fs.existsSync(BAK)) {
  console.log("Patch i1 was already applied (archive/backup-i1 exists). Nothing to do.");
  process.exit(0);
}

function edit(file, edits) {
  const p = path.join(ROOT, file);
  const old = fs.readFileSync(p, "utf8");
  let s = old;
  for (const e of edits) {
    if (e.skipIf && s.indexOf(e.skipIf) !== -1) continue; // already applied
    const n = s.split(e.find).length - 1;
    if (n !== 1) {
      console.error("ANCHOR " + (n ? "FOUND " + n + " TIMES" : "NOT FOUND") + " in " + file + ":\n  " + e.find.split("\n")[0]);
      failed = true;
      return;
    }
    s = s.replace(e.find, () => e.replace);
  }
  if (s === old) { console.log("no change:", file); return; }
  fs.mkdirSync(BAK, { recursive: true });
  fs.writeFileSync(path.join(BAK, path.basename(file) + ".bak"), old);
  fs.writeFileSync(p, s);
  console.log("patched:", file);
}
function append(file, text, marker) {
  const p = path.join(ROOT, file);
  const old = fs.readFileSync(p, "utf8");
  if (old.indexOf(marker) !== -1) { console.log("no change:", file); return; }
  fs.mkdirSync(BAK, { recursive: true });
  fs.writeFileSync(path.join(BAK, path.basename(file) + ".bak"), old);
  fs.writeFileSync(p, old.replace(/\s*$/, "\n") + text);
  console.log("patched:", file);
}

// ---------------- game.html: new script + new ?v= so the phone does not use old cached files ----------------
edit("Tutorial/game.html", [
  {
    skipIf: "src/compat.js",
    find: '<script src="src/player/inventory.js?v=h2" defer></script>',
    replace: '<script src="src/player/inventory.js?v=h2" defer></script>\n  <script src="src/compat.js?v=h2" defer></script>'
  }
]);
(function bumpVersion() {
  const p = path.join(ROOT, "Tutorial/game.html");
  const s = fs.readFileSync(p, "utf8");
  const out = s.replace(/\?v=h2/g, "?v=i1");
  if (out !== s) fs.writeFileSync(p, out);
})();

// ---------------- hardware.js: the disks get an id and a picture (HDD below 128 GB, SSD from 128 GB) ----------------
edit("Tutorial/src/hardware.js", [
  { skipIf: 'id: "disk-20gb"', find: 'name: "HDD 20 GB", gb: 20', replace: 'id: "disk-20gb", img: "disk-hdd", name: "HDD 20 GB", gb: 20' },
  { skipIf: 'id: "disk-32gb"', find: 'name: "HDD 32 GB", gb: 32', replace: 'id: "disk-32gb", img: "disk-hdd", name: "HDD 32 GB", gb: 32' },
  { skipIf: 'id: "disk-64gb"', find: 'name: "HDD 64 GB", gb: 64', replace: 'id: "disk-64gb", img: "disk-hdd", name: "HDD 64 GB", gb: 64' },
  { skipIf: 'id: "disk-128gb"', find: 'name: "SSD 128 GB", gb: 128', replace: 'id: "disk-128gb", img: "disk-ssd", name: "SSD 128 GB", gb: 128' },
  { skipIf: 'id: "disk-256gb"', find: 'name: "SSD 256 GB", gb: 256', replace: 'id: "disk-256gb", img: "disk-ssd", name: "SSD 256 GB", gb: 256' },
  { skipIf: 'id: "disk-512gb"', find: 'name: "SSD 512 GB", gb: 512', replace: 'id: "disk-512gb", img: "disk-ssd", name: "SSD 512 GB", gb: 512' },
  { skipIf: 'id: "disk-1024gb"', find: 'name: "SSD 1 TB", gb: 1024', replace: 'id: "disk-1024gb", img: "disk-ssd", name: "SSD 1 TB", gb: 1024' }
]);

// ---------------- partart.js: a picture can come from another file than the id (disks) ----------------
edit("Tutorial/src/partart.js", [
  { find: "//   PartArt.box(partId, cls, big)  ->", replace: "//   PartArt.box(partId, cls, big, imgId)  ->" },
  { find: "function box(id, cls, big) {", replace: "function box(id, cls, big, imgId) {" },
  { find: 'img.src = DIR + (big ? "" : "t/") + id + ".webp";', replace: 'img.src = DIR + (big ? "" : "t/") + (imgId || id) + ".webp"; // imgId: the picture file when it is not named like the part (disks)' }
]);

// ---------------- inventory.js: real compatibility when installing + selling ----------------
edit("Tutorial/src/player/inventory.js", [
  {
    skipIf: "Compat.canInstall(slot, part.level)",
    find: '        if (i >= ramSlots()) return fail("Locked: needs a board with more RAM slots");\n        const old = ram[i];',
    replace:
      '        if (i >= ramSlots()) return fail("Locked: needs a board with more RAM slots");\n' +
      "        const fits = Compat.canInstall(slot, part.level); // real rules: DDR generation, CPU memory controller, board limit\n" +
      "        if (!fits.ok) return fail(fits.why);\n" +
      "        const old = ram[i];"
  },
  {
    find: '      if (part.type !== slot) return fail("That part does not fit here");\n      const old = Hardware.installed[slot];',
    replace:
      '      if (part.type !== slot) return fail("That part does not fit here");\n' +
      '      if (slot === "cpu" || slot === "gpu") {\n' +
      "        // real rules: socket + CPU family, AGP / PCIe slot and voltage. (A new BOARD is always allowed:\n" +
      "        // the parts that do not fit it turn red and the PC will not boot until they are replaced.)\n" +
      "        const fits = Compat.canInstall(slot, part.level);\n" +
      "        if (!fits.ok) return fail(fits.why);\n" +
      "      }\n" +
      "      const old = Hardware.installed[slot];"
  },
  {
    skipIf: "sell(index) {",
    find: "    // ---- sandbox zone (src/sandbox.js): free changes that are NEVER saved ----",
    replace:
      "    // sell a part from the storage (an installed part must be taken out first). The store pays\n" +
      "    // Store.SELL_RATE of its price. Not possible inside the sandbox zone (nothing there is saved).\n" +
      "    sell(index) {\n" +
      '      if (snap) return fail("Nothing can be sold inside the sandbox zone");\n' +
      "      const p = owned[index];\n" +
      '      if (!p) return fail("Select a part first");\n' +
      "      const info = Hardware.parts[p.type][p.level];\n" +
      '      const value = typeof Store !== "undefined" ? Store.sellPrice(p.type, p.level) : 0;\n' +
      "      owned.splice(index, 1);\n" +
      "      save();\n" +
      '      if (value > 0 && typeof Wallet !== "undefined") Wallet.add(value);\n' +
      '      return { ok: true, msg: "Sold " + info.name, krept: value };\n' +
      "    },\n\n" +
      "    // ---- sandbox zone (src/sandbox.js): free changes that are NEVER saved ----"
  }
]);

// ---------------- store.js: unlimited copies, sell price, fit hints, disk pictures ----------------
edit("Tutorial/src/store.js", [
  {
    find: "  const SINGLE = { cpu: true, gpu: true, mobo: true }; // one copy is enough; RAM sticks can be bought again",
    replace: "  const SINGLE = {}; // no limit: any part can be bought again and again (free HDD/SSD space is the only limit)\n  const SELL_RATE = 0.5; // selling gives back this share of the price (so buying and selling is never a money machine)"
  },
  {
    find: 'name: r.name, year: null, gb: r.gb };',
    replace: 'name: r.name, year: null, gb: r.gb, img: r.img };'
  },
  {
    find: 'row.appendChild(PartArt.box(p.id, "pa-thumb", false));',
    replace: 'row.appendChild(PartArt.box(p.id, "pa-thumb", false, p.img));'
  },
  {
    find: '        row.appendChild(t);\n        const inst = installedNow(cat, p);',
    replace:
      '        if (!isDisk(cat) && typeof Compat !== "undefined" && !Compat.partFits(cat.key, p.tier).ok) {\n' +
      '          t.appendChild(el("small", "st-nofit", "DOES NOT FIT YOUR PC"));\n' +
      "        }\n" +
      "        row.appendChild(t);\n        const inst = installedNow(cat, p);"
  },
  {
    find: 'card.appendChild(PartArt.box(p.id, "pa-big", true));',
    replace: 'card.appendChild(PartArt.box(p.id, "pa-big", true, p.img));'
  },
  {
    find: "      facts.appendChild(fPrice);\n",
    replace:
      "      facts.appendChild(fPrice);\n" +
      "      if (!isDisk(cat) && price) {\n" +
      '        const fSell = el("div", "st-fact");\n' +
      '        fSell.appendChild(el("small", "br-dim", "SELLS FOR"));\n' +
      '        fSell.appendChild(el("b", "", sellPrice(cat.key, p.tier) + " krept"));\n' +
      "        facts.appendChild(fSell);\n" +
      "      }\n"
  },
  {
    find: '      const msg = el("div", "st-msg", "");',
    replace:
      '      if (!isDisk(cat) && typeof Compat !== "undefined") {\n' +
      "        // buying is always allowed (you may buy for a future build); this only tells the truth about your PC today\n" +
      "        const fit = Compat.partFits(cat.key, p.tier);\n" +
      '        card.appendChild(el("div", "st-fit " + (fit.ok ? "st-fit-ok" : "st-fit-bad"), fit.ok ? "FITS YOUR PC" : "DOES NOT FIT YOUR PC: " + fit.why));\n' +
      "      }\n" +
      '      const msg = el("div", "st-msg", "");'
  },
  {
    find: "  function buildPage(page, b) {",
    replace:
      "  // what the store pays for a part (key = \"cpu\" | \"gpu\" | \"mobo\" | \"ram\", level = tier)\n" +
      "  function sellPrice(key, level) {\n" +
      "    const row = Hardware.parts[key] && Hardware.parts[key][level];\n" +
      "    const p = row && row.part;\n" +
      "    const price = p ? priceOf(p) : null;\n" +
      "    return price ? Math.floor(price * SELL_RATE) : 0;\n" +
      "  }\n\n" +
      "  function buildPage(page, b) {"
  },
  {
    find: "return { buildPage: buildPage, check: check, buy: buy, cats: CATS };",
    replace: "return { buildPage: buildPage, check: check, buy: buy, sellPrice: sellPrice, SELL_RATE: SELL_RATE, cats: CATS };"
  }
]);

// ---------------- desktop.js: a PC that cannot boot cannot start a raid or a boss fight ----------------
edit("Tutorial/src/os/desktop.js", [
  {
    find: "      def.open(api, { result: result, fight: startFight, sandbox: startSandboxRun, raid: startRaidRun, openApp: openApp });",
    replace:
      "      def.open(api, {\n" +
      "        result: result,\n" +
      "        fight: (id) => {\n" +
      "          if (bootOk()) startFight(id);\n" +
      "        },\n" +
      "        sandbox: startSandboxRun,\n" +
      "        raid: (id) => {\n" +
      "          if (bootOk()) startRaidRun(id);\n" +
      "        },\n" +
      "        openApp: openApp\n" +
      "      });"
  },
  {
    find: '  // cmd.exe code "hot-banana": leave the desktop and open the sandbox zone',
    replace:
      "  // the real PC must work (src/compat.js) before a raid or a boss fight. The sandbox zone is free.\n" +
      "  function bootOk() {\n" +
      '    if (typeof Compat === "undefined") return true;\n' +
      "    const b = Compat.boot();\n" +
      "    if (b.ok) return true;\n" +
      '    say("THE PC WILL NOT BOOT: " + b.problems[0] + ". FIX IT IN build.exe", 4800);\n' +
      "    return false;\n" +
      "  }\n\n" +
      '  // cmd.exe code "hot-banana": leave the desktop and open the sandbox zone'
  }
]);

// ---------------- browser.js: the Raids page warns when the PC cannot boot ----------------
edit("Tutorial/src/os/apps/browser.js", [
  {
    skipIf: "YOUR PC WILL NOT BOOT",
    find: '      page.appendChild(b.el("div", "br-h", "Raid center"));',
    replace:
      '      page.appendChild(b.el("div", "br-h", "Raid center"));\n' +
      '      if (typeof Compat !== "undefined") {\n' +
      "        const bt = Compat.boot();\n" +
      "        if (!bt.ok) {\n" +
      '          const w = b.el("div", "br-card st-nofit-card");\n' +
      '          w.appendChild(b.el("b", "", "YOUR PC WILL NOT BOOT"));\n' +
      '          bt.problems.slice(0, 3).forEach((pr) => w.appendChild(b.el("small", "br-dim", pr)));\n' +
      '          w.appendChild(b.el("small", "br-dim", "Fix it in My Computer > build.exe before entering a raid."));\n' +
      "          page.appendChild(w);\n" +
      "        }\n" +
      "      }"
  }
]);

// ---------------- maps.js: The-Terminal (the void of the tutorial) ----------------
append(
  "Tutorial/src/maps.js",
  [
    "// The-Terminal: the VOID map, the same space as the tutorial (see drawBackground() in main.js):",
    "// black, a faint neon-green grid, no walls and no border. It has no size: the camera follows the ship forever.",
    "// Nothing uses it yet (no raid points to it); it is here so the next stage can.",
    "GameMaps.register({",
    '  id: "the-terminal",',
    '  name: "The-Terminal",',
    '  type: "void",',
    "  width: null,",
    "  height: null,",
    "  start: { x: 0, y: 0 },",
    "  entry: null,",
    "  walls: [],",
    "  spawns: [],",
    '  grid: { spacing: 38, color: "rgba(30, 120, 30, 0.10)", background: "#000" }',
    "});",
    ""
  ].join("\n"),
  'id: "the-terminal"'
);

// ---------------- styles ----------------
append(
  "Tutorial/styles/partart.css",
  `
/* ---------- build.exe: dark neon look (no white cells), status bar, red slots, sell ---------- */
.bd-main { background: #050a07; }
.bd-body { background: #050a07; }
.bd { color: #cfe9d6; }
.bd-status { margin-bottom: 8px; padding: 6px 8px; border: 2px solid #159b08; border-radius: 6px; background: #0b1a0e; text-align: center; }
.bd-status b { display: block; color: #39ff14; font-size: 11px; letter-spacing: 1px; }
.bd-status small { display: block; margin-top: 3px; color: #ff9a8f; font-size: 9px; line-height: 1.25; }
.bd-status.bd-st-bad { border-color: #ff5a4d; background: #1c0b09; box-shadow: 0 0 10px rgba(255, 90, 77, .35); }
.bd-status.bd-st-bad b { color: #ff5a4d; }
.bd-wire, .bd-mid::before { background: #34475f; }
.bd-slot { background: #0b1410; border-color: #34475f; color: #cfe9d6; }
.bd-slot small { color: #7f9a7f; }
.bd-slot b { color: #e6fff0; }
.bd-slot em { color: #39ff14; }
.bd-slot.bd-locked { background: repeating-linear-gradient(45deg, #0b1410, #0b1410 6px, #101c15 6px, #101c15 12px); color: #54705d; }
.bd-slot.bd-ok { border-color: #39ff14; box-shadow: 0 0 10px #39ff14; }
.bd-slot.os-hover { background: #11231a; border-color: #39ff14; }
.bd-slot.bd-bad { border-color: #ff5a4d; box-shadow: 0 0 8px rgba(255, 90, 77, .55); }
.bd-badtxt { font-style: normal; font-size: 8px; font-weight: 700; letter-spacing: 1px; color: #ff5a4d; }
.bd-inv { background: #070d0a; border-color: #34475f; }
.bd-inv-head { background: #0e1812; border-bottom: 1px solid #34475f; color: #bfe9c8; }
.bd-bar { height: 5px; margin: 6px 8px 0; border-radius: 3px; background: #14221a; overflow: hidden; }
.bd-bar i { display: block; height: 100%; background: linear-gradient(90deg, #159b08, #39ff14); box-shadow: 0 0 6px #39ff14; }
.bd-empty { grid-column: 1 / -1; padding: 18px 8px; text-align: center; color: #54705d; font-size: 9px; letter-spacing: 1px; }
.bd-msg { color: #7f9a7f; }
.bd .bd-part .bd-nofit { position: absolute; top: 2px; right: 3px; z-index: 3; font-style: normal; font-size: 10px; font-weight: 700; line-height: 1; color: #ff5a4d; text-shadow: 0 0 4px #000; }
.pa-fit { margin-top: 8px; padding: 6px 8px; border-radius: 6px; font-size: 11px; line-height: 1.3; }
.pa-fit-ok { color: #39ff14; border: 1px solid #159b08; }
.pa-fit-bad { color: #ff7a6e; border: 1px solid #ff5a4d; background: rgba(255, 90, 77, .08); }
.pa-actions { margin-top: 10px; }
.pa-actions .pa-close { margin-top: 8px; }
.pa-sell { margin-top: 0; padding: 8px; text-align: center; color: #ffcc33; font-size: 12px; font-weight: 700; letter-spacing: 2px; border: 1px solid #b38a14; border-radius: 6px; cursor: pointer; }
.pa-sell.os-hover { background: rgba(255, 204, 51, .18); }
.pa-ask { padding: 4px 2px 8px; color: #e6fff0; font-size: 12px; text-align: center; line-height: 1.35; }
.pa-two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.pa-two .pa-close { margin-top: 0; }
`,
  "build.exe: dark neon look"
);
append(
  "Tutorial/styles/store.css",
  `
/* ---------- compatibility hints ---------- */
.st-nofit { display: block; color: var(--dg); font-size: 10px; letter-spacing: .5px; }
.st-fit { margin-top: 8px; padding: 6px 8px; border-radius: 6px; font-size: 11px; line-height: 1.3; }
.st-fit-ok { color: var(--ac); border: 1px solid var(--ac); }
.st-fit-bad { color: var(--dg); border: 1px solid var(--dg); }
.st-nofit-card { border-color: var(--dg); }
.st-nofit-card b { color: var(--dg); }
.st-nofit-card small { display: block; margin-top: 3px; }
`,
  "compatibility hints"
);
append(
  "Tutorial/styles/os.css",
  `
/* ---------- the Browser fills its whole window (no white strip under the page) ---------- */
.os-win-body:has(> .br) { display: flex; flex-direction: column; }
.os-win-body > .br { flex: 1 0 auto; }
.os-window.os-max .os-win-body > .br { margin: -6px; } /* maximized windows pad their body by 6px, not 10px */
`,
  "the Browser fills its whole window"
);

// ---------------- tidy: old patch tools and backups go to archive/ ----------------
function move(from, to) {
  const a = path.join(ROOT, from);
  const b = path.join(ROOT, to);
  if (!fs.existsSync(a)) return;
  fs.mkdirSync(path.dirname(b), { recursive: true });
  if (fs.existsSync(b)) { console.log("already there:", to); return; }
  fs.renameSync(a, b);
  console.log("moved:", from, "->", to);
}
move("tools/backup-store", "archive/backup-store");
move("tools/patch-store.js", "archive/old-patches/patch-store.js");
move("tools/patch-disks.js", "archive/old-patches/patch-disks.js");

if (failed) {
  console.error("\nSOME EDITS FAILED. Nothing is half-written for the failed file. Tell Claude which anchor was not found.");
  process.exit(1);
}
console.log("\nPatch i1 done. Start the server and test.");
