// ===== CORE-BAY (Chapter 1, stage 3: defend the Core) =====
// The Core that broke in the tutorial is being repaired. You protect it, and the small repair ships that look
// like you, until the repair is finished. Then the Core sends out a SHOCKWAVE that wipes every enemy.
//
//   MAP      src/maps.js "core-bay": the Core is the solid circle in the middle, four pylons for cover.
//   REPAIR   the bar fills with time. It runs FASTER with every living repair ship and SLOWER with every
//            LEECH stuck on the Core. (CFG.repair)
//   ENEMIES  LEECH (sticks on the Core, drains it), SPLICER (cuts down the repair ships), TROJAN (looks like a
//            repair ship, blows up on the Core), RAM-BREAKER (slow, heavy, slams the Core).
//   BOSS     OVERWRITE comes at 82% of the repair: 4 WRITE NODES start overwriting the Core (the corruption bar).
//            Destroy the nodes, then the boss itself is exposed. When it falls the repair finishes and the
//            Core fires the shockwave: raid cleared.
//
// Hooks (wired by tools/patch-o1.js):  Raid.begin/end/tick/drawWorld/drawScreen  ->  CoreBay.*   and in main.js
// stepSpecial / drawSpecial / dropTable / hurt.  RaidBoss (src/euclid-boss.js) is extended at the bottom of this file.
// Everything you may want to tune is in CFG, PLAN and PAY.
const CoreBay = (function () {
  const KINDS = ["leech", "splicer", "trojan", "breaker"];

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

  const CFG = {
    duration: 270, // seconds of repair at x1.0 speed (the raid definition in raid.js uses the same number)
    bossAt: 0.82, // the boss comes at this part of the repair
    holdAt: 0.88, // while the boss lives the repair waits here
    // the repair ships
    ally: { count: 5, hp: 90, r: 9, speed: 150, range: 240, dmg: 10, cd: 0.55, ringMin: 100, ringMax: 190 },
    // repair speed = base + perAlly * living ships - perLeech * leeches on the Core (kept between min and max)
    repair: { base: 0.35, perAlly: 0.21, perLeech: 0.12, min: 0.2, max: 1.5 },
    leech: { hp: 60, r: 11, speed: [95, 115], drain: 0.3, touch: 3, color: "#ff2bd6" }, // drain = % of the Core per second
    splicer: { hp: 90, r: 13, speed: [72, 86], cut: 22, coreCut: 0.9, touch: 5, color: "#ffe600" },
    trojan: { hp: 45, r: 10, speed: [58, 70], blast: 6, blastAlly: 40, blastR: 110, color: "#00f0ff" },
    breaker: { hp: 420, r: 24, speed: [36, 44], slam: 5, slamAlly: 25, slamR: 140, slamGap: 1.7, touch: 14, color: "#ff6a00" },
    boss: {
      hp: 3000,
      nodeHp: 700,
      nodeMul: 1, // bullet damage on a node
      bodyMul: 1, // bullet damage on the exposed boss
      corruptSec: 100, // seconds until the Core is overwritten if ALL 4 nodes live (fewer nodes = slower)
      lineGap: [6.5, 8.5], // seconds between two DELETE LINEs (nodes phase), halved when exposed
      lineWarn: 1.4,
      lineFire: 0.35,
      lineHalf: 26,
      lineDmg: 12,
      orbGap: [10, 13],
      orbCount: 6,
      orbSpeed: 185,
      orbDmg: 6,
      splicerGap: 15,
      krept: 3500
    },
    pay: 1
  };

  // what the director does at each moment (t = seconds of repair time)
  //   gap: seconds between two groups   budget: points per group   weight: which enemy   (cost: see COST)
  const COST = { leech: 2, splicer: 3, trojan: 3, breaker: 9 };
  const CAP = { leech: 9, splicer: 6, trojan: 5, breaker: 4 };
  const PLAN = [
    { from: 0, gap: [6, 7], budget: [4, 6], weight: { leech: 1 } },
    { from: 25, gap: [5, 6], budget: [6, 8], weight: { leech: 0.6, splicer: 0.4 } },
    { from: 60, gap: [4.4, 5.4], budget: [8, 10], weight: { leech: 0.4, splicer: 0.35, trojan: 0.25 } },
    { from: 110, gap: [3.6, 4.4], budget: [10, 13], weight: { leech: 0.3, splicer: 0.3, trojan: 0.25, breaker: 0.15 } },
    { from: 170, gap: [2.6, 3.4], budget: [15, 19], weight: { leech: 0.26, splicer: 0.28, trojan: 0.24, breaker: 0.22 } },
    { from: 215, gap: [2.2, 3], budget: [17, 22], weight: { leech: 0.24, splicer: 0.26, trojan: 0.24, breaker: 0.26 } }
  ];

  // krept per kill: [value, chance]. Richer than every raid before.
  const PAY = {
    leech: [[6, 0.5], [8, 0.3], [14, 0.2]],
    splicer: [[12, 0.5], [16, 0.3], [26, 0.2]],
    trojan: [[14, 0.5], [18, 0.3], [30, 0.2]],
    breaker: [[70, 0.4], [95, 0.35], [140, 0.25]]
  };

  // ------------------------------------------------------------------ state
  let running = false;
  let M = null;
  let core = { x: 0, y: 0, r: 60, hp: 100 };
  let allies = [];
  let ashots = []; // bullets of the repair ships
  let sparks = []; // little effects {x,y,vx,vy,t,c}
  let rings = []; // expanding rings {x,y,r,max,t,c}
  let nextSpawn = 3;
  let lost = 0;
  let lostCalled = false;
  let idc = 0;
  let notice = { text: "", t: 0, c: "#39ff14" };
  let cutLines = []; // splicer beams {x1,y1,x2,y2,t}

  // boss
  let bphase = "off"; // off | intro | nodes | exposed | dying | wait | finale
  let bt = 0;
  let bossDone = false;
  let B = null; // {x, y, hp, maxHp, ang, hit}
  let nodes = [];
  let corrupt = 0;
  let lines = []; // DELETE LINEs
  let orbs = []; // NULL POINTER bullets
  let lineT = 6;
  let orbT = 9;
  let splT = 8;
  let fphase = ""; // finale: charge | blast | white
  let ft = 0;
  let ringR = 0;
  let white = 0;
  let shakeT = 0;
  let calledEnd = false;
  let flashT = 0;
  let typed = 0;

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }
  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }
  function inSandbox() {
    return typeof Sandbox !== "undefined" && Sandbox.active;
  }
  function dur() {
    return typeof Raid !== "undefined" && Raid.def && Raid.def.duration ? Raid.def.duration : CFG.duration;
  }
  function spdMul() {
    return typeof Difficulty !== "undefined" ? Difficulty.spdMul() : 1;
  }
  function say(text, sec, c) {
    notice = { text: text, t: sec || 2.2, c: c || "#39ff14" };
  }
  function spark(x, y, c, n, sp) {
    if (sparks.length > 160) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      const s = (sp || 120) * (0.4 + Math.random() * 0.8);
      sparks.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0.35 + Math.random() * 0.25, c: c });
    }
  }
  function ring(x, y, max, c, t) {
    if (rings.length < 24) rings.push({ x: x, y: y, r: 0, max: max, t: t || 0.6, k: 0, c: c });
  }

  // ------------------------------------------------------------------ start / stop
  function resetBoss() {
    bphase = "off";
    bt = 0;
    bossDone = false;
    B = null;
    nodes = [];
    corrupt = 0;
    lines = [];
    orbs = [];
    lineT = 6;
    orbT = 9;
    splT = 8;
    fphase = "";
    ft = 0;
    ringR = 0;
    white = 0;
    shakeT = 0;
    calledEnd = false;
    flashT = 0;
    typed = 0;
  }

  function begin(map) {
    M = map;
    running = true;
    const c = map.core || { x: map.width / 2, y: map.height / 2, r: 60 };
    core = { x: c.x, y: c.y, r: c.r, hp: 100 };
    allies = [];
    for (let i = 0; i < CFG.ally.count; i++) {
      const a = (i / CFG.ally.count) * 6.283 + 0.4;
      const rr = 130;
      allies.push({
        id: ++idc,
        x: core.x + Math.cos(a) * rr,
        y: core.y + Math.sin(a) * rr,
        a: a,
        hp: CFG.ally.hp,
        maxHp: CFG.ally.hp,
        cd: Math.random() * 0.5,
        slot: a,
        face: -Math.PI / 2,
        cut: 0,
        hitF: 0
      });
    }
    ashots = [];
    sparks = [];
    rings = [];
    cutLines = [];
    nextSpawn = 3;
    lost = 0;
    lostCalled = false;
    notice = { text: "", t: 0, c: "#39ff14" };
    resetBoss();
  }

  function end() {
    running = false;
    M = null;
    allies = [];
    ashots = [];
    sparks = [];
    rings = [];
    cutLines = [];
    resetBoss();
  }

  // the boss and the shockwave only (the raid keeps running): used by RaidBoss.reset
  function reset() {
    resetBoss();
  }

  // ------------------------------------------------------------------ helpers
  function aliveAllies() {
    return allies.length;
  }
  function leechesOnCore() {
    let n = 0;
    for (const b of bugs) if (b.kind === "leech" && b.att && !b.dead) n++;
    return n;
  }
  function repairMul() {
    const R = CFG.repair;
    return clamp(R.base + R.perAlly * aliveAllies() - R.perLeech * leechesOnCore(), R.min, R.max);
  }
  function coreHit(pct) {
    if (lost > 0 || inSandbox()) return;
    core.hp = Math.max(0, core.hp - pct);
    if (core.hp <= 0) {
      lost = 0.001;
      say("CORE LOST", 3, "#ff3b30");
      ring(core.x, core.y, 420, "#ff3b30", 1.2);
      spark(core.x, core.y, "#ff3b30", 30, 220);
    }
  }
  function nearestAlly(x, y) {
    let best = null;
    let bd = Infinity;
    for (const a of allies) {
      const d = Math.hypot(a.x - x, a.y - y);
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    return best ? { a: best, d: bd } : null;
  }
  function hurtAlly(a, amount) {
    a.hp -= amount;
    a.hitF = 0.15;
  }
  function killAllies() {
    for (let i = allies.length - 1; i >= 0; i--) {
      if (allies[i].hp <= 0) {
        spark(allies[i].x, allies[i].y, "#00f0ff", 14, 150);
        ring(allies[i].x, allies[i].y, 40, "#00f0ff", 0.4);
        allies.splice(i, 1);
        say("REPAIR SHIP LOST  (" + allies.length + " LEFT)", 1.6, "#ff9d00");
      }
    }
  }

  // ------------------------------------------------------------------ enemies
  function make(kind, x, y) {
    const c = CFG[kind];
    const b = {
      kind: kind,
      id: ++idc,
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
      dead: false
    };
    if (kind === "leech") {
      b.att = false;
      b.aa = 0;
    } else if (kind === "trojan") {
      b.fl = rand(0.6, 1.6);
      b.rev = 0;
    } else if (kind === "breaker") {
      b.slamT = 1;
      b.slamF = 0;
    }
    bugs.push(b);
    return b;
  }

  function spawnEnemy(kind) {
    if (!CFG[kind] || !KINDS.includes(kind)) return null;
    const p = typeof Raid !== "undefined" && Raid.active ? Raid.spawnPos(player, cam, width, height) : { x: player.x + 300, y: player.y };
    return make(kind, p.x, p.y);
  }

  function owns(kind) {
    return KINDS.includes(kind);
  }
  function drops(b) {
    return PAY[b.kind];
  }

  function moveToward(b, tx, ty, sp, dt) {
    const dx = tx - b.x;
    const dy = ty - b.y;
    const d = Math.hypot(dx, dy) || 1;
    let ux = dx / d;
    let uy = dy / d;
    if (typeof Raid !== "undefined" && Raid.active) {
      const st = Raid.steerDir(b, ux, uy, tx, ty);
      ux = st.x;
      uy = st.y;
    }
    b.x += ux * sp * dt;
    b.y += uy * sp * dt;
    if (typeof Raid !== "undefined" && Raid.active) Raid.collide(b, b.r);
    return d;
  }

  function touchPlayer(b, dist, dmg, gap) {
    if (b.hitCd > 0 || dist >= b.r + PLAYER_HIT_R) return;
    b.hitCd = gap;
    hurt(dmg);
    impact(player.x, player.y, b.color, 6);
  }

  function step(b, dt, dx, dy, dist) {
    b.born = Math.max(0, b.born - dt);
    b.hitCd = Math.max(0, b.hitCd - dt);
    if (!running || lost > 0) return;
    const sp = b.speed * spdMul();
    const dc = Math.hypot(core.x - b.x, core.y - b.y) || 1;
    const touch = core.r + b.r + 8;

    if (b.kind === "leech") {
      if (b.att) {
        b.aa += Math.sin(elapsed * 3 + b.phase) * 0.0004;
        const rr = core.r + b.r + 1 + Math.sin(elapsed * 9 + b.phase) * 1.5;
        b.x = core.x + Math.cos(b.aa) * rr;
        b.y = core.y + Math.sin(b.aa) * rr;
        coreHit(CFG.leech.drain * dt);
      } else {
        if (dc < touch) {
          b.att = true;
          b.aa = Math.atan2(b.y - core.y, b.x - core.x);
          impact(b.x, b.y, b.color, 8);
        } else {
          moveToward(b, core.x, core.y, sp, dt);
        }
        touchPlayer(b, dist, CFG.leech.touch, 1.0);
      }
    } else if (b.kind === "splicer") {
      const na = nearestAlly(b.x, b.y);
      if (na) {
        const d = moveToward(b, na.a.x, na.a.y, sp, dt);
        if (d < b.r + CFG.ally.r + 6) {
          hurtAlly(na.a, CFG.splicer.cut * dt);
          na.a.cut = 0.12;
          cutLines.push({ x1: b.x, y1: b.y, x2: na.a.x, y2: na.a.y, t: 0.08 });
          if (Math.random() < 0.4) spark(na.a.x, na.a.y, "#ffe600", 1, 90);
        }
      } else {
        if (dc < touch) coreHit(CFG.splicer.coreCut * dt);
        else moveToward(b, core.x, core.y, sp, dt);
      }
      touchPlayer(b, dist, CFG.splicer.touch, 1.2);
    } else if (b.kind === "trojan") {
      b.fl -= dt;
      if (b.fl <= 0) {
        b.fl = rand(1.1, 1.9);
        b.rev = 0.3;
      }
      b.rev = Math.max(0, b.rev - dt);
      // it weaves like a friendly ship that is lost
      const wob = Math.sin(elapsed * 2.2 + b.phase) * 0.55;
      const ux = (core.x - b.x) / dc;
      const uy = (core.y - b.y) / dc;
      const tx = b.x + (ux - uy * wob) * 100;
      const ty = b.y + (uy + ux * wob) * 100;
      moveToward(b, tx, ty, sp, dt);
      if (dc < touch) {
        b.dead = true;
        coreHit(CFG.trojan.blast);
        for (const a of allies) {
          if (Math.hypot(a.x - b.x, a.y - b.y) < CFG.trojan.blastR) hurtAlly(a, CFG.trojan.blastAlly);
        }
        ring(b.x, b.y, CFG.trojan.blastR, "#ff3b30", 0.5);
        spark(b.x, b.y, "#ff3b30", 18, 180);
        if (navigator.vibrate) navigator.vibrate(30);
      }
    } else if (b.kind === "breaker") {
      if (dc < touch + 4) {
        b.slamT -= dt;
        if (b.slamT <= 0) {
          b.slamT = CFG.breaker.slamGap;
          b.slamF = 0.4;
          coreHit(CFG.breaker.slam);
          for (const a of allies) {
            if (Math.hypot(a.x - b.x, a.y - b.y) < CFG.breaker.slamR) hurtAlly(a, CFG.breaker.slamAlly);
          }
          ring(b.x, b.y, CFG.breaker.slamR, "#ff6a00", 0.5);
          spark(b.x, b.y, "#ff6a00", 16, 160);
          if (navigator.vibrate) navigator.vibrate(40);
          shakeT = Math.max(shakeT, 0.25);
        }
      } else {
        moveToward(b, core.x, core.y, sp, dt);
      }
      b.slamF = Math.max(0, b.slamF - dt);
      touchPlayer(b, dist, CFG.breaker.touch, 1.5);
    }
  }

  // ------------------------------------------------------------------ director
  function stageAt(t) {
    let s = PLAN[0];
    for (const p of PLAN) if (t >= p.from) s = p;
    return s;
  }
  function pickKind(weight) {
    let tot = 0;
    for (const k in weight) tot += weight[k];
    let r = Math.random() * tot;
    for (const k in weight) {
      r -= weight[k];
      if (r <= 0) return k;
    }
    return "leech";
  }
  function countKind(k) {
    let n = 0;
    for (const b of bugs) if (b.kind === k && !b.dead) n++;
    return n;
  }
  function spawnGroup(stage) {
    let budget = rand(stage.budget[0], stage.budget[1]);
    let guard = 0;
    while (budget >= 2 && guard++ < 12) {
      const k = pickKind(stage.weight);
      if (COST[k] > budget || countKind(k) >= CAP[k]) continue;
      const b = spawnEnemy(k);
      if (b) {
        b.x += rand(-30, 30);
        b.y += rand(-30, 30);
      }
      budget -= COST[k];
    }
  }

  // ------------------------------------------------------------------ repair ships
  function enemyTargetFor(a) {
    let best = null;
    let bd = CFG.ally.range;
    for (const b of bugs) {
      if (b.dead) continue;
      if (b.kind === "trojan" && b.rev <= 0) continue; // they look like friends until they flicker
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }

  function updateAllies(dt) {
    const A = CFG.ally;
    for (const a of allies) {
      a.cut = Math.max(0, a.cut - dt);
      a.hitF = Math.max(0, a.hitF - dt);
      const tgt = enemyTargetFor(a);
      // where it wants to be: on its place of the ring, pulled a little toward the threat
      a.slot += dt * 0.25;
      let rr = 130;
      let ang = a.slot;
      if (tgt) {
        ang = Math.atan2(tgt.y - core.y, tgt.x - core.x);
        const dd = Math.hypot(tgt.x - core.x, tgt.y - core.y);
        rr = clamp(dd - 70, A.ringMin, A.ringMax);
        ang += (a.id % 3) * 0.28 - 0.28;
      }
      const tx = core.x + Math.cos(ang) * rr;
      const ty = core.y + Math.sin(ang) * rr;
      const dx = tx - a.x;
      const dy = ty - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 4) {
        const s = Math.min(A.speed, d * 4);
        a.x += (dx / d) * s * dt;
        a.y += (dy / d) * s * dt;
      }
      if (typeof Raid !== "undefined" && Raid.active) Raid.collide(a, A.r);
      a.face = tgt ? Math.atan2(tgt.y - a.y, tgt.x - a.x) : Math.atan2(a.y - core.y, a.x - core.x) + Math.PI / 2;
      a.cd -= dt;
      if (tgt && a.cd <= 0) {
        a.cd = A.cd;
        const ang2 = Math.atan2(tgt.y - a.y, tgt.x - a.x);
        ashots.push({ x: a.x, y: a.y, px: a.x, py: a.y, vx: Math.cos(ang2) * 420, vy: Math.sin(ang2) * 420, t: 0.9 });
      }
    }
    killAllies();
  }

  function updateShots(dt) {
    for (const s of ashots) {
      s.px = s.x;
      s.py = s.y;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.t -= dt;
      if (typeof Raid !== "undefined" && Raid.active && Raid.hitsWall(s.px, s.py, s.x, s.y)) {
        s.t = 0;
        continue;
      }
      for (const b of bugs) {
        if (b.dead) continue;
        if (Math.hypot(b.x - s.x, b.y - s.y) < b.r + 3) {
          b.hp -= CFG.ally.dmg;
          s.t = 0;
          impact(s.x, s.y, "#00f0ff", 3);
          if (b.hp <= 0) {
            b.dead = true;
            kills++;
            onKill(b);
            burst(b.x, b.y);
            lastSec = -1;
          }
          break;
        }
      }
    }
    ashots = ashots.filter((s) => s.t > 0);
  }

  // ------------------------------------------------------------------ tick (world, runs while not frozen)
  function tick(dt, introOn) {
    if (!running || !M) return;
    for (const s of sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.t -= dt;
    }
    sparks = sparks.filter((s) => s.t > 0);
    for (const r of rings) {
      r.k += dt / r.t;
      r.r = r.max * Math.min(1, r.k);
    }
    rings = rings.filter((r) => r.k < 1);
    for (const c of cutLines) c.t -= dt;
    cutLines = cutLines.filter((c) => c.t > 0);
    if (notice.t > 0) notice.t -= dt;
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    if (introOn || dt <= 0) return;

    if (lost > 0) {
      lost += dt;
      if (lost > 2.4 && !lostCalled) {
        lostCalled = true;
        if (!inSandbox()) gameOver();
      }
      return;
    }

    const live = waveSpawning && wavePhase === "fight";
    const D = dur();

    // repair speed: more ships = faster, leeches on the Core = slower
    if (live && bphase === "off") {
      waveTime += dt * (repairMul() - 1);
      if (waveTime < 0) waveTime = 0;
      if (waveTime >= D * CFG.bossAt && !bossDone) startBoss();
    }
    // while the boss lives the repair waits
    if (live && (bphase === "intro" || bphase === "nodes" || bphase === "exposed" || bphase === "dying")) {
      waveTime = Math.min(waveTime, D * CFG.holdAt);
    }

    updateAllies(dt);
    updateShots(dt);

    // enemies keep coming (a little slower while the boss is up)
    if (live && bphase !== "intro" && bphase !== "dying" && bphase !== "wait" && bphase !== "finale") {
      const stage = stageAt(waveTime);
      nextSpawn -= dt * (bphase === "off" ? 1 : 0.65);
      if (nextSpawn <= 0) {
        spawnGroup(stage);
        nextSpawn = rand(stage.gap[0], stage.gap[1]);
      }
    }
  }

  // ------------------------------------------------------------------ the boss: OVERWRITE
  function startBoss() {
    if (bphase !== "off") return;
    bphase = "intro";
    bt = 0;
    typed = 0;
    flashT = 0.6;
    corrupt = 0;
    const cx = core.x;
    const cy = core.y;
    B = { x: cx, y: cy - 230, hp: CFG.boss.hp, maxHp: CFG.boss.hp, ang: 0, hit: 0, vis: 0, tired: 0 };
    nodes = [];
    const R = 300;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      nodes.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, hp: CFG.boss.nodeHp, maxHp: CFG.boss.nodeHp, alive: true, vis: 0, hit: 0 });
    }
    lines = [];
    orbs = [];
    lineT = 6;
    orbT = 9;
    splT = 8;
    if (typeof Raid !== "undefined") Raid.blendCamera(1);
  }

  function aliveNodes() {
    let n = 0;
    for (const nd of nodes) if (nd.alive) n++;
    return n;
  }

  function startLine() {
    const horizontal = Math.random() < 0.5;
    lines.push({
      axis: horizontal ? "h" : "v",
      pos: horizontal ? player.y + (player.vy || 0) * 0.3 : player.x + (player.vx || 0) * 0.3,
      t: 0,
      fired: false,
      hit: false
    });
  }

  function fireOrbs() {
    const n = CFG.boss.orbCount;
    const base = Math.random() * 6.283;
    for (let i = 0; i < n; i++) {
      const a = base + (i / n) * 6.283;
      orbs.push({ x: B.x, y: B.y, px: B.x, py: B.y, vx: Math.cos(a) * CFG.boss.orbSpeed, vy: Math.sin(a) * CFG.boss.orbSpeed, t: 4 });
    }
    ring(B.x, B.y, 70, "#ff3b30", 0.4);
  }

  function nodeDown(nd) {
    nd.alive = false;
    spark(nd.x, nd.y, "#ff3b30", 26, 220);
    ring(nd.x, nd.y, 150, "#ff3b30", 0.7);
    if (navigator.vibrate) navigator.vibrate([40, 20, 80]);
    const left = aliveNodes();
    if (left > 0) {
      say("WRITE NODE DESTROYED  (" + left + " LEFT)", 2, "#39ff14");
    } else {
      bphase = "exposed";
      bt = 0;
      B.tired = 0;
      say("OVERWRITE IS EXPOSED - SHOOT IT!", 3, "#ffe600");
      shakeT = 0.5;
      lineT = 3;
    }
  }

  function bossDown() {
    bphase = "dying";
    bt = 0;
    orbs = [];
    lines = [];
    shakeT = 0.6;
    if (!inSandbox()) {
      const k = typeof Difficulty !== "undefined" ? Difficulty.pay(CFG.boss.krept) : CFG.boss.krept;
      runKrept += k;
      if (floats.length < 40) floats.push({ x: B.x, y: B.y - 30, text: "+" + k + " KREPT", t: 2.2, c: "#ffffff" });
    }
    spark(B.x, B.y, "#ff3b30", 40, 260);
  }

  // main loop calls this every frame while a boss is active (also while frozen)
  function update(dt) {
    if (ft > 0 || fphase) return updateFinale(dt);
    if (!B || bphase === "off") return;
    bt += dt;
    flashT = Math.max(0, flashT - dt);
    B.hit = Math.max(0, B.hit - dt);
    for (const nd of nodes) nd.hit = Math.max(0, nd.hit - dt);

    if (bphase === "intro") {
      typed = Math.min(1, bt / 2.4);
      B.vis = clamp(bt / 1.6, 0, 1);
      for (const nd of nodes) nd.vis = clamp((bt - 1.2) / 1.6, 0, 1);
      if (bt > 4.2) {
        bphase = "nodes";
        bt = 0;
        say("DESTROY THE 4 WRITE NODES", 3, "#ff3b30");
        if (typeof Raid !== "undefined") Raid.blendCamera(1.2);
      }
      return;
    }

    if (bphase === "nodes" || bphase === "exposed") {
      // the boss floats around the Core
      const exposed = bphase === "exposed";
      const R = exposed ? 150 : 215;
      B.ang += dt * (exposed ? 0.55 : 0.3);
      const tx = core.x + Math.cos(B.ang) * R;
      const ty = core.y + Math.sin(B.ang) * R * (exposed ? 0.8 : 0.9);
      B.x += (tx - B.x) * Math.min(1, dt * 2);
      B.y += (ty - B.y) * Math.min(1, dt * 2);

      if (bphase === "nodes") {
        // the nodes overwrite the Core
        const rate = (100 / CFG.boss.corruptSec) * (aliveNodes() / 4);
        corrupt = Math.min(100, corrupt + rate * dt);
        if (corrupt >= 100 && lost <= 0 && !inSandbox()) {
          lost = 0.001;
          say("THE CORE WAS OVERWRITTEN", 3, "#ff3b30");
          ring(core.x, core.y, 420, "#ff3b30", 1.2);
        } else if (corrupt >= 100 && inSandbox()) {
          corrupt = 0;
        }
      } else {
        corrupt = Math.max(0, corrupt - dt * 6);
      }

      // attacks
      const gapK = exposed ? 0.5 : 1;
      lineT -= dt;
      if (lineT <= 0) {
        startLine();
        if (exposed && Math.random() < 0.5) startLine();
        lineT = rand(CFG.boss.lineGap[0], CFG.boss.lineGap[1]) * gapK;
      }
      orbT -= dt;
      if (orbT <= 0) {
        fireOrbs();
        orbT = rand(CFG.boss.orbGap[0], CFG.boss.orbGap[1]) * gapK;
      }
      splT -= dt;
      if (splT <= 0 && bugs.length < 30) {
        splT = CFG.boss.splicerGap;
        for (let i = 0; i < 2; i++) {
          const s = make("splicer", B.x + rand(-40, 40), B.y + rand(-40, 40));
          if (s) s.born = 0.5;
        }
        ring(B.x, B.y, 90, "#ffe600", 0.4);
      }
      updateLines(dt);
      updateOrbs(dt);
      return;
    }

    if (bphase === "dying") {
      if (bt > 2.6) {
        bphase = "wait";
        bt = 0;
        B = null;
        bossDone = true;
        if (inSandbox()) startFinale();
        else waveTime = dur(); // the repair is complete: main.js starts the finale (RaidBoss.begin)
      }
      return;
    }
  }

  function updateLines(dt) {
    const C = CFG.boss;
    for (const L of lines) {
      L.t += dt;
      if (!L.fired && L.t >= C.lineWarn) {
        L.fired = true;
        shakeT = Math.max(shakeT, 0.15);
      }
      if (L.fired && !L.hit && L.t < C.lineWarn + C.lineFire) {
        const p = L.axis === "h" ? player.y : player.x;
        if (Math.abs(p - L.pos) < C.lineHalf) {
          L.hit = true;
          hurt(C.lineDmg);
        }
      }
    }
    lines = lines.filter((L) => L.t < C.lineWarn + C.lineFire + 0.2);
  }

  function updateOrbs(dt) {
    for (const o of orbs) {
      o.px = o.x;
      o.py = o.y;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.t -= dt;
      if (typeof Raid !== "undefined" && Raid.active && Raid.hitsWall(o.px, o.py, o.x, o.y)) {
        o.t = 0;
        spark(o.x, o.y, "#ff3b30", 3, 80);
        continue;
      }
      if (Math.hypot(o.x - player.x, o.y - player.y) < 9 + PLAYER_HIT_R) {
        o.t = 0;
        hurt(CFG.boss.orbDmg);
      }
    }
    orbs = orbs.filter((o) => o.t > 0);
  }

  // ------------------------------------------------------------------ the finale: SHOCKWAVE
  function startFinale() {
    if (fphase) return;
    bphase = "finale";
    fphase = "charge";
    ft = 0.0001;
    ringR = 0;
    white = 0;
    calledEnd = false;
    for (const b of bugs) b.wave = false;
    say("REPAIR COMPLETE", 3, "#39ff14");
  }

  function updateFinale(dt) {
    ft += dt;
    if (fphase === "charge") {
      shakeT = 0.2;
      if (Math.random() < dt * 30) spark(core.x + rand(-40, 40), core.y + rand(-40, 40), "#39ff14", 1, 60);
      if (ft > 2.6) {
        fphase = "blast";
        ft = 0;
        ringR = core.r;
        shakeT = 0.9;
        flashT = 0.5;
        if (navigator.vibrate) navigator.vibrate([80, 30, 160]);
      }
    } else if (fphase === "blast") {
      ringR += dt * 1500;
      for (const b of bugs) {
        if (b.dead || b.wave) continue;
        if (Math.hypot(b.x - core.x, b.y - core.y) <= ringR) {
          b.wave = true;
          b.dead = true;
          kills++;
          onKill(b);
          burst(b.x, b.y);
        }
      }
      orbs = [];
      if (ringR > 2300) {
        fphase = "white";
        ft = 0;
      }
    } else if (fphase === "white") {
      white = clamp(ft / 1.1, 0, 1);
      if (ft > 2.0 && !calledEnd) {
        calledEnd = true;
        endRaid();
      }
    }
  }

  function endRaid() {
    if (inSandbox()) {
      sandboxDown();
      return;
    }
    finishRaid({ boss: "OVERWRITE", fromWhite: true });
  }

  // sandbox: back to the empty arena after the show
  function sandboxDown() {
    resetBoss();
    for (const a of allies) a.hp = a.maxHp;
    core.hp = 100;
    enemyBulletsClear();
    wavePhase = "sandbox";
    waveSpawning = false;
    hud.classList.remove("hidden");
    statusText.textContent = "SANDBOX ZONE";
    lastSec = -1;
    showBanner("OVERWRITE DEFEATED", 3, "#39ff14");
  }
  function enemyBulletsClear() {
    if (typeof enemyBullets !== "undefined") enemyBullets = [];
  }

  function sandboxBoss() {
    if (typeof Raid === "undefined" || !Raid.active || !Raid.def || Raid.def.boss !== "overwrite") return false;
    if (bphase !== "off" || fphase) return false;
    if (typeof boss !== "undefined" && boss) return false;
    // everyone out of the way first
    startBoss();
    return true;
  }

  // ------------------------------------------------------------------ hooks for the main loop
  function bossActive() {
    return bphase !== "off" && bphase !== "wait" ? true : !!fphase;
  }
  function isFrozen() {
    return bphase === "intro" || bphase === "dying" || bphase === "finale" || !!fphase;
  }
  function cameraOwned() {
    return bphase === "intro" || !!fphase;
  }
  function updateCamera(dt, cam) {
    const k = Math.min(1, dt * 3);
    cam.x += (core.x - cam.x) * k;
    cam.y += (core.y - cam.y) * k;
  }
  function target() {
    if (bphase === "nodes") {
      for (const b of bugs) if (!b.dead && Math.hypot(b.x - player.x, b.y - player.y) < 190) return null; // the small ones first
      let best = null;
      let bd = Infinity;
      for (const nd of nodes) {
        if (!nd.alive) continue;
        const d = Math.hypot(nd.x - player.x, nd.y - player.y);
        if (d < bd) {
          bd = d;
          best = nd;
        }
      }
      return best ? { x: best.x, y: best.y, r: 22, dead: false } : null;
    }
    if (bphase === "exposed" && B) return { x: B.x, y: B.y, r: 60, dead: false };
    return null;
  }
  function bulletHit(bl) {
    if (!B) return false;
    if (bphase === "nodes") {
      for (const nd of nodes) {
        if (!nd.alive) continue;
        if (Math.hypot(bl.x - nd.x, bl.y - nd.y) < 24) {
          nd.hp -= Difficulty.bossDmg(bl.dmg * CFG.boss.nodeMul);
          nd.hit = 0.1;
          spark(bl.x, bl.y, "#ff3b30", 2, 90);
          if (nd.hp <= 0) nodeDown(nd);
          return true;
        }
      }
      if (Math.hypot(bl.x - B.x, bl.y - B.y) < 62) {
        spark(bl.x, bl.y, "#ffffff", 2, 90);
        return true;
      }
      return false;
    }
    if (bphase === "exposed") {
      if (Math.hypot(bl.x - B.x, bl.y - B.y) < 66) {
        B.hp -= Difficulty.bossDmg(bl.dmg * CFG.boss.bodyMul);
        B.hit = 0.08;
        if (B.hp <= 0) bossDown();
        return true;
      }
    }
    return false;
  }

  // ------------------------------------------------------------------ drawing: enemies
  // glow(ctx, color, blur[, x, y, r]): with GLOW=false the soft shadow is replaced by a halo of radius r at x,y
  function glow(ctx, c, b, x, y, r) {
    if (GLOW) {
      ctx.shadowColor = c;
      ctx.shadowBlur = b;
      return;
    }
    ctx.shadowBlur = 0;
    if (x !== undefined) drawHalo(ctx, x, y, r, c, Math.min(0.55, 0.18 + b / 60));
  }
  function tri(ctx, x, y, r, ang) {
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * r, y + Math.sin(ang) * r);
    ctx.lineTo(x + Math.cos(ang + 2.5) * r * 0.85, y + Math.sin(ang + 2.5) * r * 0.85);
    ctx.lineTo(x + Math.cos(ang - 2.5) * r * 0.85, y + Math.sin(ang - 2.5) * r * 0.85);
    ctx.closePath();
  }

  function draw(ctx, b) {
    ctx.save();
    const fade = b.born > 0 ? 1 - b.born / 0.5 : 1;
    ctx.globalAlpha = Math.max(0.2, fade);
    if (b.kind === "leech") {
      const pul = 1 + Math.sin(elapsed * 8 + b.phase) * 0.12;
      glow(ctx, "#ff2bd6", 12, b.x, b.y, b.r * 2.6);
      ctx.fillStyle = "#3a0a33";
      ctx.strokeStyle = "#ff2bd6";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * pul, 0, 6.283);
      ctx.fill();
      ctx.stroke();
      // p1: the 5 spikes in ONE stroke
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = b.phase + (i / 5) * 6.283 + Math.sin(elapsed * 6 + i) * 0.3;
        ctx.moveTo(b.x + Math.cos(a) * b.r * 0.8, b.y + Math.sin(a) * b.r * 0.8);
        ctx.lineTo(b.x + Math.cos(a) * (b.r + 7), b.y + Math.sin(a) * (b.r + 7));
      }
      ctx.stroke();
      ctx.fillStyle = "#ff2bd6";
      ctx.fillRect(b.x - 2, b.y - 2, 4, 4);
      if (b.att) {
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(core.x, core.y);
        ctx.stroke();
      }
    } else if (b.kind === "splicer") {
      const open = 0.35 + Math.abs(Math.sin(elapsed * 7 + b.phase)) * 0.5;
      const face = Math.atan2(core.y - b.y, core.x - b.x);
      glow(ctx, "#ffe600", 10, b.x, b.y, b.r * 2.6);
      ctx.strokeStyle = "#ffe600";
      ctx.fillStyle = "#2a2600";
      ctx.lineWidth = 3;
      for (const s of [-1, 1]) {
        const a = face + s * open;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x + Math.cos(a) * b.r * 1.5, b.y + Math.sin(a) * b.r * 1.5);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.55, 0, 6.283);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (b.kind === "trojan") {
      const rev = b.rev > 0;
      const face = Math.atan2(core.y - b.y, core.x - b.x);
      const c = rev ? "#ff3b30" : "#00f0ff";
      glow(ctx, c, rev ? 16 : 8, b.x, b.y, b.r * 3);
      ctx.fillStyle = rev ? "#3a0a0a" : "#06262b";
      ctx.strokeStyle = c;
      ctx.lineWidth = 2;
      tri(ctx, b.x, b.y, b.r + 2, face);
      ctx.fill();
      ctx.stroke();
      if (rev) {
        ctx.fillStyle = "#ff3b30";
        ctx.fillRect(b.x - 4, b.y - 3, 3, 3);
        ctx.fillRect(b.x + 1, b.y - 3, 3, 3);
        ctx.fillRect(b.x - 3, b.y + 2, 6, 2);
      }
    } else if (b.kind === "breaker") {
      const k = b.slamF > 0 ? 1 + b.slamF * 0.35 : 1;
      glow(ctx, "#ff6a00", 14, b.x, b.y, b.r * 2.4);
      ctx.fillStyle = "#2b1203";
      ctx.strokeStyle = "#ff6a00";
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.283 + 0.5;
        const x = b.x + Math.cos(a) * b.r * k;
        const y = b.y + Math.sin(a) * b.r * k;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.5, 0, 6.283);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ff6a00";
      ctx.fillRect(b.x - 4, b.y - 4, 8, 8);
      // health
      const w = 44;
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = "#220";
      ctx.fillRect(b.x - w / 2, b.y - b.r - 12, w, 4);
      ctx.fillStyle = "#ff6a00";
      ctx.fillRect(b.x - w / 2, b.y - b.r - 12, w * clamp(b.hp / b.maxHp, 0, 1), 4);
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ drawing: the world
  function drawBack(ctx, cam, vw, vh, time) {
    if (!running || !M) return;
    // a faint circuit floor: cables from the pylons to the Core
    ctx.save();
    ctx.strokeStyle = "rgba(57,255,20,0.07)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(core.x + Math.cos(a) * core.r, core.y + Math.sin(a) * core.r);
      ctx.lineTo(core.x + Math.cos(a) * 540, core.y + Math.sin(a) * 540);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(core.x, core.y, 190, 0, 6.283);
    ctx.stroke();
    ctx.restore();
  }

  function progress() {
    const D = dur();
    return clamp(waveTime / D, 0, 1);
  }

  function drawCore(ctx, time) {
    const p = bphase === "wait" || fphase ? 1 : progress();
    const hpk = core.hp / 100;
    const charge = fphase === "charge" ? clamp(ft / 2.6, 0, 1) : fphase ? 1 : 0;
    const coreCol = charge > 0 ? "#ffffff" : hpk > 0.35 ? "#39ff14" : "#ff3b30";
    ctx.save();
    if (!GLOW) drawHalo(ctx, core.x, core.y, core.r * (2.3 + charge * 1.7), coreCol, 0.5 + charge * 0.4);
    // repair ring
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(0,240,255,0.15)";
    ctx.beginPath();
    ctx.arc(core.x, core.y, core.r + 16, 0, 6.283);
    ctx.stroke();
    ctx.strokeStyle = "#00f0ff";
    if (GLOW) {
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 12;
    }
    ctx.beginPath();
    ctx.arc(core.x, core.y, core.r + 16, -Math.PI / 2, -Math.PI / 2 + 6.283 * p);
    ctx.stroke();
    // body
    if (GLOW) {
      ctx.shadowBlur = 20 + charge * 40;
      ctx.shadowColor = coreCol;
    }
    ctx.fillStyle = "#101a14";
    ctx.strokeStyle = charge > 0 ? "#ffffff" : hpk > 0.35 ? "#39ff14" : "#ff3b30";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(core.x, core.y, core.r - 4, 0, 6.283);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    // inner core: glows brighter as it heals
    const glowK = 0.25 + 0.75 * p;
    ctx.fillStyle = charge > 0 ? "rgba(255,255,255," + (0.5 + charge * 0.5) + ")" : "rgba(57,255,20," + glowK * 0.5 + ")";
    ctx.beginPath();
    ctx.arc(core.x, core.y, core.r * 0.5 * (1 + Math.sin(time * 4) * 0.05 + charge * 0.2), 0, 6.283);
    ctx.fill();
    // cracks close as the repair goes
    ctx.strokeStyle = "rgba(255,59,48," + (1 - p) * 0.9 + ")";
    ctx.lineWidth = 2;
    const seeds = [0.3, 1.5, 2.6, 3.9, 5.1];
    for (const s of seeds) {
      ctx.beginPath();
      ctx.moveTo(core.x + Math.cos(s) * 6, core.y + Math.sin(s) * 6);
      ctx.lineTo(core.x + Math.cos(s + 0.2) * (core.r * 0.55), core.y + Math.sin(s + 0.2) * (core.r * 0.55));
      ctx.lineTo(core.x + Math.cos(s - 0.1) * (core.r - 8), core.y + Math.sin(s - 0.1) * (core.r - 8));
      ctx.stroke();
    }
    // repair beams from the ships
    ctx.strokeStyle = "rgba(0,240,255," + (0.25 + 0.15 * Math.sin(time * 6)) + ")";
    ctx.lineWidth = 1.5;
    for (const a of allies) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(core.x, core.y);
      ctx.stroke();
    }
    // integrity bar under the Core
    const w = 90;
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(core.x - w / 2, core.y + core.r + 26, w, 6);
    ctx.fillStyle = hpk > 0.35 ? "#39ff14" : "#ff3b30";
    ctx.fillRect(core.x - w / 2, core.y + core.r + 26, w * hpk, 6);
    ctx.restore();
  }

  function drawAllies(ctx, time) {
    for (const a of allies) {
      ctx.save();
      const c = a.hitF > 0 || a.cut > 0 ? "#ffe600" : "#00f0ff";
      glow(ctx, c, 10, a.x, a.y, CFG.ally.r * 3.2);
      ctx.fillStyle = "#06262b";
      ctx.strokeStyle = c;
      ctx.lineWidth = 2;
      tri(ctx, a.x, a.y, CFG.ally.r + 2, a.face);
      ctx.fill();
      ctx.stroke();
      if (a.hp < a.maxHp) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(0,0,0,0.7)";
        ctx.fillRect(a.x - 10, a.y - 17, 20, 3);
        ctx.fillStyle = "#00f0ff";
        ctx.fillRect(a.x - 10, a.y - 17, 20 * clamp(a.hp / a.maxHp, 0, 1), 3);
      }
      ctx.restore();
    }
    ctx.save();
    ctx.fillStyle = "#bff";
    for (const s of ashots) {
      ctx.globalAlpha = 0.9;
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    ctx.restore();
  }

  function drawBoss(ctx, time) {
    if (!B) return;
    // write streams from the nodes to the Core
    for (const nd of nodes) {
      if (!nd.alive || nd.vis <= 0) continue;
      ctx.save();
      ctx.globalAlpha = nd.vis;
      if (bphase === "nodes") {
        ctx.strokeStyle = "rgba(255,59,48,0.45)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 8]);
        ctx.lineDashOffset = -time * 60;
        ctx.beginPath();
        ctx.moveTo(nd.x, nd.y);
        ctx.lineTo(core.x, core.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const hit = nd.hit > 0;
      glow(ctx, "#ff3b30", hit ? 24 : 12, nd.x, nd.y, hit ? 62 : 48);
      ctx.fillStyle = hit ? "#ff9d9d" : "#2a0606";
      ctx.strokeStyle = "#ff3b30";
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.283 + time * 0.8;
        const x = nd.x + Math.cos(a) * 22;
        const y = nd.y + Math.sin(a) * 22;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ff3b30";
      ctx.font = "bold 10px monospace";
      ctx.textAlign = "center";
      ctx.fillText("WRITE", nd.x, nd.y + 4);
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.fillRect(nd.x - 22, nd.y - 34, 44, 5);
      ctx.fillStyle = "#ff3b30";
      ctx.fillRect(nd.x - 22, nd.y - 34, 44 * clamp(nd.hp / nd.maxHp, 0, 1), 5);
      ctx.restore();
    }

    // DELETE LINEs
    const C = CFG.boss;
    for (const L of lines) {
      ctx.save();
      const warn = L.t < C.lineWarn;
      const big = 4000;
      const half = C.lineHalf;
      if (warn) {
        ctx.globalAlpha = 0.25 + 0.25 * Math.sin(time * 24);
        ctx.fillStyle = "#ff3b30";
      } else {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = "#ffffff";
      }
      if (L.axis === "h") ctx.fillRect(M.width / 2 - big / 2, L.pos - (warn ? half : half * 0.6), big, (warn ? half : half * 0.6) * 2);
      else ctx.fillRect(L.pos - (warn ? half : half * 0.6), M.height / 2 - big / 2, (warn ? half : half * 0.6) * 2, big);
      if (warn) {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = "#ff3b30";
        ctx.font = "bold 12px monospace";
        ctx.textAlign = "center";
        if (L.axis === "h") ctx.fillText("DELETE LINE", clamp(player.x, 80, M.width - 80), L.pos - half - 6);
        else ctx.fillText("DELETE LINE", L.pos, clamp(player.y, 40, M.height - 40) - half - 6);
      }
      ctx.restore();
    }

    // NULL POINTERs
    ctx.save();
    for (const o of orbs) {
      glow(ctx, "#ff3b30", 10, o.x, o.y, 22);
      ctx.fillStyle = "#ff3b30";
      ctx.beginPath();
      ctx.arc(o.x, o.y, 7, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = "#000";
      ctx.font = "bold 9px monospace";
      ctx.textAlign = "center";
      ctx.fillText("0", o.x, o.y + 3);
    }
    ctx.restore();

    // the boss body: a terminal window that writes red code
    ctx.save();
    ctx.globalAlpha = B.vis;
    const w = 150;
    const h = 100;
    const x = B.x - w / 2;
    const y = B.y - h / 2;
    const dying = bphase === "dying";
    const jit = dying ? (Math.random() - 0.5) * 8 * Math.min(1, bt / 1.5) : bphase === "exposed" ? (Math.random() - 0.5) * 2 : 0;
    ctx.translate(jit, jit * 0.6);
    glow(ctx, "#ff3b30", B.hit > 0 ? 30 : 16, B.x, B.y, 140);
    ctx.fillStyle = B.hit > 0 ? "#3a0f0f" : "#080202";
    ctx.strokeStyle = "#ff3b30";
    ctx.lineWidth = 3;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ff3b30";
    ctx.fillRect(x, y, w, 16);
    ctx.fillStyle = "#000";
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "left";
    ctx.fillText("OVERWRITE.exe", x + 6, y + 12);
    ctx.fillText("X", x + w - 14, y + 12);
    ctx.fillStyle = "#ff3b30";
    ctx.font = "9px monospace";
    const rows = 6;
    for (let i = 0; i < rows; i++) {
      const row = (Math.floor(time * 6) + i * 7) % 16;
      const len = 6 + ((row * 5 + i * 3) % 14);
      const txt = (row % 2 ? "rm -rf " : "write 0x") + (row * 977 + i * 31).toString(16).slice(0, len > 10 ? 4 : 3);
      ctx.globalAlpha = B.vis * (0.45 + 0.5 * ((i + Math.floor(time * 4)) % 2));
      ctx.fillText("> " + txt, x + 8, y + 32 + i * 11);
    }
    ctx.globalAlpha = B.vis * (Math.sin(time * 8) > 0 ? 1 : 0.2);
    ctx.fillRect(x + 8, y + 32 + rows * 11 - 8, 8, 10);
    // health when exposed
    if (bphase === "exposed") {
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.fillRect(x, y + h + 8, w, 6);
      ctx.fillStyle = "#ff3b30";
      ctx.fillRect(x, y + h + 8, w * clamp(B.hp / B.maxHp, 0, 1), 6);
    }
    ctx.restore();
  }

  function drawFront(ctx, cam, vw, vh, time) {
    if (!running || !M) return;
    drawCore(ctx, time);
    for (const c of cutLines) {
      ctx.save();
      ctx.strokeStyle = "#ffe600";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.x1, c.y1);
      ctx.lineTo(c.x2, c.y2);
      ctx.stroke();
      ctx.restore();
    }
    drawAllies(ctx, time);
    drawBoss(ctx, time);
    ctx.save();
    for (const r of rings) {
      ctx.globalAlpha = Math.max(0, 1 - r.k);
      ctx.strokeStyle = r.c;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, 6.283);
      ctx.stroke();
    }
    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.t * 2.5);
      ctx.fillStyle = s.c;
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
    }
    ctx.restore();
    if (fphase === "blast" || fphase === "white") {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - ringR / 2400);
      ctx.strokeStyle = "#ffffff";
      if (GLOW) {
        ctx.shadowColor = "#39ff14";
        ctx.shadowBlur = 30;
      }
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(core.x, core.y, ringR, 0, 6.283);
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#39ff14";
      ctx.beginPath();
      ctx.arc(core.x, core.y, ringR * 0.96, 0, 6.283);
      ctx.stroke();
      ctx.restore();
    }
  }

  // screen space: the repair bar, ships, boss bars, notices, flashes
  function drawScreen(ctx, vw, vh) {
    if (!running || !M) return;
    const x = 12;
    const w = Math.min(vw * 0.56, 300);
    const y = vh - 44;
    ctx.save();
    ctx.textAlign = "left";
    ctx.font = "bold 11px monospace";
    const showBoss = bphase === "nodes" || bphase === "exposed" || bphase === "intro";
    if (showBoss && bphase !== "intro") {
      ctx.fillStyle = "#ff3b30";
      ctx.fillText(bphase === "nodes" ? "CORE OVERWRITE " + Math.floor(corrupt) + "%   NODES " + aliveNodes() + "/4" : "OVERWRITE EXPOSED", x, y - 6);
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.fillRect(x, y, w, 8);
      ctx.fillStyle = "#ff3b30";
      ctx.fillRect(x, y, w * (bphase === "nodes" ? corrupt / 100 : clamp(B ? B.hp / B.maxHp : 0, 0, 1)), 8);
    } else {
      const p = bphase === "wait" || fphase ? 1 : progress();
      ctx.fillStyle = "#00f0ff";
      ctx.fillText("CORE REPAIR " + Math.floor(p * 100) + "%   SHIPS " + allies.length + "/" + CFG.ally.count + "   x" + repairMul().toFixed(2), x, y - 6);
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.fillRect(x, y, w, 8);
      ctx.fillStyle = "#00f0ff";
      ctx.fillRect(x, y, w * p, 8);
    }
    // little arrow to the Core when it is off screen
    const dxc = core.x - cam.x;
    const dyc = core.y - cam.y;
    if (Math.abs(dxc) > vw / 2 - 20 || Math.abs(dyc) > vh / 2 - 20) {
      const a = Math.atan2(dyc, dxc);
      const ex = vw / 2 + Math.cos(a) * (Math.min(vw, vh) / 2 - 36);
      const ey = vh / 2 + Math.sin(a) * (Math.min(vw, vh) / 2 - 36);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(a);
      ctx.fillStyle = "#39ff14";
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-6, -7);
      ctx.lineTo(-6, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    ctx.save();
    ctx.textAlign = "center";
    if (notice.t > 0) {
      ctx.globalAlpha = Math.min(1, notice.t * 2);
      ctx.fillStyle = notice.c;
      ctx.font = "bold 14px monospace";
      ctx.fillText(notice.text, vw / 2, 150);
    }
    if (bphase === "intro") {
      const full = "OVERWRITE.exe";
      const sub = "ATTEMPTING TO REWRITE THE CORE...";
      ctx.fillStyle = "#ff3b30";
      ctx.font = "bold 22px monospace";
      ctx.fillText(full.slice(0, Math.floor(full.length * typed)), vw / 2, vh * 0.28);
      ctx.font = "bold 11px monospace";
      ctx.fillText(sub.slice(0, Math.floor(sub.length * clamp(typed * 1.4 - 0.2, 0, 1))), vw / 2, vh * 0.28 + 20);
      ctx.globalAlpha = 0.07;
      ctx.fillStyle = "#ff0000";
      for (let i = 0; i < 6; i++) ctx.fillRect(0, Math.random() * vh, vw, 2 + Math.random() * 5);
    }
    if (lost > 0) {
      ctx.globalAlpha = Math.min(0.55, lost * 0.3);
      ctx.fillStyle = "#400";
      ctx.fillRect(0, 0, vw, vh);
    }
    if (flashT > 0) {
      ctx.globalAlpha = Math.min(0.6, flashT);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, vw, vh);
    }
    if (fphase === "white" || white > 0) {
      ctx.globalAlpha = white;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, vw, vh);
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ pictures for the sandbox card
  function pic() {
    const cv = document.createElement("canvas");
    cv.className = "sbx-pic";
    cv.width = 96;
    cv.height = 96;
    const g = cv.getContext("2d");
    g.shadowColor = "#ff3b30";
    g.shadowBlur = 10;
    g.fillStyle = "#080202";
    g.strokeStyle = "#ff3b30";
    g.lineWidth = 3;
    g.fillRect(12, 22, 72, 52);
    g.strokeRect(12, 22, 72, 52);
    g.shadowBlur = 0;
    g.fillStyle = "#ff3b30";
    g.fillRect(12, 22, 72, 10);
    g.font = "bold 8px monospace";
    g.fillText("> rm -rf core", 18, 46);
    g.fillText("> write 0x0", 18, 58);
    g.fillRect(18, 62, 6, 8);
    return cv;
  }

  return {
    CFG: CFG,
    PLAN: PLAN,
    PAY: PAY,
    KINDS: KINDS,
    begin: begin,
    end: end,
    reset: reset,
    tick: tick,
    update: update,
    owns: owns,
    drops: drops,
    step: step,
    draw: draw,
    spawnEnemy: spawnEnemy,
    drawBack: drawBack,
    drawFront: drawFront,
    drawScreen: drawScreen,
    startFinale: startFinale,
    sandboxBoss: sandboxBoss,
    pic: pic,
    active: bossActive,
    frozen: isFrozen,
    cameraOwned: cameraOwned,
    updateCamera: updateCamera,
    target: target,
    bulletHit: bulletHit,
    shake() {
      if (shakeT <= 0) return null;
      const a = Math.min(1, shakeT * 2) * (fphase === "blast" ? 9 : 4);
      return { x: (Math.random() - 0.5) * a, y: (Math.random() - 0.5) * a };
    },
    bossMusic() {
      return bphase === "intro" || bphase === "nodes" || bphase === "exposed";
    },
    label() {
      if (bphase === "nodes") return "CORE OVERWRITE " + Math.floor(corrupt) + "%";
      if (bphase === "exposed") return "OVERWRITE EXPOSED";
      const p = bphase === "wait" || fphase ? 100 : Math.floor(progress() * 100);
      return "CORE REPAIR " + p + "%";
    },
    get core() {
      return core;
    },
    get phase() {
      return bphase;
    },
    get lost() {
      return lost > 0;
    },
    // for tests
    _state() {
      return { phase: bphase, fphase: fphase, corrupt: corrupt, nodes: aliveNodes(), allies: allies.length, core: core.hp, boss: B && B.hp, mul: repairMul() };
    },
    _allies() {
      return allies;
    },
    _bossPos() {
      return B ? { x: B.x, y: B.y } : { x: 0, y: 0 };
    }
  };
})();

