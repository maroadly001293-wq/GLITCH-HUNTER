// ===== EUCLID'S-RAGE (Chapter 1, stage 2: the survival raid) =====
// Everything that belongs only to this raid lives here, so raid.js / main.js stay small.
//
//   MAP      src/maps.js "euclids-rage": big, empty, the border is a row of spikes (touch = damage).
//   OPENINGS every few seconds a wall opens somewhere (warning first), enemies pour out, the wall closes.
//   ENEMIES  four new ones, all made of geometry:  VERTEX (point), ORTHO (right angle),
//            RADIUS (circle), COMPASS (the drawing tool).
//   GOAL     survive 5 minutes (duration in raid.js). The boss EUCLID comes later (not built yet).
//
// Tuning: everything you may want to change is in the CFG, PLAN and PAY blocks just below.
// Hooks (already wired by tools/patch-j1.js):  Raid.begin/end/tick/drawWorld  ->  Euclid.*   and
// main.js stepSpecial / drawSpecial / dropTable  ->  Euclid.step / draw / drops
const Euclid = (function () {
  // ------------------------------------------------------------------ tuning
  const KINDS = ["vertex", "ortho", "radius", "compass"];

  const CFG = {
    // VERTEX: tiny, fast. Two of them are joined by a laser line; touching the line hurts.
    vertex: { hp: 10, r: 9, speed: [130, 160], dmg: 2, beamDmg: 3, beamLen: 280, color: "#ffe600", points: 1 },
    // ORTHO: an L shape that only moves at right angles: it stops, shows its line, then dashes.
    ortho: { hp: 50, r: 16, speed: [410, 450], dmg: 8, color: "#00f0ff", points: 2 },
    // RADIUS: a ring that breathes (R between 8 and 102). Only the ring itself hurts, the inside is safe
    // until the ring shrinks (it turns red while it shrinks). The core is the part you shoot.
    radius: { hp: 120, r: 16, speed: [40, 52], dmg: 10, color: "#ff9d00", points: 4 },
    // COMPASS: two arms like scissors, the angle between them keeps changing. Now and then it charges up
    // (arms glow) and then spins with longer arms.
    compass: { hp: 90, r: 14, speed: [58, 68], dmg: 12, color: "#b04dff", points: 4 }
  };

  const SPIKE = { tooth: 64, depth: 44, dmg: 5, cd: 1.0, knock: 90 };
  const OPEN = { width: 192, warn: 2.0, open: 3.6, close: 0.7, depth: 70 };

  // what the director does at each moment of the raid (t = seconds since the raid started)
  //   gap    : seconds between two openings          budget : points of enemies per opening
  //   weight : which enemy it picks                  maxOpen: openings at the same time
  const PLAN = [
    { from: 0, gap: [7, 9], budget: [7, 9], weight: { vertex: 1 }, maxOpen: 1 },
    { from: 45, gap: [6, 8], budget: [8, 10], weight: { vertex: 0.62, ortho: 0.38 }, maxOpen: 1 },
    { from: 100, gap: [5.5, 7], budget: [9, 12], weight: { vertex: 0.45, ortho: 0.3, radius: 0.25 }, maxOpen: 1 },
    { from: 170, gap: [4.5, 6], budget: [10, 13], weight: { vertex: 0.38, ortho: 0.27, radius: 0.18, compass: 0.17 }, maxOpen: 2 },
    { from: 240, gap: [3.6, 5], budget: [11, 15], weight: { vertex: 0.33, ortho: 0.27, radius: 0.17, compass: 0.23 }, maxOpen: 2 }
  ];

  // most creatures of each kind alive at the same time (keeps the phone fast)
  // k1: ENEMY_SCALE = 0.75 -> a quarter fewer enemies (0.8 = a fifth fewer, 1 = as before)
  const ENEMY_SCALE = 0.75;
  const CAP = {
    vertex: Math.max(2, Math.round(24 * ENEMY_SCALE)),
    ortho: Math.max(1, Math.round(9 * ENEMY_SCALE)),
    radius: Math.max(1, Math.round(5 * ENEMY_SCALE)),
    compass: Math.max(1, Math.round(4 * ENEMY_SCALE))
  };

  // krept per kill: [value, chance]. "Good, not too much, not too little."  PAY_SCALE multiplies all of it.
  const PAY_SCALE = 1;
  const PAY = {
    vertex: [[3, 0.55], [4, 0.3], [8, 0.15]],
    ortho: [[9, 0.5], [12, 0.3], [18, 0.2]],
    radius: [[25, 0.45], [35, 0.35], [55, 0.2]],
    compass: [[40, 0.4], [55, 0.35], [80, 0.25]]
  };
  const DROP_TABLES = {};
  KINDS.forEach((k) => {
    DROP_TABLES[k] = PAY[k].map((e) => [Math.max(1, Math.round(e[0] * PAY_SCALE)), e[1]]);
  });

  // ------------------------------------------------------------------ state
  let M = null;
  let running = false;
  let spikeK = 0; // 0 = spikes still hidden, 1 = fully out (they grow after the ship has entered)
  let nextOpen = 5;
  let opens = [];
  let lastEdges = [];
  let spikeCd = 0;
  let beamAt = -9; // time of the last hit by a line
  let idCount = 0;
  let lastVertex = null;
  let alarm = 0;

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }
  function rand(a, b) {
    return a + Math.random() * (b - a);
  }
  function distSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
    t = clamp(t, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  function floatText(x, y, text, color) {
    if (floats.length < 40) floats.push({ x: x, y: y, text: text, t: 0.9, c: color });
  }
  function count(kind) {
    let n = 0;
    for (const b of bugs) if (b.kind === kind && !b.dead) n++;
    return n;
  }

  function begin(map) {
    M = map;
    running = true;
    spikeK = 0;
    nextOpen = 5;
    opens = [];
    lastEdges = [];
    spikeCd = 0;
    beamAt = -9;
    lastVertex = null;
    alarm = 0;
  }

  function end() {
    running = false;
    M = null;
    opens = [];
  }

  // ------------------------------------------------------------------ the map edge
  // edge: 0 top, 1 right, 2 bottom, 3 left.  s = distance along the edge.
  function edgeLen(e) {
    return e === 0 || e === 2 ? M.width : M.height;
  }
  function edgePt(e, s) {
    if (e === 0) return { x: s, y: 0, nx: 0, ny: 1 };
    if (e === 1) return { x: M.width, y: s, nx: -1, ny: 0 };
    if (e === 2) return { x: s, y: M.height, nx: 0, ny: -1 };
    return { x: 0, y: s, nx: 1, ny: 0 };
  }
  // how far out the tooth at the centre sc of this edge is (1 = full, 0 = hidden inside an opening)
  function toothScale(e, sc) {
    let sc2 = spikeK;
    for (const o of opens) {
      if (o.edge === e && Math.abs(sc - o.s) <= OPEN.width / 2) sc2 = Math.min(sc2, 1 - o.k);
    }
    return Math.max(0, sc2);
  }
  function toothHeight(e, s) {
    const P = SPIKE.tooth;
    const idx = Math.floor(s / P);
    const sc = (idx + 0.5) * P;
    const frac = (s - idx * P) / P;
    return SPIKE.depth * (1 - Math.abs(frac * 2 - 1)) * toothScale(e, sc);
  }

  function spikesVsPlayer(dt) {
    spikeCd = Math.max(0, spikeCd - dt);
    if (spikeK < 0.95 || spikeCd > 0) return;
    if (typeof RaidBoss !== "undefined" && RaidBoss.frozen()) return; // cutscenes: the spikes sleep
    const px = player.x;
    const py = player.y;
    const edges = [
      { e: 0, s: px, d: py },
      { e: 1, s: py, d: M.width - px },
      { e: 2, s: px, d: M.height - py },
      { e: 3, s: py, d: px }
    ];
    for (const q of edges) {
      if (q.d > SPIKE.depth + 8) continue;
      if (q.d < toothHeight(q.e, q.s) + 6) {
        const p = edgePt(q.e, q.s);
        hurt(SPIKE.dmg);
        spikeCd = SPIKE.cd;
        // thrown back into the map
        player.x += p.nx * SPIKE.knock;
        player.y += p.ny * SPIKE.knock;
        impact(p.x + p.nx * 14, p.y + p.ny * 14, "#ff2d2d", 10);
        floatText(player.x, player.y - 20, "SPIKES", "#ff2d2d");
        return;
      }
    }
  }

  // ------------------------------------------------------------------ openings (the director)
  function stageAt(t) {
    let s = PLAN[0];
    for (const p of PLAN) if (t >= p.from) s = p;
    return s;
  }

  function compose(stage) {
    const budget = Math.max(2, Math.round(rand(stage.budget[0], stage.budget[1]) * ENEMY_SCALE));
    const left = {};
    KINDS.forEach((k) => (left[k] = CAP[k] - count(k)));
    const q = [];
    let pts = 0;
    let guard = 0;
    while (pts < budget && guard++ < 60) {
      let r = Math.random();
      let kind = "vertex";
      let acc = 0;
      for (const k of KINDS) {
        const w = stage.weight[k] || 0;
        acc += w;
        if (w > 0 && r < acc) {
          kind = k;
          break;
        }
      }
      const n = kind === "vertex" ? 2 : 1; // VERTEX always come in twos (they are joined by a line)
      if (left[kind] < n) continue;
      if (pts + CFG[kind].points * n > budget + 1) {
        if (kind === "vertex") break;
        continue;
      }
      for (let i = 0; i < n; i++) q.push(kind);
      left[kind] -= n;
      pts += CFG[kind].points * n;
    }
    return q;
  }

  function startOpening(stage) {
    const px = player.x;
    const py = player.y;
    let best = null;
    for (let i = 0; i < 12; i++) {
      let e = Math.floor(Math.random() * 4);
      if (lastEdges.indexOf(e) >= 0 && i < 8) continue;
      const len = edgeLen(e);
      const s = rand(170, len - 170);
      const p = edgePt(e, s);
      const d = Math.hypot(p.x - px, p.y - py);
      if (!best || d > best.d) best = { e: e, s: s, d: d };
      if (d > 520) break;
    }
    if (!best) return;
    lastEdges.push(best.e);
    if (lastEdges.length > 2) lastEdges.shift();
    opens.push({ edge: best.e, s: best.s, ph: "warn", pt: 0, k: 0, queue: compose(stage), spawnT: 0 });
    alarm = 0.35;
    if (navigator.vibrate) navigator.vibrate(20);
  }

  function updateOpenings(dt) {
    for (const o of opens) {
      o.pt += dt;
      if (!waveSpawning) o.queue.length = 0; // time is up: no more enemies come out
      if (o.ph === "warn") {
        if (o.pt >= OPEN.warn) {
          o.ph = "open";
          o.pt = 0;
        }
      } else if (o.ph === "open") {
        o.k = Math.min(1, o.k + dt / 0.35);
        o.spawnT -= dt;
        if (o.k > 0.6 && o.queue.length && o.spawnT <= 0) {
          spawnAtOpening(o, o.queue.shift());
          o.spawnT = 0.28;
        }
        if (o.pt >= OPEN.open) {
          o.ph = "close";
          o.pt = 0;
        }
      } else {
        o.k = Math.max(0, o.k - dt / OPEN.close);
        if (o.pt >= OPEN.close) o.done = true;
      }
    }
    opens = opens.filter((o) => !o.done);
  }

  function spawnAtOpening(o, kind) {
    const p = edgePt(o.edge, o.s);
    const tx = -p.ny; // along the wall
    const ty = p.nx;
    const j = rand(-OPEN.width * 0.32, OPEN.width * 0.32);
    return make(kind, p.x + p.nx * 34 + tx * j, p.y + p.ny * 34 + ty * j);
  }

  // called by Raid.tick every frame of the raid (not during the opening cinematic)
  function tick(dt, introOn) {
    if (!running || !M) return;
    if (introOn) return;
    if (spikeK < 1) spikeK = Math.min(1, spikeK + dt / 1.2);
    alarm = Math.max(0, alarm - dt);
    spikesVsPlayer(dt);
    if (waveSpawning && wavePhase === "fight") {
      const stage = stageAt(waveTime);
      nextOpen -= dt;
      if (nextOpen <= 0 && opens.length < stage.maxOpen) {
        startOpening(stage);
        nextOpen = rand(stage.gap[0], stage.gap[1]);
      }
    }
    updateOpenings(dt);
  }

  // ------------------------------------------------------------------ enemies
  function make(kind, x, y) {
    const c = CFG[kind];
    const b = {
      kind: kind,
      id: ++idCount,
      x: x,
      y: y,
      r: c.r,
      hp: c.hp,
      maxHp: c.hp,
      speed: c.speed[0] + Math.random() * (c.speed[1] - c.speed[0]),
      damage: 0,
      tier: 0,
      phase: Math.random() * 6.283,
      color: c.color,
      born: 0.5,
      hitCd: 0,
      slot: Math.random() * 6.283,
      dead: false
    };
    if (kind === "vertex") {
      b.mate = null;
      b.mateT = 0;
      b.flank = 1;
      b.snap = 0;
      b.snapCd = rand(2, 4);
      if (lastVertex && !lastVertex.dead && !lastVertex.mate) {
        lastVertex.mate = b;
        b.mate = lastVertex;
        lastVertex.flank = 1;
        b.flank = -1;
        lastVertex = null;
      } else {
        lastVertex = b;
      }
    } else if (kind === "ortho") {
      b.state = "think";
      b.st = 0.4 + Math.random() * 0.5;
      b.axis = "h";
      b.dirx = 0;
      b.diry = 0;
    } else if (kind === "radius") {
      b.ring = Math.random() * 6.283;
      b.R = 55;
    } else if (kind === "compass") {
      b.ang = Math.random() * 6.283;
      b.open = 0.6;
      b.state = "walk";
      b.st = 4 + Math.random() * 3;
      b.len = 78;
    }
    bugs.push(b);
    return b;
  }

  // sandbox / tests: a creature at a place off the screen
  function spawnEnemy(kind) {
    if (!CFG[kind]) return null;
    const p = Raid.active ? Raid.spawnPos(player, cam, width, height) : { x: player.x + 300, y: player.y };
    return make(kind, p.x, p.y);
  }

  function owns(kind) {
    return !!CFG[kind];
  }

  function drops(b) {
    return DROP_TABLES[b.kind];
  }

  // ---- how the creatures think (shared by all four)
  // They do not just run at the ship any more:
  //  * they aim where the ship WILL be (its speed is measured every frame)
  //  * they come from different sides (every one has its own "slot" around the ship)
  //  * they keep a little space from each other
  //  * and each kind has its own trick, see below.
  let pvx = 0;
  let pvy = 0;
  let trackT = -1;
  let trackX = 0;
  let trackY = 0;

  function track() {
    if (elapsed === trackT) return;
    const dtv = elapsed - trackT;
    if (trackT >= 0 && dtv > 0 && dtv < 0.25) {
      let vx = (player.x - trackX) / dtv;
      let vy = (player.y - trackY) / dtv;
      const sp = Math.hypot(vx, vy);
      if (sp > 320) {
        vx = (vx / sp) * 320; // a jump (the spikes threw the ship back) is not a speed
        vy = (vy / sp) * 320;
      }
      const k = Math.min(1, dtv * 8);
      pvx += (vx - pvx) * k;
      pvy += (vy - pvy) * k;
    } else {
      pvx = 0;
      pvy = 0;
    }
    trackT = elapsed;
    trackX = player.x;
    trackY = player.y;
  }

  // where the ship will be when something with this speed gets there
  function leadPoint(b, speed) {
    const d = Math.hypot(player.x - b.x, player.y - b.y);
    const t = clamp(d / Math.max(60, speed), 0, 0.9);
    return { x: player.x + pvx * t, y: player.y + pvy * t };
  }

  function mapNow() {
    return (typeof Raid !== "undefined" && Raid.map) || M;
  }

  // near a spiked wall: the direction (to the map centre) in which the ship wants to run, and how close the wall is
  function wallPush(px, py) {
    const m = mapNow();
    if (!m) return null;
    const dl = Math.min(px, py, m.width - px, m.height - py);
    if (dl > 320) return null;
    let ux = m.width / 2 - px;
    let uy = m.height / 2 - py;
    const l = Math.hypot(ux, uy) || 1;
    return { x: ux / l, y: uy / l, k: 1 - dl / 320 };
  }

  function separation(b, r, skip) {
    let sx = 0;
    let sy = 0;
    for (const o of bugs) {
      if (o === b || o === skip || o.dead || o.kind !== b.kind) continue;
      const dx = b.x - o.x;
      const dy = b.y - o.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < r) {
        const f = (r - d) / r;
        sx += (dx / d) * f;
        sy += (dy / d) * f;
      }
    }
    return { x: sx, y: sy };
  }

  // walk to (tx, ty) at this speed, a little pushed away from friends
  function walk(b, tx, ty, speed, dt, sepR, skip) {
    let ex = tx - b.x;
    let ey = ty - b.y;
    const el = Math.hypot(ex, ey) || 1;
    ex /= el;
    ey /= el;
    if (sepR) {
      const sp = separation(b, sepR, skip);
      ex += sp.x * 0.9;
      ey += sp.y * 0.9;
      const l2 = Math.hypot(ex, ey) || 1;
      ex /= l2;
      ey /= l2;
    }
    b.x += ex * speed * dt;
    b.y += ey * speed * dt;
    Raid.collide(b, b.r);
  }

  function step(b, dt, dx, dy, dist) {
    track();
    b.born = Math.max(0, b.born - dt);
    b.hitCd = Math.max(0, b.hitCd - dt);
    if (b.kind === "vertex") stepVertex(b, dt, dx, dy, dist);
    else if (b.kind === "ortho") stepOrtho(b, dt, dx, dy, dist);
    else if (b.kind === "radius") stepRadius(b, dt, dx, dy, dist);
    else stepCompass(b, dt, dx, dy, dist);
  }

  // ---- VERTEX: a pair comes from two sides so the line sweeps over the ship. Every few seconds the leader
  // calls a SNAP: both dash together at the ship's next position, closing the line like a trap.
  function findMate(b) {
    let best = null;
    let bd = 320;
    for (const o of bugs) {
      if (o === b || o.dead || o.kind !== "vertex" || o.mate) continue;
      const d = Math.hypot(o.x - b.x, o.y - b.y);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    if (best) {
      b.mate = best;
      best.mate = b;
      b.flank = 1;
      best.flank = -1;
    }
  }

  function stepVertex(b, dt, dx, dy, dist) {
    const c = CFG.vertex;
    if (b.mate && b.mate.dead) b.mate = null;
    b.mateT -= dt;
    if (!b.mate && b.mateT <= 0) {
      b.mateT = 0.6;
      findMate(b);
    }
    b.snap = Math.max(0, b.snap - dt);
    const L = leadPoint(b, b.speed);
    let tx = L.x;
    let ty = L.y;
    let spd = b.speed;
    if (b.mate) {
      const mx = (b.x + b.mate.x) / 2;
      const my = (b.y + b.mate.y) / 2;
      let ux = L.x - mx;
      let uy = L.y - my;
      const ul = Math.hypot(ux, uy) || 1;
      ux /= ul;
      uy /= ul;
      const spread = b.snap > 0 ? 28 : 130;
      tx = L.x - uy * b.flank * spread;
      ty = L.y + ux * b.flank * spread;
      if (b.snap > 0) spd *= 2.2;
      else {
        if (b.mate.id > b.id) {
          b.snapCd -= dt;
          if (b.snapCd <= 0 && dist < 380 && b.born <= 0 && b.mate.born <= 0) {
            b.snap = 0.45;
            b.mate.snap = 0.45;
            b.snapCd = rand(3.5, 5.5);
          }
        }
        if (Math.hypot(tx - b.x, ty - b.y) < 28) b.flank = -b.flank;
      }
    } else {
      // alone: comes in from its own side of the ship
      const a = b.slot + elapsed * 0.3;
      tx = L.x + Math.cos(a) * 90;
      ty = L.y + Math.sin(a) * 90;
    }
    walk(b, tx, ty, spd, dt, b.snap > 0 ? 0 : 34, b.mate);

    if (b.born <= 0 && dist < b.r + PLAYER_HIT_R) {
      b.dead = true;
      impact(b.x, b.y, c.color, 8);
      hurt(c.dmg);
      return;
    }
    // the line (only the one with the smaller id checks it, once per pair)
    const m = b.mate;
    if (m && m.id > b.id && b.born <= 0 && m.born <= 0 && elapsed - beamAt >= 0.8) {
      const len = Math.hypot(m.x - b.x, m.y - b.y);
      if (len <= c.beamLen && distSeg(player.x, player.y, b.x, b.y, m.x, m.y) < PLAYER_HIT_R + 3) {
        beamAt = elapsed;
        hurt(c.beamDmg);
        impact(player.x, player.y, c.color, 8);
        floatText(player.x, player.y - 20, "LINE", c.color);
      }
    }
  }

  // ---- ORTHO: it thinks in rows and columns. It slides sideways until it is exactly on the ship's row (or
  // column), looks, then dashes where the ship is going. Several ORTHO share the work: if the others use rows,
  // this one prefers a column, so the ship is attacked from both directions.
  function orthoAxisCount(self) {
    let h = 0;
    let v = 0;
    for (const o of bugs) {
      if (o === self || o.dead || o.kind !== "ortho" || o.state === "think") continue;
      if (o.axis === "h") h++;
      else v++;
    }
    return { h: h, v: v };
  }

  function stepOrtho(b, dt, dx, dy, dist) {
    const c = CFG.ortho;
    const sign = (v) => (v >= 0 ? 1 : -1);
    if (b.state === "think") {
      b.st -= dt;
      if (b.st <= 0) {
        const P = leadPoint(b, b.speed);
        const offH = Math.abs(P.y - b.y); // cost of lining up on the ship's row
        const offV = Math.abs(P.x - b.x); // ... or on its column
        let wantH = offH <= offV;
        const n = orthoAxisCount(b);
        if (wantH && n.h > n.v && offV < offH + 170) wantH = false;
        else if (!wantH && n.v > n.h && offH < offV + 170) wantH = true;
        b.axis = wantH ? "h" : "v";
        b.state = "align";
        b.st = 1.0;
      }
    } else if (b.state === "align") {
      const P = leadPoint(b, b.speed);
      const off = b.axis === "h" ? P.y - b.y : P.x - b.x;
      const mv = clamp(off, -330 * dt, 330 * dt);
      if (b.axis === "h") {
        b.y += mv;
        b.dirx = 0;
        b.diry = sign(off);
      } else {
        b.x += mv;
        b.dirx = sign(off);
        b.diry = 0;
      }
      Raid.collide(b, b.r);
      b.st -= dt;
      if (Math.abs(off) < 12 || b.st <= 0) {
        b.state = "aim";
        b.st = 0.45;
      }
    } else if (b.state === "aim") {
      const P = leadPoint(b, b.speed);
      if (b.axis === "h") {
        b.dirx = sign(P.x - b.x);
        b.diry = 0;
      } else {
        b.dirx = 0;
        b.diry = sign(P.y - b.y);
      }
      b.st -= dt;
      if (b.st <= 0) {
        const along = b.axis === "h" ? Math.abs(P.x - b.x) : Math.abs(P.y - b.y);
        b.state = "dash";
        b.st = clamp(along + 150, 240, 580) / b.speed;
      }
    } else {
      b.x += b.dirx * b.speed * dt;
      b.y += b.diry * b.speed * dt;
      Raid.collide(b, b.r);
      b.st -= dt;
      if (b.st <= 0) {
        b.state = "think";
        b.st = 0.4;
      }
    }
    if (b.hitCd <= 0 && b.born <= 0 && dist < b.r + PLAYER_HIT_R) {
      b.hitCd = 1.2;
      hurt(c.dmg);
      impact(b.x, b.y, c.color, 10);
      b.x -= b.dirx * 40;
      b.y -= b.diry * 40;
      b.state = "think";
      b.st = 0.9;
      Raid.collide(b, b.r);
    }
  }

  // ---- RADIUS: it stands between the ship and the middle of the map when the ship is near a wall (so running
  // away means running into the spikes). If the ship hides inside the ring, the ring breathes faster.
  function ringRadius(b) {
    return 55 + 47 * Math.sin(b.ring); // 8 ... 102
  }

  function stepRadius(b, dt, dx, dy, dist) {
    const c = CFG.radius;
    const inside = dist < b.R - 12;
    b.ring += dt * (6.283 / 3.2) * (inside ? 1.8 : 1);
    b.R = ringRadius(b);
    const L = leadPoint(b, b.speed * 3);
    let tx = L.x;
    let ty = L.y;
    const push = wallPush(player.x, player.y);
    if (push) {
      tx += push.x * push.k * 95;
      ty += push.y * push.k * 95;
    }
    walk(b, tx, ty, b.speed * (inside ? 1.25 : 1), dt, 70);
    if (b.hitCd <= 0 && b.born <= 0) {
      const onRing = Math.abs(dist - b.R) < 5 + PLAYER_HIT_R;
      const onCore = dist < b.r + PLAYER_HIT_R;
      if (onRing || onCore) {
        b.hitCd = 1.3;
        hurt(c.dmg);
        impact(player.x, player.y, c.color, 10);
        floatText(player.x, player.y - 20, "RING", c.color);
      }
    }
  }

  // ---- COMPASS: it also herds the ship towards the spikes, and when the ship is close it does not wait: it
  // charges its spin sooner.
  function armTips(b) {
    const a1 = b.ang + b.open;
    const a2 = b.ang - b.open;
    return [
      { x: b.x + Math.cos(a1) * b.len, y: b.y + Math.sin(a1) * b.len },
      { x: b.x + Math.cos(a2) * b.len, y: b.y + Math.sin(a2) * b.len }
    ];
  }

  function stepCompass(b, dt, dx, dy, dist) {
    const c = CFG.compass;
    b.open = 0.7 + 0.55 * Math.sin(elapsed * 1.3 + b.phase); // 0.15 ... 1.25
    let spin = 2.0;
    let sp = b.speed;
    let targetLen = 78;
    if (b.state === "walk") {
      b.st -= dt * (dist < 230 ? 2 : 1);
      if (b.st <= 0 && dist < 330) {
        b.state = "charge";
        b.st = 0.9;
      }
    } else if (b.state === "charge") {
      b.st -= dt;
      sp = 0;
      spin = 0.6;
      if (b.st <= 0) {
        b.state = "spin";
        b.st = 1.8;
      }
    } else {
      b.st -= dt;
      spin = 8;
      sp = 95;
      targetLen = 122;
      if (b.st <= 0) {
        b.state = "walk";
        b.st = 5 + Math.random() * 3;
      }
    }
    b.len += (targetLen - b.len) * Math.min(1, dt * 6);
    b.ang += spin * dt;
    if (sp > 0) {
      const L = leadPoint(b, sp * 2);
      let tx = L.x;
      let ty = L.y;
      const push = wallPush(player.x, player.y);
      if (push) {
        tx += push.x * push.k * 85;
        ty += push.y * push.k * 85;
      }
      walk(b, tx, ty, sp, dt, 80);
    }

    if (b.hitCd <= 0 && b.born <= 0) {
      let hit = dist < b.r + PLAYER_HIT_R;
      if (!hit) {
        const tips = armTips(b);
        for (const t of tips) {
          if (distSeg(player.x, player.y, b.x, b.y, t.x, t.y) < PLAYER_HIT_R + 3) {
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        b.hitCd = 1.0;
        hurt(c.dmg);
        impact(player.x, player.y, c.color, 10);
        floatText(player.x, player.y - 20, "CUT", c.color);
      }
    }
  }

  // ------------------------------------------------------------------ drawing the enemies
  function healthBar(ctx, b, color) {
    const frac = Math.max(0, b.hp / b.maxHp);
    ctx.fillStyle = "#200020";
    ctx.fillRect(Math.round(b.x - 16), Math.round(b.y - b.r - 16), 32, 3);
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(b.x - 16), Math.round(b.y - b.r - 16), Math.round(32 * frac), 3);
  }

  function glowLine(ctx, x1, y1, x2, y2, color, w, a) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.22 * a;
    ctx.lineWidth = w * 3.2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.globalAlpha = a;
    ctx.lineWidth = w;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawVertex(ctx, b) {
    const c = CFG.vertex;
    const m = b.mate;
    if (m && m.id > b.id) {
      const len = Math.hypot(m.x - b.x, m.y - b.y);
      if (len <= c.beamLen && b.born <= 0 && m.born <= 0) {
        const flick = 0.75 + 0.25 * Math.sin(elapsed * 30 + b.phase);
        glowLine(ctx, b.x, b.y, m.x, m.y, c.color, 2, flick);
        glowLine(ctx, b.x, b.y, m.x, m.y, "#ffffff", 0.8, flick);
      } else {
        ctx.setLineDash([4, 8]);
        glowLine(ctx, b.x, b.y, m.x, m.y, c.color, 1, 0.25);
        ctx.setLineDash([]);
      }
    }
    const pulse = 1 + 0.18 * Math.sin(elapsed * 10 + b.phase);
    ctx.globalAlpha = b.born > 0 ? 0.5 : 1;
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 5.5 * pulse, 0, 6.283);
    ctx.fill();
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 10 * pulse, 0, 6.283);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(b.x, b.y, 2, 0, 6.283);
    ctx.fill();
  }

  function drawOrtho(ctx, b) {
    const c = CFG.ortho;
    const face = b.dirx || b.diry ? Math.atan2(b.diry, b.dirx) : 0;
    if (b.state === "aim") {
      const a = 0.25 + 0.5 * Math.abs(Math.sin(elapsed * 16));
      ctx.setLineDash([10, 8]);
      glowLine(ctx, b.x, b.y, b.x + b.dirx * 300, b.y + b.diry * 300, c.color, 1.5, a);
      ctx.setLineDash([]);
    }
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(face);
    if (b.state === "dash") {
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = c.color;
      ctx.fillRect(-46, -6, 40, 12);
      ctx.globalAlpha = 0.5;
      ctx.fillRect(-26, -6, 24, 12);
    }
    ctx.globalAlpha = b.born > 0 ? 0.5 : 1;
    // an L: a long bar and a short bar at a right angle
    ctx.fillStyle = "#001a20";
    ctx.strokeStyle = b.hitCd > 0 ? "#ffffff" : c.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, -14);
    ctx.lineTo(14, -14);
    ctx.lineTo(14, -6);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-6, 14);
    ctx.lineTo(-14, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // the little right-angle mark
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-2, -2);
    ctx.lineTo(4, -2);
    ctx.lineTo(4, 4);
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
    healthBar(ctx, b, c.color);
  }

  function drawRadius(ctx, b) {
    const c = CFG.radius;
    const R = b.R || ringRadius(b);
    const shrinking = Math.cos(b.ring) < 0;
    const col = shrinking ? "#ff2d2d" : c.color;
    ctx.globalAlpha = b.born > 0 ? 0.4 : 1;
    ctx.strokeStyle = col;
    ctx.lineWidth = 11;
    ctx.globalAlpha = 0.18;
    ctx.beginPath();
    ctx.arc(b.x, b.y, R, 0, 6.283);
    ctx.stroke();
    ctx.globalAlpha = b.born > 0 ? 0.5 : 1;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(b.x, b.y, R, 0, 6.283);
    ctx.stroke();
    // the core
    ctx.fillStyle = "#1a0d00";
    ctx.strokeStyle = b.hitCd > 0 ? "#ffffff" : c.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 12, 0, 6.283);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 3, 0, 6.283);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
    healthBar(ctx, b, c.color);
  }

  function drawCompass(ctx, b) {
    const c = CFG.compass;
    const tips = armTips(b);
    const hot = b.state !== "walk";
    const col = b.state === "spin" ? "#ff5cf4" : hot ? "#ffffff" : c.color;
    const a = b.born > 0 ? 0.5 : hot && b.state === "charge" ? 0.5 + 0.5 * Math.abs(Math.sin(elapsed * 22)) : 1;
    ctx.globalAlpha = a;
    for (let i = 0; i < 2; i++) {
      const t = tips[i];
      glowLine(ctx, b.x, b.y, t.x, t.y, col, 3, a);
      // the needle point of the leg
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(t.x, t.y, i === 0 ? 3 : 2, 0, 6.283);
      ctx.fill();
    }
    ctx.globalAlpha = b.born > 0 ? 0.5 : 1;
    ctx.fillStyle = "#12001f";
    ctx.strokeStyle = b.hitCd > 0 ? "#ffffff" : c.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 9, 0, 6.283);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 3, 0, 6.283);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
    healthBar(ctx, b, c.color);
  }

  function draw(ctx, b) {
    if (b.kind === "vertex") drawVertex(ctx, b);
    else if (b.kind === "ortho") drawOrtho(ctx, b);
    else if (b.kind === "radius") drawRadius(ctx, b);
    else drawCompass(ctx, b);
  }

  // ------------------------------------------------------------------ drawing the map
  // under the walls: a dark red tint over the green grid and a faint triangle lattice
  function drawBack(ctx, cam, vw, vh, time) {
    if (!running || !M) return;
    const x0 = Math.max(0, cam.x - vw / 2 - 10);
    const y0 = Math.max(0, cam.y - vh / 2 - 10);
    const x1 = Math.min(M.width, cam.x + vw / 2 + 10);
    const y1 = Math.min(M.height, cam.y + vh / 2 + 10);
    if (x1 <= x0 || y1 <= y0) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, x1 - x0, y1 - y0);
    ctx.clip();
    ctx.fillStyle = "rgba(34,0,4,0.78)";
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    const S = 96; // side of the lattice triangles
    const H = S * 0.866;
    ctx.strokeStyle = "rgba(255,45,45," + (0.07 + 0.03 * Math.sin(time * 1.5)).toFixed(3) + ")";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = Math.floor(y0 / H) * H; y <= y1; y += H) {
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
    }
    // the two slanted families: lines x = c + y/tan(60) and x = c - y/tan(60)
    const k = 1 / Math.tan(Math.PI / 3);
    const cStart = Math.floor((x0 - (y1 - 0) * k) / S) * S;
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
    ctx.restore();
  }

  function drawTeeth(ctx, cam, vw, vh, time) {
    const P = SPIKE.tooth;
    const D = SPIKE.depth;
    const pulse = 0.8 + 0.2 * Math.sin(time * 3);
    ctx.lineJoin = "miter";
    for (let e = 0; e < 4; e++) {
      const len = edgeLen(e);
      // only the teeth that can be seen
      let vs;
      let ve;
      if (e === 0 || e === 2) {
        vs = cam.x - vw / 2 - P;
        ve = cam.x + vw / 2 + P;
        const near = e === 0 ? cam.y - vh / 2 < D + 20 : cam.y + vh / 2 > M.height - D - 20;
        if (!near) continue;
      } else {
        vs = cam.y - vh / 2 - P;
        ve = cam.y + vh / 2 + P;
        const near = e === 3 ? cam.x - vw / 2 < D + 20 : cam.x + vw / 2 > M.width - D - 20;
        if (!near) continue;
      }
      const i0 = Math.max(0, Math.floor(vs / P));
      const i1 = Math.min(Math.floor(len / P) - 1, Math.floor(ve / P));
      for (let i = i0; i <= i1; i++) {
        const sc = (i + 0.5) * P;
        const sc2 = toothScale(e, sc);
        if (sc2 <= 0.02) continue;
        const a = edgePt(e, i * P);
        const b = edgePt(e, (i + 1) * P);
        const t = edgePt(e, sc);
        const h = D * sc2;
        const warn = opens.some((o) => o.edge === e && o.ph === "warn" && Math.abs(sc - o.s) <= OPEN.width / 2);
        const col = warn && Math.floor(time * 10) % 2 ? "#ffffff" : "#ff2d2d";
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(t.x + t.nx * h, t.y + t.ny * h);
        ctx.lineTo(b.x, b.y);
        ctx.closePath();
        ctx.fillStyle = "rgba(255,45,45,0.14)";
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.25 * pulse;
        ctx.lineWidth = 8;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.lineWidth = 1;
  }

  function drawOpenings(ctx, time) {
    for (const o of opens) {
      const p = edgePt(o.edge, o.s);
      const tx = -p.ny;
      const ty = p.nx;
      const hw = OPEN.width / 2;
      const ax = p.x + tx * hw;
      const ay = p.y + ty * hw;
      const bx = p.x - tx * hw;
      const by = p.y - ty * hw;
      if (o.ph === "warn") {
        // flashing warning triangle just inside the wall + a red band on the wall
        const blink = Math.floor(time * 8) % 2 === 0;
        const prog = o.pt / OPEN.warn;
        // a red glow on the floor in front of the wall that gets stronger until it opens
        const wd = 110;
        const wg = ctx.createLinearGradient(p.x, p.y, p.x + p.nx * wd, p.y + p.ny * wd);
        wg.addColorStop(0, "rgba(255,40,40," + (0.25 + 0.4 * prog) * (blink ? 1 : 0.6) + ")");
        wg.addColorStop(1, "rgba(255,40,40,0)");
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + p.nx * wd, by + p.ny * wd);
        ctx.lineTo(ax + p.nx * wd, ay + p.ny * wd);
        ctx.closePath();
        ctx.fill();
        glowLine(ctx, ax, ay, bx, by, "#ff2d2d", 5, blink ? 1 : 0.55);
        const cx = p.x + p.nx * 74;
        const cy = p.y + p.ny * 74;
        const s = 32 + 4 * Math.sin(time * 12);
        ctx.fillStyle = "#ffe600";
        ctx.strokeStyle = "#ff2d2d";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, cy - s);
        ctx.lineTo(cx + s * 0.9, cy + s * 0.65);
        ctx.lineTo(cx - s * 0.9, cy + s * 0.65);
        ctx.closePath();
        ctx.globalAlpha = blink ? 1 : 0.6;
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#200000";
        ctx.fillRect(cx - 2, cy - s * 0.35, 4, s * 0.55);
        ctx.fillRect(cx - 2, cy + s * 0.3, 4, 4);
        ctx.globalAlpha = 0.5 * prog;
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 30 + (1 - prog) * 80, 0, 6.283);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (o.k > 0) {
        // the open wall: a hot portal
        const depth = OPEN.depth * o.k;
        const g = ctx.createLinearGradient(p.x, p.y, p.x + p.nx * depth, p.y + p.ny * depth);
        g.addColorStop(0, "rgba(255,240,230,0.95)");
        g.addColorStop(0.35, "rgba(255,60,40,0.55)");
        g.addColorStop(1, "rgba(255,0,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + p.nx * depth, by + p.ny * depth);
        ctx.lineTo(ax + p.nx * depth, ay + p.ny * depth);
        ctx.closePath();
        ctx.fill();
        glowLine(ctx, ax, ay, bx, by, "#ffffff", 3, 0.9 * o.k);
      }
    }
    ctx.lineWidth = 1;
  }

  // a small red arrow at the screen edge for every opening that is not on the screen
  function drawIndicators(ctx, cam, vw, vh, time) {
    for (const o of opens) {
      if (o.ph === "close") continue;
      const p = edgePt(o.edge, o.s);
      const sx = p.x - cam.x;
      const sy = p.y - cam.y;
      if (Math.abs(sx) < vw / 2 - 10 && Math.abs(sy) < vh / 2 - 10) continue;
      const ang = Math.atan2(sy, sx);
      const mx = vw / 2 - 28;
      const my = vh / 2 - 90;
      const k = Math.min(Math.abs(mx / (Math.cos(ang) || 1e-6)), Math.abs(my / (Math.sin(ang) || 1e-6)));
      const x = cam.x + Math.cos(ang) * k;
      const y = cam.y + Math.sin(ang) * k;
      const blink = o.ph === "warn" ? (Math.floor(time * 8) % 2 === 0 ? 1 : 0.35) : 0.9;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.globalAlpha = blink;
      ctx.fillStyle = o.ph === "warn" ? "#ffe600" : "#ff2d2d";
      ctx.strokeStyle = "#200000";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-8, -10);
      ctx.lineTo(-8, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawFront(ctx, cam, vw, vh, time) {
    if (!running || !M) return;
    if (spikeK > 0.02) drawTeeth(ctx, cam, vw, vh, time);
    drawOpenings(ctx, time);
    drawIndicators(ctx, cam, vw, vh, time);
  }

  // the red flash on the screen when a wall starts to open
  function drawScreen(ctx, vw, vh) {
    if (!running || alarm <= 0) return;
    ctx.fillStyle = "rgba(255,30,30," + (alarm / 0.35) * 0.14 + ")";
    ctx.fillRect(0, 0, vw, vh);
  }

  return {
    CFG: CFG,
    KINDS: KINDS,
    begin: begin,
    end: end,
    tick: tick,
    owns: owns,
    drops: drops,
    step: step,
    draw: draw,
    spawnEnemy: spawnEnemy,
    // the openings that exist right now (for tests and for the boss later)
    openings() {
      return opens;
    },
    // the 5 minutes are over (the boss starts): every wall closes at once
    clearOpenings() {
      opens = [];
      nextOpen = 1e9;
    },
    drawBack: drawBack,
    drawFront: drawFront,
    drawScreen: drawScreen
  };
})();
