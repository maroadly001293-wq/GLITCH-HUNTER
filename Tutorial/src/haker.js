// ===== THE-HAKER (Chapter 1, stage 5: the last raid of the demo) =====
// The ship leaves the maze and enters a huge hall. A crazy swarm of simple shapes attacks (weak one by one, deadly together).
// After SWARM seconds everything freezes: "STOP!!!..." / "Aren't you tired of all this?" and the swarm dissolves.
// Then the Chapter 1 boss THE-HAKER, who calls himself "Spritev", comes in. He is a total beginner of a famous masked group
// and only hints at it. He is vain, sarcastic, and has 32,000 HP, 3 phases and 6 attacks:
//     1 CODE FLOOD (0/1 blocks)   2 PHISHING (hook that bounces 3 times)   3 NICE FILES (small fast worms)
//     4 TIME'S UP (slows time, loads the GPU)   5 LASER (beams from the screen edges)   6 FIREWALL (shield: break 2-3 shapes)
//     phase 2 = faster, phase 3 = two attacks mixed.  His touch locks the buttons for 2 s and may lock OVERCLOCK for 5 s.
// The map keeps changing (themes + new cover pillars between the attacks). The last 5% are fought on a fake desktop.
// At 0 HP he does not die: he gathers all his attacks in one ball and shoots it with a laser. EUCLID takes the hit for you
// ("This is because you finished your math homework."), then the ship's aura turns crimson, time stops, the ship slices him
// and he evaporates ("Ow"). White screen: "Congratulations, you've completed the demo." + "WITH LOVE : MP001293". Pays 200,000 krept.
//
// Hooks (wired by tools/patch-s1.js): Raid.begin/end/tick/drawBack -> Haker.*, and in main.js stepSpecial / drawSpecial /
// dropTable / hurt / drawPlayer (ship tint). RaidBoss (src/euclid-boss.js) is extended at the bottom of this file.
// Everything you may want to tune is in CFG.
// [t1] The fight map is now "THE-HAKER" (a failed hacker's map, the spelling is a joke): about 4x the phone screen (2x wide, 2x tall).
// The camera follows the ship, the map shifts every now and then (announced first, never on the ship) and its background is
// taken from the game's own maps. The boss always wants to be on screen (he flies back to you if you run away) but he keeps
// attacking even while he is off screen. Hooks bounce off the SCREEN edges, not the map edges.
const Haker = (function () {
  const TAU = Math.PI * 2;
  const KINDS = ["hkq", "hkc", "hkt"];

  const CFG = {
    // ---- the swarm (before the boss)
    swarm: {
      cap: 120, // enemies alive at the same time
      start: 22, // enemies wanted at second 0
      perSec: 1.5, // how much the wanted number grows every second
      batch: [3, 6], // spawned together
      gap: 0.22, // seconds between two batches
      hkq: { hp: 24, r: 9, speed: [70, 95], dmg: 3, color: ["#39ff14", "#00ffa3", "#b6ff00"] },
      hkc: { hp: 14, r: 7, speed: [105, 135], dmg: 2, color: ["#00f0ff", "#4da6ff", "#a0f0ff"] },
      hkt: { hp: 42, r: 11, speed: [55, 75], dmg: 5, color: ["#ff2bd6", "#ff6a00", "#ffe600"] },
      pay: 1
    },
    // ---- the boss
    hp: 32000,
    r: 58, // hit radius of the mask
    drawH: 150, // height of the mask on screen
    phase2: 0.66, // from this part of his HP on: phase 2
    phase3: 0.33, // phase 3
    desk: 0.05, // the last part is fought on the fake desktop
    krept: 200000,
    gap: [1.7, 1.15, 0.8], // seconds between two attacks (per phase)
    speed: [1, 1.35, 1.35], // attack speed (per phase)
    touch: { dmg: 10, cd: 1.2, buttons: 2, ocChance: 0.5, oc: 5 },
    invul: 0.5, // seconds the ship can not be hit again after a hit of his
    code: { warn: 0.9, dur: 3.6, rate: 0.085, speed: 250, dmg: 5, r: 9 },
    hook: { warn: 1.0, every: 0.85, speed: [540, 600, 640], dmg: 12, r: 13, bounces: 3 },
    worms: { warn: 0.8, time: 3.2, count: [9, 13, 17], speed: [400, 520], dmg: 5 },
    timeup: { warn: 0.8, dur: 4.8, slow: 4.5, heat: [35, 43, 51], waves: [0.2, 1.5, 2.8], orbs: 14, speed: 140, dmg: 6 },
    laser: { warn: 1.3, fire: 0.5, count: [4, 6, 8], half: 15, dmg: 14, lane: 95 },
    shield: { count: [2, 3], hp: 100, speed: 45, shotEvery: 2.4, shotSpeed: 170, shotDmg: 4, timeout: 45 },
    // ---- [t1] the fight map "THE-HAKER"
    map: {
      scale: 2, // 2x wide and 2x tall = about 4 screens of area
      minW: 900,
      minH: 900,
      every: [15, 21], // seconds between two map shifts
      warn: 1.7, // the new pillars flicker this long before they appear
      pillars: [4, 7],
      themes: 5 // backgrounds 0..4 are the game's own maps (5 = the fake desktop, only for the last part)
    },
    // ---- [t1] he always wants to be on screen
    follow: { speed: 215, boost: 0.55, max: 380, camBlend: 0.8 }
  };

  // ------------------------------------------------------------------ what he says
  // (English for now, like EUCLID. Hints about the masked group are never explained: he is only a beginner.)
  const LINES = {
    intro: [
      "Oh. You made it through the maze. Cute.",
      "I am THE-HAKER. Spritev, if you are nice. ...Spritev is my 'professional' name.",
      "Notice the mask. Serious. Mysterious. ...Anonymous. I mean, anonymous. Lowercase."
    ],
    code: ["Free code! Do not read it, just dodge it.", "I wrote this in an hour. Perfect on the first try."],
    hook: ["Gone fishing. You are the fish.", "Phishing! Get it? ...Because it is spelled with ph."],
    worms: ["You have such... lovely files. Shame if something ate them.", "Do not worry, they only bite a little."],
    timeup: ["Time is up! I have always wanted to say that.", "Buffering... your doom."],
    laser: ["LASERS! The classics never die.", "Do not stand in the lines. That is the whole trick."],
    shield: ["Firewall up! Good luck with the shapes.", "Behold my shield. Free trial, but still."],
    shieldBreak: ["Okay, that firewall was a free trial anyway.", "Hey! That was expensive. ...It was free. But still."],
    hurt: ["Ouch. ...I mean: pfft, that tickled.", "Hey, no fair! I am the main character here."],
    hit: ["Skill issue.", "That was a 'ouch' from the 'ouch' department.", "Delete... what was it... Ctrl something."],
    phase2: ["Okay. The warm-up is over. I am getting seriously serious now.", "We are... a lot of us. Okay, it is just me. And my mom, she watches."],
    phase3: ["You know what? Everything. At once. Multitasking, baby!", "We do not forgive. We do not forget. We do forget the Wi-Fi password."],
    desk: ["Wait, no, no! This is my real desktop! It does not work, it is only a picture! Do not click anything!", "That folder is private. It says 'homework'. It is empty. Go away."]
  };

  const tr = (s) => (typeof Lang !== "undefined" ? Lang.t(s) : s);
  const isAr = () => typeof Lang !== "undefined" && Lang.isAr();
  function pickLine(key) {
    const a = LINES[key];
    return tr(a[Math.floor(Math.random() * a.length)]);
  }

  // ------------------------------------------------------------------ images
  const MASK = new Image();
  MASK.src = "assets/haker/spritev-mask.png";
  const LOVE = new Image();
  LOVE.src = "assets/haker/with-love.jpg";

  // ------------------------------------------------------------------ state
  let running = false;
  let M = null;
  let phase = "off"; // off | swarm | stop | intro | fight | charge | fire | euclid | aura | slice | white | credits | done
  let st = 0; // seconds in the phase
  let swarmT = 0;
  let spawnT = 1;
  let idc = 0;
  let arena = { cx: 0, cy: 0, hw: 200, hh: 200 };
  let B = null; // {x,y,hp,maxHp,hit,shield,stun,idx,desk,t}
  let projs = []; // glyph / orb / hook
  let worms = [];
  let beams = [];
  let shapes = []; // shield shapes
  let atks = []; // running attacks
  let sparks = [];
  let rings = [];
  let slashes = [];
  let shards = [];
  let gapT = 2;
  let queue = [];
  let lastAtk = "";
  let speakT = 0;
  let bubble = null; // {text,t,hold,c,who}
  let banner = { text: "", t: 0 };
  let invul = 0;
  let touchCd = 0;
  let btnLock = 0;
  let ocLock = 0;
  let shakeA = 0;
  let flashT = 0;
  let glitchT = 0; // map change flash
  let theme = 0;
  let timeFx = 0;
  let ts = 1; // time scale of the scene (slow motion)
  let hurtLineT = 0;
  let calledEnd = false;
  let endInSandbox = false;
  let whiteA = 0;
  let credT = 0;
  let tapReady = false;
  let tapBound = false;
  // finale
  let ball = null;
  let eu = null; // EUCLID
  let ft = 0;
  let aura = 0;
  let slicePlan = [];
  let sliceI = 0;
  let sliceT = 0;
  let invert = false;
  let zoomK = 1;
  let tint = false;
  let introStep = 0;
  let prevAtks = 0;
  let dissolve = 0;
  let dissolving = false;
  // [t1] the big map
  let bounds = { x: 0, y: 0, w: 0, h: 0 }; // the fight map (THE-HAKER)
  let focus = { x: 0, y: 0 }; // where the stage is while the camera is not following the ship
  let origMap = null; // {m, w, h}: the size the map had before the boss (put back when the fight ends)
  let mapT = 0; // seconds until the next map shift
  let pending = null; // an announced map shift {walls, theme, t}

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }
  function ease(x) {
    x = clamp(x, 0, 1);
    return x * x * (3 - 2 * x);
  }
  function inSandbox() {
    return typeof Sandbox !== "undefined" && Sandbox.active;
  }
  function practice() {
    return typeof Difficulty !== "undefined" && Difficulty.practice;
  }
  function gameEl() {
    return document.getElementById("game");
  }
  function sfx(freq, dur, type, vol, slide) {
    try {
      if (typeof GHAudio === "undefined" || !GHAudio.isOn()) return;
      const ac = GHAudio.context();
      if (!ac) return;
      const t0 = ac.currentTime;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type || "square";
      o.frequency.setValueAtTime(freq, t0);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + dur);
      g.gain.setValueAtTime(vol || 0.15, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(ac.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    } catch (e) {}
  }
  function spark(x, y, c, n, sp) {
    if (sparks.length > 220) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const s = (sp || 140) * (0.35 + Math.random() * 0.8);
      sparks.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0.35 + Math.random() * 0.35, c: c });
    }
  }
  function ring(x, y, max, c, t) {
    if (rings.length < 20) rings.push({ x: x, y: y, max: max, t: t || 0.6, k: 0, c: c });
  }
  function say(text, hold, c, who) {
    bubble = { text: text, t: 0, hold: hold || Math.max(2.4, text.length * 0.07 + 1.2), c: c || "#e8fff0", who: who || "boss" };
  }
  function speak(key, force) {
    if (!force && speakT > 0) return;
    speakT = 5.5;
    say(pickLine(key));
  }
  function announce(text) {
    banner = { text: text, t: 1.7 };
  }

  // ------------------------------------------------------------------ start / stop
  function resetBoss() {
    phase = "off";
    st = 0;
    B = null;
    projs = [];
    worms = [];
    beams = [];
    shapes = [];
    atks = [];
    sparks = [];
    rings = [];
    slashes = [];
    shards = [];
    gapT = 2;
    queue = [];
    lastAtk = "";
    speakT = 0;
    bubble = null;
    banner = { text: "", t: 0 };
    invul = 0;
    touchCd = 0;
    btnLock = 0;
    ocLock = 0;
    shakeA = 0;
    flashT = 0;
    glitchT = 0;
    theme = 0;
    timeFx = 0;
    ts = 1;
    hurtLineT = 0;
    calledEnd = false;
    endInSandbox = false;
    whiteA = 0;
    credT = 0;
    tapReady = false;
    ball = null;
    eu = null;
    ft = 0;
    aura = 0;
    slicePlan = [];
    sliceI = 0;
    sliceT = 0;
    invert = false;
    zoomK = 1;
    tint = false;
    introStep = 0;
    prevAtks = 0;
    dissolve = 0;
    dissolving = false;
    pending = null;
    mapT = 0;
    restoreMap();
    unlockButtons();
  }

  // [t1] THE-HAKER: the map gets 4x the screen for the boss, and the old size comes back afterwards
  function buildMap() {
    if (!M) return;
    if (!origMap) origMap = { m: M, w: M.width, h: M.height };
    const W = Math.max(CFG.map.minW, Math.round(width * CFG.map.scale));
    const H = Math.max(CFG.map.minH, Math.round(height * CFG.map.scale));
    M.width = W;
    M.height = H;
    bounds = { x: 0, y: 0, w: W, h: H };
    focus = { x: W / 2, y: H / 2 };
    M.walls = [];
  }
  function restoreMap() {
    if (origMap) {
      origMap.m.width = origMap.w;
      origMap.m.height = origMap.h;
      origMap = null;
    }
    bounds = { x: 0, y: 0, w: 0, h: 0 };
  }
  function camAxis(p, view, size) {
    if (size <= view) return size / 2;
    return clamp(p, view / 2, size - view / 2);
  }
  // how far (px) a point is outside the part of the screen where the whole mask would be visible
  function offscreen(x, y) {
    const dx = Math.max(0, Math.abs(x - cam.x) - (width / 2 - 40));
    const dy = Math.max(0, Math.abs(y - cam.y) - (height / 2 - 40));
    return Math.hypot(dx, dy);
  }

  function unlockButtons() {
    try {
      const g = gameEl();
      if (g) g.classList.remove("hk-btn-off");
      const oc = document.getElementById("ocButton");
      if (oc) oc.classList.remove("hk-oc-off");
    } catch (e) {}
  }

  function begin(map) {
    M = map;
    running = true;
    resetBoss();
    phase = "swarm";
    swarmT = 0;
    spawnT = 1.2;
    idc = 0;
  }

  function end() {
    running = false;
    M = null;
    resetBoss();
  }

  // the boss and the scenes only (used when the run restarts)
  function reset() {
    resetBoss();
    if (running) {
      phase = "swarm";
      swarmT = 0;
      spawnT = 1.2;
    }
  }

  // ------------------------------------------------------------------ the swarm
  function make(kind, x, y) {
    const c = CFG.swarm[kind];
    const b = {
      kind: kind,
      id: ++idc,
      x: x,
      y: y,
      r: c.r,
      hp: c.hp,
      maxHp: c.hp,
      speed: rand(c.speed[0], c.speed[1]),
      damage: 0,
      tier: 0,
      phase: Math.random() * TAU,
      color: c.color[Math.floor(Math.random() * c.color.length)],
      born: 0.4,
      hitCd: 0,
      fade: 0,
      dead: false
    };
    bugs.push(b);
    return b;
  }

  function spawnEnemy(kind) {
    if (!CFG.swarm[kind]) return null;
    const p = typeof Raid !== "undefined" && Raid.active ? Raid.spawnPos(player, cam, width, height) : { x: player.x + 300, y: player.y };
    return make(kind, p.x, p.y);
  }

  function randomKind() {
    const r = Math.random();
    // squares are the crowd, circles run, triangles are the heavy ones (more of them later)
    const heavy = clamp(swarmT / CFG.swarm.cap / 0.9, 0.06, 0.28);
    if (r < heavy) return "hkt";
    if (r < heavy + 0.34) return "hkc";
    return "hkq";
  }

  function countAlive() {
    let n = 0;
    for (const b of bugs) if (!b.dead && KINDS.indexOf(b.kind) !== -1) n++;
    return n;
  }

  function tick(dt, introOn) {
    if (!running || phase !== "swarm" || introOn) return;
    swarmT += dt;
    spawnT -= dt;
    if (spawnT > 0) return;
    spawnT = CFG.swarm.gap;
    const want = Math.min(CFG.swarm.cap, CFG.swarm.start + swarmT * CFG.swarm.perSec);
    let alive = countAlive();
    if (alive >= want) return;
    const n = Math.floor(rand(CFG.swarm.batch[0], CFG.swarm.batch[1] + 1));
    for (let i = 0; i < n && alive < want && bugs.length < 220; i++) {
      spawnEnemy(randomKind());
      alive++;
    }
  }

  function owns(kind) {
    return KINDS.indexOf(kind) !== -1;
  }
  const PAY = {
    hkq: [[1, 0.8], [2, 0.2]],
    hkc: [[1, 0.85], [2, 0.15]],
    hkt: [[2, 0.6], [3, 0.3], [5, 0.1]]
  };
  function drops(b) {
    return PAY[b.kind] || PAY.hkq;
  }

  function step(b, dt, dx, dy, dist) {
    b.born = Math.max(0, b.born - dt);
    if (b.dead) return;
    // wobble: the crowd is not a perfect line
    const wob = Math.sin(elapsed * 2.1 + b.phase) * 0.45;
    let ux = dx / dist;
    let uy = dy / dist;
    const rx = ux * Math.cos(wob) - uy * Math.sin(wob);
    const ry = ux * Math.sin(wob) + uy * Math.cos(wob);
    ux = rx;
    uy = ry;
    if (typeof Raid !== "undefined" && Raid.active) {
      const s = Raid.steerDir(b, ux, uy, player.x, player.y);
      ux = s.x;
      uy = s.y;
    }
    const sp = b.speed * (typeof Difficulty !== "undefined" ? Difficulty.spdMul() : 1);
    b.x += ux * sp * dt;
    b.y += uy * sp * dt;
    if (typeof Raid !== "undefined" && Raid.active) Raid.collide(b, b.r);
    if (dist < b.r + PLAYER_HIT_R) {
      b.dead = true;
      hurt(CFG.swarm[b.kind].dmg);
      impact(b.x, b.y, b.color, 6);
    }
  }

  function draw(ctx, b) {
    let a = b.born > 0 ? 1 - b.born / 0.4 : 1;
    if (b.fade > 0) a *= 1 - b.fade;
    if (a <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(b.x, b.y);
    if (b.fade > 0) ctx.translate((Math.random() - 0.5) * 6 * b.fade, (Math.random() - 0.5) * 6 * b.fade);
    ctx.fillStyle = b.color;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    if (b.kind === "hkq") {
      ctx.rotate(elapsed * 1.5 + b.phase);
      ctx.fillRect(-b.r, -b.r, b.r * 2, b.r * 2);
    } else if (b.kind === "hkc") {
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, TAU);
      ctx.fill();
    } else {
      ctx.rotate(Math.atan2(player.y - b.y, player.x - b.x) + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -b.r * 1.2);
      ctx.lineTo(b.r, b.r);
      ctx.lineTo(-b.r, b.r);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = a * 0.55;
    if (b.kind === "hkq") ctx.strokeRect(-b.r, -b.r, b.r * 2, b.r * 2);
    else if (b.kind === "hkc") {
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ the scene before the boss
  // [t1] "arena" is the SCREEN rectangle in world coordinates (attacks, hooks, shapes and the finale use it).
  // While the fight runs it follows the camera; in the scenes it sits on `focus`. The map itself is `bounds`.
  function computeArena() {
    const hw = Math.max(160, width / 2 - 6);
    const hh = Math.max(160, height / 2 - 6);
    if (phase === "fight" && bounds.w) arena = { cx: cam.x, cy: cam.y, hw: hw, hh: hh };
    else arena = { cx: focus.x, cy: focus.y, hw: hw, hh: hh };
  }

  // RaidBoss.begin: the swarm time is over
  function startScene(skipStop) {
    if (phase !== "swarm" && phase !== "off") return;
    if (!running || !M) return;
    focus = { x: M.width / 2, y: M.height / 2 };
    computeArena();
    M.walls = []; // the hall is cleared: nothing can trap the ship
    shakeA = 0;
    if (skipStop) {
      for (const b of bugs) b.dead = true;
      bugs.length = 0;
      startIntro();
      return;
    }
    phase = "stop";
    st = 0;
    flashT = 0.35;
    dissolving = false;
    dissolve = 0;
    sfx(70, 0.7, "sawtooth", 0.3, 28);
    if (navigator.vibrate) navigator.vibrate([60, 40, 160]);
  }

  function startIntro() {
    buildMap();
    computeArena();
    // the ship and the camera start in the middle of the new map
    player.x = focus.x;
    player.y = focus.y + arena.hh * 0.45;
    cam.x = focus.x;
    cam.y = focus.y;
    phase = "intro";
    st = 0;
    B = { x: arena.cx, y: arena.cy - arena.hh * 0.62, hp: CFG.hp, maxHp: CFG.hp, hit: 0, shield: false, stun: 0, idx: 0, desk: false, t: 0, shake: 0 };
    theme = 0;
    projs = [];
    worms = [];
    beams = [];
    shapes = [];
    atks = [];
    queue = ["code", "hook", "worms", "laser", "timeup", "shield"];
    gapT = 1.5;
    say(tr(LINES.intro[0]), 2.6);
  }

  function updateStop(dt) {
    st += dt;
    computeArena();
    // the ship is brought to the middle of the hall, low
    const k = Math.min(1, dt * 2.4);
    player.x += (arena.cx - player.x) * k;
    player.y += (arena.cy + arena.hh * 0.45 - player.y) * k;
    if (st > 4.3 && !dissolving) {
      dissolving = true;
      dissolve = 0;
    }
    if (dissolving) {
      dissolve += dt / 1.5;
      for (const b of bugs) b.fade = Math.min(1, dissolve);
      if (Math.random() < dt * 40) {
        const b = bugs[Math.floor(Math.random() * bugs.length)];
        if (b) spark(b.x, b.y, b.color, 2, 90);
      }
      if (dissolve >= 1) {
        for (const b of bugs) b.dead = true;
        bugs.length = 0;
        startIntro();
      }
    }
  }

  // ------------------------------------------------------------------ boss: helpers
  function phaseIdx() {
    const f = B.hp / B.maxHp;
    return f > CFG.phase2 ? 0 : f > CFG.phase3 ? 1 : 2;
  }
  function sp() {
    return CFG.speed[B ? B.idx : 0];
  }
  function hitPlayer(dmg, x, y, c) {
    if (invul > 0 || phase !== "fight") return false;
    invul = CFG.invul;
    hurt(dmg);
    impact(player.x, player.y, c || "#39ff14", 7);
    shakeA = Math.max(shakeA, 5);
    if (hurtLineT <= 0 && Math.random() < 0.25) {
      hurtLineT = 8;
      speak("hit", true);
    }
    return true;
  }
  function lockButtons(sec, oc) {
    btnLock = Math.max(btnLock, sec);
    if (oc) {
      ocLock = Math.max(ocLock, oc);
      try {
        if (typeof Hardware !== "undefined" && Hardware.oc.state === "on") Hardware.oc.stop();
      } catch (e) {}
    }
    announce(tr(oc ? "BUTTONS + OVERCLOCK LOCKED" : "BUTTONS DISABLED"));
  }
  function applyLocks(dt) {
    btnLock = Math.max(0, btnLock - dt);
    ocLock = Math.max(0, ocLock - dt);
    try {
      const g = gameEl();
      if (g) g.classList.toggle("hk-btn-off", btnLock > 0);
      const oc = document.getElementById("ocButton");
      if (oc) oc.classList.toggle("hk-oc-off", ocLock > 0);
      if (ocLock > 0 && typeof Hardware !== "undefined" && Hardware.oc.state === "on") Hardware.oc.stop();
    } catch (e) {}
  }

  // the map changes: a new background (from the game's own maps) and new cover pillars. [t1] The map is 4 screens big now.
  // A shift is PLANNED first (the new pillars flicker as ghosts for CFG.map.warn seconds) and only then applied, never on the ship.
  function planShift(forceDesk) {
    const walls = [];
    let t = theme;
    const cx = bounds.x + bounds.w / 2;
    const cy = bounds.y + bounds.h / 2;
    const hw = arena.hw;
    const hh = arena.hh;
    if (forceDesk) {
      t = 5;
      const ws = [
        { t: "rect", x: cx - hw * 1.1, y: cy - hh * 0.2, w: hw * 0.8, h: hh * 0.76 },
        { t: "rect", x: cx + hw * 0.4, y: cy - hh * 0.56, w: hw * 0.84, h: hh * 0.68 }
      ];
      for (const w of ws) {
        const ox = w.x + w.w / 2;
        const oy = w.y + w.h / 2;
        const rad = Math.hypot(w.w, w.h) / 2;
        if (Math.hypot(ox - player.x, oy - player.y) < rad + 40 && Math.abs(player.x - ox) < w.w / 2 + 60 && Math.abs(player.y - oy) < w.h / 2 + 60) continue;
        walls.push(w);
      }
    } else {
      while (t === theme || t >= CFG.map.themes) t = Math.floor(Math.random() * CFG.map.themes);
      const lo = CFG.map.pillars[0];
      const hi = CFG.map.pillars[1];
      const n = lo + Math.floor(Math.random() * (hi - lo + 1));
      for (let i = 0; i < n * 14 && walls.length < n; i++) {
        const circle = Math.random() < 0.55;
        const r = circle ? rand(26, 52) : 0;
        const w = circle ? 0 : rand(60, 120);
        const h = circle ? 0 : rand(50, 100);
        const rad = circle ? r : Math.hypot(w, h) / 2;
        const x = rand(bounds.x + rad + 70, bounds.x + bounds.w - rad - 70);
        const y = rand(bounds.y + rad + 70, bounds.y + bounds.h - rad - 70);
        if (Math.hypot(x - player.x, y - player.y) < rad + 170) continue; // never on or right next to the ship
        if (B && Math.hypot(x - B.x, y - B.y) < rad + 110) continue;
        let bad = false;
        for (const o of walls) {
          const ox = o.t === "circle" ? o.x : o.x + o.w / 2;
          const oy = o.t === "circle" ? o.y : o.y + o.h / 2;
          if (Math.hypot(x - ox, y - oy) < rad + 170) bad = true;
        }
        if (bad) continue;
        walls.push(circle ? { t: "circle", x: x, y: y, r: r } : { t: "rect", x: x - w / 2, y: y - h / 2, w: w, h: h });
      }
    }
    return { walls: walls, theme: t, t: CFG.map.warn };
  }

  function applyShift(pl) {
    if (!M) return;
    theme = pl.theme;
    M.walls = pl.walls;
    glitchT = 0.35;
  }

  // the old name: plan and apply at once (the fight start and the fake desktop)
  function reshuffle(forceDesk) {
    pending = null;
    applyShift(planShift(forceDesk));
    mapT = rand(CFG.map.every[0], CFG.map.every[1]);
  }

  // every now and then: announce, wait, then change (the ghosts that would touch the ship at that moment are dropped)
  function updateShift(dt) {
    if (!M || B.desk) {
      pending = null;
      return;
    }
    if (!pending) {
      mapT -= dt;
      if (mapT <= 0 && !B.stun) {
        pending = planShift(false);
        announce(tr("MAP SHIFT"));
        sfx(330, 0.5, "triangle", 0.1, 520);
      }
      return;
    }
    pending.t -= dt;
    if (pending.t > 0) return;
    pending.walls = pending.walls.filter((w) => {
      const ox = w.t === "circle" ? w.x : w.x + w.w / 2;
      const oy = w.t === "circle" ? w.y : w.y + w.h / 2;
      const rad = w.t === "circle" ? w.r : Math.hypot(w.w, w.h) / 2;
      return Math.hypot(ox - player.x, oy - player.y) > rad + 90;
    });
    applyShift(pending);
    pending = null;
    mapT = rand(CFG.map.every[0], CFG.map.every[1]);
  }

  // ------------------------------------------------------------------ boss: attacks
  const NAMES = { code: "CODE FLOOD", hook: "PHISHING", worms: "NICE FILES", timeup: "TIME'S UP", laser: "LASER!!!", shield: "FIREWALL" };

  function pickAttack() {
    if (queue.length) return queue.shift();
    const all = ["code", "hook", "worms", "timeup", "laser", "shield"];
    const running = atks.map((a) => a.id);
    const ok = all.filter((id) => id !== lastAtk && running.indexOf(id) === -1 && !(id === "laser" && running.indexOf("timeup") !== -1) && !(id === "timeup" && running.indexOf("laser") !== -1) && !(id === "shield" && B.shield));
    return ok[Math.floor(Math.random() * ok.length)] || "code";
  }

  function startAttack(id) {
    lastAtk = id;
    const A = { id: id, t: 0, n: 0, acc: 0, done: false };
    if (id === "hook") A.thrown = 0;
    if (id === "laser") A.volley = 0;
    if (id === "timeup") A.wave = 0;
    if (id === "shield") {
      B.shield = true;
      const cnt = CFG.shield.count[0] + Math.floor(Math.random() * (CFG.shield.count[1] - CFG.shield.count[0] + 1));
      shapes = [];
      for (let i = 0; i < cnt; i++) {
        let x = 0;
        let y = 0;
        for (let k = 0; k < 20; k++) {
          x = rand(arena.cx - arena.hw + 60, arena.cx + arena.hw - 60);
          y = rand(arena.cy - arena.hh + 130, arena.cy + arena.hh - 60);
          if (Math.hypot(x - player.x, y - player.y) > 140) break;
        }
        const a = Math.random() * TAU;
        shapes.push({ x: x, y: y, vx: Math.cos(a) * CFG.shield.speed, vy: Math.sin(a) * CFG.shield.speed, hp: CFG.shield.hp, maxHp: CFG.shield.hp, k: i % 3, shot: rand(0.8, CFG.shield.shotEvery), hit: 0, r: 22 });
      }
      say(pickLine("shield"), 2.6);
      speakT = 5.5;
    } else if (!(atks.length && Math.random() < 0.4)) {
      speak(id);
    }
    announce(tr(NAMES[id]));
    atks.push(A);
  }

  function aimAt(x, y) {
    return Math.atan2(player.y - y, player.x - x);
  }

  function spawnProj(o) {
    if (projs.length > 280) return;
    projs.push(o);
  }

  function updateAttack(A, dt) {
    A.t += dt;
    const idx = B.idx;
    const S = sp();
    if (A.id === "code") {
      const c = CFG.code;
      if (A.t > c.warn && A.t < c.dur) {
        A.acc += dt * S;
        const lanes = 3 + (idx >= 1 ? 1 : 0) + (idx >= 2 ? 1 : 0);
        while (A.acc > c.rate) {
          A.acc -= c.rate;
          const base = aimAt(B.x, B.y) + Math.sin(A.t * 2.2) * 0.35;
          for (let k = 0; k < lanes; k++) {
            const a = base + (k - (lanes - 1) / 2) * 0.34;
            spawnProj({ kind: "glyph", x: B.x, y: B.y + 20, vx: Math.cos(a) * c.speed * (0.9 + 0.1 * S), vy: Math.sin(a) * c.speed * (0.9 + 0.1 * S), r: c.r, dmg: c.dmg, ch: Math.random() < 0.5 ? "0" : "1", t: 0 });
          }
        }
      }
      if (A.t > c.dur + 0.3) A.done = true;
    } else if (A.id === "hook") {
      const h = CFG.hook;
      const total = 1 + idx;
      if (A.thrown < total && A.t > h.warn + A.thrown * h.every / S) {
        const a = aimAt(B.x, B.y);
        spawnProj({ kind: "hook", x: B.x, y: B.y + 20, vx: Math.cos(a) * h.speed[idx], vy: Math.sin(a) * h.speed[idx], r: h.r, dmg: h.dmg, bounces: 0, trail: [], t: 0, ang: a, seen: false });
        sfx(520, 0.15, "triangle", 0.12, 260);
        A.thrown++;
      }
      let live = 0;
      for (const p of projs) if (p.kind === "hook") live++;
      if (A.thrown >= total && live === 0) A.done = true;
      if (A.t > 12) A.done = true;
    } else if (A.id === "worms") {
      const w = CFG.worms;
      if (A.t > w.warn && A.n < w.count[idx]) {
        const want = ((A.t - w.warn) / w.time) * w.count[idx];
        while (A.n < want && A.n < w.count[idx]) {
          spawnWorm();
          A.n++;
        }
      }
      if (A.n >= w.count[idx] && worms.length === 0) A.done = true;
      if (A.t > 10) A.done = true;
    } else if (A.id === "timeup") {
      const u = CFG.timeup;
      if (A.t > u.warn && !A.started) {
        A.started = true;
        timeFx = u.dur;
        if (typeof slowTime !== "undefined") slowTime = Math.max(slowTime, u.slow);
        try {
          if (typeof Hardware !== "undefined" && Hardware.oc.state !== "overheat") Hardware.oc.addHeat(u.heat[idx]);
        } catch (e) {}
        sfx(220, 1.0, "sine", 0.2, 55);
      }
      if (A.started && A.wave < u.waves.length && A.t > u.warn + u.waves[A.wave]) {
        const off = Math.random() * TAU;
        for (let i = 0; i < u.orbs; i++) {
          const a = off + (i / u.orbs) * TAU;
          spawnProj({ kind: "orb", x: B.x, y: B.y + 10, vx: Math.cos(a) * u.speed, vy: Math.sin(a) * u.speed, r: 10, dmg: u.dmg, t: 0 });
        }
        A.wave++;
        ring(B.x, B.y, 90, "#ffe600", 0.5);
      }
      if (A.t > u.warn + u.dur) A.done = true;
    } else if (A.id === "laser") {
      const l = CFG.laser;
      const volleys = idx >= 1 ? 2 : 1;
      if (A.volley < volleys && A.t > A.volley * 1.9) {
        spawnLasers(l.count[idx]);
        A.volley++;
      }
      if (A.volley >= volleys && beams.length === 0) A.done = true;
      if (A.t > 8) A.done = true;
    } else if (A.id === "shield") {
      let alive = 0;
      for (const s of shapes) {
        if (s.hp <= 0) continue;
        alive++;
        s.hit = Math.max(0, s.hit - dt);
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.x < arena.cx - arena.hw + s.r || s.x > arena.cx + arena.hw - s.r) s.vx *= -1;
        if (s.y < arena.cy - arena.hh + s.r + 70 || s.y > arena.cy + arena.hh - s.r) s.vy *= -1;
        s.x = clamp(s.x, arena.cx - arena.hw + s.r, arena.cx + arena.hw - s.r);
        s.y = clamp(s.y, arena.cy - arena.hh + s.r + 70, arena.cy + arena.hh - s.r);
        s.shot -= dt;
        if (s.shot <= 0) {
          s.shot = CFG.shield.shotEvery;
          const a = aimAt(s.x, s.y);
          spawnProj({ kind: "glyph", x: s.x, y: s.y, vx: Math.cos(a) * CFG.shield.shotSpeed, vy: Math.sin(a) * CFG.shield.shotSpeed, r: 8, dmg: CFG.shield.shotDmg, ch: Math.random() < 0.5 ? "0" : "1", t: 0 });
        }
      }
      if (alive === 0 || A.t > CFG.shield.timeout) {
        breakShield(alive === 0);
        A.done = true;
      }
    }
  }

  function breakShield(byPlayer) {
    B.shield = false;
    B.stun = 2.2;
    for (const s of shapes) spark(s.x, s.y, "#ffffff", 6, 140);
    shapes = [];
    ring(B.x, B.y, 160, "#ffffff", 0.7);
    shakeA = Math.max(shakeA, 7);
    sfx(300, 0.5, "sawtooth", 0.2, 60);
    say(pickLine(byPlayer ? "shieldBreak" : "hurt"), 2.4);
    speakT = 5;
  }

  function spawnWorm() {
    const side = Math.floor(Math.random() * 4); // 0 left, 1 right, 2 top, 3 bottom
    const L = arena.cx - arena.hw;
    const R = arena.cx + arena.hw;
    const T = arena.cy - arena.hh;
    const D = arena.cy + arena.hh;
    let x;
    let y;
    if (side === 0) {
      x = L - 40;
      y = rand(T + 30, D - 30);
    } else if (side === 1) {
      x = R + 40;
      y = rand(T + 30, D - 30);
    } else if (side === 2) {
      x = rand(L + 30, R - 30);
      y = T - 40;
    } else {
      x = rand(L + 30, R - 30);
      y = D + 40;
    }
    // half of them aim near the ship, half cross the hall
    const tx = Math.random() < 0.5 ? player.x + rand(-60, 60) : rand(L, R);
    const ty = Math.random() < 0.5 ? player.y + rand(-60, 60) : rand(T, D);
    const a = Math.atan2(ty - y, tx - x);
    const sp2 = rand(CFG.worms.speed[0], CFG.worms.speed[1]);
    const r = rand(3.5, 6.5);
    const pal = ["#ff2bd6", "#00f0ff", "#ffe600", "#39ff14", "#ff6a00", "#b36bff", "#ffffff"];
    worms.push({ x: x, y: y, vx: Math.cos(a) * sp2, vy: Math.sin(a) * sp2, n: 5 + Math.floor(Math.random() * 5), r: r, sp: r * 1.9, shape: Math.floor(Math.random() * 3), c: pal[Math.floor(Math.random() * pal.length)], t: 0 });
  }

  function spawnLasers(count) {
    const L = arena.cx - arena.hw;
    const R = arena.cx + arena.hw;
    const T = arena.cy - arena.hh;
    const D = arena.cy + arena.hh;
    const lanes = [];
    let tries = 0;
    while (lanes.length < count && tries++ < 80) {
      const kind = Math.floor(Math.random() * 4);
      let b;
      if (kind === 0) {
        const y = rand(T + 40, D - 40);
        b = { x1: L - 20, y1: y, x2: R + 20, y2: y, k: "h", v: y };
      } else if (kind === 1) {
        const x = rand(L + 40, R - 40);
        b = { x1: x, y1: T - 20, x2: x, y2: D + 20, k: "v", v: x };
      } else if (kind === 2) {
        const o = rand(-0.4, 0.4) * arena.hh;
        b = { x1: L - 20, y1: T - 20 + o + arena.hh * 0.6, x2: R + 20, y2: D + 20 + o - arena.hh * 0.6, k: "d1", v: o };
      } else {
        const o = rand(-0.4, 0.4) * arena.hh;
        b = { x1: L - 20, y1: D + 20 + o - arena.hh * 0.6, x2: R + 20, y2: T - 20 + o + arena.hh * 0.6, k: "d2", v: o };
      }
      let bad = false;
      for (const o of lanes) if (o.k === b.k && Math.abs(o.v - b.v) < CFG.laser.lane) bad = true;
      if (!bad) lanes.push(b);
    }
    for (const b of lanes) {
      // [t1] the camera moves, so the beam goes far past the screen on both sides
      const dx = b.x2 - b.x1;
      const dy = b.y2 - b.y1;
      const l = Math.hypot(dx, dy) || 1;
      const ext = 1500;
      b.x1 -= (dx / l) * ext;
      b.y1 -= (dy / l) * ext;
      b.x2 += (dx / l) * ext;
      b.y2 += (dy / l) * ext;
      b.t = 0;
      b.hit = 0;
      beams.push(b);
    }
    sfx(900, CFG.laser.warn, "sine", 0.06, 1400);
  }

  function segDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l2 = dx * dx + dy * dy || 1;
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
    return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
  }

  // ------------------------------------------------------------------ boss: update
  function updateIntro(dt) {
    st += dt;
    computeArena();
    const k = Math.min(1, dt * 3);
    player.x += (arena.cx - player.x) * k;
    player.y += (arena.cy + arena.hh * 0.45 - player.y) * k;
    B.x = arena.cx;
    B.y = arena.cy - arena.hh * 0.62 + (1 - ease(st / 1.4)) * -140;
    if (st > 3.4 && introStep < 1) {
      introStep = 1;
      say(tr(LINES.intro[1]), 3.4);
    }
    if (st > 6.8 && introStep < 2) {
      introStep = 2;
      say(tr(LINES.intro[2]), 3.4);
    }
    if (st > 10.2) {
      phase = "fight";
      st = 0;
      reshuffle(false);
      announce(tr("THE-HAKER"));
    }
  }

  // [t1] the boss floats near the top of the screen. The camera moves with the ship, so he glides along; when he is off screen
  // he comes back, a little slower than the ship at first and faster the farther he is (he can never be lost for good)
  function followBoss(dt, S) {
    const wx = arena.cx + Math.sin(B.t * 0.55 * S) * arena.hw * 0.5;
    const wy = arena.cy - arena.hh * 0.62 + Math.sin(B.t * 1.2) * 12;
    const dx = wx - B.x;
    const dy = wy - B.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) return;
    const off = offscreen(B.x, B.y);
    const cap = Math.min(CFG.follow.max, CFG.follow.speed + off * CFG.follow.boost);
    const step = Math.min(dist * Math.min(1, dt * 4), cap * dt);
    B.x += (dx / dist) * step;
    B.y += (dy / dist) * step;
    B.x = clamp(B.x, bounds.x + 70, bounds.x + bounds.w - 70);
    B.y = clamp(B.y, bounds.y + 70, bounds.y + bounds.h - 70);
  }

  function updateFight(dt) {
    computeArena();
    B.t += dt;
    B.hit = Math.max(0, B.hit - dt);
    B.stun = Math.max(0, B.stun - dt);
    invul = Math.max(0, invul - dt);
    touchCd = Math.max(0, touchCd - dt);
    speakT = Math.max(0, speakT - dt);
    hurtLineT = Math.max(0, hurtLineT - dt);
    applyLocks(dt);
    // [t1] no cage any more: the ship is only stopped by the border of the (big) map and by the pillars
    if (typeof Raid !== "undefined" && Raid.active) Raid.collide(player, 12);

    // [t1] he wants to be on screen: he floats at the top of it, and if you run away he flies after you (and keeps attacking)
    const S = sp();
    followBoss(dt, S);
    updateShift(dt);

    // touch
    if (touchCd <= 0 && Math.hypot(player.x - B.x, player.y - B.y) < CFG.r + 14) {
      touchCd = CFG.touch.cd;
      if (hitPlayer(CFG.touch.dmg, B.x, B.y, "#ffffff")) {
        lockButtons(CFG.touch.buttons, Math.random() < CFG.touch.ocChance ? CFG.touch.oc : 0);
      }
    }

    // his attacks
    if (!B.stun) {
      gapT -= dt;
      const maxAtk = B.idx >= 2 ? 2 : 1;
      if (gapT <= 0 && atks.length < maxAtk) {
        startAttack(pickAttack());
        gapT = B.idx >= 2 && atks.length < 2 ? 1.0 : 999;
      }
    }
    for (const A of atks) updateAttack(A, dt);
    atks = atks.filter((A) => !A.done);
    if (atks.length < prevAtks) gapT = Math.min(gapT, CFG.gap[B.idx]);
    prevAtks = atks.length;

    updateThings(dt);

    if (B.hit > 0.05 && Math.random() < dt * 8) spark(B.x + rand(-30, 30), B.y + rand(-30, 30), "#ffffff", 1, 80);
  }

  // projectiles, worms, beams, sparks (also used while the finale runs)
  function updateThings(dt) {
    const slowT = timeFx > 0 ? 0.45 : 1;
    timeFx = Math.max(0, timeFx - dt);
    const L = arena.cx - arena.hw;
    const R = arena.cx + arena.hw;
    const T = arena.cy - arena.hh;
    const D = arena.cy + arena.hh;
    for (let i = projs.length - 1; i >= 0; i--) {
      const p = projs[i];
      p.t += dt;
      const px = p.x;
      const py = p.y;
      const k = dt * (p.kind === "hook" ? 1 : slowT);
      p.x += p.vx * k;
      p.y += p.vy * k;
      let dead = false;
      if (p.kind === "hook") {
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 14) p.trail.shift();
        let bounced = false;
        // [t1] a hook that was thrown from off screen does not bounce until it has been on screen once
        const inView = p.x > L + p.r && p.x < R - p.r && p.y > T + p.r && p.y < D - p.r;
        if (!p.seen) {
          if (inView) p.seen = true;
          else if (p.t > 5.5) dead = true;
        }
        if (p.seen) {
          if (p.x < L + p.r) {
            p.x = L + p.r;
            p.vx = Math.abs(p.vx);
            bounced = true;
          } else if (p.x > R - p.r) {
            p.x = R - p.r;
            p.vx = -Math.abs(p.vx);
            bounced = true;
          }
          if (p.y < T + p.r) {
            p.y = T + p.r;
            p.vy = Math.abs(p.vy);
            bounced = true;
          } else if (p.y > D - p.r) {
            p.y = D - p.r;
            p.vy = -Math.abs(p.vy);
            bounced = true;
          }
        }
        if (bounced) {
          p.bounces++;
          spark(p.x, p.y, "#00f0ff", 5, 120);
          if (p.bounces > CFG.hook.bounces) dead = true;
        }
        p.ang = Math.atan2(p.vy, p.vx);
      } else {
        if (p.t > 9) dead = true; // [t1] the map is bigger than the screen: they live until a wall or the map border stops them
        else if (typeof Raid !== "undefined" && Raid.active && Raid.hitsWall(px, py, p.x, p.y)) {
          spark(p.x, p.y, "#39ff14", 3, 80);
          dead = true;
        }
      }
      if (!dead && phase === "fight" && Math.hypot(p.x - player.x, p.y - player.y) < p.r + PLAYER_HIT_R) {
        if (hitPlayer(p.dmg, p.x, p.y, p.kind === "hook" ? "#00f0ff" : "#39ff14")) dead = true;
      }
      if (dead) projs.splice(i, 1);
    }
    for (let i = worms.length - 1; i >= 0; i--) {
      const w = worms[i];
      w.t += dt;
      w.x += w.vx * dt * slowT;
      w.y += w.vy * dt * slowT;
      const len = Math.hypot(w.vx, w.vy) || 1;
      const ux = w.vx / len;
      const uy = w.vy / len;
      const tailX = w.x - ux * w.sp * w.n;
      const tailY = w.y - uy * w.sp * w.n;
      const out = (x, y) => x < L - 120 || x > R + 120 || y < T - 120 || y > D + 120;
      if (w.t > 0.6 && out(w.x, w.y) && out(tailX, tailY)) {
        worms.splice(i, 1);
        continue;
      }
      if (phase === "fight") {
        for (let s = 0; s < w.n; s++) {
          const sx = w.x - ux * w.sp * s;
          const sy = w.y - uy * w.sp * s;
          if (Math.hypot(sx - player.x, sy - player.y) < w.r + PLAYER_HIT_R) {
            if (hitPlayer(CFG.worms.dmg, sx, sy, w.c)) break;
          }
        }
      }
    }
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i];
      b.t += dt;
      b.hit = Math.max(0, b.hit - dt);
      const fireOn = b.t > CFG.laser.warn && b.t < CFG.laser.warn + CFG.laser.fire;
      if (b.t > CFG.laser.warn + CFG.laser.fire) {
        beams.splice(i, 1);
        continue;
      }
      if (fireOn && b.t - dt <= CFG.laser.warn) {
        sfx(180, 0.4, "sawtooth", 0.14, 70);
        shakeA = Math.max(shakeA, 4);
      }
      if (fireOn && b.hit <= 0 && phase === "fight" && segDist(player.x, player.y, b.x1, b.y1, b.x2, b.y2) < CFG.laser.half + 9) {
        if (hitPlayer(CFG.laser.dmg, player.x, player.y, "#ff3b30")) b.hit = 0.45;
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.t -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.t <= 0) sparks.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.k += dt / r.t;
      if (r.k >= 1) rings.splice(i, 1);
    }
    for (let i = slashes.length - 1; i >= 0; i--) {
      slashes[i].t -= dt;
      if (slashes[i].t <= 0) slashes.splice(i, 1);
    }
    flashT = Math.max(0, flashT - dt);
    glitchT = Math.max(0, glitchT - dt);
    shakeA = Math.max(0, shakeA - dt * 14);
    if (banner.t > 0) banner.t -= dt;
    if (bubble) {
      bubble.t += dt;
      if (bubble.t > bubble.hold + 0.6 + bubble.text.length / 38) bubble = null;
    }
  }

  // ------------------------------------------------------------------ boss: being shot
  function target() {
    if (phase !== "fight" || !B) return null;
    if (B.shield) {
      let best = null;
      let bd = Infinity;
      for (const s of shapes) {
        if (s.hp <= 0) continue;
        const d = Math.hypot(s.x - player.x, s.y - player.y);
        if (d < bd) {
          bd = d;
          best = s;
        }
      }
      return best ? { x: best.x, y: best.y, r: best.r, dead: false } : null;
    }
    return { x: B.x, y: B.y, r: CFG.r, dead: false };
  }

  function bulletHit(bl) {
    if (phase !== "fight" || !B) return false;
    if (B.shield) {
      for (const s of shapes) {
        if (s.hp <= 0) continue;
        if (Math.hypot(bl.x - s.x, bl.y - s.y) < s.r + 6) {
          s.hp -= bl.dmg;
          s.hit = 0.08;
          spark(bl.x, bl.y, "#ffffff", 2, 90);
          if (s.hp <= 0) {
            spark(s.x, s.y, "#00f0ff", 12, 170);
            ring(s.x, s.y, 50, "#00f0ff", 0.4);
            sfx(700, 0.12, "square", 0.1, 300);
          }
          return true;
        }
      }
      if (Math.hypot(bl.x - B.x, bl.y - B.y) < CFG.r + 14) {
        spark(bl.x, bl.y, "#7dffb0", 2, 90);
        return true;
      }
      return false;
    }
    if (Math.hypot(bl.x - B.x, bl.y - B.y) < CFG.r + 12) {
      B.hp -= bl.dmg;
      B.hit = 0.08;
      spark(bl.x, bl.y, "#ffffff", 1, 90);
      checkThresholds();
      return true;
    }
    return false;
  }

  function checkThresholds() {
    if (B.hp <= 0) {
      B.hp = 0;
      startCharge();
      return;
    }
    const f = B.hp / B.maxHp;
    const idx = phaseIdx();
    if (idx > B.idx) {
      B.idx = idx;
      projs = [];
      worms = [];
      beams = [];
      gapT = 2.2;
      glitchT = 0.5;
      flashT = 0.25;
      shakeA = 8;
      ring(B.x, B.y, 220, "#ff2bd6", 0.8);
      say(pickLine(idx === 1 ? "phase2" : "phase3"), 3.4);
      speakT = 6;
      announce(tr(idx === 1 ? "PHASE 2" : "PHASE 3"));
      sfx(120, 0.7, "sawtooth", 0.2, 50);
    }
    if (!B.desk && f <= CFG.desk) {
      B.desk = true;
      projs = [];
      worms = [];
      beams = [];
      shapes = [];
      B.shield = false;
      atks = atks.filter((A) => A.id !== "shield");
      reshuffle(true);
      gapT = 2.4;
      say(pickLine("desk"), 4.2);
      speakT = 6;
      announce(tr("FAKE DESKTOP"));
    }
  }

  // ------------------------------------------------------------------ finale
  function startCharge() {
    phase = "charge";
    st = 0;
    ft = 0;
    B.hp = 1;
    B.shield = false;
    projs = [];
    worms = [];
    beams = [];
    shapes = [];
    atks = [];
    banner.t = 0;
    unlockButtons();
    btnLock = 0;
    ocLock = 0;
    timeFx = 0;
    say(tr("...You know what? Enough. EVERYTHING. AT ONCE."), 4.2);
    sfx(60, 1.4, "sawtooth", 0.25, 160);
    if (!inSandbox() && !practice()) {
      runKrept += CFG.krept;
      if (floats.length < 40) floats.push({ x: player.x, y: player.y - 40, text: "+" + CFG.krept + " KREPT", t: 3, c: "#ffffff" });
    }
    ball = { r: 8, x: B.x, y: B.y, fired: false, vx: 0, vy: 0, t: 0 };
  }

  const EU_S = 40;
  function euY() {
    return player.y - 48;
  }
  // where the centre of the ball is when it touches EUCLID's top
  function ballHitY() {
    return euY() - EU_S - (ball ? ball.r : 30) * 0.7;
  }

  function updateFinale(dt) {
    computeArena();
    st += dt;
    const sdt = dt * ts;
    updateThings(dt);
    speakT = 0;
    if (phase === "charge") {
      const k = Math.min(1, dt * 2);
      B.x += (arena.cx - B.x) * k;
      B.y += (arena.cy - arena.hh * 0.66 - B.y) * k;
      player.x += (arena.cx - player.x) * k;
      player.y += (arena.cy + arena.hh * 0.8 - player.y) * k;
      player.angle = 0;
      const maxR = clamp(Math.min(arena.hw, arena.hh) * 0.26, 34, 70);
      ball.r = 6 + (maxR - 6) * ease(st / 4.4);
      ball.x = B.x;
      ball.y = B.y + 70 + ball.r * 0.4;
      shakeA = Math.max(shakeA, 2 + st * 2);
      if (Math.random() < dt * 30) spark(ball.x + rand(-ball.r, ball.r), ball.y + rand(-ball.r, ball.r), Math.random() < 0.5 ? "#39ff14" : "#ff2bd6", 1, 60);
      if (st > 4.8) {
        phase = "fire";
        st = 0;
        ts = 0.2;
        ball.fired = true;
        ball.y0 = ball.y;
        ball.yHit = Math.max(ball.y0 + 40, ballHitY());
        flashT = 0.4;
        shakeA = 14;
        sfx(400, 1.0, "sawtooth", 0.3, 40);
        if (navigator.vibrate) navigator.vibrate([90, 40, 220]);
      }
    } else if (phase === "fire") {
      // slow motion: the ball crawls toward the ship while EUCLID slides in from the edge of the screen
      const u = clamp(st / 2.2, 0, 1);
      ball.y = ball.y0 + (ball.yHit - ball.y0) * u * u;
      if (!eu && st > 0.2) {
        eu = { x: arena.cx - arena.hw - 70, y: euY(), ang: 0, broken: false, t: 0, fall: 0, bits: [], fadeT: 0, said: false, x0: arena.cx - arena.hw - 70 };
      }
      if (eu) {
        eu.t += sdt;
        eu.x = eu.x0 + (player.x - eu.x0) * ease((st - 0.2) / 1.9);
        eu.y = euY();
        eu.ang = Math.sin(eu.t * 3) * 0.08;
      }
      if (u >= 1 && eu) {
        // the hit
        phase = "euclid";
        st = 0;
        flashT = 0.9;
        shakeA = 16;
        ring(player.x, euY() - EU_S, 260, "#ffffff", 0.9);
        spark(player.x, euY() - EU_S, "#ffffff", 40, 320);
        spark(player.x, euY() - EU_S, "#ffe600", 30, 260);
        eu.broken = true;
        for (let i = 0; i < 9; i++) eu.bits.push({ x: 0, y: 0, vx: rand(-260, 260), vy: rand(-320, 80), r: rand(0, TAU), vr: rand(-9, 9), l: rand(14, 34) });
        ball = null;
        sfx(90, 1.2, "sawtooth", 0.35, 25);
        if (navigator.vibrate) navigator.vibrate([200, 60, 300]);
      }
    } else if (phase === "euclid") {
      // slow motion eases back; EUCLID falls into the bottom-left corner of the screen
      ts = 0.2 + 0.8 * ease(st / 3.4);
      eu.t += sdt;
      eu.fall = clamp(st / 1.5, 0, 1);
      const cxE = arena.cx - arena.hw + 60;
      const cyE = arena.cy + arena.hh - 50;
      const f = ease(eu.fall);
      eu.x = player.x + (cxE - player.x) * f;
      eu.y = euY() + (cyE - euY()) * (f * f);
      eu.ang = f * -1.1;
      for (const b of eu.bits) {
        b.x += b.vx * sdt;
        b.y += b.vy * sdt;
        b.vy += 500 * sdt;
        b.r += b.vr * sdt;
      }
      if (st > 1.4 && !eu.said) {
        eu.said = true;
        say(tr("This is because you finished your math homework."), 3.6, "#ffe600", "euclid");
      }
      B.x += Math.sin(elapsed * 40) * 0.3;
      if (st > 5.4) {
        eu.fadeT += dt;
        if (Math.random() < dt * 60) spark(eu.x + rand(-40, 40), eu.y + rand(-30, 20), "#ffe600", 1, 70);
        if (eu.fadeT > 1.5) {
          eu = null;
          bubble = null;
          startAura();
        }
      }
    } else if (phase === "aura") {
      ts = 1;
      aura = clamp(st / 4.6, 0, 1);
      zoomK = 1 + 0.16 * ease(aura);
      player.angle = Math.atan2(B.x - player.x, -(B.y - player.y));
      tint = st > 1.0;
      shakeA = Math.max(shakeA, 2 + aura * 7);
      if (Math.random() < dt * (10 + aura * 40)) spark(player.x + rand(-30, 30), player.y + rand(-10, 30), aura > 0.5 ? "#ff1a1a" : "#ffb000", 1, 120);
      B.x += Math.sin(elapsed * 55) * 2 * aura;
      if (st > 1.9 && !bubble && !phaseSaid.aura) {
        phaseSaid.aura = true;
        say(tr("Whoa, whoa, whoa!!! Calm down, chill."), 3, "#e8fff0");
      }
      if (st > 5.2) startSlice();
    } else if (phase === "slice") {
      updateSlice(dt);
    } else if (phase === "white") {
      whiteA = clamp(st / 1.6, 0, 1);
      ts = 1;
      for (const s of shards) {
        s.dx += s.vx * dt;
        s.dy += s.vy * dt;
        s.rot += s.vr * dt;
        s.vy -= 22 * dt;
        s.a = Math.max(0, s.a - dt * 0.55);
      }
      if (st > 1.8) {
        phase = "credits";
        st = 0;
        credT = 0;
        tapReady = false;
        bindTap();
      }
    } else if (phase === "credits") {
      credT += dt;
      whiteA = 1;
      if (credT > 3.5) tapReady = true;
      if (credT > 14 && !calledEnd) endAll();
    }
  }

  const phaseSaid = { aura: false };

  function startAura() {
    phase = "aura";
    st = 0;
    aura = 0;
    phaseSaid.aura = false;
    ts = 1;
    flashT = 0.3;
    sfx(220, 3.2, "sawtooth", 0.18, 900);
  }

  function startSlice() {
    phase = "slice";
    st = 0;
    invert = true;
    ts = 1;
    shakeA = 0;
    slicePlan = [];
    const base = [-1.2, 0.35, 1.9];
    for (let i = 0; i < 3; i++) slicePlan.push({ a: base[i], d: 0.5 - i * 0.05 });
    for (let i = 0; i < 10; i++) slicePlan.push({ a: Math.random() * Math.PI, d: 0.09 });
    sliceI = 0;
    sliceT = -0.5; // a breath of silence: the world stopped
    sfx(80, 0.5, "sine", 0.25, 40);
  }

  function updateSlice(dt) {
    sliceT += dt;
    const S = slicePlan[sliceI];
    if (!S) {
      // all cuts done: a heartbeat of silence, then time moves again and he falls apart
      if (sliceT > 0.9 || (sliceI >= slicePlan.length && sliceT > 0.9)) {
        invert = false;
        makeShards();
        phase = "white";
        st = 0;
        say(tr("Ow."), 2.4, "#e8fff0");
        flashT = 0.4;
        sfx(500, 1.0, "triangle", 0.12, 90);
      }
      return;
    }
    if (sliceT < 0) return;
    const D = 360;
    const dx = Math.cos(S.a);
    const dy = Math.sin(S.a);
    const k = clamp(sliceT / S.d, 0, 1);
    const from = { x: B.x - dx * D, y: B.y - dy * D };
    const to = { x: B.x + dx * D, y: B.y + dy * D };
    player.x = from.x + (to.x - from.x) * ease(k);
    player.y = from.y + (to.y - from.y) * ease(k);
    player.angle = Math.atan2(to.x - from.x, -(to.y - from.y));
    if (k >= 1) {
      slashes.push({ x1: from.x, y1: from.y, x2: to.x, y2: to.y, t: 0.9, max: 0.9 });
      spark(B.x, B.y, "#ffffff", 6, 200);
      shakeA = Math.max(shakeA, 6);
      sfx(900 + sliceI * 90, 0.06, "square", 0.1, 300);
      sliceI++;
      sliceT = S.d > 0.2 ? -0.12 : -0.0;
      if (sliceI >= slicePlan.length) sliceT = 0;
    }
  }

  function makeShards() {
    shards = [];
    const iw = MASK.width || 278;
    const ih = MASK.height || 375;
    const cols = 4;
    const rows = 5;
    const pts = [];
    for (let j = 0; j <= rows; j++) {
      pts[j] = [];
      for (let i = 0; i <= cols; i++) {
        const jx = i > 0 && i < cols ? (Math.random() - 0.5) * 0.6 : 0;
        const jy = j > 0 && j < rows ? (Math.random() - 0.5) * 0.6 : 0;
        pts[j][i] = { x: ((i + jx) / cols) * iw, y: ((j + jy) / rows) * ih };
      }
    }
    const tri = (a, b, c) => {
      const cx = (a.x + b.x + c.x) / 3;
      const cy = (a.y + b.y + c.y) / 3;
      const sc = CFG.drawH / ih;
      const ox = (cx - iw / 2) * sc;
      const oy = (cy - ih / 2) * sc;
      const m = Math.hypot(ox, oy) || 1;
      shards.push({ p: [a, b, c], cx: cx, cy: cy, dx: 0, dy: 0, vx: (ox / m) * rand(20, 70) + rand(-15, 15), vy: (oy / m) * rand(20, 70) + rand(-35, 5), rot: 0, vr: rand(-1.4, 1.4), a: 1 });
    };
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = pts[j][i];
        const b = pts[j][i + 1];
        const c = pts[j + 1][i];
        const d = pts[j + 1][i + 1];
        if (Math.random() < 0.5) {
          tri(a, b, c);
          tri(b, d, c);
        } else {
          tri(a, b, d);
          tri(a, d, c);
        }
      }
    }
  }

  function bindTap() {
    if (tapBound) return;
    tapBound = true;
    window.addEventListener(
      "pointerdown",
      function () {
        if (phase === "credits" && tapReady && !calledEnd) endAll();
      },
      true
    );
  }

  function endAll() {
    if (calledEnd) return;
    calledEnd = true;
    tint = false;
    if (inSandbox()) {
      sandboxDown();
      return;
    }
    finishRaid({ boss: "THE-HAKER", fromWhite: true });
  }

  function sandboxDown() {
    resetBoss();
    phase = "swarm";
    swarmT = 0;
    if (typeof Raid !== "undefined" && Raid.map && Raid.map.allWalls) Raid.map.walls = Raid.map.allWalls.slice();
    unlockButtons();
    if (typeof wavePhase !== "undefined") wavePhase = "sandbox";
    if (typeof waveSpawning !== "undefined") waveSpawning = false;
    try {
      hud.classList.remove("hidden");
      statusText.textContent = "SANDBOX ZONE";
      lastSec = -1;
      showBanner("THE-HAKER DEFEATED", 3, "#39ff14");
    } catch (e) {}
  }

  // ------------------------------------------------------------------ the main loop hooks
  function update(dt) {
    if (!running) return;
    if (phase === "stop") updateStop(dt);
    else if (phase === "intro") {
      updateIntro(dt);
      updateThings(dt);
    } else if (phase === "fight") {
      if (B) updateFight(dt);
    } else if (B) updateFinale(dt);
    if (phase === "stop") {
      updateThings(dt);
      shakeA = Math.max(shakeA, st < 1.2 ? 9 : 2);
    }
  }

  function bossActive() {
    return phase !== "off" && phase !== "swarm";
  }
  function isFrozen() {
    return bossActive() && phase !== "fight";
  }
  function cameraOwned() {
    return bossActive();
  }
  // [t1] in the fight the camera follows the ship over the big map; in the scenes it goes to `focus`
  function updateCamera(dt, c) {
    if (phase === "fight" && bounds.w) {
      const tx = bounds.x + camAxis(player.x - bounds.x, width, bounds.w);
      const ty = bounds.y + camAxis(player.y - bounds.y, height, bounds.h);
      const k = st < CFG.follow.camBlend ? Math.min(1, dt * 6) : 1;
      c.x += (tx - c.x) * k;
      c.y += (ty - c.y) * k;
      focus.x = c.x;
      focus.y = c.y;
      return;
    }
    const k = Math.min(1, dt * 3);
    c.x += (focus.x - c.x) * k;
    c.y += (focus.y - c.y) * k;
  }
  function shake() {
    if (shakeA <= 0.05) return null;
    return { x: (Math.random() - 0.5) * shakeA, y: (Math.random() - 0.5) * shakeA };
  }
  function zoom() {
    return zoomK;
  }
  function shipTint() {
    return tint ? "#ff1f1f" : null;
  }

  // ------------------------------------------------------------------ drawing: the arena backgrounds
  const halo = {};
  function haloSprite(color) {
    let c = halo[color];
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
    halo[color] = c;
    return c;
  }
  function drawHalo(ctx, x, y, r, color, alpha) {
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * alpha;
    ctx.drawImage(haloSprite(color), x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = a;
  }

  function drawBack(ctx, cam, vw, vh, time) {
    if (!running) return;
    const x0 = cam.x - vw / 2;
    const y0 = cam.y - vh / 2;
    if (phase === "swarm" || phase === "stop") {
      // the hall: a faint grid of the same colours as the swarm
      ctx.save();
      ctx.globalAlpha = 0.1;
      ctx.strokeStyle = "#39ff14";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const g = 120;
      for (let x = Math.floor(x0 / g) * g; x < x0 + vw + g; x += g) {
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y0 + vh);
      }
      for (let y = Math.floor(y0 / g) * g; y < y0 + vh + g; y += g) {
        ctx.moveTo(x0, y);
        ctx.lineTo(x0 + vw, y);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (!B) return;
    ctx.save();
    ctx.fillStyle = "#03060a";
    ctx.fillRect(x0 - 10, y0 - 10, vw + 20, vh + 20);
    ctx.beginPath();
    if (bounds.w) ctx.rect(bounds.x, bounds.y, bounds.w, bounds.h);
    else ctx.rect(arena.cx - arena.hw, arena.cy - arena.hh, arena.hw * 2, arena.hh * 2);
    ctx.clip();
    drawTheme(ctx, time, x0, y0, vw, vh);
    ctx.restore();
  }

  // [t1] the backgrounds are the ones of the game's own maps (drawn over the part of the big map you can see):
  // 0 Sloume-A (green grid)   1 Euclid's-rage (dark red + triangles)   2 Core-Bay (circuit floor)   3 The-Terminal (void)
  // 4 Dying-Disk (grey platter)   5 the fake desktop (only the last part of the fight)
  function drawTheme(ctx, time, x0, y0, vw, vh) {
    const x1 = x0 + vw;
    const y1 = y0 + vh;
    const mx = bounds.w ? bounds.x + bounds.w / 2 : arena.cx;
    const my = bounds.w ? bounds.y + bounds.h / 2 : arena.cy;
    if (theme === 0) {
      // Sloume-A: the green grid
      ctx.strokeStyle = "rgba(57,255,20," + (0.15 + 0.03 * Math.sin(time * 1.6)).toFixed(3) + ")";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const g = 60;
      for (let x = Math.floor(x0 / g) * g; x < x1 + g; x += g) {
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y1);
      }
      for (let y = Math.floor(y0 / g) * g; y < y1 + g; y += g) {
        ctx.moveTo(x0, y);
        ctx.lineTo(x1, y);
      }
      ctx.stroke();
    } else if (theme === 1) {
      // Euclid's-rage: a dark red tint and a lattice of triangles
      ctx.fillStyle = "rgba(34,0,4,0.78)";
      ctx.fillRect(x0, y0, vw, vh);
      const S = 96;
      const H = S * 0.866;
      const k = 1 / Math.tan(Math.PI / 3);
      ctx.strokeStyle = "rgba(255,45,45," + (0.08 + 0.03 * Math.sin(time * 1.5)).toFixed(3) + ")";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let y = Math.floor(y0 / H) * H; y <= y1; y += H) {
        ctx.moveTo(x0, y);
        ctx.lineTo(x1, y);
      }
      const cStart = Math.floor((x0 - y1 * k) / S) * S;
      for (let c = cStart; c <= x1 + y1 * k; c += S) {
        ctx.moveTo(c + y0 * k, y0);
        ctx.lineTo(c + y1 * k, y1);
      }
      const dStart = Math.floor((x0 + y0 * k) / S) * S;
      for (let d = dStart; d <= x1 + y1 * k + S; d += S) {
        ctx.moveTo(d - y0 * k, y0);
        ctx.lineTo(d - y1 * k, y1);
      }
      ctx.stroke();
    } else if (theme === 2) {
      // Core-Bay: a circuit floor, cables and rings around the middle of the map, a data pulse running to the centre
      ctx.fillStyle = "rgba(0,22,8,0.55)";
      ctx.fillRect(x0, y0, vw, vh);
      ctx.strokeStyle = "rgba(57,255,20,0.10)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        ctx.moveTo(mx + Math.cos(a) * 62, my + Math.sin(a) * 62);
        ctx.lineTo(mx + Math.cos(a) * 1100, my + Math.sin(a) * 1100);
      }
      for (const r of [190, 380, 570, 760]) {
        ctx.moveTo(mx + r, my);
        ctx.arc(mx, my, r, 0, TAU);
      }
      ctx.stroke();
      ctx.fillStyle = "rgba(0,240,255,0.55)";
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        const d = 1100 - ((time * 160 + i * 270) % 1040);
        ctx.fillRect(mx + Math.cos(a) * d - 3, my + Math.sin(a) * d - 3, 6, 6);
      }
      ctx.strokeStyle = "rgba(57,255,20,0.16)";
      ctx.lineWidth = 3;
      for (const q of [[-520, -520], [520, -520], [-520, 520], [520, 520]]) ctx.strokeRect(mx + q[0] - 75, my + q[1] - 75, 150, 150);
    } else if (theme === 3) {
      // The-Terminal: the black void with the faint green grid of the tutorial
      ctx.fillStyle = "#000";
      ctx.fillRect(x0, y0, vw, vh);
      ctx.strokeStyle = "rgba(30,120,30,0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const g = 38;
      for (let x = Math.floor(x0 / g) * g; x < x1 + g; x += g) {
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y1);
      }
      for (let y = Math.floor(y0 / g) * g; y < y1 + g; y += g) {
        ctx.moveTo(x0, y);
        ctx.lineTo(x1, y);
      }
      ctx.stroke();
    } else if (theme === 4) {
      // Dying-Disk: a dark grey platter, concentric tracks that flicker like a dying disk
      ctx.fillStyle = "#0d0d0d";
      ctx.fillRect(x0, y0, vw, vh);
      const flick = 0.85 + (Math.sin(time * 31) + Math.sin(time * 17.3)) * 0.04;
      ctx.lineWidth = 8;
      ctx.strokeStyle = "#202020";
      ctx.beginPath();
      for (let r = 140; r < 1500; r += 70) {
        ctx.moveTo(mx + r, my);
        ctx.arc(mx, my, r, 0, TAU);
      }
      ctx.stroke();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = "#7d7d7d";
      ctx.globalAlpha = flick;
      ctx.beginPath();
      for (let r = 140; r < 1500; r += 70) {
        ctx.moveTo(mx + r, my);
        ctx.arc(mx, my, r, 0, TAU);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "rgba(120,120,120,0.12)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU;
        ctx.moveTo(mx + Math.cos(a) * 140, my + Math.sin(a) * 140);
        ctx.lineTo(mx + Math.cos(a) * 1500, my + Math.sin(a) * 1500);
      }
      ctx.stroke();
    } else {
      const R = bounds.w ? bounds : { x: arena.cx - arena.hw, y: arena.cy - arena.hh, w: arena.hw * 2, h: arena.hh * 2 };
      drawDesktop(ctx, time, R.x, R.y, R.w, R.h);
    }
  }

  // the fake desktop of the last 5%: only a picture, nothing works
  function drawDesktop(ctx, time, L, T, W, H) {
    const g = ctx.createLinearGradient(0, T, 0, T + H);
    g.addColorStop(0, "#0d3b66");
    g.addColorStop(1, "#1d6fa5");
    ctx.fillStyle = g;
    ctx.fillRect(L, T, W, H);
    // hill
    ctx.fillStyle = "#2f7d32";
    ctx.beginPath();
    ctx.ellipse(L + W * 0.3, T + H * 0.95, W * 0.6, H * 0.35, 0, Math.PI, TAU);
    ctx.fill();
    // icons
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "center";
    const icons = ["My PC", "Trash", "homework", "doom?", "secret"];
    for (let i = 0; i < icons.length; i++) {
      const x = L + 36;
      const y = T + 50 + i * 62;
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillRect(x - 14, y - 14, 28, 24);
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.fillRect(x - 14, y - 14, 28, 6);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(icons[i], x, y + 24);
    }
    // taskbar
    ctx.fillStyle = "#101820";
    ctx.fillRect(L, T + H - 30, W, 30);
    ctx.fillStyle = "#39ff14";
    ctx.fillRect(L + 6, T + H - 25, 54, 20);
    ctx.fillStyle = "#031003";
    ctx.textAlign = "left";
    ctx.font = "bold 11px monospace";
    ctx.fillText("START", L + 14, T + H - 11);
    ctx.fillStyle = "#c9d2da";
    ctx.textAlign = "right";
    ctx.fillText("not-working o'clock", L + W - 10, T + H - 11);
    // the windows (the cover pillars)
    if (M) {
      for (const w of M.walls) {
        if (w.t !== "rect") continue;
        ctx.fillStyle = "rgba(230,236,244,0.92)";
        ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.fillStyle = "#2b5fff";
        ctx.fillRect(w.x, w.y, w.w, 14);
        ctx.fillStyle = "#ff3b30";
        ctx.fillRect(w.x + w.w - 12, w.y + 2, 10, 10);
        ctx.fillStyle = "#101820";
        ctx.font = "9px monospace";
        ctx.textAlign = "left";
        ctx.fillText("does not work", w.x + 6, w.y + 30);
      }
    }
  }

  // ------------------------------------------------------------------ drawing: the world layer (above the enemies, under the ship)
  function drawWorld(ctx, cam, vw, vh, time) {
    if (!running) return;
    // [t1] the announced map shift: ghosts of the new pillars flicker before they appear
    if (pending && pending.walls.length) {
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#ffe600";
      ctx.fillStyle = "rgba(255,230,0,0.06)";
      ctx.globalAlpha = 0.35 + 0.45 * Math.abs(Math.sin(time * 9));
      for (const w of pending.walls) {
        ctx.beginPath();
        if (w.t === "circle") ctx.arc(w.x, w.y, w.r, 0, TAU);
        else ctx.rect(w.x, w.y, w.w, w.h);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    // [t1] the boss is off screen: an arrow at the edge shows where he is (red while he attacks)
    if (phase === "fight" && B) {
      const dx = B.x - cam.x;
      const dy = B.y - cam.y;
      const hx = vw / 2 - 30;
      const hy = vh / 2 - 30;
      if (Math.abs(dx) > hx + 40 || Math.abs(dy) > hy + 40) {
        const k = Math.min(hx / Math.max(1, Math.abs(dx)), hy / Math.max(1, Math.abs(dy)));
        const busy = atks.length > 0;
        ctx.save();
        ctx.translate(cam.x + dx * k, cam.y + dy * k);
        ctx.rotate(Math.atan2(dy, dx));
        ctx.globalAlpha = busy ? 0.55 + 0.45 * Math.abs(Math.sin(time * 10)) : 0.85;
        ctx.fillStyle = busy ? "#ff3b30" : "#39ff14";
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-10, -11);
        ctx.lineTo(-10, 11);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    // beam warnings and beams
    for (const b of beams) {
      const fireOn = b.t > CFG.laser.warn;
      ctx.save();
      ctx.lineCap = "round";
      if (!fireOn) {
        const p = 0.4 + 0.6 * Math.abs(Math.sin(b.t * 18));
        ctx.globalAlpha = 0.3 + 0.5 * p;
        ctx.strokeStyle = "#ff3b30";
        ctx.lineWidth = 2;
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
      } else {
        const f = 1 - (b.t - CFG.laser.warn) / CFG.laser.fire;
        ctx.globalAlpha = 0.35 * f;
        ctx.strokeStyle = "#ff3b30";
        ctx.lineWidth = CFG.laser.half * 2.6;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = CFG.laser.half * 0.9;
        ctx.stroke();
        ctx.globalAlpha = 0.9 * f;
        ctx.strokeStyle = "#ff3b30";
        ctx.lineWidth = CFG.laser.half * 1.6;
        ctx.stroke();
      }
      ctx.restore();
    }
    // shield shapes
    for (const s of shapes) {
      if (s.hp <= 0) continue;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(time * 0.8 + s.k);
      ctx.fillStyle = s.hit > 0 ? "#ffffff" : "rgba(0,240,255,0.25)";
      ctx.strokeStyle = "#00f0ff";
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (s.k === 0) ctx.rect(-s.r, -s.r, s.r * 2, s.r * 2);
      else if (s.k === 1) ctx.arc(0, 0, s.r, 0, TAU);
      else {
        ctx.moveTo(0, -s.r * 1.15);
        ctx.lineTo(s.r * 1.05, s.r * 0.8);
        ctx.lineTo(-s.r * 1.05, s.r * 0.8);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = "#101820";
      ctx.fillRect(s.x - 18, s.y + s.r + 8, 36, 4);
      ctx.fillStyle = "#00f0ff";
      ctx.fillRect(s.x - 18, s.y + s.r + 8, (36 * s.hp) / s.maxHp, 4);
      if (B && B.shield) {
        ctx.globalAlpha = 0.25;
        ctx.strokeStyle = "#00f0ff";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 8]);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(B.x, B.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
    }
    // worms
    for (const w of worms) {
      const len = Math.hypot(w.vx, w.vy) || 1;
      const ux = w.vx / len;
      const uy = w.vy / len;
      for (let s = w.n - 1; s >= 0; s--) {
        const sx = w.x - ux * w.sp * s;
        const sy = w.y - uy * w.sp * s;
        const rr = w.r * (s === 0 ? 1.25 : 1 - s * 0.05);
        ctx.fillStyle = w.c;
        ctx.globalAlpha = s === 0 ? 1 : 0.85 - s * 0.05;
        if (w.shape === 0) {
          ctx.beginPath();
          ctx.arc(sx, sy, rr, 0, TAU);
          ctx.fill();
        } else if (w.shape === 1) {
          ctx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
        } else {
          ctx.beginPath();
          ctx.moveTo(sx, sy - rr * 1.3);
          ctx.lineTo(sx + rr * 1.1, sy);
          ctx.lineTo(sx, sy + rr * 1.3);
          ctx.lineTo(sx - rr * 1.1, sy);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
    // projectiles
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const p of projs) {
      if (p.kind === "glyph") {
        ctx.fillStyle = "rgba(0,30,0,0.7)";
        ctx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
        ctx.strokeStyle = p.ch === "0" ? "#7dff9b" : "#39ff14";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
        ctx.font = "bold 15px monospace";
        ctx.fillStyle = p.ch === "0" ? "#c8ffd6" : "#39ff14";
        ctx.fillText(p.ch, p.x, p.y + 1);
      } else if (p.kind === "orb") {
        drawHalo(ctx, p.x, p.y, p.r * 2.4, "#ffe600", 0.8);
        ctx.fillStyle = "#fff6b0";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 0.7, 0, TAU);
        ctx.fill();
      } else if (p.kind === "hook") {
        ctx.strokeStyle = "rgba(0,240,255,0.45)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < p.trail.length; i++) {
          if (i === 0) ctx.moveTo(p.trail[i].x, p.trail[i].y);
          else ctx.lineTo(p.trail[i].x, p.trail[i].y);
        }
        ctx.stroke();
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.ang + Math.PI / 2);
        ctx.strokeStyle = "#00f0ff";
        ctx.lineWidth = 3.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(0, -p.r);
        ctx.lineTo(0, p.r * 0.5);
        ctx.arc(-p.r * 0.5, p.r * 0.5, p.r * 0.5, 0, Math.PI);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -p.r - 3, 3, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.textBaseline = "alphabetic";
    // rings + sparks
    for (const r of rings) {
      ctx.globalAlpha = 1 - r.k;
      ctx.strokeStyle = r.c;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.max * r.k, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const s of sparks) {
      ctx.fillStyle = s.c;
      ctx.globalAlpha = Math.min(1, s.t * 3);
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;
    // the boss
    if (B && phase !== "white" && phase !== "credits") drawBoss(ctx, time);
    if (shards.length && (phase === "white" || phase === "credits")) drawShards(ctx);
    // the ball of everything
    if (ball) drawBall(ctx, time);
    if (eu) drawEuclid(ctx, time);
    // the cuts
    for (const s of slashes) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.t / s.max);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 6 * (s.t / s.max) + 1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      ctx.restore();
    }
    // the aura behind the ship
    if (phase === "aura" || (phase === "slice" && sliceI < slicePlan.length)) drawAura(ctx, player.x, player.y, time);
    // the bubble
    if (bubble && (B || eu)) drawBubble(ctx);
  }

  function drawBoss(ctx, time) {
    const dh = CFG.drawH;
    const iw = MASK.width || 278;
    const ih = MASK.height || 375;
    const dw = (dh * iw) / ih;
    const jit = B.hit > 0 || glitchT > 0 ? 3 : phase === "aura" ? 2 : 0;
    const x = B.x + (jit ? (Math.random() - 0.5) * jit * 2 : 0);
    const y = B.y + (jit ? (Math.random() - 0.5) * jit : 0);
    drawHalo(ctx, x, y, dh * 0.85, B.shield ? "#00f0ff" : B.idx >= 2 ? "#ff2bd6" : "#39ff14", 0.35);
    if (B.shield) {
      ctx.save();
      ctx.strokeStyle = "rgba(0,240,255,0.8)";
      ctx.fillStyle = "rgba(0,240,255,0.1)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, CFG.r + 22 + Math.sin(time * 6) * 2, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(x, y);
    if (B.stun > 0) ctx.rotate(Math.sin(time * 25) * 0.05);
    if (MASK.complete && MASK.width) ctx.drawImage(MASK, -dw / 2, -dh / 2, dw, dh);
    else {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(-dw / 2, -dh / 2, dw, dh);
    }
    if (B.hit > 0 && MASK.complete && MASK.width) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.5;
      ctx.drawImage(MASK, -dw / 2, -dh / 2, dw, dh);
    }
    ctx.restore();
  }

  function drawShards(ctx) {
    const dh = CFG.drawH;
    const ih = MASK.height || 375;
    const iw = MASK.width || 278;
    const sc = dh / ih;
    if (!(MASK.complete && MASK.width)) return;
    for (const s of shards) {
      if (s.a <= 0.01) continue;
      ctx.save();
      ctx.globalAlpha = s.a;
      ctx.translate(B.x + (s.cx - iw / 2) * sc + s.dx, B.y + (s.cy - ih / 2) * sc + s.dy);
      ctx.rotate(s.rot);
      ctx.scale(sc, sc);
      ctx.translate(-s.cx, -s.cy);
      ctx.beginPath();
      ctx.moveTo(s.p[0].x, s.p[0].y);
      ctx.lineTo(s.p[1].x, s.p[1].y);
      ctx.lineTo(s.p[2].x, s.p[2].y);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(MASK, 0, 0);
      ctx.restore();
    }
  }

  function drawBall(ctx, time) {
    const x = ball.x;
    const y = ball.y;
    const r = ball.r;
    drawHalo(ctx, x, y, r * 2.2, "#ff2bd6", 0.6);
    drawHalo(ctx, x, y, r * 1.5, "#39ff14", 0.5);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 0, TAU);
    ctx.fill();
    // every attack orbits inside it: code, hook, worms, orbs, laser
    ctx.font = "bold 14px monospace";
    ctx.textAlign = "center";
    for (let i = 0; i < 14; i++) {
      const a = time * (1.4 + (i % 3) * 0.5) + i * 0.9;
      const rr = r * (0.55 + 0.4 * ((i * 37) % 10) / 10);
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr;
      const k = i % 5;
      if (k === 0) {
        ctx.fillStyle = "#39ff14";
        ctx.fillText(i % 2 ? "1" : "0", px, py + 5);
      } else if (k === 1) {
        ctx.strokeStyle = "#00f0ff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 1.4);
        ctx.stroke();
      } else if (k === 2) {
        ctx.fillStyle = "#ffe600";
        ctx.fillRect(px - 3, py - 3, 6, 6);
      } else if (k === 3) {
        ctx.fillStyle = "#ff2bd6";
        ctx.beginPath();
        ctx.arc(px, py, 3.5, 0, TAU);
        ctx.fill();
      } else {
        ctx.strokeStyle = "#ff3b30";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px - 8, py);
        ctx.lineTo(px + 8, py);
        ctx.stroke();
      }
    }
    if (ball.fired) {
      // the laser pushing it
      ctx.save();
      ctx.strokeStyle = "#ff3b30";
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(B.x, B.y + 30);
      ctx.lineTo(x, y - r * 0.5);
      ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.restore();
    }
  }

  // [t1] EUCLID here looks like the real EUCLID of the raid (src/euclid-boss.js): the changing scalene triangle,
  // dark red body, glowing outline, construction lines to the middle, the angles at the corners and the eyes.
  function euVerts(t) {
    const v = [
      [1.05 + 0.15 * Math.sin(0.9 * t), 0.1 * Math.sin(1.3 * t + 1)],
      [-0.55 + 0.2 * Math.sin(1.1 * t + 2), 0.85 + 0.15 * Math.sin(0.7 * t)],
      [-0.5 + 0.2 * Math.sin(1.7 * t), -0.7 - 0.2 * Math.sin(0.8 * t + 3)]
    ];
    const cx = (v[0][0] + v[1][0] + v[2][0]) / 3;
    const cy = (v[0][1] + v[1][1] + v[2][1]) / 3;
    // the front corner points up (the ball comes from above)
    return v.map((p) => ({ x: (p[1] - cy) * EU_S, y: -(p[0] - cx) * EU_S }));
  }

  function drawEuclid(ctx, time) {
    ctx.save();
    ctx.translate(eu.x, eu.y);
    ctx.rotate(eu.ang);
    const a = eu.fadeT > 0 ? Math.max(0, 1 - eu.fadeT / 1.5) : 1;
    ctx.globalAlpha = a;
    const V = euVerts(eu.t);
    const col = eu.broken ? "#ffb347" : "#ffe600";
    ctx.lineJoin = "round";
    ctx.beginPath();
    if (!eu.broken) {
      ctx.moveTo(V[0].x, V[0].y);
      ctx.lineTo(V[1].x, V[1].y);
      ctx.lineTo(V[2].x, V[2].y);
      ctx.closePath();
      ctx.fillStyle = "rgba(40,6,6,0.82)";
      ctx.fill();
    } else {
      // one side is gone: only the two sides of the front corner are left
      ctx.moveTo(V[1].x, V[1].y);
      ctx.lineTo(V[0].x, V[0].y);
      ctx.lineTo(V[2].x, V[2].y);
    }
    ctx.strokeStyle = col;
    ctx.globalAlpha = a * 0.28;
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.globalAlpha = a;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    if (!eu.broken) {
      // lines from the corners to the middle (a "construction drawing") and the angles
      ctx.globalAlpha = a * 0.22;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const p of V) {
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(0, 0);
      }
      ctx.stroke();
      ctx.font = "bold 9px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = col;
      for (let i = 0; i < 3; i++) {
        const p = V[i];
        const q1 = V[(i + 1) % 3];
        const q2 = V[(i + 2) % 3];
        const ux = q1.x - p.x;
        const uy = q1.y - p.y;
        const vx = q2.x - p.x;
        const vy = q2.y - p.y;
        const ang = Math.acos(clamp((ux * vx + uy * vy) / ((Math.hypot(ux, uy) * Math.hypot(vx, vy)) || 1), -1, 1));
        const dl = Math.hypot(p.x, p.y) || 1;
        ctx.globalAlpha = a * 0.75;
        ctx.fillText(Math.round((ang * 180) / Math.PI) + "\u00b0", p.x + (p.x / dl) * 13, p.y + (p.y / dl) * 13 + 3);
      }
    }
    // the eyes look at the ball; after the hit they are tired
    ctx.globalAlpha = a;
    const f = EU_S / 84;
    const tx = (ball ? ball.x : player.x) - eu.x;
    const ty = (ball ? ball.y : player.y) - eu.y;
    const tl = Math.hypot(tx, ty) || 1;
    for (let sd = -1; sd <= 1; sd += 2) {
      const ex = 11 * f * sd * 1.15;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.ellipse(ex, 0, 6 * f * 1.25, eu.broken ? 2.5 * f * 1.25 : 6 * f * 1.25, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#200000";
      ctx.beginPath();
      ctx.arc(ex + (tx / tl) * 1.6, (ty / tl) * 1.6, 2.6 * f * 1.25, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    // the broken side flies apart
    ctx.save();
    ctx.globalAlpha = a;
    ctx.strokeStyle = "#ffe600";
    ctx.lineWidth = 4;
    for (const b of eu.bits) {
      ctx.save();
      ctx.translate(eu.x + b.x, eu.y + b.y);
      ctx.rotate(b.r);
      ctx.beginPath();
      ctx.moveTo(-b.l / 2, 0);
      ctx.lineTo(b.l / 2, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function auraRgb(k) {
    // gold -> red -> deep crimson
    let r;
    let g;
    let b;
    if (k < 0.45) {
      const t = k / 0.45;
      r = 255;
      g = Math.round(190 - 150 * t);
      b = Math.round(40 - 20 * t);
    } else {
      const t = (k - 0.45) / 0.55;
      r = Math.round(255 - 125 * t);
      g = Math.round(40 - 40 * t);
      b = Math.round(20 - 20 * t);
    }
    return r + "," + g + "," + b;
  }

  function drawAura(ctx, x, y, time) {
    const k = phase === "slice" ? 1 : aura;
    const R = 170 - 118 * ease(k); // it shrinks...
    const A = 0.3 + 0.7 * ease(k); // ...and gets denser
    const col = auraRgb(k);
    ctx.save();
    ctx.translate(x, y);
    const gr = ctx.createRadialGradient(0, 0, 4, 0, 0, R * 1.5);
    gr.addColorStop(0, "rgba(" + col + "," + (0.95 * A).toFixed(2) + ")");
    gr.addColorStop(0.5, "rgba(" + col + "," + (0.5 * A).toFixed(2) + ")");
    gr.addColorStop(1, "rgba(" + col + ",0)");
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(0, 0, R * 1.5, 0, TAU);
    ctx.fill();
    // flames
    const n = 16 + Math.round(10 * k);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + time * 0.6;
      const f = 0.55 + 0.45 * Math.abs(Math.sin(time * 9 + i * 1.7));
      const L = R * (0.7 + 0.8 * f) * (1 + (Math.cos(a) < 0 ? 0 : 0.15));
      ctx.fillStyle = "rgba(" + col + "," + (0.35 + 0.4 * A).toFixed(2) + ")";
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.14) * R * 0.35, Math.sin(a - 0.14) * R * 0.35);
      ctx.lineTo(Math.cos(a) * L, Math.sin(a) * L - R * 0.1 * f);
      ctx.lineTo(Math.cos(a + 0.14) * R * 0.35, Math.sin(a + 0.14) * R * 0.35);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(255,255,255," + (0.5 * A).toFixed(2) + ")";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.42, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function wrap(ctx, text, maxW) {
    const words = text.split(" ");
    const lines = [];
    let cur = "";
    for (const w of words) {
      const t = cur ? cur + " " + w : w;
      if (ctx.measureText(t).width > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function drawBubble(ctx) {
    const at = bubble.who === "euclid" && eu ? { x: eu.x, y: eu.y - 80 } : B ? { x: B.x, y: B.y - CFG.drawH / 2 - 16 } : null;
    if (!at) return;
    const shown = Math.min(bubble.text.length, Math.floor(bubble.t * 38));
    const text = bubble.text.slice(0, shown);
    ctx.save();
    ctx.font = "bold 13px monospace";
    const maxW = Math.min(280, arena.hw * 1.5);
    const lines = wrap(ctx, bubble.text, maxW);
    const shownLines = wrap(ctx, text, maxW);
    const w = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width))) + 20;
    const h = lines.length * 17 + 14;
    let x = clamp(at.x - w / 2, arena.cx - arena.hw + 6, arena.cx + arena.hw - w - 6);
    let y = at.y - h;
    if (y < arena.cy - arena.hh + 4) y = at.y + CFG.drawH + 10;
    y = clamp(y, arena.cy - arena.hh + 4, arena.cy + arena.hh - h - 4); // [t1] he may be off screen: the bubble stays visible
    if (bubble.who === "boss" && B && phase !== "fight" && phase !== "intro") {
      // finale: the bubble sits next to him, so the ball stays visible
      x = clamp(B.x + 78, arena.cx - arena.hw + 6, arena.cx + arena.hw - w - 6);
      y = arena.cy - arena.hh + 12;
    }
    ctx.fillStyle = "rgba(2,8,4,0.88)";
    ctx.strokeStyle = bubble.c;
    ctx.lineWidth = 2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = bubble.c;
    if (isAr()) {
      ctx.direction = "rtl";
      ctx.textAlign = "right";
      shownLines.forEach((l, i) => ctx.fillText(l, x + w - 10, y + 20 + i * 17));
      ctx.direction = "ltr";
    } else {
      ctx.textAlign = "left";
      shownLines.forEach((l, i) => ctx.fillText(l, x + 10, y + 20 + i * 17));
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ drawing: the screen layer
  function glitchText(ctx, text, x, y, size, color) {
    ctx.font = "bold " + size + "px monospace";
    ctx.textAlign = "center";
    const j = (Math.random() - 0.5) * 6;
    ctx.fillStyle = "rgba(255,0,80,0.8)";
    ctx.fillText(text, x - 3 + j, y);
    ctx.fillStyle = "rgba(0,240,255,0.8)";
    ctx.fillText(text, x + 3 - j, y);
    ctx.fillStyle = color || "#ffffff";
    ctx.fillText(text, x, y);
  }

  function drawScreen(ctx, vw, vh) {
    if (!running) return;
    if (phase === "swarm") return;
    ctx.save();
    // the world stopped: grey veil
    if (phase === "stop") {
      ctx.fillStyle = "rgba(0,0,0," + Math.min(0.45, st * 0.3).toFixed(2) + ")";
      ctx.fillRect(0, 0, vw, vh);
      if (st < 2.2) {
        const a = st < 0.15 ? 1 : Math.max(0.25, 1 - (st - 0.15) * 0.4);
        ctx.globalAlpha = a;
        glitchText(ctx, tr("STOP!!!..."), vw / 2, vh * 0.42, Math.min(64, vw * 0.12), "#ffffff");
        ctx.globalAlpha = 1;
      }
      if (st > 1.9) {
        const t = tr("Aren't you tired of all this?");
        const n = Math.min(t.length, Math.floor((st - 1.9) * 22));
        ctx.font = "bold " + Math.min(26, vw * 0.045) + "px monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = "#e8fff0";
        ctx.fillText(t.slice(0, n), vw / 2, vh * 0.42);
      }
    }
    // boss bar
    if (B && (phase === "fight" || phase === "intro")) {
      const w = Math.min(460, vw * 0.62);
      const x = (vw - w) / 2;
      const y = vh - 34;
      const f = clamp(B.hp / B.maxHp, 0, 1);
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(x - 4, y - 18, w + 8, 36);
      ctx.fillStyle = "#1b2a1b";
      ctx.fillRect(x, y, w, 10);
      ctx.fillStyle = B.shield ? "#00f0ff" : B.idx >= 2 ? "#ff2bd6" : B.idx === 1 ? "#ff9d00" : "#39ff14";
      ctx.fillRect(x, y, w * (phase === "intro" ? ease(st / 2) : f), 10);
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      for (const m of [CFG.phase2, CFG.phase3, CFG.desk]) ctx.fillRect(x + w * m - 1, y - 2, 2, 14);
      ctx.font = "bold 12px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "#e8fff0";
      ctx.fillText(tr('THE-HAKER  "Spritev"') + (B.shield ? "   " + tr("[FIREWALL: BREAK THE SHAPES]") : ""), vw / 2, y - 5);
    }
    // attack name
    if (banner.t > 0 && phase === "fight") {
      ctx.globalAlpha = Math.min(1, banner.t * 2);
      glitchText(ctx, banner.text, vw / 2, vh * 0.42, Math.min(34, vw * 0.07), "#ffe600");
      ctx.globalAlpha = 1;
    }
    // locked buttons
    if (btnLock > 0 && phase === "fight") {
      ctx.font = "bold 13px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ff3b30";
      ctx.fillText(tr("BUTTONS DISABLED") + " " + btnLock.toFixed(1) + "s" + (ocLock > 0 ? "   " + tr("OVERCLOCK LOCKED") + " " + ocLock.toFixed(1) + "s" : ""), vw / 2, vh * 0.27);
    }
    // time's up: grey tint + clock
    if (timeFx > 0) {
      ctx.fillStyle = "rgba(120,130,150,0.2)";
      ctx.fillRect(0, 0, vw, vh);
      const k = timeFx / CFG.timeup.dur;
      ctx.strokeStyle = "rgba(255,230,0,0.5)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(vw - 38, 118, 20, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(vw - 38, 118);
      ctx.lineTo(vw - 38 + Math.sin(k * TAU * 3) * 15, 118 - Math.cos(k * TAU * 3) * 15);
      ctx.stroke();
    }
    // map change flash
    if (glitchT > 0) {
      ctx.fillStyle = "rgba(255,255,255," + (glitchT * 0.25).toFixed(2) + ")";
      for (let i = 0; i < 6; i++) ctx.fillRect(0, Math.random() * vh, vw, 3 + Math.random() * 10);
    }
    if (flashT > 0) {
      ctx.fillStyle = "rgba(255,255,255," + Math.min(1, flashT * 1.6).toFixed(2) + ")";
      ctx.fillRect(0, 0, vw, vh);
    }
    // time stopped: inverted colours
    if (invert) {
      ctx.globalCompositeOperation = "difference";
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, vw, vh);
      ctx.globalCompositeOperation = "source-over";
    }
    // the white ending
    if (phase === "white" || phase === "credits") {
      ctx.fillStyle = "rgba(255,255,255," + whiteA.toFixed(2) + ")";
      ctx.fillRect(0, 0, vw, vh);
    }
    if (phase === "credits") {
      const t1 = tr("Congratulations, you've completed the demo.");
      const t2 = "WITH LOVE : MP001293";
      const n1 = Math.min(t1.length, Math.floor(credT * 24));
      ctx.textAlign = "center";
      ctx.fillStyle = "#101820";
      ctx.font = "bold " + Math.min(24, vw * 0.042) + "px monospace";
      const lines = wrap(ctx, t1, vw * 0.88);
      const shown = wrap(ctx, t1.slice(0, n1), vw * 0.88);
      const top = vh * 0.1;
      shown.forEach((l, i) => ctx.fillText(l, vw / 2, top + i * 30));
      const a2 = clamp((credT - 2.6) / 1.2, 0, 1);
      if (a2 > 0) {
        ctx.globalAlpha = a2;
        ctx.font = "bold " + Math.min(30, vw * 0.06) + "px monospace";
        ctx.fillStyle = "#c4001a";
        const ty = top + lines.length * 30 + 14;
        ctx.fillText(t2, vw / 2, ty);
        if (LOVE.complete && LOVE.width) {
          const maxH = vh - ty - 56;
          const sc = Math.min(1, maxH / LOVE.height, (vw * 0.8) / LOVE.width);
          if (sc > 0.1) {
            ctx.globalCompositeOperation = "multiply"; // the white of the picture melts into the white screen
            ctx.drawImage(LOVE, (vw - LOVE.width * sc) / 2, ty + 14, LOVE.width * sc, LOVE.height * sc);
            ctx.globalCompositeOperation = "source-over";
          }
        }
        ctx.globalAlpha = 1;
      }
      if (tapReady) {
        ctx.font = "12px monospace";
        ctx.fillStyle = "rgba(16,24,32," + (0.5 + 0.4 * Math.sin(credT * 4)).toFixed(2) + ")";
        ctx.fillText(tr("tap to continue"), vw / 2, vh - 18);
      }
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ sandbox + gallery
  function sandboxBoss() {
    if (typeof Raid === "undefined" || !Raid.active || !Raid.def || Raid.def.boss !== "spritev") return false;
    if (phase !== "swarm" && phase !== "off") return false;
    if (typeof boss !== "undefined" && boss) return false;
    if (typeof wavePhase !== "undefined") wavePhase = "sandbox";
    startScene(true);
    return true;
  }

  function pic() {
    const cv = document.createElement("canvas");
    cv.className = "sbx-pic";
    cv.width = 96;
    cv.height = 96;
    const g = cv.getContext("2d");
    const paint = () => {
      g.clearRect(0, 0, 96, 96);
      g.fillStyle = "#04120a";
      g.fillRect(0, 0, 96, 96);
      const k = Math.min(88 / MASK.width, 88 / MASK.height);
      g.drawImage(MASK, (96 - MASK.width * k) / 2, (96 - MASK.height * k) / 2, MASK.width * k, MASK.height * k);
    };
    if (MASK.complete && MASK.width) paint();
    else MASK.addEventListener("load", paint);
    return cv;
  }

  function drawPhoto(g, w, h) {
    const paint = () => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#04120a";
      g.fillRect(0, 0, w, h);
      const k = Math.min((w - 6) / MASK.width, (h - 4) / MASK.height);
      g.drawImage(MASK, (w - MASK.width * k) / 2, (h - MASK.height * k) / 2, MASK.width * k, MASK.height * k);
    };
    if (MASK.complete && MASK.width) paint();
    else MASK.addEventListener("load", paint);
  }

  return {
    CFG: CFG,
    owns: owns,
    drops: drops,
    step: step,
    draw: draw,
    spawnEnemy: spawnEnemy,
    begin: begin,
    end: end,
    reset: reset,
    tick: tick,
    startScene: startScene,
    update: update,
    active: bossActive,
    frozen: isFrozen,
    cameraOwned: cameraOwned,
    updateCamera: updateCamera,
    target: target,
    bulletHit: bulletHit,
    shake: shake,
    zoom: zoom,
    shipTint: shipTint,
    bossMusic() {
      return phase === "intro" || phase === "fight" || phase === "charge" || phase === "fire" || phase === "euclid" || phase === "aura" || phase === "slice";
    },
    drawBack: drawBack,
    drawWorld: drawWorld,
    drawScreen: drawScreen,
    sandboxBoss: sandboxBoss,
    pic: pic,
    drawPhoto: drawPhoto,
    // for tests / debugging
    _state() {
      return { phase: phase, st: st, hp: B ? B.hp : null, idx: B ? B.idx : null, projs: projs.length, worms: worms.length, beams: beams.length, shapes: shapes.length, atks: atks.map((a) => a.id), alive: countAlive() };
    },
    _hit(n) {
      if (B) {
        B.hp = Math.max(0, B.hp - n);
        checkThresholds();
      }
    },
    _setHp(n) {
      if (B) {
        B.hp = n;
        checkThresholds();
      }
    }
  };
})();

// ===== RaidBoss: the dispatcher learns THE-HAKER =====
// (loaded after euclid-boss.js and corebay.js; every method falls back to the old behaviour for the other bosses)
(function () {
  if (typeof RaidBoss === "undefined") return;
  const old = {};
  for (const k of Object.keys(RaidBoss)) old[k] = RaidBoss[k];
  const mine = () => typeof Raid !== "undefined" && Raid.def && Raid.def.boss === "spritev";
  const on = () => Haker.active();
  RaidBoss.reset = function () {
    old.reset();
    Haker.reset();
  };
  RaidBoss.begin = function () {
    if (mine()) Haker.startScene(false);
    else old.begin();
  };
  RaidBoss.name = function () {
    return on() ? "THE-HAKER" : old.name();
  };
  RaidBoss.active = function () {
    return on() || old.active();
  };
  RaidBoss.frozen = function () {
    return Haker.frozen() || old.frozen();
  };
  RaidBoss.cameraOwned = function () {
    return Haker.cameraOwned() || old.cameraOwned();
  };
  RaidBoss.bossMusic = function () {
    return Haker.bossMusic() || old.bossMusic();
  };
  RaidBoss.updateCamera = function (dt, cam) {
    if (Haker.cameraOwned()) Haker.updateCamera(dt, cam);
    else old.updateCamera(dt, cam);
  };
  RaidBoss.update = function (dt) {
    if (on()) Haker.update(dt);
    else old.update(dt);
  };
  RaidBoss.target = function () {
    return on() ? Haker.target() : old.target();
  };
  RaidBoss.bulletHit = function (bl) {
    return on() ? Haker.bulletHit(bl) : old.bulletHit(bl);
  };
  RaidBoss.shake = function () {
    return Haker.shake() || old.shake();
  };
  RaidBoss.zoom = function () {
    const z = Haker.zoom();
    return z !== 1 ? z : old.zoom();
  };
  RaidBoss.drawWorld = function (ctx, cam, vw, vh, time) {
    old.drawWorld(ctx, cam, vw, vh, time);
    Haker.drawWorld(ctx, cam, vw, vh, time);
  };
  RaidBoss.drawScreen = function (ctx, vw, vh) {
    old.drawScreen(ctx, vw, vh);
    Haker.drawScreen(ctx, vw, vh);
  };
})();
