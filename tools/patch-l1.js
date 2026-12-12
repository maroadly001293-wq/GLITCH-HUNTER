// patch-l1: raid chains (lock), 3 difficulties, gallery keeps every boss, boss-entrance freeze fixes.
// Run from the repo root:  node tools/patch-l1.js      (needs the zip glitch-raid-l1 unpacked first)
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "Tutorial", "src");
let fails = 0;

function read(f) {
  return fs.readFileSync(f, "utf8");
}
function rep(file, oldS, newS, label) {
  const f = path.join(SRC, file);
  let s = read(f);
  if (s.indexOf(newS) !== -1 && newS.length > 20) {
    console.log("skip (already done): " + label);
    return;
  }
  const n = s.split(oldS).length - 1;
  if (n !== 1) {
    console.log("FAIL (" + n + " matches): " + label);
    fails++;
    return;
  }
  fs.writeFileSync(f, s.replace(oldS, () => newS));
  console.log("ok: " + label);
}
function range(file, startMark, endMark, newS, label) {
  const f = path.join(SRC, file);
  let s = read(f);
  if (s.indexOf("function buildRaidCard(parent, r, b) {\n  const open = Difficulty") !== -1) {
    console.log("skip (already done): " + label);
    return;
  }
  const a = s.indexOf(startMark);
  const z = s.indexOf(endMark, a);
  if (a < 0 || z < 0) {
    console.log("FAIL (marks): " + label);
    fails++;
    return;
  }
  fs.writeFileSync(f, s.slice(0, a) + newS + s.slice(z));
  console.log("ok: " + label);
}

