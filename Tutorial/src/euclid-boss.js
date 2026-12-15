// ===== EUCLID (boss of raid "ch1-s2", map Euclid's-rage) =====
// Everything about the boss lives in this file. main.js only calls the hooks of RaidBoss at the bottom
// (RaidBoss sends the call to THE-WORM or to EUCLID, depending on the raid).
//
// Flow:  the 5 minutes end -> everything frozen, the red warning sign (glitch) -> EUCLID grows in the middle
//        -> PART 1 "rulers": 5 rulers orbit him (touching them hurts). He throws them at you one by one. They
//           chase you, a little slower than the ship. Lead each one into HIM: it breaks (+200 krept, 400 damage).
//           Your bullets do nothing to him yet.
//        -> RAGE: after the 5th ruler he turns red.
//        -> PART 2: he follows you and uses 3 attacks (each one has a warning shape):
//             right triangle  : "90 deg" corner, then a zigzag charge
//             isosceles       : an arrow that follows you and glows 2 s, then it stretches and lunges
//             equilateral     : spins like a top and bounces off the walls, then goes back to normal
//             TRIPLE BEAM     : (k2) his 3 corners fire 3 laser arms that sweep slowly round him
//             PI RING         : (k2) 2 shock rings expand from him, each one has a gap you must step into
//           After each attack he is TIRED for a moment (your bullets do double damage).
//        -> HP 0: he does not die. Cutscene: he walks to you, thanks you, merges into the wall, the text
//           "YOU DEFEATED THE MATH HOMEWORK", the screen turns white, the raid ends (+2000 krept).
//
// While he fights he TALKS: LINES (below) are ready-made sentences by situation. CFG.lang = "ar" or "en" (now "en": Arabic comes later for the whole game).
// All numbers are in CFG, change them there.
const EuclidBoss = (function () {
  const CFG = {
    lang: "en", // language of his sentences: "en" for now (every line also has its "ar" version ready)
    hp: 15000,
    size: 84, // radius of the triangle (px)
    // part 1: the rulers
    rulers: 5,
    rulerKrept: 200, // krept for every broken ruler
    rulerDmg: 400, // damage to him when a ruler hits him
    rulerLen: 100,
    rulerOrbit: 140,
    rulerTouch: 10, // % RAM: touching a ruler that circles him
    rulerHit: 12, // % RAM: a thrown ruler hits the ship (it does NOT break, it keeps chasing)
    rulerSpeedMul: 0.86, // of the ship's speed ("a little slower than the player")
    rulerTurn: 2.4, // rad/s: how sharply a thrown ruler can turn
    firstThrow: 3.6, // seconds after the fight starts
    throwEvery: 3.8,
    maxFlying: 2,
    bodyDmg1: 0, // touching him in part 1 (% RAM): 0 = harmless, only the rulers hurt (k2)
    // part 2
    bodyDmg2: 15,
    followSpeed: 170, // the ship does 240
    followTime: [2.2, 3.2],
    rightDmg: 15,
    rightSeg: 0.3,
    rightSegs: 6,
    rightSpeed: 560,
    isoWarn: 2.0,
    isoLockLast: 0.35, // the aim is frozen for the last part of the warning
    isoSpeed: 950,
    isoTime: 0.5,
    isoDmg: 22,
    eqWarn: 0.8,
    eqTime: 4.5,
    eqSpeed: 560,
    eqSpin: 12,
    eqDmg: 14,
    // k2: TRIPLE BEAM
    beamWarn: 1.5,
    beamTime: 1.7,
    beamSpin: 0.9, // rad/s, the arms sweep about 85 degrees
    beamLen: 1100,
    beamWidth: 13, // the arm hurts closer than this (+ the ship)
    beamDmg: 16,
    // k2: PI RING
    ringWarn: 1.2,
    ringCount: 2,
    ringGap: 0.95, // seconds between two rings
    ringSpeed: 270,
    ringThick: 16,
    ringHalfGap: 0.5, // rad: half the width of the gap
    ringDmg: 14,
    tiredTime: [1.0, 1.4],
    tiredMul: 2, // your bullets do this much damage while he is tired (1 = off)
    bulletMul: 1,
    hitCd: 1.1,
    rageHp: 0.5, // under this share of his health the attacks come faster
    rageMul: 0.75,
    reward: 2000, // krept for beating him
    bars: 0.11,
    shakeScale: 1
  };

  // ------------------------------------------------------------------ what he says
  // key = the situation, then a list of {ar, en}. He picks one that is not the last one said for that key.
  const LINES = {
    intro: [
      { ar: "اهدأوا! افتحوا دفاتركم... سيبدأ الدرس الآن!", en: "Silence! Open your notebooks... the lesson begins NOW!" },
      { ar: "حان وقت الحصة، والواجب لم يُحَلّ!", en: "Class is in session, and the homework is NOT done!" }
    ],
    throw: [
      { ar: "خذ هذه المسطرة! قِس المسافة جيداً!", en: "Take this ruler! Measure the distance well!" },
      { ar: "المسطرة لا تخطئ أبداً!", en: "The ruler never errs!" },
      { ar: "قِس مرتين، وتفادَ مرة!", en: "Measure twice, dodge once!" },
      { ar: "إلى أين تهرب؟ الدقة تلاحقك!", en: "Where do you run? Precision follows you!" }
    ],
    broke: [
      { ar: "آه! مسطرتي العزيزة!", en: "Ah! My dear ruler!" },
      { ar: "كيف تجرؤ على تكسير أدواتي؟!", en: "How dare you break my tools?!" },
      { ar: "هذه المسطرة كانت جديدة!", en: "That ruler was brand new!" },
      { ar: "اتركوا أدواتي! إنها غالية!", en: "Leave my tools alone! They are expensive!" }
    ],
    last: [{ ar: "المسطرة الأخيرة... لا! لا!", en: "The last ruler... no! NO!" }],
    rage: [
      { ar: "كفى! لا مزيد من القياس... حان وقت العقاب!", en: "ENOUGH! No more measuring... it is time for PUNISHMENT!" }
    ],
    right: [
      { ar: "تسعون درجة من الألم!", en: "Ninety degrees of pain!" },
      { ar: "زاوية قائمة... وعقوبة قائمة!", en: "A right angle... and a RIGHT punishment!" }
    ],
    iso: [
      { ar: "ضلعان متساويان... ورأس واحد حاد!", en: "Two equal sides... one sharp point!" },
      { ar: "اثبت مكانك! الهندسة لا تخطئ الهدف!", en: "Hold still! Geometry never misses!" }
    ],
    eq: [
      { ar: "تناظر مثالي... وغضب مثالي!", en: "Perfect symmetry... and perfect RAGE!" },
      { ar: "ثلاثة أضلاع متساوية، وثلاثة أضعاف الغضب!", en: "Three equal sides, three times the rage!" }
    ],
    beam: [
      { ar: "ثلاث زوايا... ثلاثة أشعة!", en: "Three corners... three beams!" },
      { ar: "الخطوط المستقيمة لا تنحني أبداً!", en: "Straight lines never bend!" }
    ],
    ring: [
      { ar: "المحيط يضيق عليك... ابحث عن الفتحة!", en: "The circumference is closing in... find the gap!" },
      { ar: "دائرة كاملة... إلا ثغرة صغيرة!", en: "A perfect circle... except one small gap!" }
    ],
    hitYou: [
      { ar: "إجابة خاطئة! خصمتُ منك درجات!", en: "Wrong answer! Points deducted!" },
      { ar: "هذه علامة صفر!", en: "That is a ZERO!" },
      { ar: "ارفع يدك قبل أن تتفادى!", en: "Raise your hand before you dodge!" }
    ],
    dodged: [
      { ar: "كيف تفاديتها؟! حساباتي دقيقة!", en: "How did you dodge that?! My calculations are exact!" },
      { ar: "اثبت! لا تتحرك أثناء الشرح!", en: "Stay still! Do not move during the lesson!" }
    ],
    hurt75: [{ ar: "مستحيل... هل أخطأتُ في الحساب؟", en: "Impossible... did I miscalculate?" }],
    hurt50: [{ ar: "هذا غير مقبول! سأعيد الشرح من البداية!", en: "Unacceptable! I will explain it ALL again!" }],
    hurt25: [{ ar: "لن أُرسَب في هذا الامتحان!", en: "I will NOT fail this exam!" }],
    hurt10: [{ ar: "أنت... طالب مجتهد، أعترف بذلك...", en: "You... are a diligent student, I admit..." }],
    tired: [
      { ar: "أحتاج... إلى استراحة قصيرة...", en: "I need... a short break..." },
      { ar: "أوه... رأسي يدور!", en: "Oh... my head is spinning!" }
    ],
    low: [{ ar: "الحصة توشك أن تنتهي... بالنسبة لك.", en: "The class is almost over... for you." }],
    taunt: [
      { ar: "هل نسيتَ نظرية فيثاغورس؟", en: "Have you forgotten Pythagoras?" },
      { ar: "ارفع يدك إن كنتَ تعرف الحل!", en: "Raise your hand if you know the answer!" },
      { ar: "مجموع زوايا المثلث مئة وثمانون... وصبري ينفد!", en: "A triangle has 180 degrees... and my patience is running out!" }
    ],
    // the end (exactly as you wrote it)
    thanks: [{ ar: "قتال جيد......انت محارب عظيم.....شكرا لك!", en: "Good fight......you are a great warrior.....thank you!" }],
    done: [{ ar: "لقد هزمت فرض الرياضيات", en: "YOU DEFEATED THE MATH HOMEWORK" }]
  };

  // ------------------------------------------------------------------ state
  let phase = "off"; // off flash sign enter shield rage fight calm walk merge text white
  let pt = 0; // time in this phase
  let T = 0;
  let hp = 0;
  let B = null; // the boss body
  let rulers = [];
  let shards = [];
  let rings = [];
  let fx = [];
  let hitFlash = 0;
  let shakeAmp = 0;
  let shakeT = 0;
  let screenFlash = 0;
  let white = 0;
  let barsK = 0;
  let titleT = -1;
  let rulersLeft = 0;
  let throwT = 0;
  let orbitBase = 0;
  let ai = null;
  let shock = []; // k2: the expanding rings of PI RING
  let speech = null;
  let speechCd = 0;
  let lastLine = {};
  let thresholds = [];
  let idleT = 0;
  let dealt = false;
  let rewarded = false;
  let lowSaid = false;
  let calledEnd = false;
  let fightT = 0;
  let glitchT = 0;
  let glitch = { dx: 0, slices: [] };

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }
  function angDiff(a, b) {
    return Math.atan2(Math.sin(a - b), Math.cos(a - b));
  }
  function distSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
    t = clamp(t, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  function inSandbox() {
    return typeof Sandbox !== "undefined" && Sandbox.active;
  }
  function floatText(x, y, text, color) {
    if (floats.length < 40) floats.push({ x: x, y: y, text: text, t: 1.4, c: color });
  }
  function mapSize() {
    const m = Raid.map;
    return { w: m.width, h: m.height };
  }
  function shake(amp, secs) {
    shakeAmp = Math.max(shakeAmp, amp);
    shakeT = Math.max(shakeT, secs);
  }
  function vibrate(p) {
    try {
      if (navigator.vibrate) navigator.vibrate(p);
    } catch (e) {}
  }
  function playerSpeed() {
    try {
      return Loadout.ship().speed * Hardware.speedMult();
    } catch (e) {
      return 240;
    }
  }

  // ------------------------------------------------------------------ sounds (small synth, like the worm)
  function sfx(kind) {
    try {
      if (typeof GHAudio === "undefined" || !GHAudio.isOn()) return;
      const ac = GHAudio.context();
      if (!ac) return;
      const t0 = ac.currentTime;
      const out = ac.createGain();
      out.gain.value = 0.5;
      out.connect(ac.destination);
      const tone = (type, f0, f1, dur, vol) => {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f0, t0);
        o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
        g.gain.setValueAtTime(vol, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g);
        g.connect(out);
        o.start(t0);
        o.stop(t0 + dur + 0.05);
      };
      const noise = (dur, vol, lp) => {
        const n = Math.floor(ac.sampleRate * dur);
        const buf = ac.createBuffer(1, n, ac.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
        const s = ac.createBufferSource();
        s.buffer = buf;
        const f = ac.createBiquadFilter();
        f.type = "lowpass";
        f.frequency.value = lp;
        const g = ac.createGain();
        g.gain.value = vol;
        s.connect(f);
        f.connect(g);
        g.connect(out);
        s.start(t0);
      };
      if (kind === "warn") {
        tone("sawtooth", 500, 900, 0.4, 0.22);
        noise(0.3, 0.2, 3000);
      } else if (kind === "screech") {
        tone("sawtooth", 2400, 1500, 0.7, 0.18);
        noise(0.5, 0.25, 6000);
      } else if (kind === "break") {
        tone("square", 420, 90, 0.35, 0.3);
        noise(0.35, 0.7, 4000);
      } else if (kind === "roar") {
        tone("sawtooth", 150, 55, 1.6, 0.5);
        noise(1.4, 0.5, 1400);
      } else if (kind === "thud") {
        tone("sine", 110, 35, 0.45, 1);
        noise(0.35, 0.7, 900);
      } else if (kind === "boom") {
        tone("sine", 100, 25, 1.3, 1);
        noise(1.2, 1, 3000);
      } else if (kind === "tick") {
        tone("square", 900, 700, 0.04, 0.08);
      }
    } catch (e) {}
  }

  // ------------------------------------------------------------------ his words
  function pickLine(key) {
    const arr = LINES[key];
    if (!arr) return null;
    let i = Math.floor(Math.random() * arr.length);
    if (arr.length > 1 && i === lastLine[key]) i = (i + 1) % arr.length;
    lastLine[key] = i;
    const e = arr[i];
    return e[typeof Lang !== "undefined" ? Lang.get() : CFG.lang] || e.en;
  }

  // say(key): one of the ready sentences. He does not talk twice within a few seconds unless force is true.
  function say(key, force, minDur) {
    if (!force && speechCd > 0) return;
    const text = pickLine(key);
    if (!text) return;
    speech = { text: text, t: 0, dur: Math.max(minDur || 0, 2.0 + text.length * 0.045) };
    speechCd = force ? 2.5 : 4.6;
  }

  // ------------------------------------------------------------------ shapes
  // the 3 corners as numbers (1 = the circle radius), the first corner is the "front" (the point / the right angle)
  function formUnits(form, t) {
    let v;
    if (form === "right") v = [[-0.55, -0.55], [1.0, -0.55], [-0.55, 0.8]];
    else if (form === "iso") v = [[1.5, 0], [-0.9, 0.58], [-0.9, -0.58]];
    else if (form === "isoLong") v = [[2.7, 0], [-0.8, 0.38], [-0.8, -0.38]];
    else if (form === "eq") v = [[1, 0], [-0.5, 0.866], [-0.5, -0.866]];
    else {
      // a scalene triangle whose sides and angles keep changing
      v = [
        [1.05 + 0.15 * Math.sin(0.9 * t), 0.1 * Math.sin(1.3 * t + 1)],
        [-0.55 + 0.2 * Math.sin(1.1 * t + 2), 0.85 + 0.15 * Math.sin(0.7 * t)],
        [-0.5 + 0.2 * Math.sin(1.7 * t), -0.7 - 0.2 * Math.sin(0.8 * t + 3)]
      ];
    }
    const cx = (v[0][0] + v[1][0] + v[2][0]) / 3;
    const cy = (v[0][1] + v[1][1] + v[2][1]) / 3;
    return v.map((p) => [p[0] - cx, p[1] - cy]);
  }

  function worldVerts() {
    const S = CFG.size * B.scale;
    const c = Math.cos(B.ang);
    const s = Math.sin(B.ang);
    return B.cur.map((p) => ({ x: B.x + (p[0] * c - p[1] * s) * S, y: B.y + (p[0] * s + p[1] * c) * S }));
  }

  // 0 inside the triangle, else the distance to its edges
  function triDist(px, py, V) {
    const s1 = (V[1].x - V[0].x) * (py - V[0].y) - (V[1].y - V[0].y) * (px - V[0].x);
    const s2 = (V[2].x - V[1].x) * (py - V[1].y) - (V[2].y - V[1].y) * (px - V[1].x);
    const s3 = (V[0].x - V[2].x) * (py - V[2].y) - (V[0].y - V[2].y) * (px - V[2].x);
    const neg = s1 < 0 || s2 < 0 || s3 < 0;
    const pos = s1 > 0 || s2 > 0 || s3 > 0;
    if (!(neg && pos)) return 0;
    return Math.min(
      distSeg(px, py, V[0].x, V[0].y, V[1].x, V[1].y),
      distSeg(px, py, V[1].x, V[1].y, V[2].x, V[2].y),
      distSeg(px, py, V[2].x, V[2].y, V[0].x, V[0].y)
    );
  }

  function setForm(form) {
    B.form = form;
  }

  // ------------------------------------------------------------------ start / reset
  function reset() {
    phase = "off";
    pt = 0;
    B = null;
    rulers = [];
    shards = [];
    rings = [];
    fx = [];
    hitFlash = 0;
    shakeAmp = 0;
    shakeT = 0;
    screenFlash = 0;
    white = 0;
    barsK = 0;
    titleT = -1;
    speech = null;
    speechCd = 0;
    ai = null;
    shock = [];
  }

  function begin() {
    const m = mapSize();
    reset();
    hp = CFG.hp;
    T = 0;
    phase = "flash";
    pt = 0;
    rulersLeft = CFG.rulers;
    throwT = CFG.firstThrow;
    orbitBase = 0;
    lastLine = {};
    thresholds = [0.75, 0.5, 0.25, 0.1];
    idleT = 0;
    dealt = false;
    rewarded = false;
    lowSaid = false;
    calledEnd = false;
    fightT = 0;
    B = {
      x: m.w / 2,
      y: m.h / 2,
      ang: Math.PI / 2,
      scale: 0,
      alpha: 1,
      form: "scalene",
      cur: formUnits("scalene", 0),
      red: 0, // 0 = yellow, 1 = red
      calm: 0, // 1 = soft white (the end)
      vx: 0,
      vy: 0,
      kick: 0,
      kx: 0,
      ky: 0,
      hitCd: 0,
      spin: 0,
      glow: 0,
      tired: false
    };
    rulers = [];
    for (let i = 0; i < CFG.rulers; i++) {
      rulers.push({ i: i, st: "orbit", x: B.x, y: B.y, rot: 0, h: 0, flyT: 0, hitCd: 0, windT: 0 });
    }
    // k1: the ship stays exactly where it is during the whole warning + entrance; only the camera moves
    lockPos = { x: player.x, y: player.y };
    resetJoystick();
    wavePhase = "euclid_scene";
    waveSpawning = false;
    if (typeof Euclid !== "undefined") Euclid.clearOpenings();
    statusText.textContent = "DANGER DETECTED";
    if (typeof hud !== "undefined") hud.classList.add("hidden");
    // the class is silent: every enemy is wiped out by his rage
    for (const b of bugs) {
      b.dead = true;
      for (let i = 0; i < 5; i++) {
        const a = rand(0, 6.283);
        const sp = rand(60, 200);
        fx.push({ x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: rand(0.4, 0.8), c: b.color || "#ff9d00" });
      }
    }
    screenFlash = 0.9;
    shake(10, 1.0);
    sfx("boom");
    vibrate([80, 40, 80, 40, 160]);
  }

  function next(p) {
    phase = p;
    pt = 0;
    if (p === "sign") {
      sfx("warn");
      glitchT = 0;
      vibrate([40, 30, 40]);
    }
    if (p === "enter") {
      titleT = 0;
      sfx("screech");
    }
    if (p === "shield") {
      wavePhase = "euclid_fight";
      statusText.textContent = "BOSS FIGHT";
      if (typeof hud !== "undefined") hud.classList.remove("hidden");
      Raid.blendCamera(1.2);
      throwT = CFG.firstThrow;
      speechCd = 0;
      say("intro", true);
    }
    if (p === "rage") {
      screenFlash = 0.8;
      shake(16, 1.3);
      sfx("roar");
      vibrate([120, 50, 120, 50, 240]);
      rings.push({ x: B.x, y: B.y, t: 0, c: "#ff2d2d", big: 1.4 });
      for (const r of rulers) r.st = "dead";
      say("rage", true);
    }
    if (p === "fight") {
      wavePhase = "euclid_fight";
      Raid.blendCamera(1.0);
      ai = { state: "follow", st: rand(1.5, 2.2), last: "", k: 0, vx: 0, vy: 0, seg: 0 };
      B.hitCd = 1.0;
      fightT = 0;
    }
  }

  // ------------------------------------------------------------------ the rulers
  function orbitPos(r, i) {
    const a = orbitBase + (r.i * 6.283) / CFG.rulers;
    const rad = CFG.rulerOrbit * B.scale;
    return { x: B.x + Math.cos(a) * rad, y: B.y + Math.sin(a) * rad, a: a };
  }

  function rulerEnds(r) {
    const hl = CFG.rulerLen / 2;
    const c = Math.cos(r.rot);
    const s = Math.sin(r.rot);
    return { x1: r.x - c * hl, y1: r.y - s * hl, x2: r.x + c * hl, y2: r.y + s * hl };
  }

  function breakRuler(r) {
    const px = r.x;
    const py = r.y;
    r.st = "dead";
    rulersLeft--;
    for (let i = 0; i < 7; i++) {
      const a = rand(0, 6.283);
      const sp = rand(80, 260);
      shards.push({ x: px, y: py, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: rand(0, 6.28), vr: rand(-9, 9), t: rand(0.7, 1.2), w: rand(10, 28), h: 8 });
    }
    rings.push({ x: px, y: py, t: 0, c: "#ffe600", big: 0.7 });
    shake(8, 0.4);
    sfx("break");
    vibrate(70);
    hp = Math.max(1, hp - Difficulty.bossDmg(CFG.rulerDmg));
    hitFlash = 0.15;
    // a push away from the ruler
    const d = Math.hypot(B.x - px, B.y - py) || 1;
    B.kx = ((B.x - px) / d) * 180;
    B.ky = ((B.y - py) / d) * 180;
    B.kick = 0.35;
    if (!inSandbox()) {
      runKrept += Difficulty.pay(CFG.rulerKrept);
    }
    floatText(px, py - 16, "+" + Difficulty.pay(CFG.rulerKrept) + " KREPT", "#ffe600");
    if (rulersLeft <= 0) {
      say("last", true);
      next("rage");
    } else {
      speechCd = 0;
      say("broke", true);
    }
  }

  function updateRulers(dt) {
    orbitBase += 1.2 * dt;
    let flying = 0;
    for (const r of rulers) if (r.st === "fly" || r.st === "wind") flying++;
    // throw the next one
    if (phase === "shield") {
      throwT -= dt;
      if (throwT <= 0 && flying < CFG.maxFlying) {
        const want = Math.atan2(player.y - B.y, player.x - B.x);
        let best = null;
        let bd = 9;
        for (const r of rulers) {
          if (r.st !== "orbit") continue;
          const d = Math.abs(angDiff(orbitPos(r).a, want));
          if (d < bd) {
            bd = d;
            best = r;
          }
        }
        if (best) {
          best.st = "wind";
          best.windT = 0.75;
          throwT = CFG.throwEvery;
          say("throw");
          sfx("tick");
        } else throwT = 1;
      }
    }
    const sp = Math.max(110, playerSpeed() * CFG.rulerSpeedMul);
    const V = worldVerts();
    for (const r of rulers) {
      if (r.st === "dead") continue;
      r.hitCd = Math.max(0, r.hitCd - dt);
      if (r.st === "orbit") {
        const p = orbitPos(r);
        r.x = p.x;
        r.y = p.y;
        r.rot = p.a + Math.PI / 2;
      } else if (r.st === "wind") {
        // it keeps its place, turns to the ship and glows
        const p = orbitPos(r);
        r.x = p.x;
        r.y = p.y;
        const want = Math.atan2(player.y - r.y, player.x - r.x);
        r.rot += angDiff(want, r.rot) * Math.min(1, dt * 9);
        r.windT -= dt;
        if (r.windT <= 0) {
          r.st = "fly";
          r.h = want;
          r.flyT = 0;
          r.hitCd = 0.5;
          sfx("warn");
        }
      } else if (r.st === "fly") {
        r.flyT += dt;
        const want = Math.atan2(player.y - r.y, player.x - r.x);
        const turn = clamp(angDiff(want, r.h), -CFG.rulerTurn * dt, CFG.rulerTurn * dt);
        r.h += turn;
        r.x += Math.cos(r.h) * sp * dt;
        r.y += Math.sin(r.h) * sp * dt;
        r.rot = r.h;
        Raid.collide(r, 8);
        // it hits HIM: the ruler breaks
        if (r.flyT > 0.7 && triDist(r.x, r.y, V) < 9) {
          breakRuler(r);
          continue;
        }
      }
      // touching the ship
      if (r.hitCd <= 0) {
        const e = rulerEnds(r);
        if (distSeg(player.x, player.y, e.x1, e.y1, e.x2, e.y2) < PLAYER_HIT_R + 5) {
          r.hitCd = r.st === "fly" ? 1.2 : 1.0;
          hurt(r.st === "fly" ? CFG.rulerHit : CFG.rulerTouch);
          impact(player.x, player.y, "#ffe600", 8);
          dealt = true;
          if (Math.random() < 0.5) say("hitYou");
        }
      }
    }
  }

  // ------------------------------------------------------------------ part 2: the attacks
  function startAttack(force) {
    const all = ["right", "iso", "eq", "beam", "ring"];
    const pool = all.filter((a) => a !== ai.last);
    const a = force || pool[Math.floor(Math.random() * pool.length)];
    ai.last = a;
    ai.k = 0;
    dealt = false;
    if (a === "right") {
      ai.state = "warn_right";
      ai.st = 1.0;
      setForm("right");
      say("right", false);
    } else if (a === "iso") {
      ai.state = "warn_iso";
      ai.st = CFG.isoWarn;
      setForm("iso");
      say("iso", false);
    } else if (a === "beam") {
      ai.state = "warn_beam";
      ai.st = CFG.beamWarn;
      ai.dir = Math.random() < 0.5 ? 1 : -1;
      setForm("eq");
      say("beam", false);
    } else if (a === "ring") {
      ai.state = "warn_ring";
      ai.st = CFG.ringWarn;
      ai.off = rand(-0.5, 0.5);
      ai.gapA = 0;
      setForm("eq");
      say("ring", false);
    } else {
      ai.state = "warn_eq";
      ai.st = CFG.eqWarn;
      setForm("eq");
      say("eq", false);
    }
    sfx("warn");
  }

  function endAttack() {
    ai.state = "tired";
    ai.st = rand(CFG.tiredTime[0], CFG.tiredTime[1]);
    B.tired = true;
    setForm("scalene");
    B.spin = 0;
    if (!dealt && Math.random() < 0.6) say("dodged");
    else if (Math.random() < 0.4) say("tired");
  }

  function bounceMargin() {
    return 90;
  }

  function moveBoss(dx, dy) {
    const m = mapSize();
    const mg = bounceMargin();
    B.x = clamp(B.x + dx, mg, m.w - mg);
    B.y = clamp(B.y + dy, mg, m.h - mg);
  }

  function faceTo(x, y, rate, dt) {
    const want = Math.atan2(y - B.y, x - B.x);
    B.ang += angDiff(want, B.ang) * Math.min(1, dt * rate);
  }

  function stepFight(dt) {
    fightT += dt;
    B.hitCd = Math.max(0, B.hitCd - dt);
    const m = mapSize();
    const mg = bounceMargin();
    const rage = hp / CFG.hp < CFG.rageHp ? CFG.rageMul : 1;
    idleT += dt;
    if (idleT > 11) {
      idleT = 0;
      say("taunt");
    }
    if (!lowSaid && ram > 75) {
      lowSaid = true;
      say("low");
    }
    let dmg = 0;
    if (ai.state === "follow") {
      B.tired = false;
      faceTo(player.x, player.y, 6, dt);
      const dx = player.x - B.x;
      const dy = player.y - B.y;
      const d = Math.hypot(dx, dy) || 1;
      const sp = CFG.followSpeed * (rage < 1 ? 1.15 : 1);
      if (d > 110) moveBoss((dx / d) * sp * dt, (dy / d) * sp * dt);
      dmg = CFG.bodyDmg2;
      ai.st -= dt;
      if (ai.st <= 0) startAttack();
    } else if (ai.state === "warn_right") {
      faceTo(player.x, player.y, 8, dt);
      B.glow = 1 - ai.st / 1.0;
      ai.st -= dt;
      if (ai.st <= 0) {
        ai.state = "zig";
        ai.k = 0;
        ai.seg = 0;
        B.glow = 0;
      }
    } else if (ai.state === "zig") {
      if (ai.seg <= 0) {
        // a new leg: 45 degrees to one side, then 45 to the other (a 90 degree turn each time)
        const base = Math.atan2(player.y - B.y, player.x - B.x);
        ai.h = base + (ai.k % 2 === 0 ? 0.8 : -0.8);
        ai.seg = CFG.rightSeg;
        ai.k++;
        sfx("tick");
      }
      ai.seg -= dt;
      B.ang += angDiff(ai.h, B.ang) * Math.min(1, dt * 20);
      moveBoss(Math.cos(ai.h) * CFG.rightSpeed * dt, Math.sin(ai.h) * CFG.rightSpeed * dt);
      dmg = CFG.rightDmg;
      if (ai.k >= CFG.rightSegs && ai.seg <= 0) endAttack();
    } else if (ai.state === "warn_iso") {
      // the point follows the ship and glows; for the last moments the aim is locked
      const locked = ai.st < CFG.isoLockLast;
      if (!locked) {
        const want = Math.atan2(player.y - B.y, player.x - B.x);
        B.ang += clamp(angDiff(want, B.ang), -3.2 * dt, 3.2 * dt);
      }
      B.glow = clamp(1 - ai.st / CFG.isoWarn, 0, 1);
      ai.st -= dt;
      if (ai.st <= 0) {
        ai.state = "lunge";
        ai.st = CFG.isoTime;
        ai.h = B.ang;
        setForm("isoLong");
        B.glow = 1;
        sfx("thud");
      }
    } else if (ai.state === "lunge") {
      moveBoss(Math.cos(ai.h) * CFG.isoSpeed * dt, Math.sin(ai.h) * CFG.isoSpeed * dt);
      dmg = CFG.isoDmg;
      ai.st -= dt;
      if (ai.st <= 0) {
        B.glow = 0;
        endAttack();
      }
    } else if (ai.state === "warn_eq") {
      B.spin = 3 + (1 - ai.st / CFG.eqWarn) * 8;
      B.ang += B.spin * dt;
      ai.st -= dt;
      if (ai.st <= 0) {
        const base = Math.atan2(player.y - B.y, player.x - B.x) + rand(-0.5, 0.5);
        ai.vx = Math.cos(base) * CFG.eqSpeed;
        ai.vy = Math.sin(base) * CFG.eqSpeed;
        ai.state = "bounce";
        ai.st = CFG.eqTime;
        sfx("thud");
      }
    } else if (ai.state === "bounce") {
      B.ang += CFG.eqSpin * dt;
      B.x += ai.vx * dt;
      B.y += ai.vy * dt;
      if (B.x < mg) {
        B.x = mg;
        ai.vx = Math.abs(ai.vx);
        bounceFx();
      } else if (B.x > m.w - mg) {
        B.x = m.w - mg;
        ai.vx = -Math.abs(ai.vx);
        bounceFx();
      }
      if (B.y < mg) {
        B.y = mg;
        ai.vy = Math.abs(ai.vy);
        bounceFx();
      } else if (B.y > m.h - mg) {
        B.y = m.h - mg;
        ai.vy = -Math.abs(ai.vy);
        bounceFx();
      }
      dmg = CFG.eqDmg;
      ai.st -= dt;
      if (ai.st <= 0) endAttack();
    } else if (ai.state === "warn_beam") {
      // the three arms show up as thin lines, he turns slowly to face you
      faceTo(player.x, player.y, 1.5, dt);
      B.glow = clamp(1 - ai.st / CFG.beamWarn, 0, 1);
      ai.st -= dt;
      if (ai.st <= 0) {
        ai.state = "beam";
        ai.st = CFG.beamTime;
        ai.rot = B.ang;
        B.glow = 1;
        shake(6, 0.3);
        sfx("roar");
      }
    } else if (ai.state === "beam") {
      ai.rot += ai.dir * CFG.beamSpin * dt;
      B.ang = ai.rot;
      if (B.hitCd <= 0) {
        for (let k = 0; k < 3; k++) {
          const a = ai.rot + (k * 2 * Math.PI) / 3;
          const ex = B.x + Math.cos(a) * CFG.beamLen;
          const ey = B.y + Math.sin(a) * CFG.beamLen;
          if (distSeg(player.x, player.y, B.x, B.y, ex, ey) < CFG.beamWidth + PLAYER_HIT_R * 0.6) {
            B.hitCd = CFG.hitCd;
            hurt(CFG.beamDmg);
            impact(player.x, player.y, "#ff2d2d", 12);
            shake(6, 0.25);
            dealt = true;
            idleT = 0;
            say("hitYou");
            break;
          }
        }
      }
      ai.st -= dt;
      if (ai.st <= 0) {
        B.glow = 0;
        endAttack();
      }
    } else if (ai.state === "warn_ring") {
      // the gap is shown on a thin circle and follows you until the last moment
      B.spin = 0;
      faceTo(player.x, player.y, 3, dt);
      if (ai.st > 0.35) ai.gapA = Math.atan2(player.y - B.y, player.x - B.x) + ai.off;
      B.glow = clamp(1 - ai.st / CFG.ringWarn, 0, 1);
      ai.st -= dt;
      if (ai.st <= 0) {
        ai.state = "ring";
        ai.k = 0;
        ai.st = 0;
        B.glow = 1;
      }
    } else if (ai.state === "ring") {
      ai.st -= dt;
      if (ai.st <= 0) {
        if (ai.k < CFG.ringCount) {
          const gap = ai.k === 0 ? ai.gapA : Math.atan2(player.y - B.y, player.x - B.x) + rand(-0.3, 0.3);
          shock.push({ x: B.x, y: B.y, r: 40, gap: gap, hit: false });
          ai.k++;
          ai.st = CFG.ringGap;
          shake(5, 0.2);
          sfx("thud");
          rings.push({ x: B.x, y: B.y, t: 0, c: "#ff2d2d", big: 0.4 });
        } else {
          B.glow = 0;
          endAttack();
        }
      }
    } else {
      // tired: he drifts, your bullets hurt twice as much
      B.spin = 0;
      B.ang += angDiff(Math.atan2(player.y - B.y, player.x - B.x), B.ang) * Math.min(1, dt * 2);
      ai.st -= dt;
      dmg = 5;
      if (ai.st <= 0) {
        ai.state = "follow";
        ai.st = rand(CFG.followTime[0], CFG.followTime[1]) * rage;
        B.tired = false;
      }
    }
    // touching the ship
    if (dmg > 0 && B.hitCd <= 0) {
      const V = worldVerts();
      if (triDist(player.x, player.y, V) < PLAYER_HIT_R * 0.8) {
        B.hitCd = CFG.hitCd;
        hurt(dmg);
        impact(player.x, player.y, "#ff2d2d", 12);
        shake(6, 0.25);
        dealt = true;
        idleT = 0;
        say("hitYou");
      }
    }
  }

  function bounceFx() {
    shake(5, 0.2);
    sfx("thud");
    rings.push({ x: B.x, y: B.y, t: 0, c: "#ff2d2d", big: 0.5 });
  }

  // ------------------------------------------------------------------ the end (the cutscene)
  function startCalm() {
    if (phase === "calm" || phase === "walk" || phase === "merge" || phase === "text" || phase === "white") return;
    hp = 0;
    next("calm");
    wavePhase = "euclid_end";
    shock = [];
    rulers = [];
    ai = null;
    B.tired = false;
    B.glow = 0;
    B.spin = 0;
    setForm("eq");
    if (!rewarded && !inSandbox()) {
      rewarded = true;
      runKrept += Difficulty.pay(CFG.reward);
    }
    if (typeof hud !== "undefined") hud.classList.add("hidden");
    resetJoystick();
    statusText.textContent = "LESSON COMPLETE";
    screenFlash = 0.5;
    shake(8, 1.2);
    sfx("boom");
    vibrate([120, 50, 200]);
    floatText(B.x, B.y - 40, "+" + Difficulty.pay(CFG.reward) + " KREPT", "#ffe600");
  }

  function wallPoint() {
    const m = mapSize();
    const d = [B.x, m.w - B.x, B.y, m.h - B.y];
    let k = 0;
    for (let i = 1; i < 4; i++) if (d[i] < d[k]) k = i;
    if (k === 0) return { x: -10, y: B.y };
    if (k === 1) return { x: m.w + 10, y: B.y };
    if (k === 2) return { x: B.x, y: -10 };
    return { x: B.x, y: m.h + 10 };
  }

  // ------------------------------------------------------------------ update (main.js calls this every frame in this raid)
  let lockPos = null;
  function update(dt) {
    if (phase === "off") return;
    if (lockPos && (phase === "flash" || phase === "sign" || phase === "enter")) {
      player.x = lockPos.x;
      player.y = lockPos.y;
    }
    T += dt;
    pt += dt;
    speechCd = Math.max(0, speechCd - dt);
    const scene = phase === "flash" || phase === "sign" || phase === "enter" || phase === "rage" || phase === "calm" || phase === "walk" || phase === "merge" || phase === "text" || phase === "white";
    barsK += ((scene && phase !== "sign" ? 1 : 0) - barsK) * Math.min(1, dt * 4);
    if (titleT >= 0) titleT += dt;
    if (shakeT > 0) shakeT -= dt;
    else shakeAmp = 0;
    if (screenFlash > 0) screenFlash = Math.max(0, screenFlash - dt);
    if (hitFlash > 0) hitFlash = Math.max(0, hitFlash - dt);
    if (speech) {
      speech.t += dt;
      if (speech.t > speech.dur) speech = null;
    }
    for (const r of rings) r.t += dt;
    rings = rings.filter((r) => r.t < 1.2);
    // k2: PI RING rings grow; a ring hurts the ship once, unless the ship is inside its gap
    for (const c of shock) {
      c.r += CFG.ringSpeed * dt;
      if (!c.hit && phase === "fight") {
        const d = Math.hypot(player.x - c.x, player.y - c.y);
        if (Math.abs(d - c.r) < CFG.ringThick / 2 + PLAYER_HIT_R * 0.6) {
          const a = Math.atan2(player.y - c.y, player.x - c.x);
          if (Math.abs(angDiff(a, c.gap)) > CFG.ringHalfGap) {
            c.hit = true;
            hurt(CFG.ringDmg);
            impact(player.x, player.y, "#ff2d2d", 12);
            shake(6, 0.25);
            dealt = true;
            idleT = 0;
            say("hitYou");
          }
        }
      }
    }
    shock = shock.filter((c) => c.r < 1300 && phase === "fight");
    for (const s of fx) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.t -= dt;
    }
    fx = fx.filter((s) => s.t > 0);
    for (const s of shards) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.97;
      s.vy *= 0.97;
      s.rot += s.vr * dt;
      s.t -= dt;
    }
    shards = shards.filter((s) => s.t > 0);
    if (B) {
      // the shape morphs smoothly into the wanted shape
      const want = formUnits(B.form, T);
      const k = Math.min(1, dt * (B.form === "isoLong" ? 18 : 9));
      for (let i = 0; i < 3; i++) {
        B.cur[i][0] += (want[i][0] - B.cur[i][0]) * k;
        B.cur[i][1] += (want[i][1] - B.cur[i][1]) * k;
      }
      if (B.kick > 0) {
        B.kick -= dt;
        moveBoss(B.kx * dt, B.ky * dt);
      }
      B.red += ((phase === "fight" || phase === "rage" ? 1 : 0) - B.red) * Math.min(1, dt * 3);
      const calmWant = phase === "calm" || phase === "walk" || phase === "merge" || phase === "text" || phase === "white" ? 1 : 0;
      B.calm += (calmWant - B.calm) * Math.min(1, dt * 1.6);
    }

    if (phase === "flash") {
      if (pt > 0.7) next("sign");
    } else if (phase === "sign") {
      glitchT -= dt;
      if (glitchT <= 0) {
        glitchT = rand(0.05, 0.22);
        glitch.dx = rand(-9, 9);
        glitch.slices = [];
        const n = Math.random() < 0.6 ? Math.floor(rand(1, 4)) : 0;
        for (let i = 0; i < n; i++) glitch.slices.push({ y: rand(0, 1), h: rand(0.02, 0.09), dx: rand(-26, 26) });
        if (n > 0) sfx("tick");
      }
      if (pt > 4.4) next("enter");
    } else if (phase === "enter") {
      B.scale = Math.min(1, pt / 1.4);
      B.ang = Math.PI / 2 + (1 - B.scale) * 6;
      if (pt > 0.4 && pt < 1.4 && Math.random() < dt * 30) {
        fx.push({ x: B.x + rand(-60, 60), y: B.y + rand(-60, 60), vx: rand(-120, 120), vy: rand(-120, 120), t: 0.5, c: "#ffe600" });
      }
      updateRulersEnter(dt);
      if (pt > 1.9) next("shield");
    } else if (phase === "shield") {
      fightT += dt;
      B.hitCd = Math.max(0, B.hitCd - dt);
      const m = mapSize();
      // he floats slowly around the middle of the map, turning to face the ship
      const tx = m.w / 2 + Math.cos(T * 0.35) * 230;
      const ty = m.h / 2 + Math.sin(T * 0.5) * 190;
      moveBoss((tx - B.x) * Math.min(1, dt * 0.9), (ty - B.y) * Math.min(1, dt * 0.9));
      faceTo(player.x, player.y, 2, dt);
      updateRulers(dt);
      if (CFG.bodyDmg1 > 0 && B.hitCd <= 0 && phase === "shield") {
        const V = worldVerts();
        if (triDist(player.x, player.y, V) < PLAYER_HIT_R * 0.8) {
          B.hitCd = CFG.hitCd;
          hurt(CFG.bodyDmg1);
          impact(player.x, player.y, "#ffe600", 10);
          shake(5, 0.2);
        }
      }
    } else if (phase === "rage") {
      B.scale = 1 + 0.25 * Math.sin(Math.min(1, pt / 1.2) * Math.PI);
      B.ang += 7 * dt * (1 - Math.min(1, pt / 1.2));
      if (pt > 1.3) {
        B.scale = 1;
        next("fight");
      }
    } else if (phase === "fight") {
      stepFight(dt);
      // he says something when his health passes a mark
      while (thresholds.length && hp / CFG.hp <= thresholds[0]) {
        const th = thresholds.shift();
        speechCd = 0;
        say("hurt" + Math.round(th * 100), true);
      }
    } else if (phase === "calm") {
      // he stops, the red goes away, he walks to the ship
      B.ang += angDiff(Math.atan2(player.y - B.y, player.x - B.x), B.ang) * Math.min(1, dt * 3);
      if (pt > 1.4) next("walk");
    } else if (phase === "walk") {
      const dx = player.x - B.x;
      const dy = player.y - B.y;
      const d = Math.hypot(dx, dy);
      B.ang += angDiff(Math.atan2(dy, dx), B.ang) * Math.min(1, dt * 4);
      if (d > 170) moveBoss((dx / d) * 140 * dt, (dy / d) * 140 * dt);
      else if (!speech && pt > 0.3 && !B.said) {
        B.said = true;
        speechCd = 0;
        say("thanks", true, 4.8);
      }
      if (B.said && !speech) {
        next("merge");
        B.wp = wallPoint();
      }
    } else if (phase === "merge") {
      const dx = B.wp.x - B.x;
      const dy = B.wp.y - B.y;
      const d = Math.hypot(dx, dy) || 1;
      B.ang += angDiff(Math.atan2(dy, dx) + Math.PI, B.ang) * Math.min(1, dt * 3);
      B.x += (dx / d) * 120 * dt;
      B.y += (dy / d) * 120 * dt;
      B.alpha = clamp(1 - pt / 3.0, 0, 1);
      B.scale = Math.max(0.2, 1 - pt * 0.18);
      if (Math.random() < dt * 14) fx.push({ x: B.x + rand(-30, 30), y: B.y + rand(-30, 30), vx: rand(-40, 40), vy: rand(-40, 40), t: 0.6, c: "#ffffff" });
      if (pt > 3.2) {
        B.alpha = 0;
        speechCd = 0;
        speech = null;
        next("text");
        speech = { text: pickLine("done"), t: 0, dur: 99, big: true };
      }
    } else if (phase === "text") {
      if (pt > 3.2) {
        next("white");
        speech = null;
      }
    } else if (phase === "white") {
      white = clamp(pt / 1.4, 0, 1);
      if (pt > 2.4 && !calledEnd) {
        calledEnd = true;
        endRaid();
      }
    }
  }

  function updateRulersEnter(dt) {
    orbitBase += 1.2 * dt;
    for (const r of rulers) {
      const p = orbitPos(r);
      r.x = p.x;
      r.y = p.y;
      r.rot = p.a + Math.PI / 2;
    }
  }

  function endRaid() {
    if (inSandbox()) {
      sandboxEuclidDown(); // the sandbox: back to the empty arena, nothing is saved
      return;
    }
    finishRaid({ boss: "EUCLID", fromWhite: true });
  }

  // ------------------------------------------------------------------ camera
  function updateCamera(dt, cam) {
    if (!B) return;
    if (phase === "flash" || phase === "sign") return; // the camera stays where it was
    const k = Math.min(1, dt * 3);
    cam.x += (B.x - cam.x) * k;
    cam.y += (B.y - cam.y) * k;
  }

  // ------------------------------------------------------------------ hooks for the ship's guns
  function target() {
    if (phase !== "fight" || !B || B.scale < 0.5) return null;
    return { x: B.x, y: B.y, r: CFG.size * 0.8, dead: false, isEuclid: true };
  }

  function bulletHit(bl) {
    if (!B || (phase !== "shield" && phase !== "fight")) return false;
    const V = worldVerts();
    const mx = (bl.px + bl.x) / 2;
    const my = (bl.py + bl.y) / 2;
    const touch = triDist(bl.x, bl.y, V) < 5 || triDist(bl.px, bl.py, V) < 5 || triDist(mx, my, V) < 5;
    if (phase === "shield") {
      if (touch) {
        // part 1: he can not be hurt, the bullet just sparks
        fx.push({ x: bl.x, y: bl.y, vx: rand(-80, 80), vy: rand(-80, 80), t: 0.25, c: "#ffffff" });
        return true;
      }
      for (const r of rulers) {
        if (r.st !== "orbit") continue;
        const e = rulerEnds(r);
        if (distSeg(bl.x, bl.y, e.x1, e.y1, e.x2, e.y2) < 8) {
          fx.push({ x: bl.x, y: bl.y, vx: rand(-80, 80), vy: rand(-80, 80), t: 0.25, c: "#ffe600" });
          return true;
        }
      }
      return false;
    }
    if (!touch) return false;
    if (ai && (ai.state === "tired" || B.tired)) hp -= Difficulty.bossDmg(bl.dmg * CFG.bulletMul * CFG.tiredMul);
    else hp -= Difficulty.bossDmg(bl.dmg * CFG.bulletMul);
    hitFlash = 0.08;
    idleT = 0;
    if (hp <= 0) startCalm();
    return true;
  }

  // ------------------------------------------------------------------ drawing: the world
  function mixColor() {
    // yellow -> red, and at the end -> soft white
    let r = 255;
    let g = Math.round(230 - 185 * B.red);
    let b = Math.round(45 * B.red);
    g = Math.round(g + (240 - g) * B.calm);
    b = Math.round(b + (200 - b) * B.calm);
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  function drawRuler(ctx, r, time) {
    if (r.st === "dead") return;
    const L = CFG.rulerLen;
    const W = 14;
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(r.rot);
    const glow = r.st === "wind" ? 0.5 + 0.5 * Math.abs(Math.sin(time * 24)) : r.st === "fly" ? 0.6 : 0.2;
    ctx.globalAlpha = 0.25 * glow;
    ctx.fillStyle = r.st === "fly" || r.st === "wind" ? "#ff2d2d" : "#ffe600";
    ctx.fillRect(-L / 2 - 4, -W / 2 - 4, L + 8, W + 8);
    ctx.globalAlpha = 1;
    ctx.fillStyle = r.st === "wind" ? "#fff6c8" : "#e9c46a";
    ctx.strokeStyle = r.st === "fly" ? "#ff2d2d" : "#7a4b00";
    ctx.lineWidth = 2;
    ctx.fillRect(-L / 2, -W / 2, L, W);
    ctx.strokeRect(-L / 2, -W / 2, L, W);
    // the marks of a ruler
    ctx.strokeStyle = "#5a3500";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < 10; i++) {
      const x = -L / 2 + (L * i) / 10;
      ctx.moveTo(x, -W / 2);
      ctx.lineTo(x, -W / 2 + (i % 5 === 0 ? 7 : 4));
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawBossShape(ctx, time) {
    const V = worldVerts();
    const col = mixColor();
    const flash = hitFlash > 0;
    const glow = B.glow || 0;
    ctx.save();
    ctx.globalAlpha = B.alpha;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(V[0].x, V[0].y);
    ctx.lineTo(V[1].x, V[1].y);
    ctx.lineTo(V[2].x, V[2].y);
    ctx.closePath();
    ctx.fillStyle = flash ? "rgba(255,255,255,0.55)" : glow > 0 ? "rgba(255,255,255," + (0.12 + 0.4 * glow) + ")" : "rgba(40,6,6,0.82)";
    ctx.fill();
    ctx.strokeStyle = col;
    ctx.globalAlpha = B.alpha * (B.tired ? 0.18 : 0.28);
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.globalAlpha = B.alpha * (B.tired ? 0.65 : 1);
    ctx.lineWidth = 4;
    ctx.stroke();
    // lines from the corners to the middle (a "construction drawing")
    ctx.globalAlpha = B.alpha * 0.22;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const p of V) {
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(B.x, B.y);
    }
    ctx.stroke();
    ctx.globalAlpha = B.alpha;
    // the angles, written at the corners (they change when the shape changes)
    ctx.font = "bold 11px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = col;
    for (let i = 0; i < 3; i++) {
      const p = V[i];
      const a = V[(i + 1) % 3];
      const b = V[(i + 2) % 3];
      const ux = a.x - p.x;
      const uy = a.y - p.y;
      const vx = b.x - p.x;
      const vy = b.y - p.y;
      const ang = Math.acos(clamp((ux * vx + uy * vy) / ((Math.hypot(ux, uy) * Math.hypot(vx, vy)) || 1), -1, 1));
      const deg = Math.round((ang * 180) / Math.PI);
      const dx = p.x - B.x;
      const dy = p.y - B.y;
      const dl = Math.hypot(dx, dy) || 1;
      ctx.globalAlpha = B.alpha * 0.75;
      ctx.fillText(deg + "\u00b0", p.x + (dx / dl) * 17, p.y + (dy / dl) * 17 + 4);
    }
    ctx.globalAlpha = B.alpha;
    // the warning of the right triangle: a square in the corner and "90" inside it
    if (ai && (ai.state === "warn_right" || ai.state === "zig") && B.form === "right") {
      const p = V[0];
      const e1x = (V[1].x - p.x) / (Math.hypot(V[1].x - p.x, V[1].y - p.y) || 1);
      const e1y = (V[1].y - p.y) / (Math.hypot(V[1].x - p.x, V[1].y - p.y) || 1);
      const e2x = (V[2].x - p.x) / (Math.hypot(V[2].x - p.x, V[2].y - p.y) || 1);
      const e2y = (V[2].y - p.y) / (Math.hypot(V[2].x - p.x, V[2].y - p.y) || 1);
      const blink = Math.floor(time * 10) % 2 === 0;
      ctx.strokeStyle = blink ? "#ffffff" : "#ff2d2d";
      ctx.lineWidth = 3;
      const q = 22;
      ctx.beginPath();
      ctx.moveTo(p.x + e1x * q, p.y + e1y * q);
      ctx.lineTo(p.x + (e1x + e2x) * q, p.y + (e1y + e2y) * q);
      ctx.lineTo(p.x + e2x * q, p.y + e2y * q);
      ctx.stroke();
      ctx.font = "bold 14px monospace";
      ctx.fillStyle = blink ? "#ffffff" : "#ffe600";
      ctx.fillText("90\u00b0 \u25a1", p.x + (e1x + e2x) * 40, p.y + (e1y + e2y) * 40 + 5);
    }
    // the eyes (they look at the ship)
    if (B.scale > 0.4 && B.alpha > 0.2) {
      const ex = Math.cos(B.ang + Math.PI / 2) * 11 * B.scale;
      const ey = Math.sin(B.ang + Math.PI / 2) * 11 * B.scale;
      const lx = player.x - B.x;
      const ly = player.y - B.y;
      const ll = Math.hypot(lx, ly) || 1;
      const px = (lx / ll) * 2.5;
      const py = (ly / ll) * 2.5;
      const angry = B.red > 0.5 && B.calm < 0.5;
      const sleepy = B.tired;
      for (let s = -1; s <= 1; s += 2) {
        const cx = B.x + ex * s;
        const cy = B.y + ey * s;
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.ellipse(cx, cy, 6 * B.scale, sleepy ? 2.5 * B.scale : 6 * B.scale, 0, 0, 6.283);
        ctx.fill();
        ctx.fillStyle = angry ? "#ff2d2d" : "#200000";
        ctx.beginPath();
        ctx.arc(cx + px, cy + py, 2.6 * B.scale, 0, 6.283);
        ctx.fill();
        if (angry) {
          ctx.strokeStyle = col;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(cx - 7 * s, cy - 8 * B.scale - 3);
          ctx.lineTo(cx + 7 * s, cy - 8 * B.scale + 3);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function drawWorld(ctx, cam, vw, vh, time) {
    if (phase === "off" || !B) return;
    for (const r of rings) {
      const k = r.t / 1.2;
      ctx.globalAlpha = (1 - k) * 0.7;
      ctx.strokeStyle = r.c;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 20 + k * 260 * (r.big || 1), 0, 6.283);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const s of fx) {
      ctx.globalAlpha = clamp(s.t * 2, 0, 1);
      ctx.fillStyle = s.c;
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;
    // k2: PI RING: the gap preview on a thin circle, then the rings themselves
    if (ai && ai.state === "warn_ring" && B.scale > 0.5) {
      const a = clamp(1 - ai.st / CFG.ringWarn, 0, 1);
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = "#ffffff";
      ctx.globalAlpha = 0.2 + 0.5 * a;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(B.x, B.y, 150, ai.gapA + CFG.ringHalfGap, ai.gapA - CFG.ringHalfGap + 6.2832);
      ctx.stroke();
      // the gap itself is marked by two short bright ticks
      ctx.setLineDash([]);
      ctx.strokeStyle = "#ffe600";
      ctx.globalAlpha = 0.4 + 0.5 * a;
      ctx.lineWidth = 3;
      for (const sd of [-1, 1]) {
        const ga = ai.gapA + sd * CFG.ringHalfGap;
        ctx.beginPath();
        ctx.moveTo(B.x + Math.cos(ga) * 130, B.y + Math.sin(ga) * 130);
        ctx.lineTo(B.x + Math.cos(ga) * 170, B.y + Math.sin(ga) * 170);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const c of shock) {
      const fade = clamp((1300 - c.r) / 500, 0, 1);
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = "#ff2d2d";
      ctx.globalAlpha = 0.25 * fade;
      ctx.lineWidth = CFG.ringThick + 12;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, c.gap + CFG.ringHalfGap, c.gap - CFG.ringHalfGap + 6.2832);
      ctx.stroke();
      ctx.globalAlpha = fade;
      ctx.strokeStyle = "#ffd6d6";
      ctx.lineWidth = CFG.ringThick * 0.5;
      ctx.stroke();
      ctx.restore();
    }
    // k2: TRIPLE BEAM: thin lines while it warns, then three bright arms
    if (ai && (ai.state === "warn_beam" || ai.state === "beam") && B.scale > 0.5) {
      const warn = ai.state === "warn_beam";
      const base = warn ? B.ang : ai.rot;
      const a = warn ? clamp(1 - ai.st / CFG.beamWarn, 0, 1) : 1;
      ctx.save();
      ctx.lineCap = "round";
      for (let k = 0; k < 3; k++) {
        const an = base + (k * 2 * Math.PI) / 3;
        const ex = B.x + Math.cos(an) * CFG.beamLen;
        const ey = B.y + Math.sin(an) * CFG.beamLen;
        if (warn) {
          ctx.setLineDash([16, 10]);
          ctx.strokeStyle = "#ffffff";
          ctx.globalAlpha = 0.15 + 0.5 * a * (0.6 + 0.4 * Math.abs(Math.sin(time * 18)));
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(B.x, B.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        } else {
          ctx.setLineDash([]);
          ctx.strokeStyle = "#ff2d2d";
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = CFG.beamWidth * 2.6;
          ctx.beginPath();
          ctx.moveTo(B.x, B.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.strokeStyle = "#ffffff";
          ctx.globalAlpha = 0.95;
          ctx.lineWidth = CFG.beamWidth * 0.7;
          ctx.beginPath();
          ctx.moveTo(B.x, B.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    // the aim line of the isosceles attack
    if (ai && ai.state === "warn_iso" && B.scale > 0.5) {
      const V = worldVerts();
      const a = clamp(1 - ai.st / CFG.isoWarn, 0, 1);
      ctx.save();
      ctx.setLineDash([14, 10]);
      ctx.strokeStyle = "#ffffff";
      ctx.globalAlpha = 0.15 + 0.5 * a * (0.6 + 0.4 * Math.abs(Math.sin(time * 18)));
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(V[0].x, V[0].y);
      ctx.lineTo(V[0].x + Math.cos(B.ang) * 760, V[0].y + Math.sin(B.ang) * 760);
      ctx.stroke();
      ctx.restore();
    }
    if (B.scale > 0.02 && B.alpha > 0.01) drawBossShape(ctx, time);
    for (const r of rulers) drawRuler(ctx, r, time);
    for (const s of shards) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.globalAlpha = clamp(s.t * 2, 0, 1);
      ctx.fillStyle = "#e9c46a";
      ctx.fillRect(-s.w / 2, -s.h / 2, s.w, s.h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "start";
  }

  // ------------------------------------------------------------------ drawing: the screen
  // the warning sign: our own red symbol (rings, three arrows, a triangle with "!"), with a glitch
  function drawSigil(ctx, cx, cy, R, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(3, R * 0.07);
    // two rings, each broken in three places
    for (let k = 0; k < 2; k++) {
      const rr = R * (k === 0 ? 1 : 0.76);
      for (let i = 0; i < 3; i++) {
        const a0 = (i * 2 * Math.PI) / 3 + 0.22 + k * 0.5;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, a0, a0 + (2 * Math.PI) / 3 - 0.44);
        ctx.stroke();
      }
    }
    // three arrows pointing at the middle (triangles)
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3 + Math.PI / 3;
      const ux = Math.cos(a);
      const uy = Math.sin(a);
      const tx = cx + ux * R * 0.62;
      const ty = cy + uy * R * 0.62;
      const bx = cx + ux * R * 1.18;
      const by = cy + uy * R * 1.18;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx + ux * R * 0.2 - uy * R * 0.12, ty + uy * R * 0.2 + ux * R * 0.12);
      ctx.lineTo(tx + ux * R * 0.2 + uy * R * 0.12, ty + uy * R * 0.2 - ux * R * 0.12);
      ctx.closePath();
      ctx.fill();
    }
    // the middle: a triangle with an exclamation mark, and a small right angle
    const tr = R * 0.36;
    ctx.beginPath();
    ctx.moveTo(cx, cy - tr);
    ctx.lineTo(cx + tr * 0.95, cy + tr * 0.7);
    ctx.lineTo(cx - tr * 0.95, cy + tr * 0.7);
    ctx.closePath();
    ctx.stroke();
    ctx.fillRect(cx - R * 0.025, cy - tr * 0.4, R * 0.05, tr * 0.6);
    ctx.fillRect(cx - R * 0.025, cy + tr * 0.35, R * 0.05, R * 0.05);
    ctx.lineWidth = Math.max(2, R * 0.03);
    const q = R * 0.1;
    ctx.beginPath();
    ctx.moveTo(cx - tr * 0.95 + q, cy + tr * 0.7);
    ctx.lineTo(cx - tr * 0.95 + q, cy + tr * 0.7 - q);
    ctx.lineTo(cx - tr * 0.95 + q * 2, cy + tr * 0.7 - q);
    ctx.stroke();
    // little ticks around (like a circuit)
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      const a = (i * 2 * Math.PI) / 18;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * R * 1.05, cy + Math.sin(a) * R * 1.05);
      ctx.lineTo(cx + Math.cos(a) * R * (i % 3 === 0 ? 1.14 : 1.09), cy + Math.sin(a) * R * (i % 3 === 0 ? 1.14 : 1.09));
      ctx.stroke();
    }
    ctx.restore();
  }

  function typed(text, t, speed) {
    return text.slice(0, Math.max(0, Math.min(text.length, Math.floor(t * speed))));
  }

  function drawSign(ctx, vw, vh, time) {
    // dark red room with scan lines
    ctx.fillStyle = "rgba(8,0,0,0.94)";
    ctx.fillRect(0, 0, vw, vh);
    ctx.fillStyle = "rgba(255,30,30,0.05)";
    for (let y = 0; y < vh; y += 4) ctx.fillRect(0, y, vw, 1);
    const cx = vw / 2;
    const cy = vh * 0.36;
    const R = Math.min(vw, vh) * 0.27;
    const k = Math.min(1, pt / 0.5);
    const shakeX = (Math.random() - 0.5) * 3;
    // the colour split + jumps (glitch)
    drawSigil(ctx, cx + shakeX + glitch.dx - 4, cy, R, "#00f0ff", 0.55 * k);
    drawSigil(ctx, cx + shakeX + glitch.dx + 4, cy, R, "#ff00aa", 0.55 * k);
    drawSigil(ctx, cx + shakeX, cy, R, "#ff2d2d", k);
    for (const s of glitch.slices) {
      const sy = Math.max(0, cy - R * 1.3 + s.y * R * 2.6);
      const sh = s.h * R * 2.6;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, sy, vw, sh);
      ctx.clip();
      ctx.translate(s.dx, 0);
      drawSigil(ctx, cx, cy, R, "#ff2d2d", 1);
      ctx.restore();
    }
    // the words
    const t1 = "EUCLID IS FURIOUS!!!";
    const t2 = "You forgot to do your math homework, you genius!";
    let size = Math.max(22, Math.min(40, Math.floor(vw * 0.085)));
    ctx.textAlign = "center";
    ctx.font = "bold " + size + "px monospace";
    const tw = ctx.measureText(t1).width;
    if (tw > vw * 0.92) {
      size = Math.floor((size * vw * 0.92) / tw); // always fits the screen
      ctx.font = "bold " + size + "px monospace";
    }
    const jx = glitch.slices.length ? glitch.dx * 0.5 : 0;
    ctx.fillStyle = "#00f0ff";
    ctx.globalAlpha = 0.5;
    ctx.fillText(typed(t1, pt - 0.4, 22), cx + jx - 2, vh * 0.7);
    ctx.fillStyle = "#ff2d2d";
    ctx.globalAlpha = 1;
    ctx.fillText(typed(t1, pt - 0.4, 22), cx + jx, vh * 0.7);
    const size2 = Math.max(12, Math.min(18, Math.floor(vw * 0.04)));
    ctx.font = "bold " + size2 + "px monospace";
    ctx.fillStyle = "#ffe9e9";
    const line = typed(t2, pt - 1.5, 30);
    wrapCenter(ctx, line, cx, vh * 0.7 + size * 1.3, vw * 0.88, size2 * 1.5);
    ctx.textAlign = "start";
  }

  function wrapLines(ctx, text, maxW) {
    const words = text.split(" ");
    const lines = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? cur + " " + w : w;
      if (cur && ctx.measureText(test).width > maxW) {
        lines.push(cur);
        cur = w;
      } else cur = test;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function wrapCenter(ctx, text, x, y, maxW, lh) {
    wrapLines(ctx, text, maxW).forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  }

  function hasArabic(s) {
    return /[\u0600-\u06FF]/.test(s);
  }

  // his sentence, typed letter by letter, in a box under the boss bar
  function drawSpeech(ctx, vw, vh) {
    if (!speech || speech.big) return;
    const full = speech.text;
    const n = Math.floor(speech.t * 42);
    const fade = speech.t > speech.dur - 0.4 ? Math.max(0, (speech.dur - speech.t) / 0.4) : 1;
    const bw = Math.min(vw * 0.92, 420);
    const fs = 15;
    ctx.save();
    ctx.font = "bold " + fs + 'px "Segoe UI", Tahoma, "Noto Sans Arabic", Arial, sans-serif';
    const rtl = hasArabic(full);
    ctx.direction = rtl ? "rtl" : "ltr";
    const lines = wrapLines(ctx, full, bw - 28);
    const lh = fs * 1.5;
    const bh = 30 + lines.length * lh;
    const bx = vw / 2 - bw / 2;
    const by = 190;
    ctx.globalAlpha = fade;
    ctx.fillStyle = "rgba(20,0,0,0.82)";
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = B && B.calm > 0.5 ? "#fff3c9" : "#ff2d2d";
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);
    // the name tag
    ctx.direction = "ltr";
    ctx.textAlign = "left";
    ctx.font = "bold 11px monospace";
    ctx.fillStyle = B && B.calm > 0.5 ? "#fff3c9" : "#ff2d2d";
    ctx.fillText("EUCLID", bx + 8, by + 14);
    // the words
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.textAlign = "center";
    ctx.font = "bold " + fs + 'px "Segoe UI", Tahoma, "Noto Sans Arabic", Arial, sans-serif';
    ctx.fillStyle = "#ffffff";
    let shown = n;
    lines.forEach((l, i) => {
      const part = l.slice(0, Math.max(0, shown));
      shown -= l.length + 1;
      if (part) ctx.fillText(part, vw / 2, by + 32 + i * lh);
    });
    ctx.restore();
  }

  function drawBossBar(ctx, vw) {
    if (phase !== "shield" && phase !== "fight" && phase !== "rage") return;
    const bw = vw * 0.8;
    const bx = vw / 2 - bw / 2;
    const by = 166;
    const frac = clamp(hp / CFG.hp, 0, 1);
    ctx.fillStyle = "#2a0000";
    ctx.fillRect(bx, by, bw, 12);
    ctx.fillStyle = hitFlash > 0 ? "#ffffff" : phase === "shield" ? "#ffe600" : "#ff2d2d";
    ctx.fillRect(bx, by, bw * frac, 12);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, 12);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    ctx.fillText("EUCLID", vw / 2, by - 6);
    if (phase === "shield") {
      // one square for every ruler that is still alive
      const n = CFG.rulers;
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = i < rulersLeft ? "#e9c46a" : "#3a2a10";
        ctx.fillRect(vw / 2 - (n * 14) / 2 + i * 14 + 1, by + 16, 11, 5);
      }
    }
    ctx.textAlign = "start";
  }

  function drawScreen(ctx, vw, vh) {
    if (phase === "off") return;
    const time = T;
    if (screenFlash > 0) {
      ctx.fillStyle = (phase === "calm" ? "rgba(255,250,235," : "rgba(255,60,60,") + Math.min(0.85, screenFlash) + ")";
      ctx.fillRect(0, 0, vw, vh);
    }
    if (phase === "sign") drawSign(ctx, vw, vh, time);
    if (barsK > 0.01) {
      const bh = vh * CFG.bars * barsK;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, vw, bh);
      ctx.fillRect(0, vh - bh, vw, bh);
    }
    // the name, typed
    if (titleT >= 0 && titleT < 3.4) {
      const name = "EUCLID";
      const shown = Math.floor(name.length * Math.min(1, titleT / 0.8));
      const fade = titleT > 2.6 ? Math.max(0, 1 - (titleT - 2.6) / 0.8) : 1;
      const size = Math.max(26, Math.min(54, Math.floor(vw * 0.13)));
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.textAlign = "center";
      ctx.font = "bold " + size + "px monospace";
      ctx.shadowBlur = 22;
      ctx.shadowColor = "#ff2d2d";
      ctx.fillStyle = "#ff2d2d";
      ctx.fillText(name.slice(0, shown), vw / 2, vh * 0.2);
      ctx.font = "bold " + Math.round(size * 0.32) + "px monospace";
      ctx.shadowColor = "#ffe600";
      ctx.fillStyle = "#ffe600";
      if (titleT > 1.0) ctx.fillText("CHAPTER 1 BOSS", vw / 2, vh * 0.2 + size * 0.8);
      ctx.restore();
    }
    drawBossBar(ctx, vw);
    drawSpeech(ctx, vw, vh);
    if (phase === "text" && speech && speech.big) {
      const a = clamp(pt / 0.8, 0, 1) * (pt > 2.6 ? Math.max(0, 1 - (pt - 2.6) / 0.6) : 1);
      const rtl = hasArabic(speech.text);
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0," + 0.55 * a + ")";
      ctx.fillRect(0, 0, vw, vh);
      ctx.globalAlpha = a;
      ctx.direction = rtl ? "rtl" : "ltr";
      ctx.textAlign = "center";
      const size = Math.max(20, Math.min(34, Math.floor(vw * 0.075)));
      ctx.font = "bold " + size + 'px "Segoe UI", Tahoma, "Noto Sans Arabic", Arial, sans-serif';
      ctx.fillStyle = "#ffffff";
      ctx.shadowBlur = 16;
      ctx.shadowColor = "#ffe600";
      wrapCenter(ctx, speech.text, vw / 2, vh * 0.46, vw * 0.88, size * 1.5);
      ctx.restore();
    }
    if (white > 0) {
      ctx.fillStyle = "rgba(255,255,255," + white + ")";
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  function shakeOffset() {
    if (shakeAmp <= 0 || shakeT <= 0 || CFG.shakeScale <= 0) return null;
    const a = shakeAmp * Math.min(1, shakeT / 0.4) * CFG.shakeScale;
    return { x: (Math.random() * 2 - 1) * a, y: (Math.random() * 2 - 1) * a };
  }

  function isFrozen() {
    return phase === "flash" || phase === "sign" || phase === "enter" || phase === "rage" || phase === "calm" || phase === "walk" || phase === "merge" || phase === "text" || phase === "white";
  }

  return {
    CFG: CFG,
    LINES: LINES,
    reset: reset,
    begin: begin,
    update: update,
    updateCamera: updateCamera,
    drawWorld: drawWorld,
    drawScreen: drawScreen,
    target: target,
    bulletHit: bulletHit,
    shake: shakeOffset,
    zoom() {
      if (phase === "rage") return 1 + 0.05 * Math.sin(Math.min(1, pt / 1.3) * Math.PI);
      return 1;
    },
    active() {
      return phase !== "off";
    },
    frozen: isFrozen,
    bossMusic() {
      return phase === "enter" || phase === "shield" || phase === "rage" || phase === "fight";
    },
    cameraOwned() {
      return phase === "flash" || phase === "sign" || phase === "enter" || phase === "rage";
    },
    get phase() {
      return phase;
    },
    get hp() {
      return hp;
    },
    // for tests
    _state() {
      return { phase: phase, hp: hp, ai: ai && ai.state, rulersLeft: rulersLeft, speech: speech && speech.text, boss: B && { x: B.x, y: B.y, form: B.form } };
    },
    // for tests: jump to part 2, or start one attack now
    _toFight() {
      rulers = [];
      rulersLeft = 0;
      next("rage");
    },
    _attack(a) {
      if (phase === "fight" && ai) startAttack(a);
    },
    _rulers() {
      return rulers;
    }
  };
})();

// ===== RaidBoss: main.js talks to this, it forwards to THE-WORM or to EUCLID =====
const RaidBoss = (function () {
  const worm = () => (typeof Worm !== "undefined" ? Worm : null);
  const cur = () => (EuclidBoss.active() ? EuclidBoss : worm());
  return {
    reset() {
      if (worm()) worm().reset();
      EuclidBoss.reset();
    },
    // the raid decides which boss comes
    begin() {
      if (typeof Raid !== "undefined" && Raid.def && Raid.def.boss === "euclid") EuclidBoss.begin();
      else if (worm()) worm().begin();
    },
    name() {
      return EuclidBoss.active() ? "EUCLID" : "THE-WORM";
    },
    active() {
      return EuclidBoss.active() || (worm() ? worm().active() : false);
    },
    frozen() {
      return EuclidBoss.frozen() || (worm() ? worm().frozen() : false);
    },
    cameraOwned() {
      return EuclidBoss.cameraOwned() || (worm() ? worm().cameraOwned() : false);
    },
    bossMusic() {
      return EuclidBoss.bossMusic() || (worm() ? worm().bossMusic() : false);
    },
    updateCamera(dt, cam) {
      if (EuclidBoss.active()) EuclidBoss.updateCamera(dt, cam);
      else if (worm()) worm().updateCamera(dt, cam);
    },
    update(dt) {
      if (EuclidBoss.active()) EuclidBoss.update(dt);
      else if (worm() && worm().active()) worm().update(dt);
    },
    target() {
      return EuclidBoss.active() ? EuclidBoss.target() : worm() ? worm().target() : null;
    },
    bulletHit(bl) {
      return EuclidBoss.active() ? EuclidBoss.bulletHit(bl) : worm() ? worm().bulletHit(bl) : false;
    },
    shake() {
      return EuclidBoss.active() ? EuclidBoss.shake() : worm() ? worm().shake() : null;
    },
    zoom() {
      return EuclidBoss.active() ? EuclidBoss.zoom() : worm() ? worm().zoom() : 1;
    },
    drawWorld(ctx, cam, vw, vh, time) {
      EuclidBoss.drawWorld(ctx, cam, vw, vh, time);
      if (worm()) worm().drawWorld(ctx, cam, vw, vh, time);
    },
    drawScreen(ctx, vw, vh) {
      EuclidBoss.drawScreen(ctx, vw, vh);
      if (worm()) worm().drawScreen(ctx, vw, vh);
    }
  };
})();
