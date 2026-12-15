// ===== RAIDS (real game) =====
// A raid = a map (src/maps.js) + waves + an entry cinematic. main.js calls into this file; this file
// holds everything that is specific to raids so the tutorial code stays untouched.
//
// Raid ids:  "ch1-s1" = Chapter 1 (Regular Internet), stage 1 (The First Raid), map Sloume-A, waves 1-6, then the boss THE-WORM (src/worm.js).
// To add a raid: add an entry to RAIDS below (map id, title lines, wave rules).
//
// What it does (called from main.js):
//   Raid.begin(id, opts)          start a raid (opts.skipIntro = retry after game over)
//   Raid.tick(dt)                 timers (ripples, title, flash)           every frame
//   Raid.introActive()/updateIntro the opening cinematic (the ship breaks through the neon wall)
//   Raid.updateCamera / collide    camera follows the ship inside the map; walls stop ship and enemies
//   Raid.hitsWall / blocked        bullets die on walls; the ship does not shoot at enemies behind walls
//   Raid.spawnPos / steerDir       enemies appear at the map spawns and slide around the walls
//   Raid.maxBugs / spawnGap / pickTier / specialTick   the wave rules
//   Raid.stepLink / drawLink       the new enemy: MISLEADING LINK
//   Raid.drawWorld / drawScreen    the neon map, the ripple, the title
const Raid = (function () {
  // ------------------------------------------------------------------ raid list
  // Wave rules (t = seconds into the wave, a wave lasts 60 s). Every wave is a bit harder than the one before.
  // Every 2 waves something new comes in while something old is turned down, so the screen never fills up:
  //   waves 1-2  bugs, misleading links, pop-ups, glitches
  //   wave 3     NEW: SENTRY.   Fewer small bugs, fewer pop-ups.
  //   wave 6     the last wave. When its counter ends nobody is cleared: the boss scene starts (src/worm.js).
  //   waves 4-6  it gets crazy: many more bugs (bigger ones), fast, several sentries, link packs, 3-4 glitches.
  //              Pop-ups are gone from wave 5, small bugs almost gone.
  const RAIDS = {
    "ch1-s1": {
      id: "ch1-s1",
      chapter: 1,
      stage: 1,
      chapterName: "Regular Internet",
      stageName: "The First Raid",
      mapId: "sloume-a",
      title: ["Chapter 1: Regular Internet", "...The First Raid"],
      lastWave: 6,
      boss: "the-worm",
      bossName: "THE-WORM",
      waves: {
        1: {
          banner: "WAVE 1",
          speed: 1.0,
          maxBugs: (t) => Math.min(14, 4 + Math.floor(t / 10)),
          gap: (t) => Math.max(0.7, 1.6 - t * 0.01),
          tiers: [0.6, 0.35, 0.05], // small, medium, big bugs
          specials: [
            { kind: "link", from: 8, gap: [4, 6], cap: (t) => Math.min(3, 1 + Math.floor(t / 20)) },
            { kind: "popup", from: 15, gap: [16, 22], cap: () => 1 },
            { kind: "glitch", from: 30, gap: [18, 26], cap: () => 1 }
          ]
        },
        2: {
          banner: "WAVE 2",
          speed: 1.06,
          maxBugs: (t) => Math.min(16, 6 + Math.floor(t / 10)),
          gap: (t) => Math.max(0.6, 1.4 - t * 0.01),
          tiers: [0.5, 0.4, 0.1],
          specials: [
            { kind: "link", from: 5, gap: [4, 6], cap: (t) => Math.min(3, 1 + Math.floor(t / 20)) },
            { kind: "popup", from: 10, gap: [14, 20], cap: () => 1 },
            { kind: "glitch", from: 20, gap: [16, 22], cap: () => 1 }
          ]
        },
        3: {
          banner: "WAVE 3 - NEW: SENTRY",
          speed: 1.1,
          maxBugs: (t) => Math.min(13, 5 + Math.floor(t / 10)),
          gap: (t) => Math.max(0.6, 1.3 - t * 0.01),
          tiers: [0.35, 0.45, 0.2],
          specials: [
            { kind: "sentry", from: 6, gap: [12, 16], cap: () => 1 },
            { kind: "link", from: 5, gap: [4, 6], cap: (t) => Math.min(3, 2 + Math.floor(t / 30)) },
            { kind: "popup", from: 25, gap: [22, 30], cap: () => 1 },
            { kind: "glitch", from: 20, gap: [16, 22], cap: () => 1 }
          ]
        },
        4: {
          banner: "WAVE 4 - SURGE",
          speed: 1.25,
          maxBugs: (t) => Math.min(20, 9 + Math.floor(t / 8)),
          gap: (t) => Math.max(0.4, 0.9 - t * 0.008),
          tiers: [0.2, 0.4, 0.4],
          specials: [
            { kind: "sentry", from: 2, gap: [7, 10], cap: (t) => Math.min(3, 2 + Math.floor(t / 30)) },
            { kind: "link", from: 2, gap: [2.5, 4], cap: (t) => Math.min(5, 3 + Math.floor(t / 20)) },
            { kind: "popup", from: 10, gap: [14, 20], cap: () => 2 },
            { kind: "glitch", from: 8, gap: [10, 15], cap: () => 3 }
          ]
        },
        5: {
          banner: "WAVE 5 - CROSSFIRE",
          speed: 1.35,
          maxBugs: (t) => Math.min(23, 10 + Math.floor(t / 7)),
          gap: (t) => Math.max(0.35, 0.8 - t * 0.008),
          tiers: [0.1, 0.4, 0.5],
          specials: [
            { kind: "sentry", from: 2, gap: [6, 9], cap: (t) => Math.min(4, 3 + Math.floor(t / 30)) },
            { kind: "link", from: 2, gap: [2, 3.5], cap: (t) => Math.min(6, 3 + Math.floor(t / 15)) },
            { kind: "glitch", from: 6, gap: [9, 14], cap: () => 3 }
          ]
        },
        6: {
          banner: "WAVE 6 - MELTDOWN",
          speed: 1.45,
          maxBugs: (t) => Math.min(26, 12 + Math.floor(t / 6)),
          gap: (t) => Math.max(0.3, 0.7 - t * 0.008),
          tiers: [0.05, 0.35, 0.6],
          specials: [
            { kind: "sentry", from: 2, gap: [5, 8], cap: () => 4 },
            { kind: "link", from: 2, gap: [2, 3], cap: (t) => Math.min(7, 4 + Math.floor(t / 15)) },
            { kind: "glitch", from: 5, gap: [8, 12], cap: () => 4 }
          ]
        }
      }
    }
  };

  // Chapter 1, stage 2: SURVIVAL. One long "wave" of 5 minutes (duration, in seconds). There are no normal bugs:
  // walls of the map open and the new enemies of src/euclid.js come out. When the time is up the boss EUCLID will
  // come (the boss EUCLID: src/euclid-boss.js). After the fight the raid ends.
  RAIDS["ch1-s2"] = {
    id: "ch1-s2",
    chapter: 1,
    stage: 2,
    chapterName: "Regular Internet",
    stageName: "Euclid's Rage",
    mapId: "euclids-rage",
    title: ["Chapter 1: Regular Internet", "...Euclid's Rage"],
    lastWave: 1,
    boss: "euclid",
    bossName: "EUCLID",
    survival: true,
    duration: 300,
    // chance that a kill pays DOUBLE krept: +5% every 30 s of the raid (50% at the end)
    bonus: (wave, t) => Math.min(0.5, Math.floor(t / 30) * 0.05),
    waves: {
      1: { banner: "SURVIVE 5:00", speed: 1.0, maxBugs: () => 0, gap: () => 999, tiers: [1, 0, 0], specials: [] }
    }
  };
  // Chapter 1, stage 3: DEFEND THE CORE. One long "wave" (duration = seconds of repair at x1.0 speed). No normal bugs:
  // src/corebay.js sends its own enemies. The repair speed changes with the ships alive, so the real time differs.
  // The boss OVERWRITE comes at 82% of the repair; when it falls the Core fires the shockwave and the raid ends.
  RAIDS["ch1-s3"] = {
    id: "ch1-s3",
    chapter: 1,
    stage: 3,
    chapterName: "Regular Internet",
    stageName: "Core-Bay",
    mapId: "core-bay",
    title: ["Chapter 1: Regular Internet", "...Core-Bay"],
    lastWave: 1,
    boss: "overwrite",
    bossName: "OVERWRITE",
    survival: true,
    corebay: true,
    duration: 270,
    blurb: "DEFEND THE CORE: protect it and the small repair ships until the repair is complete. Then the boss: OVERWRITE.",
    // chance that a kill pays DOUBLE krept: +5% every 25 s of repair (60% at the end)
    bonus: (wave, t) => Math.min(0.6, Math.floor(t / 25) * 0.05),
    waves: {
      1: { banner: "DEFEND THE CORE", speed: 1.0, maxBugs: () => 0, gap: () => 999, tiers: [1, 0, 0], specials: [] }
    }
  };
  // Chapter 1, stage 4: THE DYING DISK. No enemies, no UI: only the joystick. src/disk.js builds a new round maze every run,
  // keeps its own clock (20:00, HACKER 15:00, then 5:00 to escape) and ends the raid itself. "duration" is only a huge
  // number so that the normal wave timer never ends the raid.
  RAIDS["ch1-s4"] = {
    id: "ch1-s4",
    chapter: 1,
    stage: 4,
    chapterName: "Regular Internet",
    stageName: "Dying Disk",
    mapId: "dying-disk",
    title: ["Chapter 1: Regular Internet", "...Dying Disk"],
    lastWave: 1,
    boss: null,
    disk: true,
    duration: 99999,
    doneText: "file recovered",
    blurb: "NO COMBAT. An old disk is dying: find ONE file in a huge maze before time runs out (20 min, HACKER 15 min), then escape in 5 min while it collapses. Reward: 20,000 krept.",
    waves: {
      1: { banner: "FIND THE FILE", speed: 1.0, maxBugs: () => 0, gap: () => 999, tiers: [1, 0, 0], specials: [] }
    }
  };
  // Chapter 1, stage 5: THE-HAKER, the last fight of the demo. One "wave" of \"duration\" seconds: the SWARM (src/haker.js sends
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
    blurb: "THE HALL OF THE HAKER: a huge swarm of simple shapes, then the boss THE-HAKER (\"Spritev\"). One difficulty. Reward: 200,000 krept.",
    bonus: (wave, t) => Math.min(0.5, Math.floor(t / 10) * 0.05),
    waves: {
      1: { banner: "THE SWARM", speed: 1.0, maxBugs: () => 0, gap: () => 999, tiers: [1, 0, 0], specials: [] }
    }
  };
  // Raid 1: every wave adds +10% chance of double krept (wave 1 = 0%, wave 6 = 50%)
  RAIDS["ch1-s1"].bonus = (wave) => Math.min(0.5, (wave - 1) * 0.1);

  // ------------------------------------------------------------------ state
  let active = false;
  let cur = null; // the raid definition
  let M = null; // the map
  let id = null;
  let intro = null;
  let onIntroDone = null;
  let wallT = -1; // seconds since the ship pierced the wall (-1 = not yet)
  let contactX = 0;
  let flash = 0;
  let titleT = -1;
  let blend = 0;
  let ship = { x: 0, y: 0, v: 0 };
  let shots = []; // sentry bullets
  const timers = {};

  // cinematic timing (seconds) and distances (pixels)
  const T_IDLE = 1.0;
  const T_RUN = 0.9;
  const T_SETTLE = 0.5;
  const T_HOLD = 0.6;
  const SPAWN_BELOW = 260;
  const IDLE_DRIFT = 40;
  const RUN_FROM = SPAWN_BELOW - IDLE_DRIFT;

  const TITLE_TYPE = 1.4;
  const TITLE_HOLD = 3.0;
  const TITLE_FADE = 0.8;

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function rules(wave) {
    return cur.waves[wave] || cur.waves[cur.lastWave];
  }

  // ------------------------------------------------------------------ start / stop
  function begin(raidId, opts) {
    opts = opts || {};
    cur = RAIDS[raidId];
    if (!cur) return false;
    M = GameMaps.get(cur.mapId);
    if (!M) return false;
    id = raidId;
    // the boss breaks the centre box for good: every start gets all the walls back
    if (!M.allWalls) M.allWalls = M.walls.slice();
    M.walls = M.allWalls.slice();
    for (const w of M.walls) w.hidden = false;
    active = true;
    wallT = -1;
    flash = 0;
    titleT = -1;
    blend = 0;
    intro = opts.skipIntro ? null : cur.disk ? { t: 0, hit: true, disk: true } : { t: 0, hit: false };
    onIntroDone = opts.onIntroDone || null;
    ship = { x: 0, y: 0, v: 0 };
    timers.link = 0;
    timers.popup = 0;
    timers.glitch = 0;
    timers.sentry = 0;
    shots = [];
    if (cur.survival && !cur.corebay && !cur.haker && typeof Euclid !== "undefined") Euclid.begin(M);
    if (cur.corebay && typeof CoreBay !== "undefined") CoreBay.begin(M);
    if (cur.disk && typeof DiskMaze !== "undefined") DiskMaze.begin(M);
    if (cur.haker && typeof Haker !== "undefined") Haker.begin(M);
    return true;
  }

  function end() {
    if (typeof Euclid !== "undefined") Euclid.end();
    if (typeof CoreBay !== "undefined") CoreBay.end();
    if (typeof DiskMaze !== "undefined") DiskMaze.end();
    if (typeof Haker !== "undefined") Haker.end();
    active = false;
    intro = null;
    cur = null;
    M = null;
    id = null;
    wallT = -1;
    titleT = -1;
    flash = 0;
    shots = [];
  }

  function placePlayer(player, cam, vw, vh) {
    if (intro && !(cur && cur.disk)) {
      player.x = M.entry.x;
      player.y = M.height + SPAWN_BELOW;
      player.angle = 0;
      cam.x = M.entry.x;
      cam.y = M.height + 110;
    } else {
      player.x = M.start.x;
      player.y = M.start.y;
      player.angle = 0;
      cam.x = camAxis(player.x, vw, M.width);
      cam.y = camAxis(player.y, vh, M.height);
    }
  }

  // ------------------------------------------------------------------ camera
  function camAxis(p, view, size) {
    if (size <= view) return size / 2;
    return clamp(p, view / 2, size - view / 2);
  }

  function updateCamera(dt, player, cam, vw, vh) {
    const tx = camAxis(player.x, vw, M.width);
    const ty = camAxis(player.y, vh, M.height);
    if (blend > 0) {
      blend -= dt;
      const k = Math.min(1, dt * 6);
      cam.x += (tx - cam.x) * k;
      cam.y += (ty - cam.y) * k;
    } else {
      cam.x = tx;
      cam.y = ty;
    }
  }

  // ------------------------------------------------------------------ opening cinematic
  function introActive() {
    return active && intro !== null;
  }

  function contact(x, y) {
    contactX = x;
    wallT = 0;
    flash = 0.3;
    titleT = 0;
    if (navigator.vibrate) navigator.vibrate([40, 25, 80]);
  }

  function updateIntro(dt, player, cam, vw, vh) {
    const it = intro;
    if (!it) return;
    if (it.disk) {
      DiskMaze.updateIntro(dt, it, player, cam, vw, vh, () => {
        intro = null;
        blend = 0;
        ship.v = 0;
        if (onIntroDone) onIntroDone();
      });
      return;
    }
    it.t += dt;
    const t = it.t;
    const H = M.height;
    const a = (2 * RUN_FROM) / (T_RUN * T_RUN);
    const v = a * T_RUN;
    const dec = v / T_SETTLE;
    let y;
    let speed = 0;
    if (t < T_IDLE) {
      const k = t / T_IDLE;
      y = H + SPAWN_BELOW - IDLE_DRIFT * k * (2 - k);
    } else if (t < T_IDLE + T_RUN) {
      const s = t - T_IDLE;
      y = H + RUN_FROM - 0.5 * a * s * s;
      speed = a * s;
    } else if (t < T_IDLE + T_RUN + T_SETTLE) {
      const s = t - T_IDLE - T_RUN;
      y = H - (v * s - 0.5 * dec * s * s);
      speed = v - dec * s;
    } else {
      y = H - (v * T_SETTLE) / 2;
    }
    player.x = M.entry.x;
    player.y = y;
    player.angle = 0;
    ship.x = player.x;
    ship.y = y;
    ship.v = speed;

    if (!it.hit && t >= T_IDLE + T_RUN) {
      it.hit = true;
      contact(M.entry.x, H);
    }

    if (!it.hit) {
      cam.x = M.entry.x;
      cam.y = H + 110;
    } else {
      const k = Math.min(1, dt * 2.5);
      cam.x += (camAxis(player.x, vw, M.width) - cam.x) * k;
      cam.y += (camAxis(player.y, vh, M.height) - cam.y) * k;
    }

    if (t >= T_IDLE + T_RUN + T_SETTLE + T_HOLD) {
      intro = null;
      blend = 1.2;
      ship.v = 0;
      if (onIntroDone) onIntroDone();
    }
  }

  function tick(dt) {
    if (wallT >= 0) wallT += dt;
    if (flash > 0) flash = Math.max(0, flash - dt);
    if (titleT >= 0) {
      titleT += dt;
      if (titleT > TITLE_TYPE + TITLE_HOLD + TITLE_FADE) titleT = -1;
    }
    if (cur && cur.survival && !cur.corebay && !cur.haker && typeof Euclid !== "undefined") Euclid.tick(dt, intro !== null);
    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.tick(dt, intro !== null);
    if (cur && cur.disk && typeof DiskMaze !== "undefined") DiskMaze.tick(dt, intro !== null);
    if (cur && cur.haker && typeof Haker !== "undefined") Haker.tick(dt, intro !== null);
    updateShots(dt);
  }

  // ------------------------------------------------------------------ walls
  // push a round object (x, y, radius rad) out of the map border and out of every wall
  function collide(o, rad) {
    if (cur && cur.disk && typeof DiskMaze !== "undefined") {
      DiskMaze.collide(o, rad || o.r || 10);
      return;
    }
    const R = rad || o.r || 10;
    for (let pass = 0; pass < 2; pass++) {
      o.x = clamp(o.x, R, M.width - R);
      o.y = clamp(o.y, R, M.height - R);
      for (const w of M.walls) {
        if (w.t === "circle") {
          let dx = o.x - w.x;
          let dy = o.y - w.y;
          let d = Math.hypot(dx, dy);
          const min = w.r + R;
          if (d < min) {
            if (d < 0.001) {
              dx = 1;
              dy = 0;
              d = 1;
            }
            o.x = w.x + (dx / d) * min;
            o.y = w.y + (dy / d) * min;
          }
        } else {
          const cx = clamp(o.x, w.x, w.x + w.w);
          const cy = clamp(o.y, w.y, w.y + w.h);
          const dx = o.x - cx;
          const dy = o.y - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 < R * R) {
            if (d2 > 0.0001) {
              const d = Math.sqrt(d2);
              o.x = cx + (dx / d) * R;
              o.y = cy + (dy / d) * R;
            } else {
              const l = o.x - w.x;
              const r = w.x + w.w - o.x;
              const t = o.y - w.y;
              const b = w.y + w.h - o.y;
              const m = Math.min(l, r, t, b);
              if (m === l) o.x = w.x - R;
              else if (m === r) o.x = w.x + w.w + R;
              else if (m === t) o.y = w.y - R;
              else o.y = w.y + w.h + R;
            }
          }
        }
      }
    }
  }

  // does the segment (x1,y1)-(x2,y2) touch this wall (made bigger by pad)?
  function segHitsWall(w, x1, y1, x2, y2, pad) {
    if (w.t === "circle") {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len2 = dx * dx + dy * dy;
      let t = len2 > 0 ? ((w.x - x1) * dx + (w.y - y1) * dy) / len2 : 0;
      t = clamp(t, 0, 1);
      return Math.hypot(w.x - (x1 + t * dx), w.y - (y1 + t * dy)) < w.r + pad;
    }
    let t0 = 0;
    let t1 = 1;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const p = [-dx, dx, -dy, dy];
    const q = [x1 - (w.x - pad), w.x + w.w + pad - x1, y1 - (w.y - pad), w.y + w.h + pad - y1];
    for (let i = 0; i < 4; i++) {
      if (p[i] === 0) {
        if (q[i] < 0) return false;
      } else {
        const r = q[i] / p[i];
        if (p[i] < 0) {
          if (r > t1) return false;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return false;
          if (r < t1) t1 = r;
        }
      }
    }
    return true;
  }

  function firstBlocker(x1, y1, x2, y2, pad) {
    for (const w of M.walls) {
      if (segHitsWall(w, x1, y1, x2, y2, pad)) return w;
    }
    return null;
  }

  // a bullet that goes from (x1,y1) to (x2,y2) dies on a wall or on the map border
  function hitsWall(x1, y1, x2, y2) {
    if (x2 < 0 || y2 < 0 || x2 > M.width || y2 > M.height) return true;
    return firstBlocker(x1, y1, x2, y2, 0) !== null;
  }

  // is there a wall between the two points?
  function blocked(x1, y1, x2, y2) {
    return firstBlocker(x1, y1, x2, y2, 0) !== null;
  }

  // enemies chase the ship; when a wall is in the way they slide around it (each picks a side once)
  function steerDir(b, ux, uy, px, py) {
    const w = firstBlocker(b.x, b.y, px, py, (b.r || 8) * 0.8);
    if (!w) return { x: ux, y: uy };
    const cx = w.t === "circle" ? w.x : w.x + w.w / 2;
    const cy = w.t === "circle" ? w.y : w.y + w.h / 2;
    if (!b.side) b.side = Math.random() < 0.5 ? -1 : 1;
    let tx = (cy - b.y) * b.side;
    let ty = -(cx - b.x) * b.side;
    const tl = Math.hypot(tx, ty) || 1;
    tx = tx / tl + ux * 0.35;
    ty = ty / tl + uy * 0.35;
    const l = Math.hypot(tx, ty) || 1;
    return { x: tx / l, y: ty / l };
  }

  // ------------------------------------------------------------------ waves
  // the number includes the specials that are alive, so a sentry never takes the place of a bug
  function maxBugs(wave, t) {
    let specials = 0;
    for (const b of bugs) if (b.kind && b.kind !== "bug") specials++;
    return rules(wave).maxBugs(t) + specials;
  }

  function speedMul(wave) {
    return rules(wave).speed || 1;
  }

  function bannerText(wave) {
    return rules(wave).banner || "WAVE " + wave;
  }

  function spawnGap(wave, t) {
    return rules(wave).gap(t);
  }

  function pickTier(wave) {
    const tr = rules(wave).tiers;
    const r = Math.random();
    if (r < tr[0]) return 0;
    if (r < tr[0] + tr[1]) return 1;
    return 2;
  }

  function lastWave(wave) {
    return wave >= cur.lastWave;
  }

  // where a new enemy appears: one of the map spawns that is not on the screen and not close to the ship
  function spawnPos(player, cam, vw, vh) {
    const list = [];
    for (const s of M.spawns) {
      const off = Math.abs(s.x - cam.x) > vw / 2 + 30 || Math.abs(s.y - cam.y) > vh / 2 + 30;
      if (off && Math.hypot(s.x - player.x, s.y - player.y) > 450) list.push(s);
    }
    let s;
    if (list.length) {
      s = list[Math.floor(Math.random() * list.length)];
    } else {
      s = M.spawns[0];
      let best = -1;
      for (const c of M.spawns) {
        const d = Math.hypot(c.x - player.x, c.y - player.y);
        if (d > best) {
          best = d;
          s = c;
        }
      }
    }
    const p = { x: s.x + (Math.random() - 0.5) * 60, y: s.y + (Math.random() - 0.5) * 60 };
    collide(p, 24);
    return p;
  }

  // glitch / pop-up / link spawn rules of the current wave (main.js calls this instead of its own)
  function specialTick(dt) {
    if (!waveSpawning) return;
    const t = waveTime;
    for (const s of rules(wave).specials) {
      if (t < s.from) continue;
      timers[s.kind] -= dt;
      if (timers[s.kind] > 0) continue;
      let alive = 0;
      for (const b of bugs) if (b.kind === s.kind) alive++;
      if (alive < s.cap(t)) {
        if (s.kind === "link") spawnLink();
        else if (s.kind === "sentry") spawnSentry();
        else spawnSpecial(s.kind);
      }
      timers[s.kind] = s.gap[0] + Math.random() * (s.gap[1] - s.gap[0]);
    }
  }

  // ------------------------------------------------------------------ MISLEADING LINK
  // fast, dodges bullets that are aimed at it, very weak. A touch hurts (5-12% RAM) and slows the ship,
  // then it backs off (1.5 s before it can hurt again). With the overclock ON it can not touch the ship.
  const LINK = { hp: 10, r: 14, speed: [190, 230], dmgMin: 5, dmgMax: 12, hitCd: 1.5, slow: 2.0 };
  const LINK_DROPS = [[1, 0.75], [2, 0.25]];
  const LINK_TEXTS = ["free-gift", "click.me", "WIN!!.exe", "pic.zip"];

  function makeLinkSprite(text) {
    const c = document.createElement("canvas");
    c.width = 52;
    c.height = 15;
    const g = c.getContext("2d");
    g.fillStyle = "#0a1633";
    g.fillRect(0, 0, 52, 15);
    g.strokeStyle = "#3d8bff";
    g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, 51, 14);
    g.fillStyle = "#6cb0ff";
    g.font = "bold 8px monospace";
    g.textAlign = "center";
    g.fillText(text, 26, 10);
    const w = g.measureText(text).width;
    g.fillRect(Math.round(26 - w / 2), 12, Math.round(w), 1);
    return c;
  }
  const LINK_SPRITES = LINK_TEXTS.map(makeLinkSprite);

  function spawnLink() {
    const p = spawnPos(player, cam, width, height);
    bugs.push({
      kind: "link",
      x: p.x,
      y: p.y,
      r: LINK.r,
      hp: LINK.hp,
      maxHp: LINK.hp,
      speed: LINK.speed[0] + Math.random() * (LINK.speed[1] - LINK.speed[0]),
      damage: 0,
      tier: 0,
      phase: Math.random() * 6.283,
      color: "#3d8bff",
      sprite: LINK_SPRITES[Math.floor(Math.random() * LINK_SPRITES.length)],
      dodgeT: 0,
      dodgeCd: 0,
      dodgeX: 0,
      dodgeY: 0,
      hitCd: 0,
      retreatT: 0,
      dead: false
    });
  }

  function linkFloat(b, text, color) {
    if (floats.length < 40) floats.push({ x: b.x, y: b.y - 12, text: text, t: 0.9, c: color });
  }

  function stepLink(b, dt, dx, dy, dist) {
    b.hitCd = Math.max(0, b.hitCd - dt);
    b.dodgeCd = Math.max(0, b.dodgeCd - dt);

    // a bullet that would hit it: sidestep (only when it is really aimed at the link, then a short rest)
    if (b.dodgeT <= 0 && b.dodgeCd <= 0 && b.retreatT <= 0) {
      for (const bl of bullets) {
        const sp = Math.hypot(bl.vx, bl.vy) || 1;
        const ux = bl.vx / sp;
        const uy = bl.vy / sp;
        const rx = b.x - bl.x;
        const ry = b.y - bl.y;
        const along = rx * ux + ry * uy;
        if (along < 10 || along > 150) continue;
        const perp = rx * -uy + ry * ux;
        if (Math.abs(perp) < b.r + 16) {
          const side = perp >= 0 ? 1 : -1;
          b.dodgeX = -uy * side;
          b.dodgeY = ux * side;
          b.dodgeT = 0.26;
          b.dodgeCd = 1.3;
          break;
        }
      }
    }

    let vx;
    let vy;
    if (b.retreatT > 0) {
      b.retreatT -= dt;
      vx = (-dx / dist) * b.speed * 0.9;
      vy = (-dy / dist) * b.speed * 0.9;
    } else if (b.dodgeT > 0) {
      b.dodgeT -= dt;
      vx = b.dodgeX * b.speed * 2.4;
      vy = b.dodgeY * b.speed * 2.4;
    } else {
      const s = steerDir(b, dx / dist, dy / dist, player.x, player.y);
      const zig = Math.sin(elapsed * 5 + b.phase) * 0.6;
      vx = (s.x - s.y * zig) * b.speed;
      vy = (s.y + s.x * zig) * b.speed;
    }
    b.x += vx * dt;
    b.y += vy * dt;
    collide(b, b.r);

    if (b.hitCd <= 0 && dist < b.r + PLAYER_HIT_R) {
      if (Hardware.oc.state === "on") {
        // the overclock is faster than the link: it can not touch the ship
        b.hitCd = 0.8;
        b.retreatT = 0.5;
        impact(b.x, b.y, "#39ff14", 8);
        linkFloat(b, "BLOCKED", "#39ff14");
      } else {
        const amount = LINK.dmgMin + Math.random() * (LINK.dmgMax - LINK.dmgMin);
        hurt(amount);
        slowTime = LINK.slow;
        b.hitCd = LINK.hitCd;
        b.retreatT = 0.9;
        impact(b.x, b.y, "#3d8bff", 10);
        linkFloat(b, "SLOWED", "#6cb0ff");
      }
    }
  }

  function drawLink(ctx, b) {
    const spr = b.sprite;
    const x = Math.round(b.x - 26);
    const y = Math.round(b.y - 7);
    if (b.dodgeT > 0) {
      ctx.globalAlpha = 0.28;
      ctx.drawImage(spr, Math.round(x - b.dodgeX * 16), Math.round(y - b.dodgeY * 16));
      ctx.globalAlpha = 0.14;
      ctx.drawImage(spr, Math.round(x - b.dodgeX * 32), Math.round(y - b.dodgeY * 32));
    }
    ctx.globalAlpha = b.hitCd > 0 || b.retreatT > 0 ? 0.55 : 1;
    ctx.drawImage(spr, x + Math.round(Math.sin(elapsed * 40 + b.phase) * 0.8), y);
    if (b.hitCd <= 0 && b.retreatT <= 0 && Math.sin(elapsed * 12 + b.phase) > 0.7) {
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = "#ff3b30";
      ctx.fillRect(x + 4, y + 12, 44, 1);
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ SENTRY (chapter 1 enemy)
  // A slow four-legged walker. It stays far from the ship (and runs away when the ship comes close),
  // aims a laser at the ship for 5 seconds (the laser follows the ship), then fires one very fast shot at the
  // place where the ship was when the timer ended. Hits for 15% RAM. It aims from ANY distance, even from
  // the other end of the map, as long as nothing is between it and the ship: a wall breaks the laser.
  const SENTRY = {
    hp: 100,
    r: 22,
    walk: 55, // walking speed (only used to find a clear line to the ship)
    flee: 95, // run-away speed
    near: 200, // closer than this: it runs away
    aim: 5, // laser time
    shotSpeed: 1300,
    damage: 15,
    reload: 2.8
  };
  const SENTRY_DROPS = [[3, 0.5], [4, 0.35], [5, 0.15]];

  function spawnSentry() {
    const p = spawnPos(player, cam, width, height);
    bugs.push({
      kind: "sentry",
      x: p.x,
      y: p.y,
      r: SENTRY.r,
      hp: SENTRY.hp,
      maxHp: SENTRY.hp,
      speed: SENTRY.walk,
      damage: 0,
      tier: 0,
      phase: Math.random() * 6.283,
      color: "#ff5a3c",
      state: "move",
      aimT: 0,
      cd: 2 + Math.random() * 3,
      walk: 0,
      flash: 0,
      side: Math.random() < 0.5 ? -1 : 1,
      dead: false
    });
  }

  function stepSentry(b, dt, dx, dy, dist) {
    const ux = dx / dist;
    const uy = dy / dist;
    const los = !blocked(b.x, b.y, player.x, player.y);
    b.flash = Math.max(0, b.flash - dt);

    // movement: it keeps its distance
    let mx = 0;
    let my = 0;
    let sp = 0;
    if (dist < SENTRY.near) {
      mx = -ux;
      my = -uy;
      sp = SENTRY.flee;
    } else if (b.state === "move" && !los) {
      const s = steerDir(b, ux, uy, player.x, player.y);
      mx = s.x;
      my = s.y;
      sp = SENTRY.walk;
    } else if (b.state === "move") {
      mx = -uy * b.side; // slow circling while it watches
      my = ux * b.side;
      sp = SENTRY.walk * 0.45;
    }
    if (sp > 0) {
      b.x += mx * sp * dt;
      b.y += my * sp * dt;
      b.walk += dt * (sp / SENTRY.walk);
      collide(b, b.r);
    }

    // aiming
    if (b.state === "move") {
      b.cd -= dt;
      if (b.cd <= 0 && los && dist > SENTRY.near) {
        b.state = "aim";
        b.aimT = 0;
      }
    } else {
      if (!los) {
        b.state = "move";
        b.cd = 1.2;
      } else {
        b.aimT += dt;
        if (b.aimT >= SENTRY.aim) {
          const ax = player.x - b.x;
          const ay = player.y - b.y;
          const al = Math.hypot(ax, ay) || 1;
          shots.push({
            x: b.x + (ax / al) * 18,
            y: b.y + (ay / al) * 18,
            px: b.x,
            py: b.y,
            vx: (ax / al) * SENTRY.shotSpeed,
            vy: (ay / al) * SENTRY.shotSpeed,
            life: 2.4
          });
          b.flash = 0.18;
          b.state = "move";
          b.cd = SENTRY.reload;
          if (navigator.vibrate) navigator.vibrate(15);
        }
      }
    }
  }

  function distSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
    t = clamp(t, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function updateShots(dt) {
    if (!shots.length) return;
    for (const s of shots) {
      s.px = s.x;
      s.py = s.y;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (hitsWall(s.px, s.py, s.x, s.y)) {
        impact(s.x, s.y, "#ff5a3c", 6);
        s.life = 0;
        continue;
      }
      if (distSeg(player.x, player.y, s.px, s.py, s.x, s.y) < PLAYER_HIT_R + 4) {
        impact(player.x, player.y, "#ff5a3c", 10);
        hurt(SENTRY.damage);
        s.life = 0;
      }
    }
    shots = shots.filter((s) => s.life > 0);
  }

  function drawSentry(ctx, b) {
    const ang = Math.atan2(player.y - b.y, player.x - b.x);

    // the laser (under the body)
    if (b.state === "aim") {
      const p = Math.min(1, b.aimT / SENTRY.aim);
      let a = 0.25 + 0.55 * p;
      if (p > 0.8 && Math.floor(elapsed * 14) % 2) a = 1;
      ctx.strokeStyle = "#ff3b30";
      ctx.globalAlpha = a;
      ctx.lineWidth = 1 + p * 1.6;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(player.x, player.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(player.x, player.y, 7 + (1 - p) * 10, 0, 6.283);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1;
    }

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(ang);
    // four legs
    ctx.strokeStyle = "#ff5a3c";
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const reach = 22 + 4 * Math.sin(b.walk * 6 + i * 1.57);
      const kx = Math.cos(a) * 11;
      const ky = Math.sin(a) * 11;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(kx, ky);
      ctx.lineTo(Math.cos(a) * reach, Math.sin(a) * reach);
      ctx.stroke();
    }
    // body
    ctx.fillStyle = "#1a0d0a";
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const x = Math.cos(a) * 12;
      const y = Math.sin(a) * 12;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // eye / gun
    ctx.fillStyle = b.state === "aim" ? "#ff3b30" : "#7a2a1c";
    ctx.beginPath();
    ctx.arc(7, 0, 3.5, 0, 6.283);
    ctx.fill();
    if (b.flash > 0) {
      ctx.fillStyle = "#e9feff";
      ctx.globalAlpha = b.flash / 0.18;
      ctx.beginPath();
      ctx.arc(16, 0, 9, 0, 6.283);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.lineWidth = 1;

    // health bar
    const frac = Math.max(0, b.hp / b.maxHp);
    ctx.fillStyle = "#400000";
    ctx.fillRect(Math.round(b.x - 18), Math.round(b.y - 34), 36, 3);
    ctx.fillStyle = "#ff5a3c";
    ctx.fillRect(Math.round(b.x - 18), Math.round(b.y - 34), Math.round(36 * frac), 3);
  }

  // ------------------------------------------------------------------ drawing
  function wallColor(w) {
    return w.t === "circle" ? "#00f0ff" : "#39ff14";
  }

  function wallPath(ctx, w) {
    ctx.beginPath();
    if (w.t === "circle") ctx.arc(w.x, w.y, w.r, 0, 6.283);
    else ctx.rect(w.x, w.y, w.w, w.h);
  }

  function disp(x) {
    if (wallT < 0) return 0;
    const dxw = Math.abs(x - contactX);
    if (dxw > wallT * 520) return 0;
    return 24 * Math.exp(-wallT * 1.8) * Math.exp(-dxw / 140) * Math.sin(dxw * 0.06 - wallT * 14);
  }

  function drawBorder(ctx, pulse) {
    const W = M.width;
    const H = M.height;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 10) ctx.lineTo(x, H + disp(x));
    ctx.lineTo(W, H);
    ctx.lineTo(W, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.strokeStyle = (M.theme && M.theme.border) || "#39ff14";
    ctx.globalAlpha = 0.16 * pulse;
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function drawWorld(ctx, cam, vw, vh, time) {
    if (!active || !M) return;
    const W = M.width;
    const H = M.height;
    const pulse = 0.8 + 0.2 * Math.sin(time * 2.2);

    // the dark void outside the map
    ctx.fillStyle = "rgba(0,0,0,0.72)";
    ctx.beginPath();
    ctx.rect(cam.x - vw / 2 - 20, cam.y - vh / 2 - 20, vw + 40, vh + 40);
    ctx.rect(0, 0, W, H);
    ctx.fill("evenodd");

    if (cur && cur.survival && !cur.corebay && !cur.haker && typeof Euclid !== "undefined") Euclid.drawBack(ctx, cam, vw, vh, time);
    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.drawBack(ctx, cam, vw, vh, time);
    if (cur && cur.disk && typeof DiskMaze !== "undefined") DiskMaze.drawBack(ctx, cam, vw, vh, time);
    if (cur && cur.haker && typeof Haker !== "undefined") Haker.drawBack(ctx, cam, vw, vh, time);

    // neon walls
    for (const w of M.walls) {
      if (w.hidden) continue; // the boss scene draws it
      const bx = w.t === "circle" ? w.x - w.r : w.x;
      const by = w.t === "circle" ? w.y - w.r : w.y;
      const bw = w.t === "circle" ? w.r * 2 : w.w;
      const bh = w.t === "circle" ? w.r * 2 : w.h;
      if (bx > cam.x + vw / 2 + 20 || bx + bw < cam.x - vw / 2 - 20) continue;
      if (by > cam.y + vh / 2 + 20 || by + bh < cam.y - vh / 2 - 20) continue;
      const col = wallColor(w);
      wallPath(ctx, w);
      ctx.globalAlpha = 0.05;
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.18 * pulse;
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    if (!(cur && cur.disk)) drawBorder(ctx, pulse);
    if (cur && cur.survival && !cur.corebay && !cur.haker && typeof Euclid !== "undefined") Euclid.drawFront(ctx, cam, vw, vh, time);
    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.drawFront(ctx, cam, vw, vh, time);
    if (cur && cur.disk && typeof DiskMaze !== "undefined") DiskMaze.drawFront(ctx, cam, vw, vh, time);

    // the water-drop rings on the pierced wall
    if (wallT >= 0) {
      for (let k = 0; k < 3; k++) {
        const s = wallT - k * 0.2;
        if (s <= 0 || s >= 1.6) continue;
        const r = 30 + 380 * (1 - Math.exp(-s * 2.2));
        ctx.globalAlpha = 0.8 * (1 - s / 1.6);
        ctx.strokeStyle = k === 1 ? "#00f0ff" : "#39ff14";
        ctx.lineWidth = Math.max(1, 4 - s * 2);
        ctx.beginPath();
        ctx.arc(contactX, H, r, 0, 6.283);
        ctx.stroke();
      }
      if (wallT < 0.25) {
        ctx.globalAlpha = (1 - wallT / 0.25) * 0.9;
        ctx.fillStyle = "#e9feff";
        ctx.beginPath();
        ctx.arc(contactX, H, 14 + wallT * 120, 0, 6.283);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // sentry shots
    for (const sh of shots) {
      const l = Math.hypot(sh.vx, sh.vy) || 1;
      const tx = (sh.vx / l) * 46;
      const ty = (sh.vy / l) * 46;
      ctx.strokeStyle = "#ff5a3c";
      ctx.lineWidth = 5;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(sh.x - tx, sh.y - ty);
      ctx.lineTo(sh.x, sh.y);
      ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(sh.x - tx * 0.6, sh.y - ty * 0.6);
      ctx.lineTo(sh.x, sh.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // speed streaks behind the ship while it dashes at the wall
    if (intro && ship.v > 60) {
      ctx.strokeStyle = "#39ff14";
      for (let i = -1; i <= 1; i++) {
        ctx.globalAlpha = Math.min(0.5, ship.v / 900);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ship.x + i * 9, ship.y + 14);
        ctx.lineTo(ship.x + i * 9, ship.y + 14 + ship.v * 0.14);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    ctx.lineWidth = 1;
  }

  function drawScreen(ctx, vw, vh) {
    if (!active) return;
    if (cur && cur.survival && !cur.corebay && !cur.haker && typeof Euclid !== "undefined") Euclid.drawScreen(ctx, vw, vh);
    if (cur && cur.corebay && typeof CoreBay !== "undefined") CoreBay.drawScreen(ctx, vw, vh);
    if (cur && cur.disk && typeof DiskMaze !== "undefined") DiskMaze.drawScreen(ctx, vw, vh);
    if (flash > 0) {
      ctx.fillStyle = "rgba(233,254,255," + (flash / 0.3) * 0.55 + ")";
      ctx.fillRect(0, 0, vw, vh);
    }
    if (titleT < 0) return;
    const line1 = cur.title[0];
    const line2 = cur.title[1];
    const total = line1.length + line2.length;
    const shown = Math.floor(total * Math.min(1, titleT / TITLE_TYPE));
    let alpha = 1;
    const fadeAt = TITLE_TYPE + TITLE_HOLD;
    if (titleT > fadeAt) alpha = Math.max(0, 1 - (titleT - fadeAt) / TITLE_FADE);
    const size = Math.max(14, Math.min(24, Math.floor((vw * 0.86) / (line1.length * 0.62))));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = "center";
    ctx.font = "bold " + size + "px monospace";
    ctx.shadowBlur = 14;
    ctx.shadowColor = "#39ff14";
    ctx.fillStyle = "#39ff14";
    ctx.fillText(line1.slice(0, shown), vw / 2, vh * 0.19);
    if (shown > line1.length) {
      ctx.font = "bold " + Math.round(size * 0.9) + "px monospace";
      ctx.shadowColor = "#00f0ff";
      ctx.fillStyle = "#00f0ff";
      ctx.fillText(line2.slice(0, shown - line1.length), vw / 2, vh * 0.19 + size * 1.5);
    }
    ctx.restore();
  }

  return {
    get active() {
      return active;
    },
    get id() {
      return id;
    },
    get map() {
      return M;
    },
    get def() {
      return cur;
    },
    list() {
      return Object.keys(RAIDS).map((k) => {
        const m = GameMaps.get(RAIDS[k].mapId);
        return Object.assign({}, RAIDS[k], { mapName: m ? m.name : "?" });
      });
    },
    LINK_DROPS: LINK_DROPS,
    SENTRY_DROPS: SENTRY_DROPS,
    // length of the (only) wave in seconds when the raid has its own, else null
    duration() {
      return cur && cur.duration ? cur.duration : null;
    },
    // text of the wave timer in the HUD for a survival raid, else null
    label(wave, t) {
      if (cur && cur.corebay && typeof CoreBay !== "undefined") return CoreBay.label();
      if (!cur || !cur.survival) return null;
      const left = Math.max(0, Math.ceil(cur.duration - t));
      return "SURVIVE " + Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
    },
    // chance (0 to 1) that a kill pays double krept now, and the dice roll for it
    bonusChance(wave, t) {
      return cur && cur.bonus ? cur.bonus(wave, t) : 0;
    },
    rollBonus(wave, t) {
      const c = cur && cur.bonus ? cur.bonus(wave, t) : 0;
      return c > 0 && Math.random() < c;
    },
    begin: begin,
    end: end,
    placePlayer: placePlayer,
    introActive: introActive,
    updateIntro: updateIntro,
    tick: tick,
    updateCamera: updateCamera,
    collide: collide,
    hitsWall: hitsWall,
    blocked: blocked,
    steerDir: steerDir,
    spawnPos: spawnPos,
    maxBugs: maxBugs,
    spawnGap: spawnGap,
    pickTier: pickTier,
    speedMul: speedMul,
    bannerText: bannerText,
    lastWave: lastWave,
    hasBoss() {
      return !!(cur && cur.boss);
    },
    // the camera glides back to the ship for this many seconds
    blendCamera(sec) {
      blend = sec;
    },
    specialTick: specialTick,
    stepLink: stepLink,
    drawLink: drawLink,
    stepSentry: stepSentry,
    spawnLink: spawnLink,
    spawnSentry: spawnSentry,
    drawSentry: drawSentry,
    drawWorld: drawWorld,
    drawScreen: drawScreen
  };
})();