// ------------------------------------------------------------------ main.js
rep(
  "main.js",
  "function hurt(amount) {\n  if (mode !== \"game\") return;",
  "// l1: time and damage of the raid boss fight (kept in the Photo Gallery)\nlet raidBossStat = { t: 0, dmg: 0 };\n\nfunction hurt(amount) {\n  if (mode !== \"game\") return;",
  "main hurt: stat variable"
);
rep(
  "main.js",
  "  const ramBefore = ram;\n  ram = Math.min(100, ram + amount / Hardware.enduranceMult(Inventory.ram()));\n  if (fight) fight.damage += ram - ramBefore;",
  "  const ramBefore = ram;\n  // l1: the raid difficulty multiplies the damage the ship takes\n  if (typeof Difficulty !== \"undefined\") amount *= Difficulty.dmgMul();\n  ram = Math.min(100, ram + amount / Hardware.enduranceMult(Inventory.ram()));\n  if (fight) fight.damage += ram - ramBefore;\n  if (typeof RaidBoss !== \"undefined\" && RaidBoss.active()) raidBossStat.dmg += ram - ramBefore;",
  "main hurt: difficulty + stat"
);
rep(
  "main.js",
  "  if (bonus) k *= 2;\n  runKrept += k;",
  "  if (bonus) k *= 2;\n  if (typeof Difficulty !== \"undefined\") k = Difficulty.pay(k); // l1: difficulty pays more\n  runKrept += k;",
  "main onKill: pay"
);
rep(
  "main.js",
  "function updateBugs(dt) {\n",
  "function updateBugs(dt) {\n  // l1: every new enemy of a raid gets the difficulty (health, speed) once\n  if (typeof Difficulty !== \"undefined\" && Difficulty.live()) {\n    const hm = Difficulty.hpMul();\n    const sm = Difficulty.spdMul();\n    for (const e of bugs) {\n      if (e._dif) continue;\n      e._dif = 1;\n      if (hm !== 1) {\n        e.hp *= hm;\n        if (e.maxHp) e.maxHp *= hm;\n      }\n      if (sm !== 1 && typeof e.speed === \"number\") e.speed *= sm;\n    }\n  }\n",
  "main updateBugs: difficulty sweep"
);
rep(
  "main.js",
  "function updateBoss(dt) {\n  runTime += dt;\n",
  "function updateBoss(dt) {\n  runTime += dt;\n  if (typeof RaidBoss !== \"undefined\" && RaidBoss.active() && !RaidBoss.frozen() && !RaidBoss.cameraOwned()) raidBossStat.t += dt;\n",
  "main updateBoss: boss clock"
);
rep(
  "main.js",
  "  const earned = runKrept;\n  const def = Raid.def;\n  leaveRaid();\n  if (typeof BrowserNotify !== \"undefined\" && def) {\n    BrowserNotify.push(\"Raid cleared: Chapter \" + def.chapter + \" - \" + def.stageName + \" (\" + (opts.boss ? \"boss \" + opts.boss : def.survival ? \"survived \" + Math.round(def.duration / 60) + \" min\" : \"wave \" + def.lastWave) + \"). +\" + earned + \" krept\");\n  }",
  "  const earned = runKrept;\n  const def = Raid.def;\n  // l1: remember the difficulty, the progress and the boss record\n  const lv = Difficulty.current;\n  const practice = Difficulty.practice;\n  const stat = { time: raidBossStat.t, damage: raidBossStat.dmg };\n  const next = def ? Difficulty.nextRaid(def.id) : null;\n  const wasLocked = !!next && !Difficulty.raidUnlocked(next.id);\n  if (def && !practice) Difficulty.complete(def.id, lv);\n  if (opts.boss) {\n    const bid = opts.boss === \"THE-WORM\" ? \"the-worm\" : opts.boss.toLowerCase();\n    GalleryScores.record(bid + (lv === \"normal\" ? \"\" : \":\" + lv), stat);\n  }\n  leaveRaid();\n  if (typeof BrowserNotify !== \"undefined\" && def) {\n    BrowserNotify.push(\"Raid cleared: Chapter \" + def.chapter + \" - \" + def.stageName + \" [\" + Difficulty.info(lv).name + \"] (\" + (opts.boss ? \"boss \" + opts.boss : def.survival ? \"survived \" + Math.round(def.duration / 60) + \" min\" : \"wave \" + def.lastWave) + \"). +\" + earned + \" krept\");\n    if (wasLocked && Difficulty.raidUnlocked(next.id)) BrowserNotify.push(\"New raid unlocked: \" + next.stageName + \". The chains are waiting in Browser > Raids.\");\n  }",
  "main finishRaid"
);
rep(
  "main.js",
  "function leaveRaid() {\n  Raid.end();",
  "function leaveRaid() {\n  Difficulty.setPractice(false);\n  Raid.end();",
  "main leaveRaid: practice off"
);
rep(
  "main.js",
  "function startRaid(raidId, retry) {\n",
  "// l1: practice replay of a raid boss (Photo Gallery): the boss scene starts at once, no krept, nothing unlocked\nfunction startBossReplay(raidId) {\n  Difficulty.select(\"normal\");\n  Difficulty.setPractice(true);\n  startRaid(raidId, true);\n  if (!Raid.active || !Raid.def) return;\n  wave = Raid.def.lastWave;\n  wavePhase = \"fight\";\n  waveTime = waveDur() - 0.05;\n}\n\nfunction startRaid(raidId, retry) {\n  raidBossStat = { t: 0, dmg: 0 };\n",
  "main startBossReplay"
);
rep(
  "main.js",
  "  statusText.textContent = \"RAID ACTIVE\";\n  mode = \"game\";",
  "  statusText.textContent = \"RAID ACTIVE\" + (Difficulty.practice ? \" (PRACTICE)\" : Difficulty.current !== \"normal\" ? \" [\" + Difficulty.info(Difficulty.current).name + \"]\" : \"\");\n  mode = \"game\";",
  "main startRaid: status text"
);
rep(
  "main.js",
  "  else if (typeof Raid !== \"undefined\" && Raid.active) startRaid(Raid.id, true);",
  "  else if (typeof Raid !== \"undefined\" && Raid.active) {\n    if (Difficulty.practice) startBossReplay(Raid.id);\n    else startRaid(Raid.id, true);\n  }",
  "main retry after game over"
);
// the loop: nothing after the frame may stop it
rep(
  "main.js",
  "  if (typeof Music !== \"undefined\") {\n    Music.update({ mode: mode, paused: paused, phase: typeof RaidBoss !== \"undefined\" && RaidBoss.bossMusic() ? \"boss_worm\" : wavePhase, bugs: bugs.length, ram: ram });\n  }\n  // overclock aura + sounds (src/oc-fx.js)\n  if (typeof OcFx !== \"undefined\") OcFx.update({ mode: mode, paused: paused, oc: Hardware.oc }, dt);\n",
  "  // l1: an error here used to stop the whole loop (frozen screen): now it can never stop the game\n  try {\n    if (typeof Music !== \"undefined\") {\n      Music.update({ mode: mode, paused: paused, phase: typeof RaidBoss !== \"undefined\" && RaidBoss.bossMusic() ? \"boss_worm\" : wavePhase, bugs: bugs.length, ram: ram });\n    }\n    // overclock aura + sounds (src/oc-fx.js)\n    if (typeof OcFx !== \"undefined\") OcFx.update({ mode: mode, paused: paused, oc: Hardware.oc }, dt);\n  } catch (e) {\n    console.error(e);\n  }\n",
  "main loop: music/aura guarded"
);

