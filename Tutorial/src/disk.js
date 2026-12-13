// ===== DYING DISK (DiskMaze) =====
// Chapter 1, stage 4. An old hard disk is dying. The ship enters through the disk gate with NO interface (joystick only),
// walks a huge round maze (rings = tracks, straight walls = sectors) and must find ONE file before the clock ends,
// then escape while the disk collapses.
//
//   phase "search"  : 20:00 (HACKER 15:00). The maze is new every run, the file is always in the far third of the maze.
//   phase "pickup"  : short silence, the shake begins.
//   phase "escape"  : 5:00. A new exit opens and is shown by an arrow and a red line on the mini map; walls of the old
//                     way close behind the ship (they flash red first and never close on the ship or on its way out).
//   success         : the ship leaves through the new exit -> white screen -> krept (x difficulty) -> Browser > Raids.
//   fail            : time is up -> "DISK CORRUPTED" -> the normal game over (tap = a NEW maze).
//
// Hooks (wired by tools/patch-q1.js):  Raid.begin/end/tick/collide/updateIntro/drawWorld/drawScreen -> DiskMaze.*
// Everything that can be tuned is in CFG below. The maze size on the map never changes; only the cell width does.
const DiskMaze = (function () {
  const TAU = Math.PI * 2;
  const CFG = {
    MAP: 3600, // the map is a square; the disk is a circle in the middle
    R: 1700, // radius of the disk (never changes)
    R0: 100, // radius of the empty hub (spindle) in the middle
    WALL: 6, // thickness of a wall for the collision
    // w = width of a corridor / ring, p = how branchy the maze is (0 = long corridors, 1 = many forks), time = seconds
    LEVELS: {
      normal: { w: 72, p: 0.25, time: 1200 },
      hard: { w: 64, p: 0.35, time: 1200 },
      hacker: { w: 60, p: 0.4, time: 900 }
    },
    ESCAPE: 300, // seconds to escape (all difficulties)
    ESC_MIN_SEC: 60, // the new exit is picked so that the way out takes between these two (at normal ship speed) if possible
    ESC_MAX_SEC: 150,
    REF_SPEED: 240, // ship speed used to measure those seconds
    REWARD: 20000, // krept (the difficulty multiplier is applied: x1 / x2 / x4)
    ARROW_RANGE: 460, // the arrow to the file shows when the ship is closer than this (pixels)
    PICK_R: 30,
    HUSH: 1.3, // seconds of silence after the file is taken
    SEAL_FIRST: 2.0, // first wall closes this long after the escape starts
    SEAL_GAP: 3.2, // then one every ... seconds
    SEAL_WARN: 1.6, // a wall flashes red this long before it closes
    SEAL_NEAR: 4, // a wall never closes closer than this many cells to the ship
    INTRO: 5.6 // the monologue
  };

  // ---------------------------------------------------------------- state
  let running = false;
  let runId = 0; // changes with every new maze (an object's saved position is only valid inside one run)
  let M = null;
  let lvKey = "normal";
  let LV = CFG.LEVELS.normal;
  let cells = [];
  let idx = [];
  let counts = [];
  let N = 0;
  let W = 72; // ring width in use
  let gate = null;
  let fileCell = null;
  let exitCell = null;
  let fileAt = { x: 0, y: 0 };
  let phase = "search"; // search | pickup | escape | fail | done
  let tLeft = 0;
  let escLeft = 0;
  let hush = 0;
  let clock = 0;
  let failT = 0;
  let doneT = 0;
  let rewarded = false;
  let introT = -1;
  let uiShown = false;
  let fileSeen = false;
  let sealTimer = 0;
  let oldKeys = new Set(); // links of the old way (file -> gate): they close first
  let pending = []; // links that flash red: { a, b, t }
  let route = []; // cells of the way out (file -> exit)
  let sparks = [];
  let shakeT = 0;
  let noticeText = "";
  let noticeT = 0;
  let blackout = 0;
  let nextBlackout = 8;
  let miniT = 0;
  let expanded = false;
  const CX = CFG.MAP / 2;
  const CY = CFG.MAP / 2;

  const inSandbox = () => typeof Sandbox !== "undefined" && Sandbox.active;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // ---------------------------------------------------------------- random numbers (seeded, so a maze can be rebuilt)
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------------------------------------------------------------- the maze (a polar grid)
  // ring i has counts[i] sectors (a ring has the same count as the ring inside it, or double). Every cell keeps the ids
  // of the cells it is linked with (no wall between). Walls are never stored: a wall exists where there is no link.
  function buildMaze(level, seed) {
    const rnd = rng(seed);
    W = level.w;
    const r0 = CFG.R0;
    N = Math.floor((CFG.R - r0) / W);
    cells = [];
    idx = [];
    counts = [];
    counts[0] = Math.max(6, Math.round((TAU * r0) / (W * 1.2)));
    for (let i = 1; i < N; i++) {
      const est = (TAU * (r0 + i * W)) / counts[i - 1];
      counts[i] = counts[i - 1] * (Math.round(est / W) >= 2 ? 2 : 1);
    }
    for (let i = 0; i < N; i++) {
      idx[i] = [];
      const n = counts[i];
      for (let j = 0; j < n; j++) {
        const a0 = (j / n) * TAU;
        const a1 = ((j + 1) / n) * TAU;
        const ri = r0 + i * W;
        const ro = ri + W;
        const am = (a0 + a1) / 2;
        const rm = (ri + ro) / 2;
        const c = {
          id: cells.length,
          i: i,
          j: j,
          a0: a0,
          a1: a1,
          ri: ri,
          ro: ro,
          mx: CX + Math.cos(am) * rm,
          my: CY + Math.sin(am) * rm,
          links: new Set(),
          nb: [],
          cw: 0,
          par: -1,
          open: false,
          seen: false
        };
        cells.push(c);
        idx[i][j] = c;
      }
    }
    for (const c of cells) {
      const n = counts[c.i];
      c.cw = idx[c.i][(c.j + 1) % n].id;
      c.nb.push(idx[c.i][(c.j + 1) % n], idx[c.i][(c.j - 1 + n) % n]);
      if (c.i > 0) {
        const p = idx[c.i - 1][Math.floor((c.j * counts[c.i - 1]) / n)];
        c.par = p.id;
        c.nb.push(p);
      }
      if (c.i < N - 1) {
        const m = counts[c.i + 1];
        if (m === n) c.nb.push(idx[c.i + 1][c.j]);
        else c.nb.push(idx[c.i + 1][2 * c.j], idx[c.i + 1][2 * c.j + 1]);
      }
    }
    // growing tree: p = chance to continue from a random cell instead of the newest one (more forks)
    const first = idx[N - 1][Math.floor(rnd() * counts[N - 1])];
    const active = [first];
    const seen = new Uint8Array(cells.length);
    seen[first.id] = 1;
    while (active.length) {
      const k = rnd() < level.p ? Math.floor(rnd() * active.length) : active.length - 1;
      const c = active[k];
      const un = c.nb.filter((x) => !seen[x.id]);
      if (!un.length) {
        active.splice(k, 1);
        continue;
      }
      const d = un[Math.floor(rnd() * un.length)];
      c.links.add(d.id);
      d.links.add(c.id);
      seen[d.id] = 1;
      active.push(d);
    }
    return first;
  }

  // distances (in cells) and parents from a cell, through the open links
  function bfs(src) {
    const dist = new Int32Array(cells.length).fill(-1);
    const par = new Int32Array(cells.length).fill(-1);
    const q = [src];
    dist[src.id] = 0;
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      for (const id of c.links) {
        if (dist[id] < 0) {
          dist[id] = dist[c.id] + 1;
          par[id] = c.id;
          q.push(cells[id]);
        }
      }
    }
    return { dist: dist, par: par };
  }

  // the cells from `from` to the source of `tree` (a bfs result)
  function pathTo(tree, from) {
    const out = [from];
    let id = from.id;
    let guard = 0;
    while (tree.par[id] >= 0 && guard++ < 20000) {
      id = tree.par[id];
      out.push(cells[id]);
    }
    return out;
  }

  function cellAt(x, y) {
    const dx = x - CX;
    const dy = y - CY;
    const r = Math.hypot(dx, dy);
    if (r < CFG.R0 || r >= CFG.R0 + N * W) return null;
    let phi = Math.atan2(dy, dx);
    if (phi < 0) phi += TAU;
    const i = Math.floor((r - CFG.R0) / W);
    const n = counts[i];
    return idx[i][Math.min(n - 1, Math.floor(phi / (TAU / n)))];
  }

  // ---------------------------------------------------------------- walls (drawing + collision)
  // adds the walls of one cell to a canvas path. (cx, cy, k) = where the disk centre is in that canvas and its scale.
  function addCellWalls(g, c, cx, cy, k) {
    const ri = c.ri * k;
    const ro = c.ro * k;
    if (!c.links.has(c.cw)) {
      g.moveTo(cx + Math.cos(c.a1) * ri, cy + Math.sin(c.a1) * ri);
      g.lineTo(cx + Math.cos(c.a1) * ro, cy + Math.sin(c.a1) * ro);
    }
    if (c.par < 0 || !c.links.has(c.par)) {
      g.moveTo(cx + Math.cos(c.a0) * ri, cy + Math.sin(c.a0) * ri);
      g.arc(cx, cy, ri, c.a0, c.a1);
    }
    if (c.i === N - 1 && !c.open) {
      g.moveTo(cx + Math.cos(c.a0) * ro, cy + Math.sin(c.a0) * ro);
      g.arc(cx, cy, ro, c.a0, c.a1);
    }
  }

  // the wall between two linked/neighbouring cells, added to a path (used for the red flash)
  function addWallBetween(g, a, b) {
    let c = a;
    let d = b;
    if (a.i === b.i) {
      if (a.cw !== b.id) {
        c = b;
        d = a;
      }
      g.moveTo(CX + Math.cos(c.a1) * c.ri, CY + Math.sin(c.a1) * c.ri);
      g.lineTo(CX + Math.cos(c.a1) * c.ro, CY + Math.sin(c.a1) * c.ro);
    } else {
      const child = a.i > b.i ? a : b;
      g.moveTo(CX + Math.cos(child.a0) * child.ri, CY + Math.sin(child.a0) * child.ri);
      g.arc(CX, CY, child.ri, child.a0, child.a1);
    }
  }

  // each push function moves the object out of the wall and returns how deep it was inside (0 = it was free)
  function pushPoint(o, px, py, hT) {
    const dx = o.x - px;
    const dy = o.y - py;
    const d = Math.hypot(dx, dy);
    if (d >= hT) return 0;
    if (d < 0.001) {
      o.x = px + hT;
      return hT;
    }
    o.x = px + (dx / d) * hT;
    o.y = py + (dy / d) * hT;
    return hT - d;
  }
  function pushSegment(o, ax, ay, bx, by, hT) {
    const sx = bx - ax;
    const sy = by - ay;
    const l2 = sx * sx + sy * sy;
    const t = l2 > 0 ? clamp(((o.x - ax) * sx + (o.y - ay) * sy) / l2, 0, 1) : 0;
    return pushPoint(o, ax + sx * t, ay + sy * t, hT);
  }
  function pushArc(o, rho, a0, a1, hT, phi, r) {
    if (phi >= a0 && phi <= a1) {
      const d = r - rho;
      if (Math.abs(d) >= hT) return 0;
      const nr = rho + (d >= 0 ? hT : -hT);
      o.x = CX + Math.cos(phi) * nr;
      o.y = CY + Math.sin(phi) * nr;
      return hT - Math.abs(d);
    }
    return Math.max(pushPoint(o, CX + Math.cos(a0) * rho, CY + Math.sin(a0) * rho, hT), pushPoint(o, CX + Math.cos(a1) * rho, CY + Math.sin(a1) * rho, hT));
  }

  // push the object out of every wall near it (4 rounds, because in a corner one wall pushes it into the other).
  // returns how deep it still was inside a wall in the last round (0 = free)
  function resolve(o, hT) {
    let worst = 0;
    for (let pass = 0; pass < 4; pass++) {
      worst = 0;
      const dx = o.x - CX;
      const dy = o.y - CY;
      const r = Math.hypot(dx, dy);
      if (r < 1) break;
      let phi = Math.atan2(dy, dx);
      if (phi < 0) phi += TAU;
      const ring = clamp(Math.floor((r - CFG.R0) / W), 0, N - 1);
      for (let k = Math.max(0, ring - 1); k <= Math.min(N - 1, ring + 1); k++) {
        const n = counts[k];
        const jc = Math.floor(phi / (TAU / n));
        for (let dj = -1; dj <= 1; dj++) {
          const c = idx[k][(((jc + dj) % n) + n) % n];
          if (!c.links.has(c.cw)) {
            worst = Math.max(worst, pushSegment(o, CX + Math.cos(c.a1) * c.ri, CY + Math.sin(c.a1) * c.ri, CX + Math.cos(c.a1) * c.ro, CY + Math.sin(c.a1) * c.ro, hT));
          }
          if (c.par < 0 || !c.links.has(c.par)) worst = Math.max(worst, pushArc(o, c.ri, c.a0, c.a1, hT, phi, r));
          if (c.i === N - 1 && !c.open) worst = Math.max(worst, pushArc(o, c.ro, c.a0, c.a1, hT, phi, r));
        }
      }
      if (worst < 0.01) break;
    }
    return worst;
  }

  function clampMap(o, R) {
    o.x = clamp(o.x, R, CFG.MAP - R);
    o.y = clamp(o.y, R, CFG.MAP - R);
  }

  // may the object go from cell `from` to cell `to` (-1 = outside the disk)? only through a link, or out through the open exit
  function crossingAllowed(from, to, o) {
    if (from === to) return true;
    if (from < 0) return true; // already outside (after the exit)
    if (to < 0) {
      const r = Math.hypot(o.x - CX, o.y - CY);
      return r >= CFG.R0 + N * W && cells[from].open === true;
    }
    return cells[from].links.has(to);
  }

  // Moves the object from where it was last frame to where it wants to be, in steps of at most 5 pixels. Every step is pushed out
  // of the walls; a step that would end deep inside a wall, or that would change the cell without an opening, is refused.
  // So a lag frame (a big step), a corner or a fast ship can never carry the ship through a wall.
  function collide(o, rad) {
    const R = rad || 12;
    if (!running || !cells.length) {
      clampMap(o, R);
      return;
    }
    const hT = CFG.WALL / 2 + R;
    const tx = o.x;
    const ty = o.y;
    if (o._dsRun !== runId || Math.hypot(tx - o._dsX, ty - o._dsY) > 300) {
      // first time (or the object was moved far on purpose): just push it out
      clampMap(o, R);
      resolve(o, hT);
      const c0 = cellAt(o.x, o.y);
      o._dsRun = runId;
      o._dsX = o.x;
      o._dsY = o.y;
      o._dsC = c0 ? c0.id : -1;
      return;
    }
    const dx = tx - o._dsX;
    const dy = ty - o._dsY;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 5));
    let cx = o._dsX;
    let cy = o._dsY;
    let cc = o._dsC;
    for (let s = 0; s < steps; s++) {
      o.x = cx + dx / steps;
      o.y = cy + dy / steps;
      clampMap(o, R);
      const worst = resolve(o, hT);
      const nc = cellAt(o.x, o.y);
      const nid = nc ? nc.id : -1;
      if (worst > hT * 0.5 || !crossingAllowed(cc, nid, o)) continue; // refused: the ship stays where it was
      cx = o.x;
      cy = o.y;
      cc = nid;
    }
    o.x = cx;
    o.y = cy;
    o._dsX = cx;
    o._dsY = cy;
    o._dsC = cc;
  }

  // ---------------------------------------------------------------- start of a run
  function pickLevel() {
    if (inSandbox()) return "normal";
    try {
      if (typeof Difficulty !== "undefined" && CFG.LEVELS[Difficulty.current]) return Difficulty.current;
    } catch (e) {}
    return "normal";
  }

  function makeRun() {
    runId++;
    lvKey = pickLevel();
    LV = CFG.LEVELS[lvKey];
    const seed = (Math.random() * 4294967296) >>> 0;
    const root = buildMaze(LV, seed);
    // the gate: a random cell of the outer ring (the maze is a tree, so every cell is reachable from it)
    gate = idx[N - 1][Math.floor(Math.random() * counts[N - 1])];
    const tree = bfs(gate);
    // the file: a random cell among the farthest third (by the way through the maze, from the gate)
    const order = cells.slice().sort((a, b) => tree.dist[b.id] - tree.dist[a.id]);
    const far = order.slice(0, Math.max(1, Math.floor(order.length * (1 / 3))));
    fileCell = far[Math.floor(Math.random() * far.length)];
    fileAt = { x: fileCell.mx, y: fileCell.my };
    exitCell = null;
    for (const c of cells) {
      c.seen = false;
      c.open = false;
    }
    void root;
    phase = "search";
    tLeft = LV.time;
    escLeft = CFG.ESCAPE;
    hush = 0;
    failT = 0;
    doneT = 0;
    rewarded = false;
    fileSeen = false;
    pending = [];
    oldKeys = new Set();
    route = [];
    sparks = [];
    shakeT = 0;
    noticeText = "";
    noticeT = 0;
    blackout = 0;
    nextBlackout = 6 + Math.random() * 6;
    sealTimer = 0;
    clock = 0;
    A.eerieIn = 3.5 + Math.random() * 2;
    if (M) {
      M.start = { x: gate.mx, y: gate.my };
      M.entry = { side: "bottom", x: gate.mx };
    }
  }

  function begin(map) {
    if (running) end();
    M = map;
    running = true;
    makeRun();
    introT = -1;
    uiShown = false;
    expanded = false;
    makeMini();
    audioStart();
    if (typeof player !== "undefined") {
      player.x = gate.mx;
      player.y = gate.my;
    }
    paintAll();
    markSeen(gate);
  }

  function end() {
    running = false;
    M = null;
    cells = [];
    idx = [];
    counts = [];
    pending = [];
    oldKeys = new Set();
    route = [];
    sparks = [];
    gate = null;
    fileCell = null;
    exitCell = null;
    introT = -1;
    audioStop();
    removeMini();
  }

  // sandbox: the run ended (done or failed): a fresh maze, the ship back at the gate, nothing is saved
  function restart() {
    const map = M;
    audioStop();
    removeMini();
    running = false;
    M = null;
    begin(map);
    uiOn();
    if (typeof player !== "undefined" && typeof cam !== "undefined") {
      cam.x = clamp(player.x, 0, CFG.MAP);
      cam.y = clamp(player.y, 0, CFG.MAP);
    }
  }

  // ---------------------------------------------------------------- intro (the ship says it, then the clock starts)
  function updateIntro(dt, it, pl, cam, vw, vh, done) {
    it.t += dt;
    introT = it.t;
    pl.x = gate.mx;
    pl.y = gate.my;
    pl.angle = Math.atan2(CX - gate.mx, -(CY - gate.my));
    cam.x = clamp(pl.x, vw / 2, CFG.MAP - vw / 2);
    cam.y = clamp(pl.y, vh / 2, CFG.MAP - vh / 2);
    if (it.t >= CFG.INTRO) {
      introT = -1;
      done();
    }
  }

  function uiOn() {
    if (uiShown) return;
    uiShown = true;
    const g = document.getElementById("game");
    if (g && !inSandbox()) g.classList.add("disk-raid");
    if (mini) mini.classList.remove("hidden");
  }

  // ---------------------------------------------------------------- the mini map (a canvas above the game)
  const MS = 1024; // size of the hidden picture of the whole disk
  const S = MS / (2 * (CFG.R + 40));
  let mini = null;
  let mctx = null;
  let mbuf = null;
  let mb = null;

  function makeMini() {
    removeMini();
    try {
      mbuf = document.createElement("canvas");
      mbuf.width = mbuf.height = MS;
      mb = mbuf.getContext("2d");
      mini = document.createElement("canvas");
      mini.id = "diskMini";
      mini.className = "hidden";
      mini.width = mini.height = 400;
      mctx = mini.getContext("2d");
      const host = document.getElementById("game");
      if (host) host.appendChild(mini);
      mini.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        expanded = !expanded;
        mini.classList.toggle("big", expanded);
        if (typeof GHAudio !== "undefined") GHAudio.click();
        drawMini();
      });
    } catch (e) {
      mini = null;
      mbuf = null;
    }
  }
  function removeMini() {
    try {
      if (mini && mini.parentNode) mini.parentNode.removeChild(mini);
      const g = document.getElementById("game");
      if (g) g.classList.remove("disk-raid");
    } catch (e) {}
    mini = null;
    mctx = null;
    mbuf = null;
    mb = null;
    expanded = false;
  }

  function paintAll() {
    if (!mb) return;
    mb.clearRect(0, 0, MS, MS);
  }
  // draw one visited cell (its floor and its walls) on the hidden picture
  function paintCell(c) {
    if (!mb) return;
    const g = mb;
    const o = MS / 2;
    g.beginPath();
    g.arc(o, o, (c.ro + 1) * S, c.a0 - 0.002, c.a1 + 0.002);
    g.arc(o, o, (c.ri - 1) * S, c.a1 + 0.002, c.a0 - 0.002, true);
    g.closePath();
    g.fillStyle = "#1d1d1d";
    g.fill();
    g.beginPath();
    addCellWalls(g, c, o, o, S);
    g.strokeStyle = "#cfcfcf";
    g.lineWidth = 4.2;
    g.lineCap = "round";
    g.stroke();
  }
  function markSeen(c) {
    if (!c || c.seen) return;
    c.seen = true;
    paintCell(c);
  }
  // after a wall closed or opened: repaint the cells around it if the ship has been there
  function repaintAround(a, b) {
    for (const c of [a, b]) {
      if (c && c.seen) paintCell(c);
      if (c) for (const n of c.nb) if (n.seen) paintCell(n);
    }
  }
  function paintRoute() {
    if (!mb || !route.length) return;
    const o = MS / 2;
    mb.beginPath();
    route.forEach((c, i) => {
      const x = o + (c.mx - CX) * S;
      const y = o + (c.my - CY) * S;
      if (i === 0) mb.moveTo(x, y);
      else mb.lineTo(x, y);
    });
    mb.strokeStyle = "#ff3b30";
    mb.lineWidth = 5;
    mb.lineJoin = "round";
    mb.stroke();
  }

  function drawMini() {
    if (!mini || !mctx || !mbuf) return;
    const g = mctx;
    const Wd = mini.width;
    g.fillStyle = "#050505";
    g.fillRect(0, 0, Wd, Wd);
    let sx = 0;
    let sy = 0;
    let sc = Wd / MS;
    const px = typeof player !== "undefined" ? player.x : CX;
    const py = typeof player !== "undefined" ? player.y : CY;
    if (expanded) {
      g.drawImage(mbuf, 0, 0, MS, MS, 0, 0, Wd, Wd);
    } else {
      const win = 1100 * S; // the small map shows the ~1100 pixels around the ship
      sx = clamp(MS / 2 + (px - CX) * S - win / 2, 0, MS - win);
      sy = clamp(MS / 2 + (py - CY) * S - win / 2, 0, MS - win);
      sc = Wd / win;
      g.drawImage(mbuf, sx, sy, win, win, 0, 0, Wd, Wd);
    }
    const toX = (x) => (MS / 2 + (x - CX) * S - sx) * sc;
    const toY = (y) => (MS / 2 + (y - CY) * S - sy) * sc;
    const pulse = 0.6 + 0.4 * Math.sin(clock * 6);
    // the gate
    if (gate) {
      g.fillStyle = "#39ff14";
      g.fillRect(toX(gate.mx) - 5, toY(gate.my) - 5, 10, 10);
    }
    // the file (once the ship has been close to it)
    if (fileCell && fileSeen && phase === "search") {
      g.fillStyle = "rgba(255,255,255," + (0.5 + 0.5 * pulse) + ")";
      g.fillRect(toX(fileAt.x) - 6, toY(fileAt.y) - 6, 12, 12);
    }
    // the new exit
    if (exitCell && phase === "escape") {
      g.fillStyle = "rgba(57,255,20," + (0.5 + 0.5 * pulse) + ")";
      g.beginPath();
      g.arc(toX(exitCell.mx), toY(exitCell.my), 9, 0, TAU);
      g.fill();
    }
    // the ship
    g.fillStyle = "#ffe14a";
    g.beginPath();
    g.arc(toX(px), toY(py), expanded ? 6 : 8, 0, TAU);
    g.fill();
  }

  // ---------------------------------------------------------------- picking up the file, escaping, collapsing
  function pickup() {
    phase = "pickup";
    hush = CFG.HUSH;
    noticeText = "FILE ACQUIRED";
    noticeT = 2.4;
    shakeT = 0.5;
    if (navigator.vibrate) navigator.vibrate([30, 40, 60]);
    sfxPickup();
    A.duck = true;
  }

  function startEscape() {
    phase = "escape";
    escLeft = CFG.ESCAPE;
    A.duck = false;
    // the way out: an outer cell that is far enough from the file (by the way through the maze) but not too far
    const tFile = bfs(fileCell);
    const cands = idx[N - 1].filter((c) => c.id !== gate.id && Math.abs(c.j - gate.j) > 3 && Math.abs(c.j - gate.j) < counts[N - 1] - 3);
    const secs = (c) => (tFile.dist[c.id] * W) / CFG.REF_SPEED;
    let pick = null;
    const good = cands.filter((c) => secs(c) >= CFG.ESC_MIN_SEC && secs(c) <= CFG.ESC_MAX_SEC);
    if (good.length) {
      // the longest of the good ones, a little random
      good.sort((a, b) => secs(b) - secs(a));
      pick = good[Math.floor(Math.random() * Math.min(3, good.length))];
    } else {
      const under = cands.filter((c) => secs(c) <= CFG.ESC_MAX_SEC).sort((a, b) => secs(b) - secs(a));
      pick = under.length ? under[0] : cands.sort((a, b) => secs(a) - secs(b))[0];
    }
    exitCell = pick;
    exitCell.open = true;
    route = pathTo(tFile, exitCell).reverse(); // file -> exit
    // the old way (file -> gate): its walls close first
    const tGate = bfs(gate);
    const old = pathTo(tGate, fileCell); // file -> gate
    oldKeys = new Set();
    for (let i = 0; i + 1 < old.length; i++) oldKeys.add(linkKey(old[i], old[i + 1]));
    pending = [];
    sealTimer = CFG.SEAL_FIRST;
    paintRoute();
    repaintAround(exitCell, exitCell);
    noticeText = "THE DISK IS COLLAPSING - RUN";
    noticeT = 3.2;
    shakeT = 1.2;
    debris(gate.mx, gate.my, 30);
    sfxRumble();
    if (navigator.vibrate) navigator.vibrate([60, 40, 60, 40, 120]);
    musicStart();
  }

  const linkKey = (a, b) => Math.min(a.id, b.id) * 100000 + Math.max(a.id, b.id);

  // is the link a-b on the way from `from` to the exit? (tree = bfs from the exit)
  function onWay(tree, from, a, b) {
    if (!from) return false;
    let id = from.id;
    let guard = 0;
    while (tree.par[id] >= 0 && guard++ < 20000) {
      const nx = tree.par[id];
      if ((id === a.id && nx === b.id) || (id === b.id && nx === a.id)) return true;
      id = nx;
    }
    return false;
  }

  // which wall closes next: never one on the ship's way out, never one near the ship, the old way first,
  // then the ones behind the ship (never the ones ahead of it)
  function pickSeal(pc) {
    const near = bfs(pc).dist;
    const tE = bfs(exitCell);
    const way = new Set();
    let id = pc.id;
    let guard = 0;
    while (tE.par[id] >= 0 && guard++ < 20000) {
      way.add(Math.min(id, tE.par[id]) * 100000 + Math.max(id, tE.par[id]));
      id = tE.par[id];
    }
    const busy = new Set(pending.map((p) => linkKey(p.a, p.b)));
    let best = null;
    let bs = 1e9;
    for (const c of cells) {
      for (const nid of c.links) {
        if (nid < c.id) continue;
        const key = c.id * 100000 + nid;
        if (way.has(key) || busy.has(key)) continue;
        const d = Math.min(near[c.id], near[nid]);
        if (d < CFG.SEAL_NEAR) continue;
        const ahead = tE.dist[c.id] < tE.dist[pc.id] && tE.dist[nid] < tE.dist[pc.id];
        const score = d + (oldKeys.has(key) ? -60 : 0) + (ahead ? 400 : 0);
        if (score < bs) {
          bs = score;
          best = { a: c, b: cells[nid] };
        }
      }
    }
    return best;
  }

  function sealStep(dt) {
    // flashing walls: close them when their time is up and it is still safe
    for (let k = pending.length - 1; k >= 0; k--) {
      const p = pending[k];
      p.t -= dt;
      if (p.t > 0) continue;
      pending.splice(k, 1);
      const pc = typeof player !== "undefined" ? cellAt(player.x, player.y) : null;
      if (!pc || !p.a.links.has(p.b.id)) continue;
      const tree = bfs(exitCell);
      const near = bfs(pc).dist;
      if (onWay(tree, pc, p.a, p.b) || Math.min(near[p.a.id], near[p.b.id]) < 2) continue; // not safe now: it stays open
      p.a.links.delete(p.b.id);
      p.b.links.delete(p.a.id);
      repaintAround(p.a, p.b);
      debris((p.a.mx + p.b.mx) / 2, (p.a.my + p.b.my) / 2, 14);
      shakeT = Math.max(shakeT, 0.45);
      sfxRumble();
      if (navigator.vibrate) navigator.vibrate(35);
    }
    // a new wall starts flashing
    sealTimer -= dt;
    if (sealTimer <= 0 && pending.length < 2) {
      const pc = typeof player !== "undefined" ? cellAt(player.x, player.y) : null;
      const s = pc ? pickSeal(pc) : null;
      if (s) pending.push({ a: s.a, b: s.b, t: CFG.SEAL_WARN });
      sealTimer = CFG.SEAL_GAP;
    }
  }

  function debris(x, y, n) {
    for (let i = 0; i < n && sparks.length < 160; i++) {
      const a = Math.random() * TAU;
      const v = 40 + Math.random() * 160;
      sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0.5 + Math.random() * 0.8, s: 2 + Math.random() * 3 });
    }
  }

  function fmt(sec) {
    const s = Math.max(0, Math.ceil(sec));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }

  // ---------------------------------------------------------------- tick
  function tick(dt, introOn) {
    if (!running || !cells.length) return;
    clock += dt;
    if (noticeT > 0) noticeT -= dt;
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    for (const s of sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.96;
      s.vy *= 0.96;
      s.t -= dt;
    }
    sparks = sparks.filter((s) => s.t > 0);
    if (introOn || dt <= 0) return;
    uiOn();
    const sbx = inSandbox();
    const pl = typeof player !== "undefined" ? player : null;
    if (!pl) return;

    // the lights flicker now and then
    nextBlackout -= dt;
    if (nextBlackout <= 0) {
      blackout = 0.22;
      nextBlackout = (phase === "escape" ? 2 : 7) + Math.random() * (phase === "escape" ? 3 : 9);
    }
    if (blackout > 0) blackout -= dt;

    const c = cellAt(pl.x, pl.y);
    if (c) markSeen(c);
    miniT -= dt;
    if (miniT <= 0) {
      miniT = 0.1;
      drawMini();
    }

    if (phase === "search") {
      if (!sbx) tLeft -= dt;
      const d = Math.hypot(pl.x - fileAt.x, pl.y - fileAt.y);
      if (d < CFG.ARROW_RANGE) fileSeen = true;
      if (d < CFG.PICK_R) pickup();
      else if (tLeft <= 0) fail();
      audioTick(dt);
    } else if (phase === "pickup") {
      hush -= dt;
      if (hush <= 0) startEscape();
    } else if (phase === "escape") {
      if (!sbx) escLeft -= dt;
      sealStep(dt);
      musicTick();
      if (Math.hypot(pl.x - CX, pl.y - CY) > CFG.R + 16) success();
      else if (escLeft <= 0) fail();
    } else if (phase === "fail") {
      failT += dt;
      if (failT > 2.6) {
        phase = "over";
        if (sbx) restart();
        else if (typeof gameOver === "function") gameOver();
      }
    } else if (phase === "done") {
      doneT += dt;
      if (doneT > 1.7 && !rewarded) {
        rewarded = true;
        if (sbx) restart();
        else {
          try {
            runKrept += Difficulty.pay(CFG.REWARD);
          } catch (e) {}
          if (typeof finishRaid === "function") finishRaid({ fromWhite: true });
        }
      }
    }
  }

  function fail() {
    if (phase === "fail" || phase === "over") return;
    phase = "fail";
    failT = 0;
    musicStop();
    A.duck = true;
    shakeT = 1.0;
    if (navigator.vibrate) navigator.vibrate([80, 40, 160]);
    sfxRumble();
  }
  function success() {
    if (phase === "done") return;
    phase = "done";
    doneT = 0;
    musicStop();
    if (navigator.vibrate) navigator.vibrate(60);
  }

  // ---------------------------------------------------------------- drawing: the world
  function drawBack(ctx, cam, vw, vh) {
    if (!running || !cells.length) return;
    const flick = 0.9 + (Math.sin(clock * 31) + Math.sin(clock * 17.3)) * 0.04;
    // the disk (a dark platter with the hub in the middle)
    ctx.fillStyle = "#0e0e0e";
    ctx.beginPath();
    ctx.arc(CX, CY, CFG.R0 + N * W + 3, 0, TAU);
    ctx.arc(CX, CY, CFG.R0 - 3, 0, TAU, true);
    ctx.fill("evenodd");
    // the walls of every cell near the screen
    const vr = Math.hypot(vw, vh) / 2 + W * 2;
    const vr2 = vr * vr;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (const c of cells) {
      const dx = c.mx - cam.x;
      const dy = c.my - cam.y;
      if (dx * dx + dy * dy > vr2) continue;
      addCellWalls(ctx, c, CX, CY, 1);
    }
    ctx.strokeStyle = "#262626";
    ctx.globalAlpha = 1;
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.strokeStyle = "#8f8f8f";
    ctx.globalAlpha = flick;
    ctx.lineWidth = 3.4;
    ctx.stroke();
    // the walls about to close flash red
    if (pending.length) {
      ctx.beginPath();
      for (const p of pending) addWallBetween(ctx, p.a, p.b);
      ctx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(clock * 14));
      ctx.strokeStyle = "#ff3b30";
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFront(ctx, cam, vw, vh) {
    if (!running || !cells.length) return;
    // the gate: a dim door (it is sealed behind the ship) that breaks when the escape starts
    if (gate) {
      const am = (gate.a0 + gate.a1) / 2;
      const gx = CX + Math.cos(am) * gate.ro;
      const gy = CY + Math.sin(am) * gate.ro;
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(am);
      ctx.fillStyle = phase === "escape" || phase === "fail" ? "rgba(255,59,48,0.5)" : "rgba(57,255,20,0.35)";
      ctx.fillRect(-4, -W * 0.38, 8, W * 0.76);
      ctx.restore();
    }
    // the file
    if (phase === "search" && fileCell) {
      const dx = fileAt.x - cam.x;
      const dy = fileAt.y - cam.y;
      if (Math.abs(dx) < vw / 2 + 40 && Math.abs(dy) < vh / 2 + 40) {
        const pulse = 0.6 + 0.4 * Math.sin(clock * 5);
        ctx.save();
        ctx.translate(fileAt.x, fileAt.y);
        ctx.globalAlpha = 0.25 * pulse;
        ctx.fillStyle = "#39ff14";
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#e9ffe5";
        ctx.strokeStyle = "#39ff14";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-9, -12);
        ctx.lineTo(4, -12);
        ctx.lineTo(10, -6);
        ctx.lineTo(10, 12);
        ctx.lineTo(-9, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#39ff14";
        ctx.fillRect(-5, -2, 11, 2);
        ctx.fillRect(-5, 3, 11, 2);
        ctx.restore();
      }
    }
    // the new exit: a beam of light going out of the disk
    if (exitCell && (phase === "escape" || phase === "done")) {
      const am = (exitCell.a0 + exitCell.a1) / 2;
      const x0 = CX + Math.cos(am) * (CFG.R0 + N * W);
      const y0 = CY + Math.sin(am) * (CFG.R0 + N * W);
      const x1 = x0 + Math.cos(am) * 220;
      const y1 = y0 + Math.sin(am) * 220;
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, "rgba(230,255,225,0.85)");
      g.addColorStop(1, "rgba(57,255,20,0)");
      ctx.save();
      ctx.translate(x0, y0);
      ctx.rotate(am);
      const l = Math.hypot(x1 - x0, y1 - y0);
      const grad = ctx.createLinearGradient(0, 0, l, 0);
      grad.addColorStop(0, "rgba(230,255,225," + (0.55 + 0.25 * Math.sin(clock * 8)) + ")");
      grad.addColorStop(1, "rgba(57,255,20,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, -W * 0.42);
      ctx.lineTo(l, -W * 1.1);
      ctx.lineTo(l, W * 1.1);
      ctx.lineTo(0, W * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      void g;
    }
    // debris
    ctx.fillStyle = "#9a9a9a";
    for (const s of sparks) {
      ctx.globalAlpha = Math.min(1, s.t * 2);
      ctx.fillRect(s.x - s.s / 2, s.y - s.s / 2, s.s, s.s);
    }
    ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- drawing: the screen (timer, arrow, text, dark edges)
  function typed(ctx, text, x, y, size, color, k) {
    const n = Math.floor(text.length * clamp(k, 0, 1));
    ctx.font = "bold " + size + "px monospace";
    ctx.fillStyle = color;
    ctx.fillText(text.slice(0, n) + (k < 1 ? "_" : ""), x, y);
  }

  function arrow(ctx, x, y, ang, alpha, col) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = col;
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-10, -12);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-10, 12);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }

  function drawScreen(ctx, vw, vh) {
    if (!running || !cells.length) return;
    const pl = typeof player !== "undefined" ? player : null;
    const cm = typeof cam !== "undefined" ? cam : { x: CX, y: CY };
    const sx = pl ? vw / 2 + (pl.x - cm.x) : vw / 2;
    const sy = pl ? vh / 2 + (pl.y - cm.y) : vh / 2;

    // dark edges: you only see what is near the ship
    const dark = 0.82 + (blackout > 0 ? 0.15 : 0);
    const g = ctx.createRadialGradient(sx, sy, 120, sx, sy, Math.max(vw, vh) * 0.78);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0," + dark + ")");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, vw, vh);
    if (blackout > 0) {
      ctx.fillStyle = "rgba(0,0,0," + clamp(blackout * 2.2, 0, 0.5) + ")";
      ctx.fillRect(0, 0, vw, vh);
    }

    ctx.save();
    ctx.textAlign = "center";

    // the monologue
    if (introT >= 0) {
      ctx.fillStyle = "rgba(0,0,0," + clamp(0.6 - Math.max(0, introT - 4.6) * 0.6, 0, 0.6) + ")";
      ctx.fillRect(0, 0, vw, vh);
      const size = Math.max(13, Math.min(18, Math.floor(vw / 24)));
      typed(ctx, "I need to access these files...", vw / 2, vh * 0.34, size, "#d8d8d8", introT / 1.7);
      if (introT > 2.1) typed(ctx, "...before the old disk gets corrupted.", vw / 2, vh * 0.34 + size * 1.9, size, "#ff6a5e", (introT - 2.1) / 1.9);
    } else {
      // the clock
      const left = phase === "escape" ? escLeft : tLeft;
      const low = left < (phase === "escape" ? 60 : 120);
      const flash = low && Math.sin(clock * 9) > 0;
      ctx.font = "bold 22px monospace";
      ctx.fillStyle = phase === "escape" ? (flash ? "#ffffff" : "#ff3b30") : low ? (flash ? "#ffffff" : "#ff6a5e") : "#c9c9c9";
      if (phase !== "fail" && phase !== "done" && phase !== "over") ctx.fillText((phase === "escape" ? "ESCAPE " : "") + fmt(left), vw / 2, 38);

      // the arrow
      if (pl && (phase === "search" || phase === "escape")) {
        const tx = phase === "search" ? fileAt.x : CX + Math.cos((exitCell.a0 + exitCell.a1) / 2) * (CFG.R0 + N * W);
        const ty = phase === "search" ? fileAt.y : CY + Math.sin((exitCell.a0 + exitCell.a1) / 2) * (CFG.R0 + N * W);
        const d = Math.hypot(tx - pl.x, ty - pl.y);
        if (phase === "escape" || d < CFG.ARROW_RANGE) {
          const a = Math.atan2(ty - pl.y, tx - pl.x);
          const k = phase === "escape" ? 0.7 + 0.3 * Math.sin(clock * 7) : 0.3 + 0.7 * (1 - d / CFG.ARROW_RANGE);
          arrow(ctx, sx + Math.cos(a) * 66, sy + Math.sin(a) * 66, a, clamp(k, 0.25, 1), phase === "escape" ? "#39ff14" : "#e9ffe5");
        }
      }

      // short messages
      if (noticeT > 0) {
        const k = clamp((phase === "escape" ? 3.2 : 2.4) - noticeT, 0, 1.2) / 1.0;
        const size = Math.max(13, Math.min(20, Math.floor(vw / 22)));
        const col = noticeText.indexOf("COLLAPSING") >= 0 ? "#ff3b30" : "#39ff14";
        ctx.globalAlpha = clamp(noticeT * 1.5, 0, 1);
        typed(ctx, noticeText, vw / 2, vh * 0.22, size, col, k);
        ctx.globalAlpha = 1;
      }
    }

    // the end screens
    if (phase === "fail" || phase === "over") {
      const k = clamp(failT / 0.8, 0, 1);
      ctx.fillStyle = "rgba(20,0,0," + 0.9 * k + ")";
      ctx.fillRect(0, 0, vw, vh);
      const jx = (Math.random() - 0.5) * 8 * k;
      ctx.font = "bold " + Math.max(20, Math.min(34, Math.floor(vw / 12))) + "px monospace";
      ctx.fillStyle = "#ff3b30";
      ctx.fillText("DISK CORRUPTED", vw / 2 + jx, vh * 0.46);
      ctx.font = "bold 14px monospace";
      ctx.fillStyle = "#c9c9c9";
      ctx.fillText("the file is lost", vw / 2, vh * 0.46 + 30);
    }
    if (phase === "done") {
      ctx.fillStyle = "rgba(255,255,255," + clamp(doneT / 1.2, 0, 1) + ")";
      ctx.fillRect(0, 0, vw, vh);
    }
    if (phase === "pickup") {
      ctx.fillStyle = "rgba(255,255,255," + clamp(0.35 - (CFG.HUSH - hush) * 0.5, 0, 0.35) + ")";
      ctx.fillRect(0, 0, vw, vh);
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- sound (all made in code, no files)
  // search: a faint hiss + rare creepy sounds. escape: a new exciting track. Sound effects switch = hiss/creepy sounds,
  // Music switch = the escape track (Browser > Settings).
  const A = { nb: null, hiss: null, bus: null, eerieIn: 5, duck: false, m: null, mg: null, mt: null };

  function ac() {
    try {
      if (typeof GHAudio === "undefined") return null;
      const c = GHAudio.context();
      return c && c.state === "running" ? c : null;
    } catch (e) {
      return null;
    }
  }
  const sfxOn = () => typeof GHAudio === "undefined" || GHAudio.isOn();
  const musicOn = () => typeof Music === "undefined" || Music.isOn();

  function noise(c) {
    if (A.nb && A.nb.sampleRate === c.sampleRate) return A.nb;
    const n = Math.floor(c.sampleRate * 2);
    const b = c.createBuffer(1, n, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    A.nb = b;
    return b;
  }

  function audioStart() {
    audioStop();
    const c = ac();
    if (!c || !sfxOn()) return;
    try {
      A.bus = c.createGain();
      A.bus.gain.value = 1;
      A.bus.connect(c.destination);
      const src = c.createBufferSource();
      src.buffer = noise(c);
      src.loop = true;
      const hp = c.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 2800;
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 9000;
      const g = c.createGain();
      g.gain.value = 0.016;
      src.connect(hp);
      hp.connect(lp);
      lp.connect(g);
      g.connect(A.bus);
      src.start();
      A.hiss = { src: src, g: g };
    } catch (e) {}
  }
  function audioStop() {
    musicStop();
    try {
      if (A.hiss) A.hiss.src.stop();
    } catch (e) {}
    try {
      if (A.bus) A.bus.disconnect();
    } catch (e) {}
    A.hiss = null;
    A.bus = null;
  }

  function out(c, pan) {
    const g = c.createGain();
    let tail = g;
    try {
      if (c.createStereoPanner) {
        const p = c.createStereoPanner();
        p.pan.value = pan;
        g.connect(p);
        tail = p;
      }
    } catch (e) {}
    tail.connect(A.bus || c.destination);
    return g;
  }
  function burst(c, t, dur, f, q, vol, pan) {
    const s = c.createBufferSource();
    s.buffer = noise(c);
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = f;
    bp.Q.value = q;
    const g = out(c, pan);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(bp);
    bp.connect(g);
    s.start(t, Math.random(), dur + 0.05);
  }
  function tone(c, type, t, f0, f1, dur, vol, pan, lp) {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = out(c, pan);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.05, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    if (lp) {
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = lp;
      o.connect(f);
      f.connect(g);
    } else o.connect(g);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // one creepy sound, far from the last one
  function eerie() {
    const c = ac();
    if (!c || !sfxOn() || !A.bus) return;
    const t = c.currentTime + 0.03;
    const pan = Math.random() * 1.6 - 0.8;
    const k = Math.floor(Math.random() * 6);
    try {
      if (k === 0) {
        // the head of the disk ticks
        for (let i = 0; i < 3; i++) burst(c, t + i * (0.09 + Math.random() * 0.05), 0.04, 2400, 3, 0.16, pan);
      } else if (k === 1) {
        // metal creak
        tone(c, "sawtooth", t, 74, 46, 1.7, 0.07, pan, 380);
      } else if (k === 2) {
        // two far heavy thumps
        tone(c, "sine", t, 55, 33, 0.55, 0.32, pan);
        tone(c, "sine", t + 0.3, 46, 30, 0.6, 0.24, pan);
      } else if (k === 3) {
        // electronic chirps
        for (let i = 0; i < 3; i++) tone(c, "square", t + i * 0.2, 2400, 900, 0.14, 0.035, pan, 5000);
      } else if (k === 4) {
        // a burst of static
        burst(c, t, 1.1, 1500, 5, 0.09, pan);
      } else {
        // the disk spinning down
        tone(c, "sine", t, 320, 70, 1.3, 0.05, pan);
      }
    } catch (e) {}
  }
  function audioTick(dt) {
    // the sound may not have been unlocked when the raid started: try again now and then
    if (!A.bus && sfxOn()) {
      A.retry = (A.retry || 0) - dt;
      if (A.retry <= 0) {
        A.retry = 1.5;
        audioStart();
      }
    }
    A.eerieIn -= dt;
    if (A.eerieIn <= 0) {
      eerie();
      A.eerieIn = 7 + Math.random() * 12;
    }
  }
  function sfxPickup() {
    const c = ac();
    if (!c || !sfxOn()) return;
    const t = c.currentTime + 0.01;
    try {
      tone(c, "triangle", t, 660, 990, 0.14, 0.12, 0);
      tone(c, "triangle", t + 0.12, 990, 1480, 0.18, 0.12, 0);
      burst(c, t + 0.1, 0.25, 4200, 2, 0.05, 0);
    } catch (e) {}
    // then silence: the hiss goes away
    try {
      if (A.hiss) A.hiss.g.gain.setTargetAtTime(0, c.currentTime, 0.1);
    } catch (e) {}
  }
  function sfxRumble() {
    const c = ac();
    if (!c || !sfxOn()) return;
    const t = c.currentTime + 0.01;
    try {
      const s = c.createBufferSource();
      s.buffer = noise(c);
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 150;
      const g = out(c, 0);
      g.gain.setValueAtTime(0.5, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      s.connect(lp);
      lp.connect(g);
      s.start(t, Math.random(), 1);
      tone(c, "sawtooth", t, 60, 36, 0.8, 0.07, 0, 300);
    } catch (e) {}
  }

  // the escape music: a driving minor-key loop that gets more urgent when the time runs low (150 BPM, 16th steps)
  const BPM = 150;
  const STEP = 60 / BPM / 4;
  const ROOTS = [55, 55, 43.65, 49]; // A1 A1 F1 G1
  const CHORDS = [
    [220, 261.63, 329.63, 440],
    [220, 329.63, 440, 523.25],
    [174.61, 220, 261.63, 349.23],
    [196, 246.94, 293.66, 392]
  ];
  const BASS_PAT = [1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 0];

  function musicStart() {
    musicStop();
    if (!musicOn()) return;
    const c = ac();
    if (!c) return;
    try {
      A.mg = c.createGain();
      A.mg.gain.value = 0.45;
      A.mg.connect(c.destination);
      A.m = { next: c.currentTime + 0.08, step: 0, bar: 0 };
      A.mt = setInterval(musicPump, 40);
    } catch (e) {
      A.m = null;
    }
  }
  function musicStop() {
    if (A.mt) clearInterval(A.mt);
    A.mt = null;
    try {
      if (A.mg) A.mg.disconnect();
    } catch (e) {}
    A.mg = null;
    A.m = null;
  }
  function musicTick() {}
  function musicPump() {
    const c = ac();
    if (!c || !A.m || !A.mg) return;
    if (typeof mode !== "undefined" && mode !== "game") {
      musicStop();
      return;
    }
    const pz = typeof paused !== "undefined" && paused;
    A.mg.gain.setTargetAtTime(pz ? 0.07 : 0.45, c.currentTime, 0.05);
    while (A.m.next < c.currentTime + 0.14) {
      try {
        musicStep(c, A.m.next, A.m.step, A.m.bar);
      } catch (e) {}
      A.m.next += STEP;
      A.m.step = (A.m.step + 1) % 16;
      if (A.m.step === 0) A.m.bar++;
    }
  }
  function mNote(c, type, t, f, dur, vol, lp) {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    let tail = o;
    if (lp) {
      const fl = c.createBiquadFilter();
      fl.type = "lowpass";
      fl.frequency.value = lp;
      o.connect(fl);
      tail = fl;
    }
    tail.connect(g);
    g.connect(A.mg);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
  function mNoise(c, t, dur, f, type, vol) {
    const s = c.createBufferSource();
    s.buffer = noise(c);
    const fl = c.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = f;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(fl);
    fl.connect(g);
    g.connect(A.mg);
    s.start(t, Math.random(), dur + 0.03);
  }
  function musicStep(c, t, s, bar) {
    const urgent = escLeft < 90;
    const panic = escLeft < 30;
    const root = ROOTS[bar % 4];
    // drums
    if (s % 4 === 0) {
      const o = c.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(130, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      const g = c.createGain();
      g.gain.setValueAtTime(0.7, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g);
      g.connect(A.mg);
      o.start(t);
      o.stop(t + 0.2);
    } else if (urgent && s === 14) {
      mNote(c, "sine", t, 70, 0.1, 0.35, 0);
    }
    if (s === 4 || s === 12) {
      mNoise(c, t, 0.14, 1900, "bandpass", 0.28);
      mNoise(c, t, 0.05, 900, "highpass", 0.1);
    }
    if (bar >= 1 && (s % 2 === 0 || urgent)) mNoise(c, t, 0.04, 7500, "highpass", s % 4 === 2 ? 0.1 : 0.05);
    // bass
    if (BASS_PAT[s]) mNote(c, "sawtooth", t, s === 6 || s === 14 ? root * 2 : root, STEP * 1.8, 0.2, 420);
    // arpeggio
    if (bar >= 1) {
      const ch = CHORDS[bar % 4];
      mNote(c, "square", t, ch[s % 4], STEP * 0.9, 0.04, 3200);
      if (bar >= 4 && s % 2 === 0) mNote(c, "square", t, ch[(s / 2) % 4] * 2, STEP * 1.6, 0.025, 4200);
    }
    // a siren in the last seconds
    if (panic && s === 0) {
      const o = c.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(620, t);
      o.frequency.linearRampToValueAtTime(1100, t + STEP * 8);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05, t + STEP * 4);
      g.gain.linearRampToValueAtTime(0.0001, t + STEP * 8);
      o.connect(g);
      g.connect(A.mg);
      o.start(t);
      o.stop(t + STEP * 8 + 0.05);
    }
  }

  // ---------------------------------------------------------------- public
  const api = {
    CFG: CFG,
    begin: begin,
    end: end,
    tick: tick,
    collide: collide,
    updateIntro: updateIntro,
    drawBack: drawBack,
    drawFront: drawFront,
    drawScreen: drawScreen,
    // true while the disk raid is on (the normal background music stays silent, the sandbox too)
    silenceMusic() {
      return running;
    },
    shake() {
      if (!running) return null;
      const a = shakeT > 0 ? Math.min(1, shakeT * 2) * 7 : phase === "escape" ? 1.4 : 0;
      return a > 0 ? { x: (Math.random() - 0.5) * a, y: (Math.random() - 0.5) * a } : null;
    },
    label() {
      return phase === "escape" ? "ESCAPE " + fmt(escLeft) : fmt(tLeft);
    },
    // for tests and the sandbox
    _state() {
      return { phase: phase, tLeft: tLeft, escLeft: escLeft, cells: cells.length, rings: N, w: W, level: lvKey, gate: gate && { x: gate.mx, y: gate.my }, file: fileAt, exit: exitCell && { x: exitCell.mx, y: exitCell.my }, pending: pending.length };
    },
    _internals: { get cells() { return cells; }, get gate() { return gate; }, get exitCell() { return exitCell; }, bfs: bfs, cellAt: cellAt, pickup: pickup, startEscape: startEscape, sealStep: sealStep }
  };
  return api;
})();

// ===== RaidBoss: the screen shake of this raid joins the shake of the bosses =====
// (this file is loaded after src/corebay.js)
(function () {
  if (typeof RaidBoss === "undefined" || typeof RaidBoss.shake !== "function") return;
  const old = RaidBoss.shake;
  RaidBoss.shake = function () {
    return DiskMaze.shake() || old.apply(RaidBoss, arguments);
  };
})();
