// Patch p1: (1) fixes the lag of the Core-Bay raid (the glow was too heavy for the phone),
//           (2) the ACCURACY upgrade in the store (10 levels, opens after EUCLID'S-RAGE), with an AIM button in the sandbox.
// Run ONCE from the repo root (after unzipping the zip into the repo):   node tools/patch-p1.js
// Every file it edits is saved first in archive/backup-p1/. If an anchor is not found it stops and says which one
// (nothing is changed unless EVERY anchor is found: all or nothing).
// The new file src/player/upgrades.js comes in the zip; this script connects it to the existing files.
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const BAK = path.join(ROOT, "archive", "backup-p1");
let failed = false;
if (fs.existsSync(BAK)) {
  console.log("Patch p1 was already applied (archive/backup-p1 exists). Nothing to do.");
  process.exit(0);
}
if (!fs.existsSync(path.join(ROOT, "Tutorial/src/player/upgrades.js"))) {
  console.error("Tutorial/src/player/upgrades.js is missing: unzip the patch zip into the repo first.");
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

// ---------------- game.html: the new script + new ?v= for the changed files (so the phone does not use old cached ones) ----------------
(function () {
  const file = "Tutorial/game.html";
  const p = path.join(ROOT, file);
  const old = fs.readFileSync(p, "utf8");
  let s = old;
  if (s.indexOf("src/player/upgrades.js") === -1) {
    const a = '<script src="src/player/wallet.js?v=o1" defer></script>';
    if (s.split(a).length - 1 !== 1) {
      console.error("ANCHOR NOT FOUND in " + file + ":\n  " + a);
      failed = true;
      return;
    }
    s = s.replace(a, () => a + '\n  <script src="src/player/upgrades.js?v=p1" defer></script>');
  }
  s = s.split("?v=o1").join("?v=p1");
  if (s !== old) pending.push({ file: file, p: p, old: old, s: s });
})();

// ---------------- corebay.js: the lag. The soft glow (shadowBlur) is slow on phones: every glowing shape is a full
// blur pass, and around the Core there are the Core itself (3 passes), up to 9 leeches (about 8 passes EACH) and the repair ships.
// Now the glow is a small pre-drawn picture (cheap). GLOW = true brings the old heavy glow back. ----------------
edit("Tutorial/src/corebay.js", [
  {
    skipIf: "const GLOW = false;",
    find: '  const KINDS = ["leech", "splicer", "trojan", "breaker"];\n',
    replace: `  const KINDS = ["leech", "splicer", "trojan", "breaker"];

  // p1 (lag fix): ctx.shadowBlur is the soft glow, and it is VERY slow on phones. false = a cheap pre-drawn halo instead
  // (looks almost the same, costs almost nothing). Set true to get the old heavy glow back (only for strong devices).
  const GLOW = false;
  const haloCache = {};
  function haloSprite(color) {
    let c = haloCache[color];
    if (c) return c;
    c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const g = c.getContext("2d");
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, color);
    gr.addColorStop(0.35, color);
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    haloCache[color] = c;
    return c;
  }
  function drawHalo(ctx, x, y, r, color, alpha) {
    const ga = ctx.globalAlpha;
    ctx.globalAlpha = ga * alpha;
    ctx.drawImage(haloSprite(color), x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = ga;
  }
`
  },
  {
    skipIf: "function glow(ctx, c, b, x, y, r) {",
    find: "  function glow(ctx, c, b) {\n    ctx.shadowColor = c;\n    ctx.shadowBlur = b;\n  }",
    replace: `  // glow(ctx, color, blur[, x, y, r]): with GLOW=false the soft shadow is replaced by a halo of radius r at x,y
  function glow(ctx, c, b, x, y, r) {
    if (GLOW) {
      ctx.shadowColor = c;
      ctx.shadowBlur = b;
      return;
    }
    ctx.shadowBlur = 0;
    if (x !== undefined) drawHalo(ctx, x, y, r, c, Math.min(0.55, 0.18 + b / 60));
  }`
  },
  // --- enemies
  { skipIf: 'glow(ctx, "#ff2bd6", 12, b.x', find: '      glow(ctx, "#ff2bd6", 12);', replace: '      glow(ctx, "#ff2bd6", 12, b.x, b.y, b.r * 2.6);' },
  {
    skipIf: "// p1: the 5 spikes in ONE stroke",
    find: `      for (let i = 0; i < 5; i++) {
        const a = b.phase + (i / 5) * 6.283 + Math.sin(elapsed * 6 + i) * 0.3;
        ctx.beginPath();
        ctx.moveTo(b.x + Math.cos(a) * b.r * 0.8, b.y + Math.sin(a) * b.r * 0.8);
        ctx.lineTo(b.x + Math.cos(a) * (b.r + 7), b.y + Math.sin(a) * (b.r + 7));
        ctx.stroke();
      }`,
    replace: `      // p1: the 5 spikes in ONE stroke
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = b.phase + (i / 5) * 6.283 + Math.sin(elapsed * 6 + i) * 0.3;
        ctx.moveTo(b.x + Math.cos(a) * b.r * 0.8, b.y + Math.sin(a) * b.r * 0.8);
        ctx.lineTo(b.x + Math.cos(a) * (b.r + 7), b.y + Math.sin(a) * (b.r + 7));
      }
      ctx.stroke();`
  },
  { skipIf: 'glow(ctx, "#ffe600", 10, b.x', find: '      glow(ctx, "#ffe600", 10);', replace: '      glow(ctx, "#ffe600", 10, b.x, b.y, b.r * 2.6);' },
  { skipIf: "glow(ctx, c, rev ? 16 : 8, b.x", find: "      glow(ctx, c, rev ? 16 : 8);", replace: "      glow(ctx, c, rev ? 16 : 8, b.x, b.y, b.r * 3);" },
  { skipIf: 'glow(ctx, "#ff6a00", 14, b.x', find: '      glow(ctx, "#ff6a00", 14);', replace: '      glow(ctx, "#ff6a00", 14, b.x, b.y, b.r * 2.4);' },
  // --- the Core
  {
    skipIf: "const coreCol =",
    find: `    const charge = fphase === "charge" ? clamp(ft / 2.6, 0, 1) : fphase ? 1 : 0;
    ctx.save();
    // repair ring`,
    replace: `    const charge = fphase === "charge" ? clamp(ft / 2.6, 0, 1) : fphase ? 1 : 0;
    const coreCol = charge > 0 ? "#ffffff" : hpk > 0.35 ? "#39ff14" : "#ff3b30";
    ctx.save();
    if (!GLOW) drawHalo(ctx, core.x, core.y, core.r * (2.3 + charge * 1.7), coreCol, 0.5 + charge * 0.4);
    // repair ring`
  },
  {
    skipIf: 'if (GLOW) {\n      ctx.shadowColor = "#00f0ff";',
    find: '    ctx.shadowColor = "#00f0ff";\n    ctx.shadowBlur = 12;\n    ctx.beginPath();\n    ctx.arc(core.x, core.y, core.r + 16, -Math.PI / 2',
    replace: '    if (GLOW) {\n      ctx.shadowColor = "#00f0ff";\n      ctx.shadowBlur = 12;\n    }\n    ctx.beginPath();\n    ctx.arc(core.x, core.y, core.r + 16, -Math.PI / 2'
  },
  {
    skipIf: "if (GLOW) {\n      ctx.shadowBlur = 20 + charge * 40;",
    find: '    ctx.shadowBlur = 20 + charge * 40;\n    ctx.shadowColor = charge > 0 ? "#ffffff" : hpk > 0.35 ? "#39ff14" : "#ff3b30";',
    replace: "    if (GLOW) {\n      ctx.shadowBlur = 20 + charge * 40;\n      ctx.shadowColor = coreCol;\n    }"
  },
  // --- repair ships
  {
    skipIf: "glow(ctx, c, 10, a.x, a.y",
    find: "      ctx.shadowColor = c;\n      ctx.shadowBlur = 10;\n      ctx.fillStyle = \"#06262b\";",
    replace: '      glow(ctx, c, 10, a.x, a.y, CFG.ally.r * 3.2);\n      ctx.fillStyle = "#06262b";'
  },
  // --- the boss OVERWRITE
  {
    skipIf: 'glow(ctx, "#ff3b30", hit ? 24 : 12, nd.x',
    find: '      ctx.shadowColor = "#ff3b30";\n      ctx.shadowBlur = hit ? 24 : 12;',
    replace: '      glow(ctx, "#ff3b30", hit ? 24 : 12, nd.x, nd.y, hit ? 62 : 48);'
  },
  {
    skipIf: 'glow(ctx, "#ff3b30", 10, o.x',
    find: '      ctx.shadowColor = "#ff3b30";\n      ctx.shadowBlur = 10;\n      ctx.fillStyle = "#ff3b30";\n      ctx.beginPath();\n      ctx.arc(o.x, o.y, 7, 0, 6.283);',
    replace: '      glow(ctx, "#ff3b30", 10, o.x, o.y, 22);\n      ctx.fillStyle = "#ff3b30";\n      ctx.beginPath();\n      ctx.arc(o.x, o.y, 7, 0, 6.283);'
  },
  {
    skipIf: "glow(ctx, \"#ff3b30\", B.hit > 0 ? 30 : 16, B.x",
    find: '    ctx.shadowColor = "#ff3b30";\n    ctx.shadowBlur = B.hit > 0 ? 30 : 16;\n    ctx.fillStyle = B.hit > 0 ? "#3a0f0f" : "#080202";',
    replace: '    glow(ctx, "#ff3b30", B.hit > 0 ? 30 : 16, B.x, B.y, 140);\n    ctx.fillStyle = B.hit > 0 ? "#3a0f0f" : "#080202";'
  },
  // --- the final shockwave
  {
    skipIf: "if (GLOW) {\n        ctx.shadowColor = \"#39ff14\";",
    find: '      ctx.shadowColor = "#39ff14";\n      ctx.shadowBlur = 30;\n      ctx.lineWidth = 18;',
    replace: '      if (GLOW) {\n        ctx.shadowColor = "#39ff14";\n        ctx.shadowBlur = 30;\n      }\n      ctx.lineWidth = 18;'
  }
]);

// ---------------- main.js: the bullets follow their target ----------------
edit("Tutorial/src/main.js", [
  {
    skipIf: "function fireBullet(angle, weapon, target) {",
    find: "function fireBullet(angle, weapon) {",
    replace: "function fireBullet(angle, weapon, target) {"
  },
  {
    skipIf: "Upgrades.arm(bullets[bullets.length - 1], target);",
    find: "    c: weapon.color\n  });\n\n  impact(x, y, weapon.color, 3);",
    replace: "    c: weapon.color\n  });\n  if (typeof Upgrades !== \"undefined\") Upgrades.arm(bullets[bullets.length - 1], target); // p1: ACCURACY upgrade\n\n  impact(x, y, weapon.color, 3);"
  },
  {
    skipIf: "fireBullet(Math.atan2(target.y - player.y, target.x - player.x), weapon, target);",
    find: "fireBullet(Math.atan2(target.y - player.y, target.x - player.x), weapon);",
    replace: "fireBullet(Math.atan2(target.y - player.y, target.x - player.x), weapon, target);"
  },
  {
    skipIf: "if (bl.hm) Upgrades.steer(bl, dt);",
    find: "  for (const bl of bullets) {\n    bl.px = bl.x;\n    bl.py = bl.y;\n    bl.x += bl.vx * dt;",
    replace: "  for (const bl of bullets) {\n    if (bl.hm) Upgrades.steer(bl, dt); // p1: ACCURACY upgrade bends the bullet toward its target\n    bl.px = bl.x;\n    bl.py = bl.y;\n    bl.x += bl.vx * dt;"
  },
  {
    skipIf: "const padB = bl.hm ? Upgrades.margin(bl) : 8;",
    find: "    if (\n      Math.abs(bl.x - cam.x) > width / 2 + 8 ||\n      Math.abs(bl.y - cam.y) > height / 2 + 8\n    ) {\n      bl.life = 0;\n      continue;\n    }",
    replace: "    const padB = bl.hm ? Upgrades.margin(bl) : 8;\n    if (\n      Math.abs(bl.x - cam.x) > width / 2 + padB ||\n      Math.abs(bl.y - cam.y) > height / 2 + padB\n    ) {\n      bl.life = 0;\n      continue;\n    }"
  },
  {
    skipIf: "Raid.hitsWall(bl.px, bl.py, bl.x, bl.y) && !(bl.hm && Upgrades.ghost(bl))",
    find: "if (typeof Raid !== \"undefined\" && Raid.active && Raid.hitsWall(bl.px, bl.py, bl.x, bl.y)) {\n      impact(bl.x, bl.y, bl.c, 5);",
    replace: "if (typeof Raid !== \"undefined\" && Raid.active && Raid.hitsWall(bl.px, bl.py, bl.x, bl.y) && !(bl.hm && Upgrades.ghost(bl))) {\n      impact(bl.x, bl.y, bl.c, 5);"
  }
]);

// ---------------- difficulty.js: finishing EUCLID'S-RAGE tells the store ----------------
edit("Tutorial/src/difficulty.js", [
  {
    skipIf: "Upgrades.onRaidDone(id)",
    find: "      for (let k = 0; k <= i; k++) d[ORDER[k]] = true;\n      save(p);\n    },",
    replace: "      for (let k = 0; k <= i; k++) d[ORDER[k]] = true;\n      save(p);\n      try {\n        if (typeof Upgrades !== \"undefined\") Upgrades.onRaidDone(id);\n      } catch (e) {}\n    },"
  }
]);

// ---------------- store.js: the UPGRADES card ----------------
edit("Tutorial/src/store.js", [
  {
    skipIf: "// ---- p1: UPGRADES",
    find: "    // ---- the small details window: Cancel / Enter ----",
    replace: `    // ---- p1: UPGRADES (ACCURACY: 10 levels, opens after EUCLID'S-RAGE) ----
    let offUp = null;
    if (typeof Upgrades !== "undefined") {
      const A = Upgrades.AIM;
      const upBox = el("div", "st-cat st-up");
      page.appendChild(upBox);
      const renderUp = () => {
        upBox.innerHTML = "";
        const open = Upgrades.aimUnlocked();
        const lv = Upgrades.aimLevel();
        const head = el("div", "st-head");
        head.appendChild(el("div", "st-title", "UPGRADES"));
        upBox.appendChild(head);
        const card = el("div", "st-upcard" + (open ? "" : " st-uplocked"));
        card.appendChild(el("div", "st-pt", A.name + (open ? "   LV " + lv + " / 10" : "")));
        if (!open) {
          card.appendChild(el("div", "st-desc", "LOCKED  \\u{1F512}"));
          card.appendChild(el("small", "br-dim", A.unlockText));
          upBox.appendChild(card);
          return;
        }
        const pips = el("div", "st-pips");
        for (let i = 1; i <= 10; i++) pips.appendChild(el("span", "st-pip" + (i <= lv ? " st-pip-on" : "")));
        card.appendChild(pips);
        card.appendChild(el("div", "st-desc", lv ? A.levels[lv - 1].txt : "Your bullets fly straight. Moving enemies dodge them."));
        const price = Upgrades.priceNext();
        if (price === null) {
          card.appendChild(el("div", "st-joke", "MAX LEVEL. The bullet never lets go."));
        } else {
          card.appendChild(el("small", "br-dim", "NEXT  LV " + (lv + 1) + ":  " + A.levels[lv].txt));
          card.appendChild(el("div", "st-joke", "\\u201C" + A.joke + "\\u201D"));
          const msg = el("div", "st-msg", Wallet.can(price) ? "" : "NOT ENOUGH KREPT: " + Upgrades.fmt(price - Wallet.get()) + " more needed");
          card.appendChild(msg);
          const buyBtn = el("div", "br-btn st-enter" + (Wallet.can(price) ? "" : " st-off"), "Buy LV " + (lv + 1) + "  -  " + Upgrades.fmt(price) + " krept");
          b.hot(buyBtn, () => {
            const r = Upgrades.buyAim();
            if (r.ok) {
              renderUp();
              refreshBar();
              if (b.say) b.say("UPGRADED", 1800);
            } else {
              msg.textContent = r.msg;
              if (b.say) b.say(r.msg, 2400);
            }
          });
          card.appendChild(buyBtn);
        }
        upBox.appendChild(card);
      };
      renderUp();
      const onWallet2 = () => renderUp();
      Wallet.on(onWallet2);
      offUp = () => Wallet.off(onWallet2);
    }

    // ---- the small details window: Cancel / Enter ----`
  },
  {
    skipIf: "if (offUp) offUp();",
    find: "      Wallet.off(onWallet);\n",
    replace: "      Wallet.off(onWallet);\n      if (offUp) offUp();\n"
  }
]);

// ---------------- store.css ----------------
(function () {
  const file = "Tutorial/styles/store.css";
  const p = path.join(ROOT, file);
  const old = fs.readFileSync(p, "utf8");
  if (old.indexOf(".st-upcard") !== -1) return;
  const add = `
/* p1: UPGRADES card (ACCURACY) */
.st-upcard { display: flex; flex-direction: column; gap: 8px; padding: 10px; border-top: 1px solid var(--ln); }
.st-uplocked { opacity: .6; }
.st-pips { display: flex; gap: 4px; }
.st-pip { flex: 1; height: 8px; border: 1px solid var(--ln); border-radius: 2px; background: var(--bg); }
.st-pip-on { background: var(--ac); border-color: var(--ac); }
`;
  pending.push({ file: file, p: p, old: old, s: old.replace(/\s*$/, "\n") + add });
})();

// ---------------- sandbox.js: AIM button (test any level, nothing is bought or saved) ----------------
edit("Tutorial/src/sandbox.js", [
  {
    skipIf: "const aimBtn =",
    find: "  bar.appendChild(mapBtn);\n",
    replace: `  bar.appendChild(mapBtn);
  // p1: AIM tries the ACCURACY levels (0..10) in the sandbox. Nothing is bought, nothing is saved.
  const aimBtn = btn("", () => {
    if (typeof Upgrades === "undefined") return;
    Upgrades.cycleTest();
    updateAimBtn();
  }, "sbx-top");
  function updateAimBtn() {
    if (typeof Upgrades === "undefined") return;
    const t = Upgrades.testLevel();
    aimBtn.textContent = "AIM: " + (t === null ? "YOURS (LV " + Upgrades.aimLevel() + ")" : "TEST LV " + t);
  }
  bar.appendChild(aimBtn);
`
  },
  {
    skipIf: "Upgrades.clearTest();",
    find: "    end() {\n      if (!active) return;\n      closePanel();",
    replace: "    end() {\n      if (!active) return;\n      if (typeof Upgrades !== \"undefined\") Upgrades.clearTest();\n      closePanel();"
  },
  {
    skipIf: "updateAimBtn();\n    },\n    end()",
    find: "      gameEl.classList.add(\"sandbox-on\");\n      updateMapBtn();\n",
    replace: "      gameEl.classList.add(\"sandbox-on\");\n      updateMapBtn();\n      updateAimBtn();\n"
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
console.log("Patch p1 applied. Files changed: " + pending.map((f) => f.file).join(", "));
console.log("Backups: archive/backup-p1/   (to undo: copy them back, or use the git tag you made before)");