// ------------------------------------------------------------------ bosses: difficulty (health = damage divided) and pay
rep("worm.js", "    hp -= CFG.wallDamage;", "    hp -= Difficulty.bossDmg(CFG.wallDamage);", "worm wall damage");
rep("worm.js", "    if (phase !== \"fight\") return;\n    hp -= v;", "    if (phase !== \"fight\") return;\n    hp -= Difficulty.bossDmg(v);", "worm damage()");
rep("worm.js", "    hp -= bl.dmg * CFG.bulletMul;", "    hp -= Difficulty.bossDmg(bl.dmg * CFG.bulletMul);", "worm bullet");
rep("worm.js", "      rewarded = true;\n      runKrept += CFG.reward;", "      rewarded = true;\n      runKrept += Difficulty.pay(CFG.reward);", "worm reward");
rep("euclid-boss.js", "    hp = Math.max(1, hp - CFG.rulerDmg);", "    hp = Math.max(1, hp - Difficulty.bossDmg(CFG.rulerDmg));", "euclid ruler damage");
rep("euclid-boss.js", "    if (ai && (ai.state === \"tired\" || B.tired)) hp -= bl.dmg * CFG.bulletMul * CFG.tiredMul;\n    else hp -= bl.dmg * CFG.bulletMul;", "    if (ai && (ai.state === \"tired\" || B.tired)) hp -= Difficulty.bossDmg(bl.dmg * CFG.bulletMul * CFG.tiredMul);\n    else hp -= Difficulty.bossDmg(bl.dmg * CFG.bulletMul);", "euclid bullet");
rep("euclid-boss.js", "      runKrept += CFG.rulerKrept;\n    }\n    floatText(px, py - 16, \"+\" + CFG.rulerKrept + \" KREPT\", \"#ffe600\");", "      runKrept += Difficulty.pay(CFG.rulerKrept);\n    }\n    floatText(px, py - 16, \"+\" + Difficulty.pay(CFG.rulerKrept) + \" KREPT\", \"#ffe600\");", "euclid ruler pay");
rep("euclid-boss.js", "      rewarded = true;\n      runKrept += CFG.reward;\n    }", "      rewarded = true;\n      runKrept += Difficulty.pay(CFG.reward);\n    }", "euclid reward");
rep("euclid-boss.js", "floatText(B.x, B.y - 40, \"+\" + CFG.reward + \" KREPT\", \"#ffe600\");", "floatText(B.x, B.y - 40, \"+\" + Difficulty.pay(CFG.reward) + \" KREPT\", \"#ffe600\");", "euclid reward text");

// ------------------------------------------------------------------ worm roar: the screen copy (blur) froze phones
rep(
  "worm.js",
  "    if (ghost > 0) {\n      const k = ghost > 1.5 ? 1 : ghost / 1.5;\n      const dpr = ctx.canvas.width / vw;\n      const o = 4 * k;\n      ctx.save();\n      ctx.setTransform(1, 0, 0, 1, 0, 0);\n      ctx.globalAlpha = 0.28 * k;\n      ctx.drawImage(ctx.canvas, Math.round(o * dpr), 0);\n      ctx.globalAlpha = 0.2 * k;\n      ctx.drawImage(ctx.canvas, Math.round(-o * dpr), Math.round(o * 0.5 * dpr));\n      ctx.restore();\n    }",
  "    // l1: copying the whole screen onto itself froze phones: the shaking blur is now a few cheap bands\n    if (ghost > 0) {\n      const k = ghost > 1.5 ? 1 : ghost / 1.5;\n      const tt = performance.now() / 1000;\n      ctx.save();\n      ctx.globalAlpha = 0.07 * k;\n      ctx.fillStyle = \"#ffffff\";\n      ctx.fillRect(0, 0, vw, vh);\n      ctx.globalAlpha = 0.12 * k;\n      ctx.fillStyle = \"#39ff14\";\n      for (let i = 0; i < 6; i++) {\n        const y = (tt * 260 + (i * vh) / 6) % vh;\n        ctx.fillRect(0, y, vw, vh * 0.035);\n      }\n      ctx.restore();\n    }",
  "worm roar blur"
);

