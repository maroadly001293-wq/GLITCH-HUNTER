// ===== THE-WORM (boss of raid "ch1-s1", map Sloume-A) =====
// Everything about the boss lives in this file. main.js only calls the hooks at the bottom.
//
// Flow:  wave 6 counter ends -> SCENE (everything freezes, the centre box cracks 3 times, the worm breaks out, roars)
//        -> FIGHT (zigzag, eats enemies, sees only inside its cone, charges at where it last saw the ship)
//        -> DYING (explosion, the screen turns white) -> the raid ends.
//
// How to kill it: the ship does not shoot at it and bullets pass through it. Make it hit a wall / circle / box / the
// map border: it is STUNNED (5-10 s by its speed), takes 500 damage, and only then bullets (or ramming the head) hurt it.
//
// All numbers are in CFG, change them there.
const Worm = (function () {
  const CFG = {
    hp: 5000,
    scale: 0.4, // size of the pictures. The head is 384 * scale = about 150 px = five ships
    dmgBody: 5, // % RAM to the ship when touched (never while the worm is stunned)
    dmgTail: 10,
    dmgHead: 20,
    hitCd: 1.5, // seconds before it can hurt the ship again
    wanderSpeed: 245, // px/s (the ship does 240)
    chaseSpeed: 265,
    accel: 420,
    turnWander: 1.9, // rad/s
    turnChase: 1.6,
    sightRange: 780,
    sightHalf: 0.6, // half angle of the view cone (rad), about 34 degrees
    showCone: true, // draw the view cone faintly (false = hidden)
    // it avoids walls normally, but when it rushes AT the ship it does not look at anything:
    chargeRange: 460, // starts a rush when the ship is this close and in its view
    chargeWind: 0.55, // warning time before the rush (it rears, a red line shows the aim)
    chargeSpeed: 300,
    chargeMax: 1.6, // longest rush (s)
    chargeCd: 2.6, // rest after a rush
    restEvery: [4, 6.5], // every few seconds it slows down for a moment so the player can breathe
    restTime: 0.7,
    restMul: 0.45,
    rageHp: 0.5, // under this share of its health it is a bit faster
    rageMul: 1.12,
    wallDamage: 500, // damage to it when its rush hits a wall
    minImpact: 120, // slower than this = no stun
    stunRef: 300, // speed that gives the longest stun
    stunMin: 5,
    stunMax: 10,
    ramDamage: 100, // ship rams the head while it is stunned
    ramCd: 1.5,
    bulletMul: 1, // multiplier on the ship's bullet damage (only while it is stunned)
    reward: 500, // krept for killing it (not in the sandbox)
    fleeShare: 0.5, // share of the enemies that run from it
    bars: 0.11, // cinematic black bars (share of the screen height)
    shakeScale: 1 // screen shake strength (0 = off)
  };


  const BASE = "assets/worm/worm_pack/";
  // sizes and joint distances from worm_parts.json (all pieces face +x, drawn from the left edge on the spine)
  const TAIL = { file: "tail.png", w: 197, h: 291, spine: 145.5, pitch: 185 };
  const SEG_PITCH = [67, 75, 76, 79, 81, 85, 82, 80, 82, 81, 82, 81, 69];
  const SEG_W = [91, 99, 100, 103, 105, 109, 106, 104, 106, 105, 106, 105, 93];
  const HEAD = { file: "head.png", w: 376, h: 384, spine: 192, hinge: 190 };

  // pieces[0] = tail, 1..13 = segments, 14 = head
  const pieces = [];
  pieces.push({ img: null, file: TAIL.file, w: TAIL.w, h: TAIL.h, spine: TAIL.spine, pitch: TAIL.pitch });
  for (let i = 0; i < 13; i++) {
    pieces.push({
      img: null,
      file: "segments/seg_" + String(i + 1).padStart(2, "0") + ".png",
      w: SEG_W[i],
      h: 291,
      spine: 145.5,
      pitch: SEG_PITCH[i]
    });
  }
  pieces.push({ img: null, file: HEAD.file, w: HEAD.w, h: HEAD.h, spine: HEAD.spine, pitch: 0 });
  const NP = pieces.length; // 15
  const HEAD_I = NP - 1;

  let imagesStarted = false;
  function loadImages() {
    if (imagesStarted) return;
    imagesStarted = true;
    for (const p of pieces) {
      const im = new Image();
      im.src = BASE + p.file;
      p.img = im;
    }
  }

  // distance (in world px) of every joint behind the head joint
  const offs = new Array(NP).fill(0);
  function computeOffsets() {
    let acc = 0;
    for (let k = HEAD_I - 1; k >= 0; k--) {
      acc += pieces[k].pitch * CFG.scale;
      offs[k] = acc;
    }
    offs[HEAD_I] = 0;
  }
  computeOffsets();
  const TOTAL_LEN = () => offs[0] + pieces[0].w * CFG.scale;

  // ------------------------------------------------------------------ state
  // phase: "off" | "freeze" | "hit1" | "hit2" | "hit3" | "emerge" | "roar" | "fight" | "dying" | "white"
  let phase = "off";
  let pt = 0; // time in this phase
  let T = 0; // time since the scene began
  let hp = CFG.hp;

  let trail = []; // head path, newest last: {x, y}
  let trailLen = 0;
  let head = { x: 0, y: 0, a: 0, v: 0 };
  let joints = []; // world position of every joint, [0..14]
  let jang = []; // angle of every piece

  let box = null; // the centre wall (the prison)
  let boxSide = 0; // 0 right, 1 bottom, 2 left, 3 top: where it breaks
  let bulge = 0;
  let cracks = [];
  let shards = [];
  let rings = [];
  let sparksW = [];

  let wm = "wander"; // "wander" | "chase" | "stun" | "recover"
  let stunT = 0;
  let stunTotal = 0;
  let immune = 0;
  let hitTimer = 0;
  let ramTimer = 0;
  let zt = 0;
  let baseHead = 0;
  let wayT = 0;
  let way = { x: 0, y: 0 };
  let seen = null; // last place the ship was seen
  let seeNow = false;
  let chompT = 0;
  let hitFlash = 0;
  let shakeAmp = 0;
  let shakeT = 0;
  let screenFlash = 0;
  let ghost = 0; // soft blur (double image) time left
  let white = 0;
  let deathBlow = 0;
  let deathPieces = 0;
  let shrieked = false;
  let eaten = 0;
  let bossBarT = 0;
  let calledEnd = false;
  let fightT = 0;
  let hitsTaken = 0;
  let restIn = 5;
  let restT = 0;
  let windT = 0;
  let chargeT = 0;
  let chargeCd = 0;
  let overshoot = 0;
  let lock = { x: 0, y: 0 };
  let barsK = 0;
  let titleT = -1;
  let rewarded = false;

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }
  function angDiff(a, b) {
    return Math.atan2(Math.sin(b - a), Math.cos(b - a));
  }

  // ------------------------------------------------------------------ sound (tiny synth, no files)
  function sfx(kind) {
    try {
      if (typeof GHAudio === "undefined" || !GHAudio.isOn()) return;
      const ac = GHAudio.context();
      if (!ac) return;
      const t0 = ac.currentTime;
      const out = ac.createGain();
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
      out.gain.value = 0.5;
      if (kind === "quake") {
        tone("sine", 70, 28, 0.9, 0.9);
        noise(0.9, 0.7, 500);
      } else if (kind === "hit") {
        tone("sine", 110, 35, 0.5, 1);
        noise(0.4, 0.8, 900);
      } else if (kind === "break") {
        tone("sine", 90, 24, 1.2, 1);
        noise(1.1, 1, 2500);
      } else if (kind === "roar") {
        tone("sawtooth", 150, 55, 1.8, 0.5);
        tone("square", 95, 40, 1.8, 0.3);
        noise(1.6, 0.5, 1400);
      } else if (kind === "screech") {
        tone("sawtooth", 2400, 1500, 0.7, 0.18);
        tone("square", 3100, 1800, 0.7, 0.1);
        noise(0.5, 0.25, 6000);
      } else if (kind === "warn") {
        tone("sawtooth", 500, 900, 0.4, 0.22);
        noise(0.3, 0.2, 3000);
      } else if (kind === "wall") {
        tone("sine", 130, 40, 0.5, 1);
        noise(0.35, 0.8, 1200);
      } else if (kind === "chomp") {
        noise(0.12, 0.6, 1800);
        tone("square", 220, 90, 0.1, 0.25);
      } else if (kind === "boom") {
        tone("sine", 100, 25, 1.4, 1);
        noise(1.3, 1, 3000);
      }
    } catch (e) {}
  }

  function vibrate(p) {
    try {
      if (navigator.vibrate) navigator.vibrate(p);
    } catch (e) {}
  }

  function shake(amp, secs) {
    shakeAmp = Math.max(shakeAmp, amp);
    shakeT = Math.max(shakeT, secs);
  }

  // ------------------------------------------------------------------ geometry
  function mapSize() {
    const M = Raid.map;
    return { w: M.width, h: M.height };
  }

  // deepest touch of a circle (x, y, r) with a wall or the map border -> {nx, ny, depth} or null
  function probe(x, y, r) {
    const M = Raid.map;
    let best = null;
    function consider(nx, ny, depth) {
      if (depth > 0 && (!best || depth > best.depth)) best = { nx: nx, ny: ny, depth: depth };
    }
    consider(1, 0, r - x);
    consider(-1, 0, r - (M.width - x));
    consider(0, 1, r - y);
    consider(0, -1, r - (M.height - y));
    for (const w of M.walls) {
      if (w.t === "circle") {
        const dx = x - w.x;
        const dy = y - w.y;
        const d = Math.hypot(dx, dy) || 0.001;
        consider(dx / d, dy / d, w.r + r - d);
      } else {
        const cx = clamp(x, w.x, w.x + w.w);
        const cy = clamp(y, w.y, w.y + w.h);
        const dx = x - cx;
        const dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < r * r) {
          if (d2 > 0.0001) {
            const d = Math.sqrt(d2);
            consider(dx / d, dy / d, r - d);
          } else {
            const l = x - w.x;
            const rr = w.x + w.w - x;
            const t = y - w.y;
            const b = w.y + w.h - y;
            const m = Math.min(l, rr, t, b);
            if (m === l) consider(-1, 0, m + r);
            else if (m === rr) consider(1, 0, m + r);
            else if (m === t) consider(0, -1, m + r);
            else consider(0, 1, m + r);
          }
        }
      }
    }
    return best;
  }

  function headR() {
    return 0.36 * HEAD.h * CFG.scale;
  }
  function mouthPos() {
    // centre of the head circle (a bit in front of the neck joint)
    const d = 0.5 * HEAD.w * CFG.scale;
    return { x: head.x + Math.cos(head.a) * d, y: head.y + Math.sin(head.a) * d };
  }

  // ------------------------------------------------------------------ trail (the body follows the head's path)
  function trailPush(x, y) {
    const last = trail[trail.length - 1];
    if (last) {
      const d = Math.hypot(x - last.x, y - last.y);
      if (d < 3) return;
      trailLen += d;
    }
    trail.push({ x: x, y: y });
    const keep = TOTAL_LEN() + 400;
    while (trail.length > 3 && trailLen > keep) {
      const a = trail[0];
      const b = trail[1];
      trailLen -= Math.hypot(b.x - a.x, b.y - a.y);
      trail.shift();
    }
  }

  // point on the trail at distance dist behind the newest point
  function trailAt(dist) {
    let rest = dist;
    for (let i = trail.length - 1; i > 0; i--) {
      const a = trail[i];
      const b = trail[i - 1];
      const seg = Math.hypot(a.x - b.x, a.y - b.y);
      if (rest <= seg) {
        const k = seg > 0 ? rest / seg : 0;
        return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      }
      rest -= seg;
    }
    const f = trail[0];
    return { x: f.x, y: f.y };
  }

  function updateJoints() {
    const top = trail[trail.length - 1] || { x: head.x, y: head.y };
    // the newest trail point is the head joint; keep it exactly on the head
    joints[HEAD_I] = { x: head.x, y: head.y };
    for (let k = 0; k < HEAD_I; k++) {
      joints[k] = trailAt(offs[k] + Math.hypot(head.x - top.x, head.y - top.y));
    }
    jang[HEAD_I] = head.a;
    for (let k = 0; k < HEAD_I; k++) {
      const n = joints[k + 1];
      const j = joints[k];
      jang[k] = Math.atan2(n.y - j.y, n.x - j.x);
    }
  }

  // ------------------------------------------------------------------ scene
  function pickSide(px, py) {
    // it breaks out on the side that looks away from the ship, so the ship is never hit by the exit
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const dx = px - cx;
    const dy = py - cy;
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 2 : 0;
    return dy > 0 ? 3 : 1;
  }

  function sideNormal(s) {
    return s === 0 ? { x: 1, y: 0 } : s === 1 ? { x: 0, y: 1 } : s === 2 ? { x: -1, y: 0 } : { x: 0, y: -1 };
  }

  // a serpentine path inside the box that ends at the exit, the worm is folded along it and pulled out
  function buildFoldedTrail() {
    const n = sideNormal(boxSide);
    const t = { x: -n.y, y: n.x }; // along the wall
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const half = box.w / 2 - 34;
    const mouthOff = 0.5 * HEAD.w * CFG.scale;
    const exitD = Math.min(half, box.w / 2 - mouthOff - 30); // head joint depth: the mouth sits near the wall
    const exit = { x: cx + n.x * exitD, y: cy + n.y * exitD };
    const pts = [];
    // lanes across the box, from the back wall to the exit
    const lanes = 4;
    let need = TOTAL_LEN() + 60;
    const path = [];
    for (let i = 0; i < lanes; i++) {
      const depth = -half + (i * (exitD + half)) / (lanes - 1); // -half = back, exitD = exit side
      const dir = i % 2 === 0 ? -1 : 1;
      path.push({ x: cx + n.x * depth + t.x * half * dir, y: cy + n.y * depth + t.y * half * dir });
      path.push({ x: cx + n.x * depth - t.x * half * dir, y: cy + n.y * depth - t.y * half * dir });
    }
    // last point goes to the exit centre
    path.push({ x: exit.x, y: exit.y });
    // sample the path every 6 px, then keep only the last "need" px so the worm fills it from the head backwards
    const dense = [path[0]];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(1, Math.floor(len / 6));
      for (let s = 1; s <= steps; s++) dense.push({ x: a.x + ((b.x - a.x) * s) / steps, y: a.y + ((b.y - a.y) * s) / steps });
    }
    let acc = 0;
    let startI = 0;
    for (let i = dense.length - 1; i > 0; i--) {
      acc += Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y);
      if (acc >= need) {
        startI = i - 1;
        break;
      }
    }
    for (let i = startI; i < dense.length; i++) pts.push(dense[i]);
    return pts;
  }

  function begin() {
    loadImages();
    const M = Raid.map;
    // the centre box = the biggest rect in the middle of the map
    box = null;
    for (const w of M.walls) {
      if (w.t === "rect" && (!box || w.w * w.h > box.w * box.h)) box = w;
    }
    if (!box) {
      // no box on this map: the worm just comes from the map centre
      box = { t: "rect", x: M.width / 2 - 150, y: M.height / 2 - 150, w: 300, h: 300 };
    }
    hp = CFG.hp;
    T = 0;
    pt = 0;
    phase = "freeze";
    bulge = 0;
    cracks = [];
    shards = [];
    rings = [];
    sparksW = [];
    wm = "wander";
    stunT = 0;
    immune = 0;
    hitTimer = 0;
    ramTimer = 0;
    seen = null;
    seeNow = false;
    chompT = 0;
    hitFlash = 0;
    shakeAmp = 0;
    shakeT = 0;
    screenFlash = 0;
    ghost = 0;
    white = 0;
    deathBlow = 0;
    deathPieces = 0;
    shrieked = false;
    eaten = 0;
    bossBarT = 0;
    calledEnd = false;
    fightT = 0;
    hitsTaken = 0;
    restIn = rand(CFG.restEvery[0], CFG.restEvery[1]);
    restT = 0;
    windT = 0;
    chargeT = 0;
    chargeCd = 1.5;
    overshoot = 0;
    barsK = 0;
    titleT = -1;
    rewarded = false;
    boxSide = pickSide(player.x, player.y);
    box.hidden = true; // Raid does not draw it, the worm scene draws it (cracking)
    wavePhase = "worm_scene";
    waveSpawning = false;
    statusText.textContent = "DANGER DETECTED";
    if (typeof hud !== "undefined") hud.classList.add("hidden");
    // every enemy: some run from the worm
    for (const b of bugs) b.wormFlee = Math.random() < CFG.fleeShare;
    // fold the worm inside the box
    trail = [];
    trailLen = 0;
    const pts = buildFoldedTrail();
    for (const p of pts) {
      trail.push({ x: p.x, y: p.y });
      if (trail.length > 1) {
        const a = trail[trail.length - 2];
        trailLen += Math.hypot(p.x - a.x, p.y - a.y);
      }
    }
    const n = sideNormal(boxSide);
    const last = trail[trail.length - 1];
    head = { x: last.x, y: last.y, a: Math.atan2(n.y, n.x), v: 0 };
    updateJoints();
    shake(9, 1.1);
    sfx("quake");
    vibrate([60, 40, 60, 40, 120]);
  }

  function reset() {
    phase = "off";
    wm = "wander";
    if (box) box.hidden = false;
    // the three walls the boss left behind go away, the whole box comes back
    const m = typeof Raid !== "undefined" ? Raid.map : null;
    if (m && m.allWalls) {
      m.walls = m.allWalls.slice();
      m.walls.forEach((w) => (w.hidden = false));
    }
    barsK = 0;
    titleT = -1;
    box = null;
    trail = [];
    shards = [];
    rings = [];
    sparksW = [];
    shakeAmp = 0;
    shakeT = 0;
    screenFlash = 0;
    ghost = 0;
    white = 0;
  }

  function addCrack(level) {
    const n = sideNormal(boxSide);
    const t = { x: -n.y, y: n.x };
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const half = box.w / 2;
    const count = level === 1 ? 3 : 6;
    for (let i = 0; i < count; i++) {
      // a crack starts at the breaking side and runs inward in jagged steps
      const along = rand(-half * 0.8, half * 0.8);
      let x = cx + n.x * half + t.x * along;
      let y = cy + n.y * half + t.y * along;
      let a = Math.atan2(-n.y, -n.x) + rand(-0.5, 0.5);
      const pts = [{ x: x, y: y }];
      const steps = level === 1 ? 3 : 5;
      for (let s = 0; s < steps; s++) {
        a += rand(-0.7, 0.7);
        const l = rand(14, 34) * (level === 1 ? 1 : 1.4);
        x += Math.cos(a) * l;
        y += Math.sin(a) * l;
        pts.push({ x: x, y: y });
      }
      cracks.push(pts);
    }
  }

  function spawnShards() {
    const n = sideNormal(boxSide);
    const t = { x: -n.y, y: n.x };
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const half = box.w / 2;
    for (let i = 0; i < 44; i++) {
      const along = rand(-half, half);
      const x = cx + n.x * half + t.x * along;
      const y = cy + n.y * half + t.y * along;
      const sp = rand(120, 420);
      const a = Math.atan2(n.y, n.x) + rand(-0.9, 0.9);
      shards.push({
        x: x,
        y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: rand(0, 6.28),
        vr: rand(-9, 9),
        l: rand(10, 34),
        life: rand(0.9, 1.8),
        max: 1.8,
        c: i % 3 === 0 ? "#00f0ff" : "#39ff14"
      });
    }
  }

  function ring(x, y, c, big) {
    rings.push({ x: x, y: y, t: 0, c: c || "#39ff14", big: big || 1 });
  }

  function shatterBox() {
    // only the side the worm broke through opens for good; the other three walls stay (a pocket the ship can use)
    const M = Raid.map;
    const i = M.walls.indexOf(box);
    if (i >= 0) M.walls.splice(i, 1);
    box.hidden = true;
    const T = 16;
    const defs = [
      { t: "rect", x: box.x + box.w - T, y: box.y, w: T, h: box.h }, // 0 right
      { t: "rect", x: box.x, y: box.y + box.h - T, w: box.w, h: T }, // 1 bottom
      { t: "rect", x: box.x, y: box.y, w: T, h: box.h }, // 2 left
      { t: "rect", x: box.x, y: box.y, w: box.w, h: T } // 3 top
    ];
    for (let k = 0; k < 4; k++) if (k !== boxSide) M.walls.push(defs[k]);
    spawnShards();
    const n = sideNormal(boxSide);
    const ex = box.x + box.w / 2 + (n.x * box.w) / 2;
    const ey = box.y + box.h / 2 + (n.y * box.h) / 2;
    ring(ex, ey, "#e9feff", 1.8);
    // dust
    for (let k = 0; k < 40; k++) {
      const a = Math.atan2(n.y, n.x) + rand(-1.2, 1.2);
      const sp = rand(40, 200);
      sparksW.push({ x: ex + rand(-60, 60) * Math.abs(n.y), y: ey + rand(-60, 60) * Math.abs(n.x), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: rand(0.6, 1.4), c: k % 2 ? "#6b7f6b" : "#a8c0a8" });
    }
    screenFlash = 1;
    shake(26, 1.5);
    sfx("break");
    vibrate([120, 40, 200, 60, 200]);
  }

  // ------------------------------------------------------------------ fight: movement
  function sees(px, py) {
    const dx = px - head.x;
    const dy = py - head.y;
    const d = Math.hypot(dx, dy);
    if (d > CFG.sightRange) return false;
    if (Math.abs(angDiff(head.a, Math.atan2(dy, dx))) > CFG.sightHalf) return false;
    return !Raid.blocked(head.x, head.y, px, py);
  }

  function nearestVisibleBug() {
    let best = null;
    let bd = CFG.sightRange;
    for (const b of bugs) {
      if (b.dead) continue;
      const dx = b.x - head.x;
      const dy = b.y - head.y;
      const d = Math.hypot(dx, dy);
      if (d > bd) continue;
      if (Math.abs(angDiff(head.a, Math.atan2(dy, dx))) > CFG.sightHalf) continue;
      if (Raid.blocked(head.x, head.y, b.x, b.y)) continue;
      bd = d;
      best = b;
    }
    return best;
  }

  function newWaypoint() {
    const s = mapSize();
    for (let i = 0; i < 12; i++) {
      const x = rand(120, s.w - 120);
      const y = rand(120, s.h - 120);
      if (!probe(x, y, 60) && Math.hypot(x - head.x, y - head.y) > 300) {
        way = { x: x, y: y };
        return;
      }
    }
    way = { x: s.w / 2, y: s.h / 2 };
  }

  function turnTo(want, rate, dt) {
    const d = angDiff(head.a, want);
    head.a += clamp(d, -rate * dt, rate * dt);
  }

  function startStun(speed, nx, ny) {
    const ratio = clamp((speed - CFG.minImpact) / (CFG.stunRef - CFG.minImpact), 0, 1);
    stunTotal = CFG.stunMin + (CFG.stunMax - CFG.stunMin) * ratio;
    stunT = stunTotal;
    wm = "stun";
    hp -= Difficulty.bossDmg(CFG.wallDamage);
    hitFlash = 0.35;
    head.v = 0;
    seen = null;
    chompT = 0;
    overshoot = 0;
    shake(12 + 10 * ratio, 0.7);
    sfx("wall");
    vibrate([60, 30, 120]);
    const m = mouthPos();
    ring(m.x, m.y, "#ffffff", 1.2);
    for (let i = 0; i < 18; i++) {
      const a = rand(0, 6.28);
      const sp = rand(80, 280);
      sparksW.push({ x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: rand(0.3, 0.8), c: i % 2 ? "#39ff14" : "#ffffff" });
    }
    if (hp <= 0) startDying();
  }

  function stepFight(dt) {
    zt += dt;
    fightT += dt;
    if (hitTimer > 0) hitTimer -= dt;
    if (ramTimer > 0) ramTimer -= dt;
    if (immune > 0) immune -= dt;
    if (chompT > 0) chompT -= dt;
    if (hitFlash > 0) hitFlash -= dt;
    if (chargeCd > 0) chargeCd -= dt;
    if (overshoot > 0) overshoot -= dt;
    const rage = hp < CFG.hp * CFG.rageHp ? CFG.rageMul : 1;

    seeNow = (wm === "wander" || wm === "chase") && sees(player.x, player.y);

    let want = head.a;
    let rate = CFG.turnWander;
    let tspeed = CFG.wanderSpeed * rage;
    let avoid = true;

    // short breathing spaces: it slows down for a moment now and then
    if (restT > 0) restT -= dt;
    else {
      restIn -= dt;
      if (restIn <= 0 && (wm === "wander" || wm === "chase")) {
        restT = CFG.restTime;
        restIn = rand(CFG.restEvery[0], CFG.restEvery[1]);
      }
    }

    if (wm === "stun") {
      stunT -= dt;
      tspeed = 18;
      want = head.a + Math.sin(zt * 4.5) * 0.5;
      rate = 0.9;
      avoid = false;
      if (stunT <= 0) {
        wm = "recover";
        stunT = 0;
        immune = 2.2;
        zt = 0;
        sfx("screech");
        shake(10, 0.8);
        ring(mouthPos().x, mouthPos().y, "#ff3b30", 1.6);
        vibrate([40, 30, 40, 30, 90]);
        const p = probe(head.x, head.y, headR() + 30);
        baseHead = p ? Math.atan2(p.ny, p.nx) : head.a + Math.PI;
        wayT = 0;
        chargeCd = 2.2;
      }
    } else if (wm === "recover") {
      tspeed = CFG.wanderSpeed * 0.8;
      want = baseHead;
      rate = 2.4;
      if (zt > 1.0) wm = "wander";
    } else if (wm === "windup") {
      // it rears and aims at where the ship was: the ship has this moment to get away
      windT -= dt;
      if (sees(player.x, player.y)) lock = { x: player.x, y: player.y };
      tspeed = 30;
      want = Math.atan2(lock.y - head.y, lock.x - head.x);
      rate = 3.5;
      avoid = false;
      if (windT <= 0) {
        wm = "charge";
        chargeT = CFG.chargeMax;
        head.v = Math.max(head.v, CFG.chaseSpeed * 0.8);
        shake(6, 0.3);
        sfx("screech");
      }
    } else if (wm === "charge") {
      // the rush: straight at the aimed place, it looks at nothing
      chargeT -= dt;
      tspeed = CFG.chargeSpeed * rage;
      want = Math.atan2(lock.y - head.y, lock.x - head.x);
      rate = 0.8;
      avoid = false;
      if (Math.hypot(lock.x - head.x, lock.y - head.y) < 70 || chargeT <= 0) {
        wm = "wander";
        chargeCd = CFG.chargeCd * (rage > 1 ? 0.7 : 1);
        overshoot = 0.5; // it can not stop at once
        wayT = 0;
      }
    } else if (seeNow) {
      wm = "chase";
      seen = { x: player.x, y: player.y };
    }

    if (wm === "chase") {
      if (seen) {
        want = Math.atan2(seen.y - head.y, seen.x - head.x);
        rate = CFG.turnChase;
        tspeed = CFG.chaseSpeed * rage;
        const d = Math.hypot(player.x - head.x, player.y - head.y);
        if (seeNow && d < CFG.chargeRange && chargeCd <= 0 && restT <= 0) {
          wm = "windup";
          windT = CFG.chargeWind;
          lock = { x: player.x, y: player.y };
          sfx("warn");
        } else if (!seeNow && Math.hypot(seen.x - head.x, seen.y - head.y) < 70) {
          wm = "wander";
          seen = null;
          wayT = 0;
        }
      } else wm = "wander";
    }

    if (wm === "wander") {
      wayT -= dt;
      if (overshoot > 0) {
        want = head.a;
        tspeed = CFG.chargeSpeed * 0.8;
        avoid = false;
        rate = 0.5;
      } else {
        const prey = nearestVisibleBug();
        if (prey) {
          way = { x: prey.x, y: prey.y };
          wayT = 0.4;
          tspeed = CFG.wanderSpeed * 1.08 * rage;
        } else if (wayT <= 0 || Math.hypot(way.x - head.x, way.y - head.y) < 120) {
          newWaypoint();
          wayT = rand(3, 5);
        }
        baseHead = Math.atan2(way.y - head.y, way.x - head.x);
        want = baseHead + Math.sin(zt * 1.5) * 0.5; // zigzag
      }
    }

    if (restT > 0 && (wm === "wander" || wm === "chase")) tspeed *= CFG.restMul;

    // it looks ahead and goes around walls (not when it rushes)
    if (avoid) {
      const look = headR() * 1.7 + head.v * 0.4;
      const m = mouthPos();
      const lx = m.x + Math.cos(head.a) * look;
      const ly = m.y + Math.sin(head.a) * look;
      const p = probe(lx, ly, headR() * 1.05);
      if (p) {
        const dx = Math.cos(want) + p.nx * 2;
        const dy = Math.sin(want) + p.ny * 2;
        want = Math.atan2(dy, dx);
        rate = Math.max(rate, CFG.turnWander) * 2.2;
        tspeed = Math.min(tspeed, CFG.wanderSpeed * 0.85);
      }
    }

    turnTo(want, rate, dt);

    if (head.v < tspeed) head.v = Math.min(tspeed, head.v + CFG.accel * dt);
    else head.v = Math.max(tspeed, head.v - CFG.accel * 1.6 * dt);
    head.x += Math.cos(head.a) * head.v * dt;
    head.y += Math.sin(head.a) * head.v * dt;

    // walls: only a RUSH (or the moment after it) can stun it; otherwise it just slides along
    const mp0 = mouthPos();
    const hit = probe(mp0.x, mp0.y, headR());
    if (hit) {
      const impactSpeed = head.v;
      head.x += hit.nx * (hit.depth + 0.5);
      head.y += hit.ny * (hit.depth + 0.5);
      const rushing = wm === "charge" || (wm === "wander" && overshoot > 0);
      if (rushing && immune <= 0 && impactSpeed >= CFG.minImpact) {
        startStun(impactSpeed, hit.nx, hit.ny);
        if (phase === "dying") return;
      } else if (wm === "stun") {
        head.v = 0;
      } else {
        head.v *= 0.6;
        const tx = -hit.ny;
        const ty = hit.nx;
        const dot = Math.cos(head.a) * tx + Math.sin(head.a) * ty;
        const sg = dot >= 0 ? 1 : -1;
        head.a = Math.atan2(ty * sg, tx * sg);
      }
    }
    trailPush(head.x, head.y);

    // enemies: it eats them, some run away
    const mp = mouthPos();
    const hr = headR();
    for (const b of bugs) {
      if (b.dead) continue;
      const d = Math.hypot(b.x - mp.x, b.y - mp.y);
      if (wm !== "stun" && d < hr + b.r * 0.6) {
        b.dead = true;
        eaten++;
        chompT = 0.28;
        sfx("chomp");
        for (let i = 0; i < 6; i++) {
          const a = rand(0, 6.28);
          const sp = rand(40, 150);
          sparksW.push({ x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: rand(0.25, 0.5), c: b.color || "#ff9d00" });
        }
        continue;
      }
      if (b.wormFlee === undefined) b.wormFlee = Math.random() < CFG.fleeShare;
      if (b.wormFlee && d < 420) {
        const away = Math.atan2(b.y - mp.y, b.x - mp.x);
        const sp = (b.speed || 80) * 1.7;
        b.x += Math.cos(away) * sp * dt;
        b.y += Math.sin(away) * sp * dt;
        Raid.collide(b, b.r);
      }
    }

    updateJoints();
    contactWithShip();
  }

  function contactWithShip() {
    if (wm === "dead") return;
    const pr = PLAYER_HIT_R;
    const m = mouthPos();
    const dh = Math.hypot(player.x - m.x, player.y - m.y);
    // while it is stunned it can NEVER hurt the ship; ramming the head hurts the worm
    if (wm === "stun") {
      if (dh < headR() + pr && ramTimer <= 0) {
        ramTimer = CFG.ramCd;
        damage(CFG.ramDamage);
        impact(player.x, player.y, "#ffffff", 10);
        shake(6, 0.25);
        vibrate(30);
      }
      return;
    }
    if (hitTimer > 0) return;
    if (dh < headR() + pr) {
      hitTimer = CFG.hitCd;
      hitsTaken++;
      hurt(CFG.dmgHead);
      shake(8, 0.3);
      return;
    }
    const tailC = pointAlong(0, 0.6);
    if (Math.hypot(player.x - tailC.x, player.y - tailC.y) < 0.24 * TAIL.h * CFG.scale + pr) {
      hitTimer = CFG.hitCd;
      hitsTaken++;
      hurt(CFG.dmgTail);
      shake(6, 0.2);
      return;
    }
    for (let k = 1; k < HEAD_I; k++) {
      const c = pointAlong(k, 0.5);
      if (Math.hypot(player.x - c.x, player.y - c.y) < 0.19 * 291 * CFG.scale + pr) {
        hitTimer = CFG.hitCd;
        hitsTaken++;
        hurt(CFG.dmgBody);
        shake(5, 0.2);
        return;
      }
    }
  }

  // a point on piece k, f = 0 (its joint) .. 1 (its width)
  function pointAlong(k, f) {
    const j = joints[k];
    const a = jang[k];
    const d = pieces[k].w * CFG.scale * f;
    return { x: j.x + Math.cos(a) * d, y: j.y + Math.sin(a) * d };
  }

  function damage(v) {
    if (phase !== "fight") return;
    hp -= Difficulty.bossDmg(v);
    hitFlash = 0.12;
    if (hp <= 0) startDying();
  }

  function startDying() {
    if (phase === "dying" || phase === "white") return;
    hp = 0;
    phase = "dying";
    pt = 0;
    wm = "dead";
    deathBlow = 0;
    deathPieces = 0;
    wavePhase = "worm_end";
    if (!rewarded && !(typeof Sandbox !== "undefined" && Sandbox.active)) {
      rewarded = true;
      runKrept += Difficulty.pay(CFG.reward);
    }
    for (const b of bugs) {
      b.dead = true;
      for (let i = 0; i < 6; i++) {
        const a = rand(0, 6.28);
        const sp = rand(60, 200);
        sparksW.push({ x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: rand(0.4, 0.8), c: b.color || "#ff9d00" });
      }
    }
    enemyBullets = [];
    if (typeof hud !== "undefined") hud.classList.add("hidden");
    resetJoystick();
    statusText.textContent = "TARGET ELIMINATED";
    shake(16, 2.2);
    sfx("boom");
    vibrate([200, 60, 200, 60, 400]);
  }

  // ------------------------------------------------------------------ update (main.js calls this every frame in a raid)
  function update(dt) {
    if (phase === "off") return;
    if (phase === "hit3" && pt < 0.8) dt *= 0.4; // the break in slow motion
    T += dt;
    pt += dt;
    const scene = phase === "freeze" || phase === "hit1" || phase === "hit2" || phase === "hit3" || phase === "emerge" || phase === "roar";
    barsK += ((scene ? 1 : 0) - barsK) * Math.min(1, dt * 4);
    if (titleT >= 0) titleT += dt;
    if (shakeT > 0) shakeT -= dt;
    else shakeAmp = 0;
    if (screenFlash > 0) screenFlash = Math.max(0, screenFlash - dt);
    if (ghost > 0) ghost = Math.max(0, ghost - dt);
    for (const r of rings) r.t += dt;
    rings = rings.filter((r) => r.t < 1.2);
    for (const s of shards) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - 1.4 * dt;
      s.vy *= 1 - 1.4 * dt;
      s.r += s.vr * dt;
      s.life -= dt;
    }
    shards = shards.filter((s) => s.life > 0);
    for (const s of sparksW) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.t -= dt;
    }
    sparksW = sparksW.filter((s) => s.t > 0);

    if (phase === "freeze") {
      // everything stands still, the ground shakes hard, the camera slides to the box
      if (pt >= 1.6) next("hit1");
    } else if (phase === "hit1") {
      bulge = 10 * Math.min(1, pt / 0.2);
      if (pt >= 1.5) next("hit2");
    } else if (phase === "hit2") {
      bulge = 10 + 18 * Math.min(1, pt / 0.2);
      if (pt >= 1.6) next("hit3");
    } else if (phase === "hit3") {
      if (pt >= 0.9) next("emerge");
    } else if (phase === "emerge") {
      // the worm is pulled out of the box along the folded path
      const n = sideNormal(boxSide);
      const v = 230;
      head.x += n.x * v * dt;
      head.y += n.y * v * dt;
      head.a = Math.atan2(n.y, n.x);
      trailPush(head.x, head.y);
      updateJoints();
      // out when the head is one body length from the box edge (or 2.6 s)
      const cx = box.x + box.w / 2;
      const cy = box.y + box.h / 2;
      const outDist = (head.x - cx) * n.x + (head.y - cy) * n.y - box.w / 2;
      if (outDist > 260 || pt > 4) next("roar");
    } else if (phase === "roar") {
      head.v = 0;
      head.a = Math.atan2(sideNormal(boxSide).y, sideNormal(boxSide).x);
      updateJoints();
      if (pt > 0.35 && !shrieked) {
        shrieked = true;
        shake(22, 2.2);
        ghost = 2.2;
        screenFlash = 0.35;
        chompT = 2.2;
        titleT = 0;
        sfx("roar");
        vibrate([250, 60, 250]);
        ring(mouthPos().x, mouthPos().y, "#39ff14", 1.6);
      }
      if (shrieked && pt > 0.45 && pt < 2.4 && Math.floor(pt * 5) !== Math.floor((pt - dt) * 5)) {
        ring(mouthPos().x, mouthPos().y, "#39ff14", 1.3);
      }
      // every enemy runs from the scream
      const mp = mouthPos();
      for (const b of bugs) {
        const away = Math.atan2(b.y - mp.y, b.x - mp.x);
        b.x += Math.cos(away) * 240 * dt;
        b.y += Math.sin(away) * 240 * dt;
        Raid.collide(b, b.r);
      }
      if (pt >= 3.4) next("fight");
    } else if (phase === "fight") {
      bossBarT += dt;
      stepFight(dt);
    } else if (phase === "dying") {
      deathBlow += dt;
      updateJoints();
      // the head blows first, then the pieces one by one towards the tail
      const want = Math.floor(pt / 0.11);
      while (deathPieces < want && deathPieces < NP) {
        const k = HEAD_I - deathPieces;
        const c = k === HEAD_I ? mouthPos() : pointAlong(k, 0.5);
        for (let i = 0; i < 12; i++) {
          const a = rand(0, 6.28);
          const sp = rand(80, 340);
          sparksW.push({ x: c.x, y: c.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: rand(0.4, 0.9), c: i % 3 ? "#39ff14" : "#ffffff" });
        }
        ring(c.x, c.y, k === HEAD_I ? "#ffffff" : "#39ff14", k === HEAD_I ? 1.6 : 0.8);
        if (k === HEAD_I) screenFlash = 0.6;
        deathPieces++;
      }
      if (pt > 1.9) {
        phase = "white";
        pt = 0;
      }
    } else if (phase === "white") {
      white = Math.min(1, pt / 1.2);
      if (pt >= 5.5 && !calledEnd) {
        calledEnd = true;
        endRaid();
      }
    }

    if (phase === "freeze" || phase === "hit1" || phase === "hit2" || phase === "hit3") {
      // box shaking and the hits
      if (phase === "hit1" && pt < dt * 1.5) hitBox(1);
      if (phase === "hit2" && pt < dt * 1.5) hitBox(2);
    }
  }

  function hitBox(level) {
    addCrack(level);
    shake(level === 1 ? 9 : 15, level === 1 ? 0.7 : 1.0);
    screenFlash = level === 1 ? 0.25 : 0.4;
    sfx("hit");
    const n = sideNormal(boxSide);
    ring(box.x + box.w / 2 + (n.x * box.w) / 2, box.y + box.h / 2 + (n.y * box.h) / 2, "#39ff14", level === 1 ? 0.8 : 1.1);
    vibrate(level === 1 ? 60 : [90, 40, 90]);
  }

  function next(p) {
    phase = p;
    pt = 0;
    if (p === "hit1") hitBox(1);
    if (p === "hit2") hitBox(2);
    if (p === "hit3") {
      shatterBox();
      // the head is at the broken side, inside the box
    }
    if (p === "roar") {
      wm = "wander";
    }
    if (p === "fight") {
      wavePhase = "worm_fight";
      fightT = 0;
      chargeCd = 3;
      statusText.textContent = "BOSS FIGHT";
      if (typeof hud !== "undefined") hud.classList.remove("hidden");
      Raid.blendCamera(1.2);
      zt = 0;
      wm = "wander";
      baseHead = head.a;
      wayT = 0;
      newWaypoint();
      immune = 1.0;
      hitTimer = 1.0;
      head.v = CFG.wanderSpeed * 0.6;
      lastSec = -1;
    }
  }

  function endRaid() {
    // the white screen is full: the raid is over
    if (typeof Sandbox !== "undefined" && Sandbox.active) {
      sandboxWormDown(); // the sandbox: back to the empty arena, nothing is saved
      return;
    }
    finishRaid({ boss: "THE-WORM", fromWhite: true });
  }

  // ------------------------------------------------------------------ camera (the scene looks at the box)
  function updateCamera(dt, cam) {
    if (!box) return;
    let tx = box.x + box.w / 2;
    let ty = box.y + box.h / 2;
    if (phase === "emerge" || phase === "roar") {
      // the worm stays in the middle of the screen
      const m = mouthPos();
      const lead = 0.6 * headR();
      tx = m.x - Math.cos(head.a) * lead;
      ty = m.y - Math.sin(head.a) * lead;
    }
    const k = Math.min(1, dt * (phase === "emerge" ? 4 : 3));
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
  }

  // ------------------------------------------------------------------ hooks for the ship's guns
  // the ship only shoots at it while it is stunned
  function target() {
    if (phase !== "fight" || wm !== "stun") return null;
    const m = mouthPos();
    return { x: m.x, y: m.y, r: headR(), dead: false, isWorm: true };
  }

  // a ship bullet: it passes through the worm unless the worm is stunned and the bullet touches the head
  function bulletHit(bl) {
    if (phase !== "fight" || wm !== "stun") return false;
    const m = mouthPos();
    const dx = m.x - bl.px;
    const dy = m.y - bl.py;
    const sx = bl.x - bl.px;
    const sy = bl.y - bl.py;
    const l2 = sx * sx + sy * sy;
    let t = l2 > 0 ? (dx * sx + dy * sy) / l2 : 0;
    t = clamp(t, 0, 1);
    const d = Math.hypot(m.x - (bl.px + t * sx), m.y - (bl.py + t * sy));
    if (d > headR() + 3) return false;
    hp -= Difficulty.bossDmg(bl.dmg * CFG.bulletMul);
    hitFlash = 0.08;
    if (hp <= 0) startDying();
    return true;
  }

  // ------------------------------------------------------------------ drawing
  function drawPiece(ctx, k) {
    const p = pieces[k];
    if (!p.img || !p.img.complete || !p.img.naturalWidth) return;
    const s = CFG.scale;
    ctx.save();
    ctx.translate(joints[k].x, joints[k].y);
    ctx.rotate(jang[k]);
    ctx.drawImage(p.img, 0, -p.spine * s, p.w * s, p.h * s);
    ctx.restore();
  }

  function drawHead(ctx, time) {
    const p = pieces[HEAD_I];
    if (!p.img || !p.img.complete || !p.img.naturalWidth) return;
    const s = CFG.scale;
    // the jaws: upper and lower half turn around the neck, they open while it chews / roars
    let open = 0.03;
    if (chompT > 0) open = 0.07 + 0.13 * (0.5 + 0.5 * Math.sin(time * 26));
    if (phase === "roar" && shrieked) open = 0.3;
    if (wm === "stun") open = 0.12 + 0.03 * Math.sin(time * 5);
    if (wm === "windup") open = 0.22 + 0.06 * Math.sin(time * 30);
    if (wm === "charge") open = 0.16;
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(head.a + (wm === "stun" ? Math.sin(time * 4) * 0.12 : 0));
    const hx = HEAD.hinge * s;
    const sp = HEAD.spine * s;
    for (let half = 0; half < 2; half++) {
      ctx.save();
      ctx.translate(hx, 0);
      ctx.rotate(half === 0 ? -open : open);
      ctx.translate(-hx, 0);
      ctx.beginPath();
      if (half === 0) ctx.rect(-10, -sp - 10, HEAD.w * s + 20, sp + 10);
      else ctx.rect(-10, 0, HEAD.w * s + 20, HEAD.h * s - sp + 10);
      ctx.clip();
      ctx.drawImage(p.img, 0, -sp, HEAD.w * s, HEAD.h * s);
      ctx.restore();
    }
    if (hitFlash > 0) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = Math.min(0.8, hitFlash * 3);
      ctx.drawImage(p.img, 0, -sp, HEAD.w * s, HEAD.h * s);
    }
    ctx.restore();
  }

  function drawBox(ctx, time) {
    if (!box || !box.hidden || phase === "off") return;
    if (phase === "hit3" || phase === "emerge" || phase === "roar" || phase === "fight" || phase === "dying" || phase === "white") return;
    const n = sideNormal(boxSide);
    const x0 = box.x;
    const y0 = box.y;
    const x1 = box.x + box.w;
    const y1 = box.y + box.h;
    const pulse = 0.8 + 0.2 * Math.sin(time * 2.2);
    const jitter = phase === "freeze" ? 2.5 : 1.2;
    const jx = Math.sin(time * 61) * jitter;
    const jy = Math.cos(time * 53) * jitter;
    ctx.save();
    ctx.translate(jx, jy);
    ctx.lineJoin = "round";
    ctx.beginPath();
    // four sides; the breaking side bulges outward
    const b = bulge;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    ctx.moveTo(x0, y0);
    if (boxSide === 3) ctx.quadraticCurveTo(cx, y0 - 2 * b, x1, y0);
    else ctx.lineTo(x1, y0);
    if (boxSide === 0) ctx.quadraticCurveTo(x1 + 2 * b, cy, x1, y1);
    else ctx.lineTo(x1, y1);
    if (boxSide === 1) ctx.quadraticCurveTo(cx, y1 + 2 * b, x0, y1);
    else ctx.lineTo(x0, y1);
    if (boxSide === 2) ctx.quadraticCurveTo(x0 - 2 * b, cy, x0, y0);
    else ctx.lineTo(x0, y0);
    ctx.closePath();
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = "#39ff14";
    ctx.fill();
    ctx.strokeStyle = "#39ff14";
    ctx.globalAlpha = 0.18 * pulse;
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3;
    ctx.stroke();
    // cracks
    ctx.strokeStyle = "#e9feff";
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.9;
    for (const c of cracks) {
      ctx.beginPath();
      ctx.moveTo(c[0].x, c[0].y);
      for (let i = 1; i < c.length; i++) ctx.lineTo(c[i].x, c[i].y);
      ctx.stroke();
    }
    // a green glow leaks through the breaking side
    if (cracks.length) {
      ctx.globalAlpha = 0.25 + 0.15 * Math.sin(time * 18);
      ctx.fillStyle = "#39ff14";
      const g = 14 + b;
      if (boxSide === 0) ctx.fillRect(x1 - g, y0 + 20, g + b, box.h - 40);
      else if (boxSide === 2) ctx.fillRect(x0 - b, y0 + 20, g + b, box.h - 40);
      else if (boxSide === 1) ctx.fillRect(x0 + 20, y1 - g, box.w - 40, g + b);
      else ctx.fillRect(x0 + 20, y0 - b, box.w - 40, g + b);
    }
    ctx.restore();
    void n;
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
  }

  function drawWorld(ctx, cam, vw, vh, time) {
    if (phase === "off") return;
    drawBox(ctx, time);

    // the worm (not before the box has started to break)
    const visible = phase !== "freeze" && phase !== "hit1" && phase !== "hit2";
    if (visible && joints.length) {
      // the warning before a rush: a red aim line and a circle where it will land
      if (phase === "fight" && wm === "windup") {
        const m = mouthPos();
        const f = 1 - windT / CFG.chargeWind;
        ctx.save();
        ctx.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(time * 22));
        ctx.strokeStyle = "#ff3b30";
        ctx.lineWidth = 3;
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(lock.x, lock.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(lock.x, lock.y, 34 - 18 * f, 0, 6.283);
        ctx.stroke();
        ctx.restore();
      }
      // view cone
      if (CFG.showCone && phase === "fight" && wm !== "stun" && wm !== "windup" && wm !== "charge") {
        const m = mouthPos();
        ctx.save();
        ctx.globalAlpha = wm === "chase" ? 0.1 : 0.05;
        ctx.fillStyle = wm === "chase" ? "#ff3b30" : "#39ff14";
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.arc(m.x, m.y, CFG.sightRange, head.a - CFG.sightHalf, head.a + CFG.sightHalf);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      const dying = phase === "dying" || phase === "white";
      // tail first, the head on top; in the death the pieces blow from the head towards the tail
      for (let k = 0; k < HEAD_I; k++) {
        if (dying && k > HEAD_I - deathPieces) continue;
        drawPiece(ctx, k);
      }
      if (!dying || deathPieces < 1) drawHead(ctx, time);
      if (phase === "fight" && wm === "stun") drawDizzy(ctx, time);
    }

    // rings, shards, sparks
    for (const r of rings) {
      const k = r.t / 1.2;
      ctx.globalAlpha = (1 - k) * 0.85;
      ctx.strokeStyle = r.c;
      ctx.lineWidth = Math.max(1, 5 - r.t * 4);
      ctx.beginPath();
      ctx.arc(r.x, r.y, (24 + 260 * (1 - Math.exp(-r.t * 3))) * r.big, 0, 6.283);
      ctx.stroke();
    }
    for (const s of shards) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.r);
      ctx.globalAlpha = Math.min(1, s.life / 0.5);
      ctx.strokeStyle = s.c;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-s.l / 2, 0);
      ctx.lineTo(s.l / 2, 0);
      ctx.lineTo(s.l / 4, s.l / 3);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = "#39ff14";
    for (const s of sparksW) {
      ctx.globalAlpha = Math.max(0, Math.min(1, s.t * 2.5));
      ctx.fillStyle = s.c;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), 3, 3);
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
  }

  function drawDizzy(ctx, time) {
    const m = mouthPos();
    ctx.save();
    ctx.fillStyle = "#fff36b";
    ctx.font = "bold 14px monospace";
    ctx.textAlign = "center";
    for (let i = 0; i < 4; i++) {
      const a = time * 3 + (i * Math.PI) / 2;
      ctx.globalAlpha = 0.9;
      ctx.fillText("*", m.x + Math.cos(a) * 34, m.y - headR() - 8 + Math.sin(a) * 9);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 12px monospace";
    ctx.fillText("STUNNED " + Math.max(0, stunT).toFixed(1) + "s", m.x, m.y - headR() - 26);
    // stun time bar
    const w = 64;
    const f = stunTotal > 0 ? clamp(stunT / stunTotal, 0, 1) : 0;
    ctx.fillStyle = "#3a3200";
    ctx.fillRect(m.x - w / 2, m.y - headR() - 20, w, 3);
    ctx.fillStyle = "#fff36b";
    ctx.fillRect(m.x - w / 2, m.y - headR() - 20, w * f, 3);
    ctx.restore();
  }

  function drawScreen(ctx, vw, vh) {
    if (phase === "off") return;
    // soft blur: the picture again, a little shifted, faint (the roar)
    // l1: copying the whole screen onto itself froze phones: the shaking blur is now a few cheap bands
    if (ghost > 0) {
      const k = ghost > 1.5 ? 1 : ghost / 1.5;
      const tt = performance.now() / 1000;
      ctx.save();
      ctx.globalAlpha = 0.07 * k;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, vw, vh);
      ctx.globalAlpha = 0.12 * k;
      ctx.fillStyle = "#39ff14";
      for (let i = 0; i < 6; i++) {
        const y = (tt * 260 + (i * vh) / 6) % vh;
        ctx.fillRect(0, y, vw, vh * 0.035);
      }
      ctx.restore();
    }
    if (screenFlash > 0) {
      ctx.fillStyle = "rgba(233,254,255," + Math.min(0.9, screenFlash) + ")";
      ctx.fillRect(0, 0, vw, vh);
    }
    // cinematic bars
    if (barsK > 0.01) {
      const bh = vh * CFG.bars * barsK;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, vw, bh);
      ctx.fillRect(0, vh - bh, vw, bh);
    }
    // the name of the boss, typed letter by letter
    if (titleT >= 0 && titleT < 3.6) {
      const name = "THE-WORM";
      const shown = Math.floor(name.length * Math.min(1, titleT / 1.0));
      const fade = titleT > 2.8 ? Math.max(0, 1 - (titleT - 2.8) / 0.8) : 1;
      const size = Math.max(26, Math.min(54, Math.floor(vw * 0.13)));
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.textAlign = "center";
      ctx.font = "bold " + size + "px monospace";
      ctx.shadowBlur = 22;
      ctx.shadowColor = "#39ff14";
      ctx.fillStyle = "#39ff14";
      ctx.fillText(name.slice(0, shown), vw / 2, vh * 0.2);
      ctx.font = "bold " + Math.round(size * 0.32) + "px monospace";
      ctx.shadowColor = "#00f0ff";
      ctx.fillStyle = "#00f0ff";
      if (titleT > 1.1) ctx.fillText("CHAPTER 1 BOSS", vw / 2, vh * 0.2 + size * 0.8);
      ctx.restore();
    }
    // boss bar
    if (phase === "fight") {
      const bw = vw * 0.8;
      const bx = vw / 2 - bw / 2;
      const by = 166;
      const frac = clamp(hp / CFG.hp, 0, 1);
      ctx.fillStyle = "#003a00";
      ctx.fillRect(bx, by, bw, 12);
      ctx.fillStyle = hitFlash > 0 ? "#e9feff" : "#39ff14";
      ctx.fillRect(bx, by, bw * frac, 12);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, bw, 12);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 12px monospace";
      ctx.textAlign = "center";
      ctx.fillText("THE-WORM", vw / 2, by - 6);
      ctx.textAlign = "start";
    }
    if (white > 0) {
      ctx.fillStyle = "rgba(255,255,255," + white + ")";
      ctx.fillRect(0, 0, vw, vh);
    }
    // the summary on the white screen
    if (phase === "white" && pt > 1.4) {
      const a = Math.min(1, (pt - 1.4) / 0.8);
      const mm = Math.floor(fightT / 60);
      const ss = Math.floor(fightT % 60);
      const lines = ["THE-WORM DESTROYED", "TIME  " + mm + ":" + (ss < 10 ? "0" : "") + ss, "HITS TAKEN  " + hitsTaken];
      if (rewarded) lines.push("+" + CFG.reward + " KREPT");
      const size = Math.max(14, Math.min(26, Math.floor(vw * 0.06)));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = "center";
      ctx.fillStyle = "#0a2a0a";
      lines.forEach((l, i) => {
        ctx.font = "bold " + (i === 0 ? Math.round(size * 1.3) : size) + "px monospace";
        ctx.fillText(l, vw / 2, vh * 0.4 + i * size * 1.9);
      });
      ctx.restore();
    }
  }

  function shakeOffset() {
    if (shakeAmp <= 0 || shakeT <= 0 || CFG.shakeScale <= 0) return null;
    const a = shakeAmp * Math.min(1, shakeT / 0.4) * CFG.shakeScale;
    return { x: (Math.random() * 2 - 1) * a, y: (Math.random() * 2 - 1) * a };
  }

  return {
    CFG: CFG,
    reset: reset,
    begin: begin,
    update: update,
    updateCamera: updateCamera,
    drawWorld: drawWorld,
    drawScreen: drawScreen,
    shake: shakeOffset,
    // a slow push-in during the hits
    zoom() {
      if (phase === "freeze") return 1 + 0.03 * Math.min(1, pt / 1.6);
      if (phase === "hit1") return 1.03 + 0.03 * Math.min(1, pt / 1.5);
      if (phase === "hit2") return 1.06 + 0.04 * Math.min(1, pt / 1.6);
      if (phase === "hit3") return 1.1;
      if (phase === "emerge") return 1.1 - 0.1 * Math.min(1, pt / 1.4);
      return 1;
    },
    target: target,
    bulletHit: bulletHit,
    // main.js asks:
    active() {
      return phase !== "off";
    },
    // everything (enemies, ship, bullets) stands still
    frozen() {
      return phase === "freeze" || phase === "hit1" || phase === "hit2" || phase === "hit3" || phase === "emerge" || phase === "roar" || phase === "dying" || phase === "white";
    },
    // the boss music starts with the roar
    bossMusic() {
      return phase === "roar" || phase === "fight";
    },
    // the scene owns the camera until the fight begins
    cameraOwned() {
      return phase === "freeze" || phase === "hit1" || phase === "hit2" || phase === "hit3" || phase === "emerge" || phase === "roar";
    },
    get phase() {
      return phase;
    },
    get hp() {
      return hp;
    },
    get mode() {
      return wm;
    },
    // for tests
    _probe: probe,
    _state() {
      return { phase: phase, mode: wm, hp: hp, head: head, stunT: stunT, eaten: eaten, joints: joints, trailLen: trailLen };
    }
  };
})();