// ===== RaidBoss: the dispatcher of src/euclid-boss.js learns OVERWRITE =====
// (this file is loaded after euclid-boss.js; every method falls back to the old behaviour for the other bosses)
(function () {
  if (typeof RaidBoss === "undefined") return;
  const old = {};
  for (const k of Object.keys(RaidBoss)) old[k] = RaidBoss[k];
  const mine = () => typeof Raid !== "undefined" && Raid.def && Raid.def.boss === "overwrite";
  const on = () => CoreBay.active();
  RaidBoss.reset = function () {
    old.reset();
    CoreBay.reset();
  };
  RaidBoss.begin = function () {
    if (mine()) CoreBay.startFinale();
    else old.begin();
  };
  RaidBoss.name = function () {
    return on() ? "OVERWRITE" : old.name();
  };
  RaidBoss.active = function () {
    return on() || old.active();
  };
  RaidBoss.frozen = function () {
    return CoreBay.frozen() || old.frozen();
  };
  RaidBoss.cameraOwned = function () {
    return CoreBay.cameraOwned() || old.cameraOwned();
  };
  RaidBoss.bossMusic = function () {
    return CoreBay.bossMusic() || old.bossMusic();
  };
  RaidBoss.updateCamera = function (dt, cam) {
    if (CoreBay.cameraOwned()) CoreBay.updateCamera(dt, cam);
    else old.updateCamera(dt, cam);
  };
  RaidBoss.update = function (dt) {
    if (on()) CoreBay.update(dt);
    else old.update(dt);
  };
  RaidBoss.target = function () {
    return on() ? CoreBay.target() : old.target();
  };
  RaidBoss.bulletHit = function (bl) {
    return on() ? CoreBay.bulletHit(bl) : old.bulletHit(bl);
  };
  RaidBoss.shake = function () {
    return CoreBay.shake() || old.shake();
  };
})();