// ------------------------------------------------------------------ desktop.js
rep(
  "os/desktop.js",
  "        raid: (id) => {\n          if (bootOk()) startRaidRun(id);\n        },",
  "        raid: (id, lv) => {\n          if (Difficulty.levelUnlocked(id, lv || \"normal\") && bootOk()) startRaidRun(id, lv || \"normal\");\n        },\n        replay: (id) => {\n          if (bootOk()) startReplayRun(id);\n        },",
  "desktop ctx.raid / replay"
);
rep(
  "os/desktop.js",
  "  function startRaidRun(raidId) {\n    running = false;\n    desk.classList.add(\"hidden\");\n    closeAllWindows();\n    closeMenu();\n    closeConfirm();\n    hideBubble();\n    startRaid(raidId);\n  }",
  "  function startRaidRun(raidId, lv) {\n    running = false;\n    desk.classList.add(\"hidden\");\n    closeAllWindows();\n    closeMenu();\n    closeConfirm();\n    hideBubble();\n    Difficulty.setPractice(false);\n    Difficulty.select(lv || \"normal\");\n    startRaid(raidId);\n  }\n\n  // Photo Gallery: practice the boss of a raid again (no krept, nothing unlocked)\n  function startReplayRun(raidId) {\n    running = false;\n    desk.classList.add(\"hidden\");\n    closeAllWindows();\n    closeMenu();\n    closeConfirm();\n    hideBubble();\n    startBossReplay(raidId);\n  }",
  "desktop startRaidRun / replay"
);

// ------------------------------------------------------------------ browser.js
rep(
  "os/apps/browser.js",
  "      startRaid: function (raidId) {\n        if (ctx && ctx.raid) ctx.raid(raidId);\n      },",
  "      startRaid: function (raidId, lv) {\n        if (ctx && ctx.raid) ctx.raid(raidId, lv);\n      },",
  "browser startRaid(level)"
);
const CARD = fs.readFileSync(path.join(__dirname, "l1-raidcard.js"), "utf8");
range("os/apps/browser.js", "function buildRaidCard(parent, r, b) {", "const BrowserSites = [", CARD + "\n", "browser raid card (chains + difficulty)");

// ------------------------------------------------------------------ commands.js
rep(
  "os/commands.js",
  "    {\n      code: \"hot-banana\",",
  "    {\n      code: \"chain-breaker\",\n      info: \"opens every raid and difficulty\",\n      lines: [\"breaking every chain ...\", \"all raids and difficulties are open.\"],\n      after: () => Difficulty.unlockAll()\n    },\n    {\n      code: \"chain-me\",\n      info: \"locks the raids again (test)\",\n      lines: [\"forging the chains again ...\", \"raid progress cleared.\"],\n      after: () => Difficulty.resetAll()\n    },\n    {\n      code: \"hot-banana\",",
  "commands: chain-breaker / chain-me"
);

// ------------------------------------------------------------------ css
const css = path.join(ROOT, "Tutorial", "styles", "os.css");
let c = read(css);
if (c.indexOf("/* l1 chains */") === -1) {
  fs.writeFileSync(css, c + "\n" + fs.readFileSync(path.join(__dirname, "l1-chains.css"), "utf8"));
  console.log("ok: css");
} else console.log("skip (already done): css");

// ------------------------------------------------------------------ game.html: new script + fresh cache
const gh = path.join(ROOT, "Tutorial", "game.html");
let h = read(gh);
if (h.indexOf("src/difficulty.js") === -1) {
  h = h.replace(/(\s*)<script src="src\/raid\.js\?v=[^"]*" defer><\/script>/, (m, sp) => sp + '<script src="src/difficulty.js?v=l1" defer></script>' + m);
  console.log("ok: game.html script line");
}
h = h.replace(/\?v=k3/g, "?v=l1");
fs.writeFileSync(gh, h);
console.log(fails ? "\n" + fails + " FAILED" : "\nALL OK");
process.exit(fails ? 1 : 0);
