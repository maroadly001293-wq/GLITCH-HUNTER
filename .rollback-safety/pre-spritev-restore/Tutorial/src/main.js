const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const menu = document.getElementById("mainMenu");
const cinematic = document.getElementById("cinematicText");
const cinematicMessage = document.getElementById("cinematicMessage");
const hud = document.getElementById("gameHUD");
const statusText = document.getElementById("systemStatus");

const moveButton = document.getElementById("moveButton");
const pauseButton = document.getElementById("pauseButton");
const pauseScreen = document.getElementById("pauseScreen");
const resumeButton = document.getElementById("resumeButton");
const quitButton = document.getElementById("quitButton");
const joystick = document.getElementById("joystick");
const joystickKnob = document.getElementById("joystickKnob");

const joystickInput = { x: 0, y: 0, active: false };
const JOYSTICK_RADIUS = 36;

let width = 0;
let height = 0;
let dpr = 1;
let mode = "menu";
let lastTime = 0;
let elapsed = 0;
let cinematicTime = 0;
let hitFlash = 0;
let shockwave = 0;

const center = { x: 0, y: 0 };

const player = {
  x: 0,
  y: 0,
  targetX: 0,
  targetY: 0,
  visible: false
};

// ===== BOSS STATE (v2.0) =====
const BOSS_WARNING_TIME = 2.8;
const BOSS_INTRO_TIME = 1.6;
const BOSS_GRACE = 0.7;
let boss = null;
let pendingBossDef = null;
let bossTimer = 0;
let bossFlash = 0;
let bossGrace = 0;
let bossDefeatedWave = 0;
let enemyBullets = [];
let bossRings = [];
let arena = null;
let camReturn = 0;
let ending = null;
let paused = false;
// gallery boss fight (glitch.OS): { bossId, def, time, damage, result } or null
let fight = null;
const QUIT_LABEL_MENU = quitButton.textContent;
const cam = { x: 0, y: 0 };

const threats = Array.from({ length: 18 }, (_, i) => ({
  angle: (Math.PI * 2 * i) / 18,
  radius: 105 + Math.random() * 100,
  speed: 0.25 + Math.random() * 0.55,
  size: 3 + Math.random() * 4,
  type: i % 3
}));

// ===== BUGS (v0.3): pixel-art insects that hunt the player =====
const BUG_ROWS = [
  [
    "..#.....#..",
    "...#...#...",
    "..#######..",
    ".##.###.##.",
    "###########",
    "#.#######.#",
    "#.#.....#.#",
    "...##.##..."
  ],
  [
    "..#.....#..",
    "#..#...#..#",
    "#.#######.#",
    "###.###.###",
    "###########",
    ".#########.",
    "..#.....#..",
    ".#.......#."
  ]
];

const BUG_SCALES = [2, 3, 4];
const BUG_PAD = 6;
const BUG_MAX = 26;
const PLAYER_HIT_R = 10;

const BUG_TIERS = [
  { speed: [95, 130], damage: 3, radius: 9 },
  { speed: [70, 95], damage: 5, radius: 13 },
  { speed: [48, 68], damage: 8, radius: 17 }
];

function makeBugSprite(rows, scale) {
  const c = document.createElement("canvas");
  c.width = 11 * scale + BUG_PAD * 2;
  c.height = 8 * scale + BUG_PAD * 2;
  const g = c.getContext("2d");
  g.fillStyle = "#39ff14";
  g.shadowColor = "#39ff14";
  g.shadowBlur = 6;
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      if (rows[y][x] === "#") {
        g.fillRect(BUG_PAD + x * scale, BUG_PAD + y * scale, scale, scale);
      }
    }
  }
  return c;
}

const BUG_SPRITES = BUG_SCALES.map((scale) =>
  BUG_ROWS.map((rows) => makeBugSprite(rows, scale))
);

const ramEl = document.getElementById("ramValue");
const cpuEl = document.getElementById("cpuValue");
const gpuEl = document.getElementById("gpuValue");

// CPU and GPU readouts come from the installed hardware
function refreshHardwareHud() {
  cpuEl.textContent = Hardware.cpuLabel();
  gpuEl.textContent = Hardware.gpuLabel();
  const cpuNameEl = document.getElementById("cpuName");
  if (cpuNameEl) cpuNameEl.textContent = Hardware.cpu().short || "CPU";
  const ramNameEl = document.getElementById("ramName");
  if (ramNameEl) ramNameEl.textContent = Hardware.ramLabel(Inventory.ram());
  const gpuNameEl = document.getElementById("gpuName");
  if (gpuNameEl) gpuNameEl.textContent = Hardware.gpu().short || "GPU";
}
refreshHardwareHud();
const hintEl = document.querySelector(".hud-hint");

// ===== OVERCLOCK ("speed breaker") + DEVICE HEAT =====
// +20% to fire rate, damage, bullet speed and endurance while ON. Heat rises while ON and falls
// by itself over time; at 100% = OVERHEAT (locked until cooled). Times come from Hardware.overclock.
// Tap the button again to switch it off early. Resets at the start of each run.
const ocBtn = document.getElementById("ocButton");
let lastOcOn = false;
function spritevButtonLockActive() {
  return typeof RaidBoss !== "undefined" && RaidBoss.active && RaidBoss.active() &&
    typeof RaidBoss.buttonsDisabled === "function" && RaidBoss.buttonsDisabled();
}
function updateBossControls() {
  const locked = spritevButtonLockActive();
  if (pauseButton) pauseButton.disabled = locked;
  if (joystick) joystick.classList.toggle("spritev-controls-locked", locked);
}
function updateOcButton() {
  if (!ocBtn) return;
  const o = Hardware.oc;
  const buttonLock = spritevButtonLockActive();
  const ocLock = typeof RaidBoss !== "undefined" && RaidBoss.active && RaidBoss.active() &&
    typeof RaidBoss.ocLocked === "function" && RaidBoss.ocLocked();
  ocBtn.disabled = buttonLock || ocLock;
  ocBtn.classList.toggle("spritev-oc-locked", !!ocLock);
  if ((o.state === "on") !== lastOcOn) {
    lastOcOn = o.state === "on";
    refreshHardwareHud();
  }
  ocBtn.classList.toggle("oc-on", o.state === "on");
  ocBtn.classList.toggle("oc-hot", o.state === "overheat");
  hud.classList.toggle("oc-active", o.state === "on");
  ocBtn.style.setProperty("--heat", Math.round(o.heat) + "%");
  const needle = document.getElementById("heatNeedle");
  if (needle) needle.style.transform = "rotate(" + (-135 + o.heat * 2.7) + "deg)";
  const gauge = document.getElementById("heatGauge");
  if (gauge) {
    gauge.classList.toggle("on", o.state === "on");
    gauge.classList.toggle("hot", o.state === "overheat");
  }
  const sup = Hardware.ocSupport();
  ocBtn.classList.toggle("oc-locked", o.state === "ready" && !sup.ok);
  ocBtn.textContent = ocLock ? "OC LOCKED " + (typeof RaidBoss.ocLockRemaining === "function" ? Math.ceil(RaidBoss.ocLockRemaining()) : "") + "s" :
    o.state === "on" ? "OC " + Math.ceil(o.remaining()) + "s  " + Math.round(o.heat) + "%" :
    o.state === "overheat" ? "OVERHEAT " + Math.ceil(o.remaining()) + "s" :
    !sup.ok ? "LOCKED: " + sup.reason :
    "OVERCLOCK  " + Math.round(100 - o.heat) + "%";
}
if (ocBtn) {
  ocBtn.addEventListener("click", () => {
    if (mode !== "game" || paused || spritevButtonLockActive() ||
      (typeof RaidBoss !== "undefined" && RaidBoss.active && RaidBoss.active() && typeof RaidBoss.ocLocked === "function" && RaidBoss.ocLocked())) return;
    if (Hardware.oc.state === "on") {
      Hardware.oc.stop();
    } else if (Hardware.oc.start()) {
      if (navigator.vibrate) navigator.vibrate([40, 30, 40]);
    }
    updateOcButton();
  });
}

let bugs = [];
let sparks = [];
let ram = 0;
let runTime = 0;
let spawnTimer = 0;
let lastSec = -1;
let overAt = 0;

function setRam() {
  if (ramEl) ramEl.textContent = Math.round(ram) + "%";
}

function tickHint() {
  const sec = Math.floor(runTime);
  if (sec !== lastSec && hintEl) {
    lastSec = sec;
    hintEl.textContent = fight
      ? "BOSS FIGHT  |  TIME " + GalleryScores.fmtTime(fight.time) + "  |  DAMAGE " + Math.round(fight.damage) + "%"
      : waveLabel() + "  |  KREPT " + runKrept + "  |  KILLS " + kills;
  }
}

function resetRun() {
  Hardware.oc.reset();
  updateOcButton();
  bugs = [];
  sparks = [];
  bullets = [];
  fx = [];
  kills = 0;
  fireTimer = 0.3;
  runKrept = 0;
  runBanked = false;
  freezeTime = 0;
  slowTime = 0;
  floats = [];
  boss = null;
  pendingBossDef = null;
  bossTimer = 0;
  bossFlash = 0;
  bossGrace = 0;
  bossDefeatedWave = 0;
  enemyBullets = [];
  bossRings = [];
  arena = null;
  camReturn = 0;
  ending = null;
  if (typeof RaidBoss !== "undefined") RaidBoss.reset();
  cam.x = player.x;
  cam.y = player.y;
  startWave(START_WAVE);

  player.angle = 0;
  ram = 0;
  runTime = 0;
  spawnTimer = 0.8;
  lastSec = -1;
  setRam();
  if (hintEl) hintEl.textContent = "SURVIVE THE GLITCHES";
}

function startRun() {
  resetRun();
  player.x = center.x;
  player.y = center.y;
  cam.x = player.x;
  cam.y = player.y;
  refreshHardwareHud();
  mode = "game";
  statusText.textContent = "SURVIVAL ACTIVE";
}

// ===== MENU UI (v1.0) =====
const menuKreptEl = document.getElementById("menuKreptValue");
function updateMenuKrept() {
  if (menuKreptEl && typeof Wallet !== 'undefined') {
    menuKreptEl.textContent = Wallet.get();
  }
}
document.addEventListener("DOMContentLoaded", updateMenuKrept);

function gameOver() {
  mode = "gameover";
  bankRun();
  overAt = elapsed;
  resetJoystick();
  statusText.textContent = "SYSTEM OVERLOAD";
  updateMenuKrept();
}

// l1: time and damage of the raid boss fight (kept in the Photo Gallery)
let raidBossStat = { t: 0, dmg: 0 };

function hurt(amount) {
  if (mode !== "game") return;
  // k1: nobody can hurt the ship while EUCLID's warning / entrance cutscene plays
  if (typeof EuclidBoss !== "undefined" && EuclidBoss.frozen()) return;
  if (typeof CoreBay !== "undefined" && CoreBay.frozen()) return;
  const ramBefore = ram;
  // l1: the raid difficulty multiplies the damage the ship takes
  if (typeof Difficulty !== "undefined") amount *= Difficulty.dmgMul();
  ram = Math.min(100, ram + amount / Hardware.enduranceMult(Inventory.ram()));
  if (fight) fight.damage += ram - ramBefore;
  if (typeof RaidBoss !== "undefined" && RaidBoss.active()) raidBossStat.dmg += ram - ramBefore;
  hitFlash = 0.15;
  setRam();
  if (navigator.vibrate) navigator.vibrate(40);
  if (ram >= 100) gameOver();
}

function burst(x, y) {
  if (sparks.length > 120) return;
  for (let i = 0; i < 8; i++) {
    const a = Math.random() * 6.283;
    const sp = 40 + Math.random() * 90;
    sparks.push({
      x: x,
      y: y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      t: 0.45
    });
  }
}

function spawnBug(forceTier) {
  const tier = forceTier === undefined ? pickTier() : forceTier;
  const t = BUG_TIERS[tier];
  // CAMERA (v0.4): spawn in a ring just outside the view
  const spawnAngle = Math.random() * 6.283;
  const spawnDist = Math.hypot(width, height) / 2 + 40;
  const rp = typeof Raid !== "undefined" && Raid.active ? Raid.spawnPos(player, cam, width, height) : null;
  const x = rp ? rp.x : player.x + Math.cos(spawnAngle) * spawnDist;
  const y = rp ? rp.y : player.y + Math.sin(spawnAngle) * spawnDist;

  bugs.push({
    x: x,
    y: y,
    tier: tier,
    r: t.radius,
    damage: t.damage,
    hp: BUG_HP[tier],
    speed: (t.speed[0] + Math.random() * (t.speed[1] - t.speed[0])) * waveSpeedMul(),
    wobble: 0.2 + Math.random() * 0.6,
    wobbleFreq: 1.5 + Math.random() * 2.5,
    phase: Math.random() * 6.283,
    anim: Math.random() * 2,
    animSpeed: 4 + Math.random() * 4,
    frame: 0,
    dead: false
  });
}

function updateBugs(dt) {
  // l1: every new enemy of a raid gets the difficulty (health, speed) once
  if (typeof Difficulty !== "undefined" && Difficulty.live()) {
    const hm = Difficulty.hpMul();
    const sm = Difficulty.spdMul();
    for (const e of bugs) {
      if (e._dif) continue;
      e._dif = 1;
      if (hm !== 1) {
        e.hp *= hm;
        if (e.maxHp) e.maxHp *= hm;
      }
      if (sm !== 1 && typeof e.speed === "number") e.speed *= sm;
    }
  }
  runTime += dt;
  spawnTimer -= dt;

  const maxBugs = waveMaxBugs();
  if (waveSpawning && spawnTimer <= 0 && bugs.length < maxBugs) {
    spawnBug();
    spawnTimer = waveSpawnGap();
  }

  for (const b of bugs) {
    const dx = player.x - b.x;
    const dy = player.y - b.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (!(typeof Raid !== "undefined" && Raid.active) && dist > (Math.hypot(width, height) / 2 + 40) * 1.25) {
      const ra = Math.random() * 6.283;
      const rd = Math.hypot(width, height) / 2 + 40;
      b.x = player.x + Math.cos(ra) * rd;
      b.y = player.y + Math.sin(ra) * rd;
      continue;
    }
    if (b.kind && b.kind !== "bug") {
      stepSpecial(b, dt, dx, dy, dist);
      continue;
    }

    if (b.fleeing) {
      b.x -= (dx / dist) * b.speed * dt;
      b.y -= (dy / dist) * b.speed * dt;
      b.anim += dt * b.animSpeed;
      b.frame = Math.floor(b.anim) % 2;
      continue;
    }

    let ux = dx / dist;
    let uy = dy / dist;
    if (typeof Raid !== "undefined" && Raid.active) {
      const st = Raid.steerDir(b, ux, uy, player.x, player.y);
      ux = st.x;
      uy = st.y;
    }

    const weave = Math.sin(runTime * b.wobbleFreq + b.phase) * b.wobble;
    let vx = (ux - uy * weave) * b.speed;
    let vy = (uy + ux * weave) * b.speed;

    for (const o of bugs) {
      if (o === b) continue;
      const sx = b.x - o.x;
      const sy = b.y - o.y;
      const sd = Math.hypot(sx, sy);
      if (sd > 0 && sd < 20) {
        vx += (sx / sd) * 40;
        vy += (sy / sd) * 40;
      }
    }

    b.x += vx * dt;
    b.y += vy * dt;
    if (typeof Raid !== "undefined" && Raid.active) Raid.collide(b, b.r);
    b.anim += dt * b.animSpeed;
    b.frame = Math.floor(b.anim) % 2;

    if (dist < b.r + PLAYER_HIT_R) {
      b.dead = true;
      burst(b.x, b.y);
      hurt(b.damage);
    }
  }

  bugs = bugs.filter((b) => !b.dead);

  for (const sp of sparks) {
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.t -= dt;
  }
  sparks = sparks.filter((sp) => sp.t > 0);

  tickHint();
}

function drawBugs() {
  ctx.imageSmoothingEnabled = false;

  for (const b of bugs) {
    if (b.kind && b.kind !== "bug") {
      drawSpecial(b);
      continue;
    }
    const spr = BUG_SPRITES[b.tier][b.frame];
    ctx.drawImage(
      spr,
      Math.round(b.x - spr.width / 2),
      Math.round(b.y - spr.height / 2)
    );
  }

  ctx.imageSmoothingEnabled = true;

  ctx.fillStyle = "#39ff14";
  for (const sp of sparks) {
    ctx.globalAlpha = Math.max(0, sp.t * 2);
    ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 3, 3);
  }
  ctx.globalAlpha = 1;
}

// ===== DEATH SCREEN & GLITCH (v1.1) =====
const deathSkullImg = new Image();
deathSkullImg.src = "assets/death-skull.png";

// k1: leave straight from the death screen (raids, sandbox and gallery fights)
const QUIT_OVER_DY = 172;
function canQuitFromGameOver() {
  return !!((typeof Raid !== "undefined" && Raid.active) || (typeof Sandbox !== "undefined" && Sandbox.active) || fight);
}

function drawGameOver() {
  ctx.save();
  
  // Screen Glitch Effect (Scratch)
  const sinceOver = elapsed - overAt;
  const glitchBurst = sinceOver < 0.25 || sinceOver % 2.6 > 2.35;
  const glitchOffset = glitchBurst ? (Math.random() - 0.5) * 14 : 0;
  ctx.translate(glitchOffset, 0);

  // Dark background
  ctx.fillStyle = "rgba(0, 0, 0, 0.85)";
  ctx.fillRect(0, 0, width, height);

  // Red/Neon scanlines effect on death
  ctx.fillStyle = "rgba(255, 0, 0, 0.05)";
  for(let i = 0; i < height; i += 4) {
      ctx.fillRect(0, i, width, 1);
  }

  ctx.textAlign = "center";
  
  // Skull Image
  if (deathSkullImg.complete) {
    const imgSize = Math.min(width, height) * 0.25;
    ctx.drawImage(deathSkullImg, center.x - imgSize/2, center.y - 80 - imgSize/2, imgSize, imgSize);
  } else {
    ctx.fillStyle = "#39ff14";
    ctx.font = "bold 40px monospace";
    ctx.fillText("⚠️", center.x, center.y - 60);
  }

  // Text
  ctx.fillStyle = "#ff003c"; // Red overload
  ctx.font = "bold 32px monospace";
  ctx.fillText("SYSTEM OVERLOAD", center.x, center.y + 20);

  ctx.fillStyle = "#39ff14";
  ctx.font = "18px monospace";
  if (fight) {
    ctx.fillText(fight.def.name + "  |  TIME " + GalleryScores.fmtTime(fight.time), center.x, center.y + 60);
    ctx.fillStyle = "#ffd23f";
    ctx.fillText("DAMAGE " + Math.round(fight.damage) + "%", center.x, center.y + 90);
  } else {
    ctx.fillText((Sandbox.active ? "SANDBOX ZONE" : "WAVE " + wave) + "  |  KILLS " + kills, center.x, center.y + 60);

    ctx.fillStyle = "#ffd23f";
    ctx.fillText(Sandbox.active ? "NOTHING IS SAVED HERE" : "KREPT +" + runKrept + "  (TOTAL " + Wallet.get() + ")", center.x, center.y + 90);
  }

  ctx.fillStyle = "#159b08";
  ctx.font = "bold 16px monospace";
  ctx.fillText("[ TAP TO RETRY ]", center.x, center.y + 130);
  if (canQuitFromGameOver()) {
    ctx.fillStyle = "#ffd23f";
    ctx.font = "bold 16px monospace";
    ctx.fillText("[ QUIT TO DESKTOP ]", center.x, center.y + QUIT_OVER_DY);
  }
  
  ctx.restore();
}

window.addEventListener("pointerdown", (event) => {
  if (mode !== "gameover") return;
  if (elapsed - overAt < 0.8) return;
  if (canQuitFromGameOver() && Math.abs(event.clientY - (center.y + QUIT_OVER_DY)) < 22) {
    returnToMenu();
    return;
  }
  if (event.target && event.target.closest && event.target.closest("button, a")) return;
  if (Sandbox.active) startSandbox();
  else if (fight) startGalleryFight(fight.bossId);
  else if (typeof Raid !== "undefined" && Raid.active) {
    if (Difficulty.practice) startBossReplay(Raid.id);
    else startRaid(Raid.id, true);
  }
  else startRun();
});

// ===== CINEMATIC (v0.5): chip + metal core, bug swarm, cracks, breach =====
const MENU_CHIP_Y = 0.28;
const SWARM_COUNT = 22;
const ATTACKERS = 14;
const ATTACK_START = 0.5;
const ATTACK_GAP = 0.22;
const DIVE_SPEED = 240;
const BREACH_TIME = 0.9;
const MESSAGE_TIME = 1.4;

const swarm = Array.from({ length: SWARM_COUNT }, (_, i) => ({
  a: (Math.PI * 2 * i) / SWARM_COUNT + Math.random() * 0.4,
  rMul: 1.25 + Math.random() * 0.75,
  speed: (0.25 + Math.random() * 0.45) * (i % 2 === 0 ? 1 : -1),
  phase: Math.random() * 6.283,
  tier: i % 5 === 0 ? 2 : i % 2 === 0 ? 0 : 1,
  animSpeed: 4 + Math.random() * 4,
  x: 0,
  y: 0,
  dive: 0,
  attackAt: Infinity,
  diving: false,
  dead: false
}));

let swarmT = 0;
let hits = 0;
let crackShown = 0;
let breachT = -1;
let cinShake = 0;
let cinWave = 0;
let cracks = [];

function chipSize() {
  return Math.min(width, height) * 0.46;
}

function chipPos() {
  const menuY = height * MENU_CHIP_Y;
  if (mode === "cinematic") {
    const k = Math.min(1, cinematicTime / 0.6);
    const e = k * k * (3 - 2 * k);
    return { x: center.x, y: menuY + (center.y - menuY) * e };
  }
  return { x: center.x, y: menuY };
}

function swarmPos(b, t, cx, cy, half) {
  const rr = half * b.rMul + Math.sin(t * 2 + b.phase) * 8;
  const ang = b.a + t * b.speed;
  return { x: cx + Math.cos(ang) * rr, y: cy + Math.sin(ang) * rr * 0.85 };
}

function makeCracks() {
  const list = [];
  const branches = 9;
  for (let i = 0; i < branches; i++) {
    let a = (Math.PI * 2 * i) / branches + (Math.random() - 0.5) * 0.4;
    const pts = [{ a: a, r: 0.02 }];
    let r = 0.02;
    while (r < 0.95) {
      r += 0.08 + Math.random() * 0.1;
      a += (Math.random() - 0.5) * 0.45;
      pts.push({ a: a, r: Math.min(r, 1) });
    }
    list.push(pts);
  }
  return list;
}

function setIntegrity() {
  const pct = Math.max(0, Math.round(100 * (1 - hits / ATTACKERS)));
  statusText.textContent = "CORE INTEGRITY " + pct + "%";
}

function drawSparks() {
  ctx.fillStyle = "#39ff14";
  for (const sp of sparks) {
    ctx.globalAlpha = Math.max(0, sp.t * 2);
    ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 3, 3);
  }
  ctx.globalAlpha = 1;
}

function drawChip(cx, cy, size) {
  const half = size / 2;
  const pinN = 6;
  const pinLen = size * 0.09;
  const pinW = size * 0.05;

  ctx.fillStyle = "#2d7a2d";
  for (let i = 0; i < pinN; i++) {
    const o = -half + size * (0.14 + (0.72 * i) / (pinN - 1)) - pinW / 2;
    ctx.fillRect(cx + o, cy - half - pinLen, pinW, pinLen);
    ctx.fillRect(cx + o, cy + half, pinW, pinLen);
    ctx.fillRect(cx - half - pinLen, cy + o, pinLen, pinW);
    ctx.fillRect(cx + half, cy + o, pinLen, pinW);
  }

  ctx.fillStyle = "#0b120b";
  ctx.fillRect(cx - half, cy - half, size, size);
  ctx.strokeStyle = "#1f6b1f";
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - half, cy - half, size, size);

  ctx.strokeStyle = "rgba(57,255,20,0.18)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const o = -half * 0.6 + (half * 1.2 * i) / 3;
    ctx.moveTo(cx + o, cy - half);
    ctx.lineTo(cx + o, cy - half * 0.45);
    ctx.moveTo(cx + o, cy + half);
    ctx.lineTo(cx + o, cy + half * 0.45);
    ctx.moveTo(cx - half, cy + o);
    ctx.lineTo(cx - half * 0.45, cy + o);
    ctx.moveTo(cx + half, cy + o);
    ctx.lineTo(cx + half * 0.45, cy + o);
  }
  ctx.stroke();

  ctx.fillStyle = "#39ff14";
  ctx.fillRect(cx - half + 6, cy - half + 6, 5, 5);

  ctx.font = "bold " + Math.max(9, Math.round(size * 0.075)) + "px monospace";
  ctx.textAlign = "center";
  ctx.fillText("CORE CENTER", cx, cy + half - size * 0.07);
  ctx.textAlign = "start";
}

function drawMetalCore(cx, cy, r) {
  const g = ctx.createRadialGradient(
    cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r
  );
  g.addColorStop(0, "#eef6ee");
  g.addColorStop(0.45, "#97a897");
  g.addColorStop(1, "#2c372c");

  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#39ff14";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();
}

function drawInnerGlow(cx, cy, r, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, "rgba(180,255,160," + a.toFixed(3) + ")");
  g.addColorStop(0.5, "rgba(57,255,20," + (a * 0.6).toFixed(3) + ")");
  g.addColorStop(1, "rgba(57,255,20,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawCracks(cx, cy, half, p) {
  if (p <= 0.02) return;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (let pass = 0; pass < 2; pass++) {
    ctx.lineWidth = pass === 0 ? 5 : 1.8;
    ctx.strokeStyle = pass === 0 ? "rgba(57,255,20,0.25)" : "#c8ffb8";
    ctx.beginPath();

    for (const pts of cracks) {
      let started = false;
      let px = 0;
      let py = 0;
      let pr = 0;

      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        const x = cx + Math.cos(pt.a) * pt.r * half;
        const y = cy + Math.sin(pt.a) * pt.r * half;

        if (pt.r > p) {
          if (started) {
            const k = (p - pr) / (pt.r - pr);
            ctx.lineTo(px + (x - px) * k, py + (y - py) * k);
          }
          break;
        }

        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
        px = x;
        py = y;
        pr = pt.r;
      }
    }
    ctx.stroke();
  }
}

function drawFragments(cx, cy, r, t) {
  const n = 7;
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - t * 1.1);
  for (let i = 0; i < n; i++) {
    const a0 = (Math.PI * 2 * i) / n;
    const a1 = (Math.PI * 2 * (i + 1)) / n;
    const am = (a0 + a1) / 2;
    const off = t * r * 2.4;
    const ox = cx + Math.cos(am) * off;
    const oy = cy + Math.sin(am) * off;
    ctx.fillStyle = i % 2 === 0 ? "#8a9a8a" : "#5d6c5d";
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.arc(ox, oy, r, a0, a1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSwarmBug(b, x, y, t) {
  const frame = Math.floor(t * b.animSpeed + b.phase) % 2;
  const spr = BUG_SPRITES[b.tier][frame];
  ctx.drawImage(
    spr,
    Math.round(x - spr.width / 2),
    Math.round(y - spr.height / 2)
  );
}

function drawMenuScene(t) {
  const pos = chipPos();
  const size = chipSize();
  const half = size / 2;

  drawChip(pos.x, pos.y, size);
  drawMetalCore(pos.x, pos.y, size * 0.26);

  ctx.imageSmoothingEnabled = false;
  for (const b of swarm) {
    const p = swarmPos(b, t, pos.x, pos.y, half);
    drawSwarmBug(b, p.x, p.y, t);
  }
  ctx.imageSmoothingEnabled = true;
}

function initCinematicScene() {
  hits = 0;
  crackShown = 0;
  breachT = -1;
  cinShake = 0;
  cinWave = 0;
  cracks = makeCracks();
  sparks = [];

  swarm.forEach((b) => {
    b.diving = false;
    b.dead = false;
    b.dive = 0;
    b.attackAt = Infinity;
  });

  const order = swarm.map((_, i) => i).sort(() => Math.random() - 0.5);
  order.slice(0, ATTACKERS).forEach((idx, n) => {
    swarm[idx].attackAt = ATTACK_START + n * ATTACK_GAP;
  });
}

function beginBreach() {
  breachT = 0;
  crackShown = 1;
  cinShake = 18;
  if (navigator.vibrate) navigator.vibrate([90, 40, 200]);
  statusText.textContent = "CORE BREACHED";
}

function finishCinematic() {
  cinematic.classList.add("hidden");
  cinematicMessage.textContent = "";
  hud.classList.remove("hidden");
  player.visible = true;
  startRun();
}

function updateCinematicScene(dt) {
  cinematicTime += dt;
  const t = cinematicTime;
  const pos = chipPos();
  const half = chipSize() / 2;
  const coreR = chipSize() * 0.26;

  cinShake = Math.max(0, cinShake - dt * 30);

  for (const sp of sparks) {
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.t -= dt;
  }
  sparks = sparks.filter((sp) => sp.t > 0);

  for (const b of swarm) {
    if (b.dead) continue;

    if (!b.diving) {
      const p = swarmPos(b, swarmT, pos.x, pos.y, half);
      b.x = p.x;
      b.y = p.y;
      if (breachT < 0 && t >= b.attackAt) {
        b.diving = true;
        b.dive = 0;
      }
    } else {
      b.dive += dt;
      const dx = pos.x - b.x;
      const dy = pos.y - b.y;
      const d = Math.hypot(dx, dy) || 1;
      const speed = DIVE_SPEED * (1 + b.dive * 1.5);
      b.x += (dx / d) * speed * dt;
      b.y += (dy / d) * speed * dt;

      if (d < coreR * 1.1) {
        b.dead = true;
        burst(b.x, b.y);
        hits++;
        cinShake = 6 + (hits / ATTACKERS) * 8;
        if (navigator.vibrate) navigator.vibrate(40);
        setIntegrity();
      }
    }

    if (breachT >= 0 && !b.dead) {
      const wd = Math.hypot(b.x - pos.x, b.y - pos.y);
      if (wd <= cinWave) {
        b.dead = true;
        burst(b.x, b.y);
      }
    }
  }

  if (breachT < 0) {
    crackShown += (hits / ATTACKERS - crackShown) * Math.min(1, dt * 8);
    if (hits >= ATTACKERS && crackShown > 0.97) beginBreach();
  } else {
    breachT += dt;
    cinWave = breachT * 520;
    player.x = pos.x;
    player.y = pos.y;
    player.angle = 0;

    if (breachT > 0.5 && cinematicMessage.textContent === "") {
      cinematicMessage.textContent = "GET OVER HERE!!!";
    }
    if (breachT > BREACH_TIME + MESSAGE_TIME) finishCinematic();
  }
}

function drawCinematic() {
  const pos = chipPos();
  const size = chipSize();
  const half = size / 2;
  const coreR = size * 0.26;

  ctx.save();
  if (cinShake > 0) {
    ctx.translate(
      (Math.random() - 0.5) * cinShake * 2,
      (Math.random() - 0.5) * cinShake * 2
    );
  }

  drawChip(pos.x, pos.y, size);

  if (breachT < 0) {
    drawMetalCore(pos.x, pos.y, coreR);
    drawCracks(pos.x, pos.y, half, crackShown);
    if (crackShown > 0.02) {
      drawInnerGlow(pos.x, pos.y, coreR * 1.3, crackShown * 0.6);
    }
  } else {
    drawInnerGlow(pos.x, pos.y, coreR * 1.8, 0.9 * Math.max(0, 1 - breachT / 1.4));
    drawFragments(pos.x, pos.y, coreR, Math.min(1, breachT / 0.6));
    drawCracks(pos.x, pos.y, half, 1);

    const k = Math.min(1, breachT / 0.5);
    const sc = 0.2 + 0.8 * (k * k * (3 - 2 * k));
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.scale(sc, sc);
    ctx.translate(-pos.x, -pos.y);
    drawPlayer();
    ctx.restore();
  }

  ctx.imageSmoothingEnabled = false;
  for (const b of swarm) {
    if (b.dead) continue;
    drawSwarmBug(b, b.x, b.y, swarmT);
  }
  ctx.imageSmoothingEnabled = true;

  drawSparks();

  if (breachT >= 0) {
    const maxR = Math.hypot(width, height) / 2 + 40;
    const a = Math.max(0, 1 - cinWave / maxR);
    ctx.strokeStyle = "rgba(57,255,20," + a.toFixed(2) + ")";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, cinWave, 0, Math.PI * 2);
    ctx.stroke();

    if (breachT < 0.25) {
      ctx.fillStyle =
        "rgba(200,255,190," + ((0.25 - breachT) * 1.6).toFixed(3) + ")";
      ctx.fillRect(0, 0, width, height);
    }
  }

  ctx.restore();
}

// ===== WEAPONS (v0.6): auto-fire bullets, bug health =====
const BUG_HP = [10, 20, 40];

let bullets = [];
let fx = [];
let fireTimer = 0;
let kills = 0;

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function pickTarget(range) {
  let best = null;
  let bestD = range > 0 ? range : Infinity;
  for (const b of bugs) {
    if (b.dead) continue;
    if (
      Math.abs(b.x - cam.x) > width / 2 ||
      Math.abs(b.y - cam.y) > height / 2
    ) {
      continue;
    }
    if (typeof Raid !== "undefined" && Raid.active && Raid.blocked(player.x, player.y, b.x, b.y)) continue;
    const d = Math.hypot(b.x - player.x, b.y - player.y);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  const wt = typeof RaidBoss !== "undefined" ? RaidBoss.target() : null;
  if (wt && Math.abs(wt.x - cam.x) < width / 2 && Math.abs(wt.y - cam.y) < height / 2) {
    const wd = Math.hypot(wt.x - player.x, wt.y - player.y);
    if (!(range > 0) || wd < range) best = wt;
  }
  if (boss && wavePhase === "boss_fight") {
    const d = Math.hypot(boss.x - player.x, boss.y - player.y);
    if (
      d < bestD &&
      Math.abs(boss.x - cam.x) < width / 2 &&
      Math.abs(boss.y - cam.y) < height / 2
    ) {
      bestD = d;
      best = boss;
    }
  }
  return best;
}

function impact(x, y, color, count) {
  if (fx.length > 160) return;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * 6.283;
    const sp = 60 + Math.random() * 120;
    fx.push({
      x: x,
      y: y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      t: 0.25,
      c: color
    });
  }
}

function fireBullet(angle, weapon, target) {
  const muzzle = 16;
  const x = player.x + Math.cos(angle) * muzzle;
  const y = player.y + Math.sin(angle) * muzzle;

  bullets.push({
    x: x,
    y: y,
    px: x,
    py: y,
    vx: Math.cos(angle) * (weapon.speed * Hardware.bulletSpeedMult()),
    vy: Math.sin(angle) * (weapon.speed * Hardware.bulletSpeedMult()),
    angle: angle,
    life: weapon.life,
    dmg: weapon.damage * Hardware.damageMult(),
    len: weapon.length,
    w: weapon.width,
    c: weapon.color
  });
  if (typeof Upgrades !== "undefined") Upgrades.arm(bullets[bullets.length - 1], target); // p1: ACCURACY upgrade

  impact(x, y, weapon.color, 3);
}

function updateWeapons(dt) {
  Hardware.oc.tick(dt);
  updateOcButton();
  // overclock heals: -1% RAM every 2 seconds while it is ON
  if (Hardware.oc.state === "on" && ram > 0) {
    ram = Math.max(0, ram - 0.5 * dt);
    setRam();
  }
  const ship = Loadout.ship();
  const weapon = Loadout.weapon();

  fireTimer -= dt;
  if (fireTimer <= 0 && freezeTime <= 0) {
    const target = ship.aim === "nearest" ? pickTarget(weapon.range) : null;

    if (target) {
      fireBullet(Math.atan2(target.y - player.y, target.x - player.x), weapon, target);
      fireTimer = weapon.cooldown / Hardware.fireRateMult();
    } else if (ship.aim === "forward") {
      fireBullet((player.angle || 0) - Math.PI / 2, weapon);
      fireTimer = weapon.cooldown / Hardware.fireRateMult();
    } else {
      fireTimer = 0;
    }
  }

  for (const bl of bullets) {
    if (bl.hm) Upgrades.steer(bl, dt); // p1: ACCURACY upgrade bends the bullet toward its target
    bl.px = bl.x;
    bl.py = bl.y;
    bl.x += bl.vx * dt;
    bl.y += bl.vy * dt;
    bl.life -= dt;

    const padB = bl.hm ? Upgrades.margin(bl) : 8;
    if (
      Math.abs(bl.x - cam.x) > width / 2 + padB ||
      Math.abs(bl.y - cam.y) > height / 2 + padB
    ) {
      bl.life = 0;
      continue;
    }

    if (typeof Raid !== "undefined" && Raid.active && Raid.hitsWall(bl.px, bl.py, bl.x, bl.y) && !(bl.hm && Upgrades.ghost(bl))) {
      impact(bl.x, bl.y, bl.c, 5);
      bl.life = 0;
      continue;
    }

    if (typeof RaidBoss !== "undefined" && RaidBoss.bulletHit(bl)) {
      impact(bl.x, bl.y, bl.c, 6);
      bl.life = 0;
      continue;
    }

    if (wavePhase === "boss_fight" && boss) {
      if (distToSegment(boss.x, boss.y, bl.px, bl.py, bl.x, bl.y) < boss.r + 3) {
        boss.hp -= bl.dmg;
        bl.life = 0;
        impact(bl.x, bl.y, bl.c, 6);
        if (boss.hp <= 0) killBoss();
        continue;
      }
    }

    for (const b of bugs) {
      if (b.dead) continue;
      if (distToSegment(b.x, b.y, bl.px, bl.py, bl.x, bl.y) < b.r + 3) {
        b.hp -= bl.dmg;
        bl.life = 0;
        impact(bl.x, bl.y, bl.c, 6);

        if (b.hp <= 0) {
          b.dead = true;
          kills++;
          onKill(b);
          lastSec = -1;
          burst(b.x, b.y);
        }
        break;
      }
    }
  }

  bullets = bullets.filter((bl) => bl.life > 0);
  bugs = bugs.filter((b) => !b.dead);

  for (const f of fx) {
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.t -= dt;
  }
  fx = fx.filter((f) => f.t > 0);
}

function drawWeapons() {
  for (const bl of bullets) {
    ctx.save();
    ctx.translate(bl.x, bl.y);
    ctx.rotate(bl.angle);
    ctx.fillStyle = bl.c;

    ctx.globalAlpha = 0.18;
    ctx.fillRect(-bl.len * 2.2, -bl.w * 1.8, bl.len * 2.2, bl.w * 3.6);

    ctx.globalAlpha = 0.45;
    ctx.fillRect(-bl.len * 1.2, -bl.w * 1.1, bl.len * 1.2, bl.w * 2.2);

    ctx.globalAlpha = 1;
    ctx.fillStyle = "#e9feff";
    ctx.fillRect(-bl.len * 0.2, -bl.w / 2, bl.len, bl.w);
    ctx.restore();
  }

  for (const f of fx) {
    ctx.globalAlpha = Math.max(0, f.t * 4);
    ctx.fillStyle = f.c;
    ctx.fillRect(Math.round(f.x), Math.round(f.y), 2, 2);
  }
  ctx.globalAlpha = 1;
}

// ===== WAVES (v0.7): 60s waves, clear-to-continue, krept =====
const WAVE_DURATION = 60;
const WAVE_BREAK = 3;

// how long the current wave lasts: 60 s, or the raid's own length (a survival raid)
function waveDur() {
  if (typeof Raid !== "undefined" && Raid.active) {
    const d = Raid.duration();
    if (d) return d;
  }
  return WAVE_DURATION;
}

// Krept drops per bug tier: [value, probability]
const KREPT_DROPS = [
  [[1, 1]],
  [[1, 1]],
  [[1, 0.62], [2, 0.33], [3, 0.05]]
];

let wave = 1;
let waveTime = 0;
let wavePhase = "fight";
let waveSpawning = true;
let breakTime = 0;
let bannerText = "";
let waveBanner = 0;
let runKrept = 0;
let floats = [];

function waveMaxBugs() {
  if (typeof Raid !== "undefined" && Raid.active) return Raid.maxBugs(wave, waveTime);
  return Math.min(BUG_MAX, 4 + wave * 2 + Math.floor(waveTime / 10));
}

function waveSpawnGap() {
  if (typeof Raid !== "undefined" && Raid.active) return Raid.spawnGap(wave, waveTime);
  return Math.max(0.3, 1.5 - wave * 0.1 - waveTime * 0.01);
}

function waveSpeedMul() {
  if (typeof Raid !== "undefined" && Raid.active) return Raid.speedMul(wave);
  return Math.min(1.5, 1 + (wave - 1) * 0.04);
}

function pickTier() {
  if (typeof Raid !== "undefined" && Raid.active) return Raid.pickTier(wave);
  const small = Math.max(0.2, 0.6 - (wave - 1) * 0.04);
  const big = Math.min(0.35, 0.08 + (wave - 1) * 0.03);
  const r = Math.random();
  if (r < small) return 0;
  if (r > 1 - big) return 2;
  return 1;
}

function rollKrept(table) {
  const r = Math.random();
  let acc = 0;
  for (const entry of table) {
    acc += entry[1];
    if (r < acc) return entry[0];
  }
  return table[0][0];
}

function onKill(b) {
  let k = rollKrept(dropTable(b));
  // raids: the harder the raid gets, the more likely a kill pays DOUBLE (see "bonus" in src/raid.js)
  const bonus = typeof Raid !== "undefined" && Raid.active && !(typeof Sandbox !== "undefined" && Sandbox.active) && Raid.rollBonus(wave, waveTime);
  if (bonus) k *= 2;
  if (typeof Difficulty !== "undefined") k = Difficulty.pay(k); // l1: difficulty pays more
  runKrept += k;
  if (b.kind && b.kind !== "bug") impact(b.x, b.y, b.color || "#ffffff", 12);
  if (floats.length < 40) {
    if (bonus) floats.push({ x: b.x, y: b.y - 8, text: "x2  +" + k, t: 1.3, c: "#ffffff" });
    else floats.push({ x: b.x, y: b.y - 8, text: "+" + k, t: 0.9 });
  }
}

let bannerColor = "#39ff14";
function showBanner(text, seconds, color) {
  bannerText = text;
  waveBanner = seconds;
  bannerColor = color || "#39ff14";
}

function startWave(n) {
  wave = n;
  waveTime = 0;
  wavePhase = "fight";
  waveSpawning = true;
  spawnTimer = 0.6;
  specialTimer.glitch = 2;
  specialTimer.popup = 4;
  lastSec = -1;
  showBanner(waveBannerText(n), 2.6);
}

function waveLabel() {
  if (typeof RaidBoss !== "undefined" && RaidBoss.active()) return "BOSS: " + RaidBoss.name();
  if (typeof Sandbox !== "undefined" && Sandbox.active && wavePhase === "sandbox") return "SANDBOX ZONE";
  if (wavePhase.indexOf("boss_") === 0) {
    return "BOSS FIGHT";
  }
  if (wavePhase === "fight") {
    const raidLabel = typeof Raid !== "undefined" && Raid.active ? Raid.label(wave, waveTime) : null;
    if (raidLabel) return raidLabel;
    return "WAVE " + wave + " - " + Math.max(0, Math.ceil(waveDur() - waveTime)) + "s";
  }
  if (wavePhase === "clear") {
    return "WAVE " + wave + " - " + bugs.length + " LEFT";
  }
  return "WAVE " + wave + " CLEARED";
}

function updateWaves(dt) {
  if (waveBanner > 0) waveBanner -= dt;

  if (wavePhase === "fight") {
    waveTime += dt;
    if (waveTime >= waveDur()) {
      if (typeof Raid !== "undefined" && Raid.active && Raid.hasBoss() && Raid.lastWave(wave)) {
        // the raid boss: nobody is cleared, the scene starts at once (src/worm.js)
        RaidBoss.begin();
      } else if (!(typeof Raid !== "undefined" && Raid.active) && BossRegistry.isBossWave(wave) && bossDefeatedWave !== wave) {
        // boss wave: no need to kill anyone, everything flees and the boss enters
        startBossCinematic();
      } else {
        wavePhase = "clear";
        waveSpawning = false;
        showBanner("KILL THEM ALL", 2.5);
      }
      lastSec = -1;
    }
  } else if (wavePhase === "clear") {
    if (bugs.length === 0) {
      wavePhase = "break";
      breakTime = 0;
      showBanner("WAVE " + wave + " CLEARED", 2.5);
      lastSec = -1;
    }
  } else if (wavePhase === "break") {
    breakTime += dt;
    if (breakTime >= WAVE_BREAK) {
      if (typeof Raid !== "undefined" && Raid.active && Raid.lastWave(wave)) {
        finishRaid();
        return;
      }
      if (!(typeof Raid !== "undefined" && Raid.active) && BossRegistry.isBossWave(wave) && bossDefeatedWave !== wave) {
        startBossCinematic();
      } else {
        startWave(wave + 1);
      }
    }
  }

  for (const f of floats) {
    f.y -= 28 * dt;
    f.t -= dt;
  }
  floats = floats.filter((f) => f.t > 0);
}

function drawFloats() {
  if (!floats.length) return;
  ctx.font = "bold 13px monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd23f";
  for (const f of floats) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.t * 2));
    ctx.fillStyle = f.c || "#ffd23f";
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = "start";
}

function drawWaveBanner() {
  if (waveBanner <= 0 || !bannerText) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, waveBanner / 0.6);
  ctx.textAlign = "center";
  ctx.fillStyle = bannerColor;
  const bannerSize = bannerText.length > 14 ? 20 : 28;
  ctx.font = "bold " + bannerSize + "px monospace";
  ctx.fillText(bannerText, center.x, height * 0.3);
  ctx.restore();
}

// ===== SPECIALS (v0.8): glitch + pop-up enemies, freeze, krept theft =====
const START_WAVE = 1;
const SPECIALS = {
  glitch: { unlock: 3, hp: 30, r: 20, speed: [30, 42], gap: [7, 11], color: "#ff2bd6" },
  popup: { unlock: 5, hp: 80, r: 26, speed: [18, 26], gap: [14, 20], color: "#ff9d00" }
};

const GLITCH_DROPS = [[1, 0.6], [2, 0.4]];
const POPUP_DROPS = [[2, 0.6], [3, 0.3], [4, 0.1]];
const GLITCH_COLORS = ["#ff2bd6", "#00f0ff", "#ffe600", "#ff3b30", "#ffffff", "#7a00ff"];
const FREEZE_TIME = 3;
const POPUP_STEAL_MIN = 5;
const POPUP_STEAL_MAX = 50;

const POPUP_TEXTS = [
  ["FREE", "KREPT!!"],
  ["YOU WON", "1000 K!"],
  ["HOT DEAL", "-90% OFF"],
  ["CLAIM", "GIFT NOW"]
];

let freezeTime = 0;
let slowTime = 0; // misleading link: the ship moves slower while this is above 0
let runBanked = true;
const specialTimer = { glitch: 2, popup: 4 };

function makePopupSprite(lines) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 46;
  const g = c.getContext("2d");

  g.fillStyle = "#fff4c2";
  g.fillRect(0, 0, 64, 46);
  g.fillStyle = "#ff9d00";
  g.fillRect(0, 0, 64, 11);
  g.strokeStyle = "#ff9d00";
  g.lineWidth = 2;
  g.strokeRect(1, 1, 62, 44);

  g.fillStyle = "#ffffff";
  g.font = "bold 8px monospace";
  g.fillText("AD", 4, 9);

  g.fillStyle = "#e63946";
  g.fillRect(52, 2, 9, 7);
  g.strokeStyle = "#ffffff";
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(54, 3.5);
  g.lineTo(59, 7.5);
  g.moveTo(59, 3.5);
  g.lineTo(54, 7.5);
  g.stroke();

  g.textAlign = "center";
  g.fillStyle = "#d00000";
  g.font = "bold 11px monospace";
  g.fillText(lines[0], 32, 25);
  g.font = "bold 9px monospace";
  g.fillText(lines[1], 32, 38);
  return c;
}

const POPUP_SPRITES = POPUP_TEXTS.map(makePopupSprite);

function dropTable(b) {
  if (typeof CoreBay !== "undefined" && CoreBay.owns(b.kind)) return CoreBay.drops(b);
  if (typeof Euclid !== "undefined" && Euclid.owns(b.kind)) return Euclid.drops(b);
  if (b.kind === "glitch") return GLITCH_DROPS;
  if (b.kind === "popup") return POPUP_DROPS;
  if (b.kind === "link") return Raid.LINK_DROPS;
  if (b.kind === "sentry") return Raid.SENTRY_DROPS;
  return KREPT_DROPS[b.tier];
}

function waveBannerText(n) {
  if (typeof Raid !== "undefined" && Raid.active) return Raid.bannerText(n);
  let t = "WAVE " + n;
  if (n === SPECIALS.glitch.unlock) t += " - NEW: GLITCH";
  if (n === SPECIALS.popup.unlock) t += " - NEW: POP-UPS";
  return t;
}

function bankRun() {
  if (typeof Sandbox !== "undefined" && Sandbox.active) return;
  if (runBanked) return;
  runBanked = true;
  if (runKrept > 0) Wallet.add(runKrept);
}

function specialCap(kind) {
  if (kind === "glitch") {
    return Math.min(3, 1 + Math.floor((wave - SPECIALS.glitch.unlock) / 2));
  }
  return Math.min(2, 1 + Math.floor((wave - SPECIALS.popup.unlock) / 2));
}

function morphGlitch(b) {
  b.shapes = [];
  for (let i = 0; i < 6; i++) {
    b.shapes.push({
      k: Math.floor(Math.random() * 4),
      ox: (Math.random() - 0.5) * 30,
      oy: (Math.random() - 0.5) * 30,
      w: 8 + Math.random() * 22,
      h: 6 + Math.random() * 20,
      c: GLITCH_COLORS[Math.floor(Math.random() * GLITCH_COLORS.length)],
      a: 0.55 + Math.random() * 0.45
    });
  }
  b.morphT = 0.06 + Math.random() * 0.08;
}

function spawnSpecial(kind) {
  const def = SPECIALS[kind];
  const a = Math.random() * 6.283;
  const d = Math.hypot(width, height) / 2 + 40;
  const rps = typeof Raid !== "undefined" && Raid.active ? Raid.spawnPos(player, cam, width, height) : null;

  const b = {
    kind: kind,
    x: rps ? rps.x : player.x + Math.cos(a) * d,
    y: rps ? rps.y : player.y + Math.sin(a) * d,
    r: def.r,
    hp: def.hp,
    maxHp: def.hp,
    speed: def.speed[0] + Math.random() * (def.speed[1] - def.speed[0]),
    damage: 0,
    tier: 0,
    phase: Math.random() * 6.283,
    color: def.color,
    dead: false
  };

  if (kind === "glitch") {
    b.tpT = 1 + Math.random() * 1.5;
    morphGlitch(b);
  } else {
    b.sprite = POPUP_SPRITES[Math.floor(Math.random() * POPUP_SPRITES.length)];
  }
  bugs.push(b);
}

function updateSpecials(dt) {
  if (freezeTime > 0) freezeTime = Math.max(0, freezeTime - dt);
  if (typeof Raid !== "undefined" && Raid.active) {
    Raid.specialTick(dt);
    return;
  }
  if (!waveSpawning) return;

  for (const kind of ["glitch", "popup"]) {
    const def = SPECIALS[kind];
    if (wave < def.unlock) continue;

    specialTimer[kind] -= dt;
    if (specialTimer[kind] <= 0) {
      const alive = bugs.filter((b) => b.kind === kind).length;
      if (alive < specialCap(kind)) spawnSpecial(kind);
      specialTimer[kind] = def.gap[0] + Math.random() * (def.gap[1] - def.gap[0]);
    }
  }
}

function freezePlayer() {
  freezeTime = FREEZE_TIME;
  if (navigator.vibrate) navigator.vibrate([60, 30, 60]);
}

function popupSteal() {
  const want =
    POPUP_STEAL_MIN +
    Math.floor(Math.random() * (POPUP_STEAL_MAX - POPUP_STEAL_MIN + 1));
  const took = Math.min(runKrept, want);
  runKrept -= took;
  lastSec = -1;
  if (navigator.vibrate) navigator.vibrate(80);
  if (floats.length < 40) {
    floats.push({
      x: player.x,
      y: player.y - 22,
      text: took > 0 ? "-" + took + " KREPT" : "0 KREPT TO STEAL",
      t: 1.4,
      c: "#ff3b30"
    });
  }
}

function teleportGlitch(b) {
  impact(b.x, b.y, "#ff2bd6", 6);
  let nx = b.x;
  let ny = b.y;
  for (let i = 0; i < 6; i++) {
    nx = player.x + (Math.random() * 2 - 1) * (width / 2 - 24);
    ny = player.y + (Math.random() * 2 - 1) * (height / 2 - 24);
    if (Math.hypot(nx - player.x, ny - player.y) >= 90) break;
  }
  b.x = nx;
  b.y = ny;
  if (typeof Raid !== "undefined" && Raid.active) Raid.collide(b, b.r);
  impact(nx, ny, "#00f0ff", 6);
  b.tpT = 1.2 + Math.random() * 1.6;
}

function stepSpecial(b, dt, dx, dy, dist) {
  if (typeof CoreBay !== "undefined" && CoreBay.owns(b.kind)) {
    CoreBay.step(b, dt, dx, dy, dist);
    return;
  }
  if (typeof Euclid !== "undefined" && Euclid.owns(b.kind)) {
    Euclid.step(b, dt, dx, dy, dist);
    return;
  }
  if (b.kind === "link") {
    Raid.stepLink(b, dt, dx, dy, dist);
    return;
  }
  if (b.kind === "sentry") {
    Raid.stepSentry(b, dt, dx, dy, dist);
    return;
  }
  let sdx = dx / dist;
  let sdy = dy / dist;
  if (typeof Raid !== "undefined" && Raid.active) {
    const st = Raid.steerDir(b, sdx, sdy, player.x, player.y);
    sdx = st.x;
    sdy = st.y;
  }
  b.x += sdx * b.speed * dt;
  b.y += sdy * b.speed * dt;
  if (typeof Raid !== "undefined" && Raid.active) Raid.collide(b, b.r);

  if (b.kind === "glitch") {
    b.morphT -= dt;
    if (b.morphT <= 0) morphGlitch(b);

    b.tpT -= dt;
    if (b.tpT <= 0) teleportGlitch(b);

    if (dist < b.r + PLAYER_HIT_R) {
      b.dead = true;
      impact(b.x, b.y, "#ff2bd6", 12);
      freezePlayer();
    }
  } else if (dist < b.r + PLAYER_HIT_R) {
    b.dead = true;
    impact(b.x, b.y, "#ff9d00", 10);
    popupSteal();
  }
}

function drawSpecial(b) {
  if (typeof CoreBay !== "undefined" && CoreBay.owns(b.kind)) {
    CoreBay.draw(ctx, b);
    return;
  }
  if (typeof Euclid !== "undefined" && Euclid.owns(b.kind)) {
    Euclid.draw(ctx, b);
    return;
  }
  if (b.kind === "link") {
    Raid.drawLink(ctx, b);
    return;
  }
  if (b.kind === "sentry") {
    Raid.drawSentry(ctx, b);
    return;
  }
  if (b.kind === "glitch") {
    const jit = b.tpT < 0.25 ? 2 : 1;
    for (const sh of b.shapes) {
      ctx.globalAlpha = sh.a;
      ctx.fillStyle = sh.c;
      const x = b.x + sh.ox * jit;
      const y = b.y + sh.oy * jit;

      if (sh.k === 0) {
        ctx.fillRect(x - sh.w / 2, y - sh.h / 2, sh.w, sh.h);
      } else if (sh.k === 1) {
        ctx.beginPath();
        ctx.moveTo(x, y - sh.h / 2);
        ctx.lineTo(x + sh.w / 2, y + sh.h / 2);
        ctx.lineTo(x - sh.w / 2, y + sh.h / 2);
        ctx.closePath();
        ctx.fill();
      } else if (sh.k === 2) {
        ctx.beginPath();
        ctx.arc(x, y, sh.w / 3, 0, 6.283);
        ctx.fill();
      } else {
        ctx.fillRect(x - sh.w, y - 1.5, sh.w * 2, 3);
      }
    }
    ctx.globalAlpha = 1;
    return;
  }

  const bob = Math.sin(elapsed * 2 + b.phase) * 2;
  ctx.globalAlpha = 0.9 + 0.1 * Math.sin(elapsed * 9 + b.phase);
  ctx.drawImage(b.sprite, Math.round(b.x - 32), Math.round(b.y - 23 + bob));
  ctx.globalAlpha = 1;

  const frac = Math.max(0, b.hp / b.maxHp);
  ctx.fillStyle = "#400000";
  ctx.fillRect(Math.round(b.x - 20), Math.round(b.y - 31), 40, 3);
  ctx.fillStyle = "#ff3b30";
  ctx.fillRect(Math.round(b.x - 20), Math.round(b.y - 31), Math.round(40 * frac), 3);
}

function drawFreezeFx() {
  if (freezeTime <= 0) return;
  const a = 0.5 + 0.5 * Math.sin(elapsed * 18);
  ctx.save();
  ctx.strokeStyle = "rgba(0,240,255," + (0.4 + a * 0.5).toFixed(2) + ")";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(player.x, player.y, 24 + a * 4, 0, 6.283);
  ctx.stroke();
  ctx.fillStyle = "#00f0ff";
  ctx.font = "bold 13px monospace";
  ctx.textAlign = "center";
  ctx.fillText("FROZEN " + freezeTime.toFixed(1) + "s", player.x, player.y - 34);
  ctx.restore();
}


// ===== BOSS SYSTEM (v2.0): modular engine =====
// Boss data and attacks live in src/bosses/*.js (see virus-t7.js).
// This section only runs whatever BossRegistry gives it, so adding a new boss
// never needs a change here.
const warningImg = new Image();
warningImg.src = "assets/warning.png";

function isBossPhase() {
  return wavePhase.indexOf("boss_") === 0;
}

// the player (and boss) can not leave the arena while a boss is alive
function clampToArena(obj, margin) {
  if (!arena) return;
  obj.x = Math.max(arena.cx - arena.hw + margin, Math.min(arena.cx + arena.hw - margin, obj.x));
  obj.y = Math.max(arena.cy - arena.hh + margin, Math.min(arena.cy + arena.hh - margin, obj.y));
}

// normal play: camera = player. boss fight: camera frozen on the arena.
function updateCamera(dt) {
  const tx = arena ? arena.cx : player.x;
  const ty = arena ? arena.cy : player.y;
  if (!arena && camReturn > 0) {
    camReturn -= dt;
    const k = Math.min(1, dt * 7);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    if (camReturn <= 0) {
      cam.x = tx;
      cam.y = ty;
    }
  } else {
    cam.x = tx;
    cam.y = ty;
  }
}

// damage with grace time so a boss can never chain-hit the player
function bossHurt(amount) {
  if (bossGrace > 0 || mode !== "game") return false;
  hurt(amount);
  bossGrace = BOSS_GRACE;
  return true;
}

const bossApi = {
  player: player,
  hitRadius: PLAYER_HIT_R,
  hurt(amount) {
    return bossHurt(amount);
  },
  shoot(o) {
    if (enemyBullets.length > 60) return;
    enemyBullets.push({
      x: o.x,
      y: o.y,
      vx: Math.cos(o.angle) * o.speed,
      vy: Math.sin(o.angle) * o.speed,
      r: o.radius || 5,
      dmg: o.damage || 10,
      c: o.color || "#ff003c",
      life: o.life || 3
    });
  },
  ring(x, y, r, c) {
    bossRings.push({ x: x, y: y, r: r, c: c || "#ff003c", t: 0.35, max: 0.35 });
  },
  flash(t) {
    bossFlash = t;
  },
  vibrate(p) {
    if (navigator.vibrate) navigator.vibrate(p);
  }
};

function startBossCinematic() {
  pendingBossDef = BossRegistry.forWave(wave);
  if (!pendingBossDef) {
    startWave(wave + 1);
    return;
  }
  wavePhase = "boss_warning";
  waveSpawning = false;
  bossTimer = 0;
  showBanner("BOSS IS COMING!!!", BOSS_WARNING_TIME, "#ff003c");
  statusText.textContent = "DANGER DETECTED";
  if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 200]);
}

// every creature runs away from the player and off the screen edges
function fleeBugs(dt) {
  for (const b of bugs) {
    const dx = b.x - player.x;
    const dy = b.y - player.y;
    const d = Math.hypot(dx, dy) || 1;
    b.x += (dx / d) * 520 * dt;
    b.y += (dy / d) * 520 * dt;
    if (b.animSpeed) {
      b.anim = (b.anim || 0) + dt * b.animSpeed;
      b.frame = Math.floor(b.anim) % 2;
    }
  }
  bugs = bugs.filter(
    (b) =>
      b.dead ||
      (Math.abs(b.x - cam.x) < width / 2 + 90 && Math.abs(b.y - cam.y) < height / 2 + 90)
  );
}

function getBossSprites(def) {
  if (def._sprites) return def._sprites;
  const s = def.sprite;
  def._sprites = s.outline.map((outline, i) =>
    BossRegistry.buildSprite(
      s.rows,
      s.scale,
      s.body,
      s.eyes[Math.min(i, s.eyes.length - 1)],
      outline
    )
  );
  return def._sprites;
}

// the boss drops in from the top, the arena closes around the player
function beginBossIntro() {
  const def = pendingBossDef;
  bugs = [];
  arena = { cx: player.x, cy: player.y, hw: width / 2, hh: height / 2 };
  boss = {
    def: def,
    x: arena.cx,
    y: arena.cy - arena.hh - 120,
    startY: arena.cy - arena.hh - 120,
    homeY: arena.cy - arena.hh + Math.max(height * 0.3, 235),
    r: def.radius,
    hp: def.maxHp,
    maxHp: def.maxHp,
    phaseIdx: 0,
    state: "intro",
    timer: 0,
    t: 0,
    anim: 0,
    attackName: null,
    lastAttack: null,
    data: {}
  };
  getBossSprites(def);

  if (def.entryRamRelief > 0) {
    const before = ram;
    ram = ram * (1 - def.entryRamRelief);
    setRam();
    if (before >= 1) {
      floats.push({
        x: player.x,
        y: player.y - 28,
        text: "RAM -" + Math.round(before - ram) + "%",
        t: 1.8
      });
    }
  }

  wavePhase = "boss_intro";
  bossTimer = 0;
  showBanner(def.name, BOSS_INTRO_TIME + 0.4, "#ff003c");
  if (navigator.vibrate) navigator.vibrate([60, 40, 60, 40, 160]);
}

function startBossAttack(phase) {
  const def = boss.def;
  const list = phase.attacks;
  let name = list[Math.floor(Math.random() * list.length)];
  if (list.length > 1 && name === boss.lastAttack) {
    name = list[(list.indexOf(name) + 1) % list.length];
  }
  boss.attackName = name;
  boss.lastAttack = name;
  boss.state = "windup";
  boss.t = 0;
  boss.data = {};
  const atk = def.attacks[name];
  if (atk.onWindup) atk.onWindup(boss, bossApi);
}

function endBossAttack(phase) {
  boss.state = "idle";
  boss.attackName = null;
  boss.timer = phase.cooldown;
}

function updateEnemyBullets(dt) {
  for (const eb of enemyBullets) {
    eb.x += eb.vx * dt;
    eb.y += eb.vy * dt;
    eb.life -= dt;
    if (
      arena &&
      (Math.abs(eb.x - arena.cx) > arena.hw + 40 || Math.abs(eb.y - arena.cy) > arena.hh + 40)
    ) {
      eb.life = 0;
    }
    if (eb.life > 0 && Math.hypot(eb.x - player.x, eb.y - player.y) < eb.r + PLAYER_HIT_R) {
      if (bossHurt(eb.dmg)) {
        eb.life = 0;
        impact(eb.x, eb.y, eb.c, 8);
        if (navigator.vibrate) navigator.vibrate(60);
      }
    }
  }
  enemyBullets = enemyBullets.filter((eb) => eb.life > 0);

  for (const r of bossRings) r.t -= dt;
  bossRings = bossRings.filter((r) => r.t > 0);
}

function updateBoss(dt) {
  runTime += dt;
  if (typeof RaidBoss !== "undefined" && RaidBoss.active() && !RaidBoss.frozen() && !RaidBoss.cameraOwned()) raidBossStat.t += dt;
  if (fight && wavePhase === "boss_fight") fight.time += dt;
  if (freezeTime > 0) freezeTime = Math.max(0, freezeTime - dt);
  if (bossGrace > 0) bossGrace -= dt;
  if (bossFlash > 0) bossFlash -= dt;

  if (wavePhase === "boss_warning") {
    bossTimer += dt;
    fleeBugs(dt);
    if (bossTimer >= BOSS_WARNING_TIME) beginBossIntro();
    return;
  }

  if (!boss) return;
  boss.anim += dt;

  if (wavePhase === "boss_intro") {
    bossTimer += dt;
    const k = Math.min(1, bossTimer / BOSS_INTRO_TIME);
    const e = 1 - Math.pow(1 - k, 3);
    boss.y = boss.startY + (boss.homeY - boss.startY) * e;
    if (k >= 1) {
      wavePhase = "boss_fight";
      boss.state = "idle";
      boss.timer = 1.2;
      statusText.textContent = "BOSS FIGHT";
    }
    return;
  }

  const def = boss.def;

  // phase from remaining health
  const frac = boss.hp / boss.maxHp;
  let idx = 0;
  for (let i = 0; i < def.phases.length; i++) {
    if (frac <= def.phases[i].from) idx = i;
  }
  if (idx !== boss.phaseIdx) {
    boss.phaseIdx = idx;
    showBanner("PHASE " + (idx + 1), 1.6, "#ff003c");
    bossFlash = 0.5;
    // short breather: cancel the current attack and pause before the next one
    boss.state = "idle";
    boss.attackName = null;
    boss.timer = 1.8;
    bossApi.ring(boss.x, boss.y, 180, "#ffd23f");
    if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
  }
  const phase = def.phases[idx];

  if (boss.state === "idle") {
    const dx = player.x - boss.x;
    const dy = player.y - boss.y;
    const d = Math.hypot(dx, dy) || 1;
    boss.x += (dx / d) * phase.speed * dt;
    boss.y += (dy / d) * phase.speed * dt;
    boss.timer -= dt;
    if (boss.timer <= 0) startBossAttack(phase);
  } else if (boss.state === "windup") {
    const atk = def.attacks[boss.attackName];
    boss.t += dt;
    if (boss.t >= atk.windup) {
      const goesOn = atk.fire ? atk.fire(boss, bossApi) : false;
      if (goesOn && atk.update) boss.state = "active";
      else endBossAttack(phase);
    }
  } else if (boss.state === "active") {
    const atk = def.attacks[boss.attackName];
    if (atk.update(boss, dt, bossApi)) endBossAttack(phase);
  }

  clampToArena(boss, boss.r);

  if (Math.hypot(player.x - boss.x, player.y - boss.y) < boss.r + PLAYER_HIT_R) {
    bossHurt(def.contactDamage || 5);
  }

  updateEnemyBullets(dt);
}

// any boss: pays krept, clears the RAM completely, opens the arena
function killBoss() {
  const def = boss.def;
  const bx = boss.x;
  const by = boss.y;
  for (let i = 0; i < 5; i++) {
    impact(
      bx + (Math.random() - 0.5) * 90,
      by + (Math.random() - 0.5) * 90,
      i % 2 ? "#ffffff" : "#ff003c",
      14
    );
  }
  burst(bx, by);

  ram = 0;
  setRam();
  if (Sandbox.active) {
    sandboxBossDown(def);
    return;
  }
  if (fight) {
    beginGalleryCrumble(boss);
    return;
  }
  runKrept += def.reward;
  if (def.endsTutorial) {
    beginTutorialEnding(boss);
    return;
  }
  floats.push({ x: bx, y: by - 10, text: "+" + def.reward, t: 1.8 });
  showBanner(def.name + " DEFEATED", 3, "#39ff14");
  if (navigator.vibrate) navigator.vibrate([80, 40, 80, 40, 300]);

  enemyBullets = [];
  bossRings = [];
  boss = null;
  arena = null;
  camReturn = 0.8;
  bossDefeatedWave = wave;
  wavePhase = "break";
  breakTime = 0;
  statusText.textContent = "SURVIVAL ACTIVE";
  lastSec = -1;
}

// ===== GALLERY FIGHT (glitch.OS) =====
// Photo Gallery -> boss fight starting at the warning screen, with the gear installed now.
// Killing the boss saves the score, crumbles it, and returns to the gallery.
function startGalleryFight(bossId) {
  const def = BossRegistry.get(bossId);
  if (!def) return;
  document.getElementById("game").classList.remove("os-active");
  fight = { bossId: bossId, def: def, time: 0, damage: 0, result: null };
  paused = false;
  pauseScreen.classList.add("hidden");
  quitButton.textContent = "QUIT TO DESKTOP";
  menu.classList.add("hidden");
  cinematic.classList.add("hidden");
  hud.classList.remove("hidden");
  player.visible = true;
  player.x = center.x;
  player.y = center.y;
  hitFlash = 0;
  shockwave = 0;
  resetRun();
  refreshHardwareHud();
  pendingBossDef = def;
  wavePhase = "boss_warning";
  waveSpawning = false;
  bossTimer = 0;
  showBanner("BOSS IS COMING!!!", BOSS_WARNING_TIME, "#ff003c");
  statusText.textContent = "DANGER DETECTED";
  mode = "game";
  if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 200]);
}

function beginGalleryCrumble(b) {
  fight.result = GalleryScores.record(fight.bossId, { time: fight.time, damage: fight.damage });
  enemyBullets = [];
  bossRings = [];
  bullets = [];
  bugs = [];
  ending = TutorialEnd.create({ x: b.x, y: b.y, def: b.def, short: true });
  boss = null;
  resetJoystick();
  hud.classList.add("hidden");
  statusText.textContent = "TARGET ELIMINATED";
  mode = "ending";
}

function leaveFight() {
  fight = null;
  paused = false;
  pauseScreen.classList.add("hidden");
  quitButton.textContent = QUIT_LABEL_MENU;
  resetJoystick();
  bankRun();
  resetRun();
  shockwave = 0;
  hitFlash = 0;
  player.visible = false;
  hud.classList.add("hidden");
  statusText.textContent = "SYSTEM ONLINE";
}

function finishGalleryFight() {
  const result = fight.result;
  leaveFight();
  OS.showDesktop({ openApp: "gallery", result: result, fromWhite: true });
}

// ===== RAIDS (src/raid.js, src/maps.js) =====
// Browser > Raids > ENTER. retry = true (tap to retry after game over) skips the opening cinematic.
// l1: practice replay of a raid boss (Photo Gallery): the boss scene starts at once, no krept, nothing unlocked
function startBossReplay(raidId) {
  Difficulty.select("normal");
  Difficulty.setPractice(true);
  startRaid(raidId, true);
  if (!Raid.active || !Raid.def) return;
  wave = Raid.def.lastWave;
  wavePhase = "fight";
  waveTime = waveDur() - 0.05;
}

function startRaid(raidId, retry) {
  raidBossStat = { t: 0, dmg: 0 };
  document.getElementById("game").classList.remove("os-active");
  fight = null;
  paused = false;
  pauseScreen.classList.add("hidden");
  quitButton.textContent = "QUIT TO DESKTOP";
  quitButton.classList.remove("hidden");
  menu.classList.add("hidden");
  cinematic.classList.add("hidden");
  hitFlash = 0;
  shockwave = 0;
  resetRun();
  if (
    !Raid.begin(raidId, {
      skipIntro: !!retry,
      onIntroDone: () => {
        hud.classList.remove("hidden");
        refreshHardwareHud();
      }
    })
  ) {
    return;
  }
  player.visible = true;
  Raid.placePlayer(player, cam, width, height);
  if (retry) hud.classList.remove("hidden");
  else hud.classList.add("hidden");
  refreshHardwareHud();
  statusText.textContent = "RAID ACTIVE" + (Difficulty.practice ? " (PRACTICE)" : Difficulty.current !== "normal" ? " [" + Difficulty.info(Difficulty.current).name + "]" : "");
  mode = "game";
}

function leaveRaid() {
  Difficulty.setPractice(false);
  Raid.end();
  paused = false;
  pauseScreen.classList.add("hidden");
  quitButton.textContent = QUIT_LABEL_MENU;
  resetJoystick();
  bankRun();
  resetRun();
  shockwave = 0;
  hitFlash = 0;
  player.visible = false;
  hud.classList.add("hidden");
  refreshHardwareHud();
  statusText.textContent = "SYSTEM ONLINE";
}

function finishRaid(opts) {
  opts = opts || {};
  const earned = runKrept;
  const def = Raid.def;
  // l1: remember the difficulty, the progress and the boss record
  const lv = Difficulty.current;
  const practice = Difficulty.practice;
  const stat = { time: raidBossStat.t, damage: raidBossStat.dmg };
  const next = def ? Difficulty.nextRaid(def.id) : null;
  const wasLocked = !!next && !Difficulty.raidUnlocked(next.id);
  if (def && !practice) Difficulty.complete(def.id, lv);
  if (opts.boss) {
    const bid = opts.boss === "THE-WORM" ? "the-worm" : opts.boss.toLowerCase();
    GalleryScores.record(bid + (lv === "normal" ? "" : ":" + lv), stat);
  }
  const autoNextRaid = def && !practice ? def.autoNextRaid : null;
  leaveRaid();
  if (typeof BrowserNotify !== "undefined" && def) {
    BrowserNotify.push("Raid cleared: Chapter " + def.chapter + " - " + def.stageName + " [" + Difficulty.info(lv).name + "] (" + (opts.boss ? "boss " + opts.boss : def.doneText ? def.doneText : def.survival ? "survived " + Math.round(def.duration / 60) + " min" : "wave " + def.lastWave) + "). +" + earned + " krept");
    if (wasLocked && Difficulty.raidUnlocked(next.id)) BrowserNotify.push("New raid unlocked: " + next.stageName + ". The chains are waiting in Browser > Raids.");
  }
  // Dying Disk is the doorway to the chapter finale: after the maze is cleared,
  // start Spritev immediately instead of sending the player back to the desktop.
  // Stage 5 remains in Browser > Raids afterward for retries/replays.
  if (autoNextRaid) {
    Difficulty.select("normal");
    startRaid(autoNextRaid);
    return;
  }
  OS.showDesktop({ openApp: "browser", result: { page: "raids" }, fromWhite: !!opts.fromWhite });
}

// ===== SANDBOX ZONE (src/sandbox.js) =====
// A normal run with the waves switched off (wavePhase "sandbox"): nothing spawns by itself.
// Nothing is saved (bankRun and the saves are blocked), the real build comes back on leaving.
// k3: the sandbox arena can be 3 maps: the empty terminal, Sloume-A (first raid) or Euclid's-rage (second raid)
const SANDBOX_MAPS = [
  { id: "terminal", name: "THE-TERMINAL", raid: null },
  { id: "sloume", name: "SLOUME-A", raid: "ch1-s1" },
  { id: "euclid", name: "EUCLID'S-RAGE", raid: "ch1-s2" },
  { id: "corebay", name: "CORE-BAY", raid: "ch1-s3" },
  { id: "disk", name: "DYING-DISK", raid: "ch1-s4" }
];
let sandboxMap = "sloume";
function sandboxMapKey() {
  return sandboxMap;
}
function sandboxMapInfo(key) {
  return SANDBOX_MAPS.find((m) => m.id === (key || sandboxMap)) || SANDBOX_MAPS[1];
}
function sandboxNextMap() {
  const i = SANDBOX_MAPS.findIndex((m) => m.id === sandboxMap);
  return SANDBOX_MAPS[(i + 1) % SANDBOX_MAPS.length].id;
}
// switch the arena: everything alive is cleared, the installed parts stay
function sandboxSetMap(key) {
  if (!SANDBOX_MAPS.some((m) => m.id === key)) return;
  sandboxMap = key;
  startSandbox();
}

function startSandbox() {
  if (!Sandbox.active) Sandbox.begin();
  document.getElementById("game").classList.remove("os-active");
  fight = null;
  paused = false;
  pauseScreen.classList.add("hidden");
  quitButton.textContent = "QUIT TO DESKTOP";
  quitButton.classList.remove("hidden");
  menu.classList.add("hidden");
  cinematic.classList.add("hidden");
  hud.classList.remove("hidden");
  player.visible = true;
  player.x = center.x;
  player.y = center.y;
  hitFlash = 0;
  shockwave = 0;
  resetRun();
  if (Raid.active) Raid.end();
  const sm = sandboxMapInfo();
  if (sm.raid) {
    Raid.begin(sm.raid, { skipIntro: true }); // the arena is the raid map, but no waves
    Raid.placePlayer(player, cam, width, height);
  } else {
    // the terminal: no raid, an endless empty arena (the camera follows the ship)
    arena = null;
    camReturn = 0;
    player.x = center.x;
    player.y = center.y;
    player.targetX = center.x;
    player.targetY = center.y;
    cam.x = player.x;
    cam.y = player.y;
  }
  refreshHardwareHud();
  wavePhase = "sandbox";
  waveSpawning = false;
  showBanner("SANDBOX: " + sm.name, 2.2, "#00f0ff");
  statusText.textContent = "SANDBOX ZONE";
  mode = "game";
}

function leaveSandbox() {
  Sandbox.end();
  if (Raid.active) Raid.end();
  paused = false;
  pauseScreen.classList.add("hidden");
  quitButton.textContent = QUIT_LABEL_MENU;
  resetJoystick();
  resetRun();
  shockwave = 0;
  hitFlash = 0;
  player.visible = false;
  hud.classList.add("hidden");
  refreshHardwareHud();
  statusText.textContent = "SYSTEM ONLINE";
}

// start a boss fight (same flow as the real one: warning, intro, fight). false = a boss is already here
function sandboxBoss(id) {
  const def = BossRegistry.get(id);
  if (!def || boss || isBossPhase()) return false;
  pendingBossDef = def;
  wavePhase = "boss_warning";
  waveSpawning = false;
  bossTimer = 0;
  bossDefeatedWave = 0;
  showBanner("BOSS IS COMING!!!", BOSS_WARNING_TIME, "#ff003c");
  statusText.textContent = "DANGER DETECTED";
  if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 200]);
  return true;
}

// THE-WORM in the sandbox (same scene and fight as the raid, nothing is saved)
function sandboxWorm() {
  if (boss || isBossPhase() || Worm.active() || !Raid.hasBoss()) return false;
  bugs.forEach((b) => (b.wormFlee = Math.random() < Worm.CFG.fleeShare));
  Worm.begin();
  return true;
}

// EUCLID in the sandbox (needs the map Euclid's-rage): same scene and fight as the raid, nothing is saved
function sandboxEuclid() {
  if (boss || isBossPhase() || EuclidBoss.active() || Worm.active() || !Raid.active || !Raid.def || Raid.def.boss !== "euclid") return false;
  EuclidBoss.begin();
  return true;
}

// back to the empty arena after EUCLID
function sandboxEuclidStop() {
  if (typeof EuclidBoss === "undefined" || !EuclidBoss.active()) return;
  EuclidBoss.reset();
  enemyBullets = [];
  wavePhase = "sandbox";
  waveSpawning = false;
  hud.classList.remove("hidden");
  statusText.textContent = "SANDBOX ZONE";
  lastSec = -1;
}

function sandboxEuclidDown() {
  sandboxEuclidStop();
  showBanner("EUCLID DEFEATED", 3, "#39ff14");
}

// back to the empty arena: the broken box and the walls come back
function sandboxWormStop() {
  if (typeof Worm === "undefined" || !Worm.active()) return;
  Worm.reset();
  const m = Raid.map;
  if (m && m.allWalls) {
    m.walls = m.allWalls.slice();
    m.walls.forEach((w) => (w.hidden = false));
  }
  enemyBullets = [];
  wavePhase = "sandbox";
  waveSpawning = false;
  hud.classList.remove("hidden");
  statusText.textContent = "SANDBOX ZONE";
  lastSec = -1;
}

function sandboxWormDown() {
  sandboxWormStop();
  showBanner("THE-WORM DEFEATED", 3, "#39ff14");
}

// remove every creature and the boss
function sandboxClear() {
  sandboxWormStop();
  sandboxEuclidStop();
  bugs = [];
  enemyBullets = [];
  bossRings = [];
  if (boss || isBossPhase()) {
    boss = null;
    arena = null;
    pendingBossDef = null;
    camReturn = 0.3;
    wavePhase = "sandbox";
    waveSpawning = false;
    statusText.textContent = "SANDBOX ZONE";
  }
}

// a boss died inside the sandbox: no reward, no tutorial ending, back to the empty arena
function sandboxBossDown(def) {
  enemyBullets = [];
  bossRings = [];
  boss = null;
  arena = null;
  pendingBossDef = null;
  camReturn = 0.8;
  wavePhase = "sandbox";
  waveSpawning = false;
  showBanner(def.name + " DEFEATED", 3, "#39ff14");
  statusText.textContent = "SANDBOX ZONE";
  lastSec = -1;
}

// the tutorial is over for good: from now on every launch starts at the terminal
function endTutorialToOS() {
  returnToMenu();
  OS.boot();
}

// the boss that ends the tutorial: save the coins first, then play the cutscene
function beginTutorialEnding(b) {
  enemyBullets = [];
  bossRings = [];
  bullets = [];
  bugs = [];

  // coins are banked at the START of the cutscene so nothing is lost if the app closes
  bankRun();
  updateMenuKrept();
  try {
    localStorage.setItem("glitchHunterTutorialComplete", "1");
  } catch (e) {}

  ending = TutorialEnd.create({ x: b.x, y: b.y, def: b.def });
  boss = null;
  resetJoystick();
  hud.classList.add("hidden");
  statusText.textContent = "SYSTEM RESTORED";
  mode = "ending";
}

// ---- drawing (world space, inside the camera transform) ----
function drawBossWorld() {
  if (arena) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,0,60," + (0.4 + 0.2 * Math.sin(elapsed * 5)) + ")";
    ctx.lineWidth = 3;
    ctx.strokeRect(arena.cx - arena.hw + 2, arena.cy - arena.hh + 2, arena.hw * 2 - 4, arena.hh * 2 - 4);
    ctx.restore();
  }
  if (!boss) return;

  if (boss.state === "windup") {
    const atk = boss.def.attacks[boss.attackName];
    if (atk && atk.warn) {
      atk.warn(ctx, boss, bossApi, Math.min(1, boss.t / atk.windup));
    }
  }

  for (const r of bossRings) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, r.t / r.max);
    ctx.strokeStyle = r.c;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r * (0.7 + 0.3 * (1 - r.t / r.max)), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const eb of enemyBullets) {
    ctx.fillStyle = "rgba(255,0,60,0.3)";
    ctx.fillRect(eb.x - eb.r * 1.8, eb.y - eb.r * 1.8, eb.r * 3.6, eb.r * 3.6);
    ctx.fillStyle = eb.c;
    ctx.fillRect(eb.x - eb.r, eb.y - eb.r, eb.r * 2, eb.r * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(eb.x - 1.5, eb.y - 1.5, 3, 3);
  }

  const sprites = getBossSprites(boss.def);
  const sp = sprites[Math.min(boss.phaseIdx, sprites.length - 1)];
  const bob = Math.sin(boss.anim * 3) * 3;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (bossFlash > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(elapsed * 40));
  ctx.drawImage(sp, Math.round(boss.x - sp.width / 2), Math.round(boss.y - sp.height / 2 + bob));
  ctx.restore();
}

// ---- drawing (screen space) ----
function drawBossHud() {
  if (wavePhase === "boss_warning") {
    ctx.fillStyle = "rgba(255,0,60," + (0.07 + 0.06 * Math.sin(elapsed * 14)) + ")";
    ctx.fillRect(0, 0, width, height);
    if (warningImg.complete && warningImg.naturalWidth) {
      const w = Math.min(width * 0.8, 330);
      const h = (w * warningImg.naturalHeight) / warningImg.naturalWidth;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = Math.sin(elapsed * 12) > -0.3 ? 1 : 0.25;
      ctx.drawImage(warningImg, center.x - w / 2, center.y - h / 2 + 10, w, h);
      ctx.restore();
    }
    return;
  }

  if (!boss) return;
  const hpBarW = width * 0.8;
  const hpBarX = center.x - hpBarW / 2;
  const hpBarY = 166;
  const frac = Math.max(0, boss.hp) / boss.maxHp;
  ctx.fillStyle = "#400000";
  ctx.fillRect(hpBarX, hpBarY, hpBarW, 12);
  ctx.fillStyle = "#ff003c";
  ctx.fillRect(hpBarX, hpBarY, hpBarW * frac, 12);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1;
  ctx.strokeRect(hpBarX, hpBarY, hpBarW, 12);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 12px monospace";
  ctx.textAlign = "center";
  ctx.fillText(
    boss.def.name + "  [PHASE " + (boss.phaseIdx + 1) + "/" + boss.def.phases.length + "]",
    center.x,
    hpBarY - 6
  );
  ctx.textAlign = "start";
}

function resize() {
  // a locked or hidden page can report a 0x0 window: keep the last good size
  if (!window.innerWidth || !window.innerHeight) return;

  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;

  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  center.x = width / 2;
  center.y = height / 2;

  if (!player.visible) {
    player.x = center.x;
    player.y = center.y;
    player.targetX = center.x;
    player.targetY = center.y;
  }
}

window.addEventListener("resize", resize);
resize();

function drawBackground() {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "rgba(30, 120, 30, 0.10)";
  ctx.lineWidth = 1;

  const spacing = 38;
  const inWorld = mode === "game" || mode === "gameover";
  const gridX = inWorld ? (((width / 2 - cam.x) % spacing) + spacing) % spacing : 0;
  const gridY = inWorld ? (((height / 2 - cam.y) % spacing) + spacing) % spacing : 0;

  for (let x = gridX; x < width; x += spacing) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  for (let y = gridY; y < height; y += spacing) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
}

function drawPlayer() {
  if (typeof OcFx !== "undefined" && mode === "game") OcFx.draw(ctx, player.x, player.y); // aura behind the ship
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle || 0);

  const ship = Loadout.ship();
  ctx.shadowBlur = 25;
  const shipColor =
    freezeTime > 0
      ? Math.floor(elapsed * 14) % 2
        ? "#00f0ff"
        : "#ffffff"
      : ship.color;
  ctx.shadowColor = shipColor;
  ctx.fillStyle = shipColor;

  ctx.beginPath();
  ship.shape.forEach((pt, i) => {
    if (i === 0) ctx.moveTo(pt[0], pt[1]);
    else ctx.lineTo(pt[0], pt[1]);
  });
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function startGame() {
  if (mode !== "menu") return;

  mode = "cinematic";
  cinematicTime = 0;
  elapsed = 0;
  hitFlash = 0;

  menu.classList.add("hidden");
  hud.classList.add("hidden");
  cinematic.classList.remove("hidden");

  statusText.textContent = "CORE BREACH DETECTED";
  initCinematicScene();
}

function returnToMenu() {
  if (typeof Raid !== "undefined" && Raid.active && !Sandbox.active) {
    leaveRaid();
    OS.showDesktop({ openApp: "browser", result: { page: "raids" } });
    return;
  }
  if (Sandbox.active) {
    leaveSandbox();
    OS.showDesktop({ openApp: "computer" });
    return;
  }
  if (fight) {
    leaveFight();
    OS.showDesktop({ openApp: "gallery" });
    return;
  }
  mode = "menu";
  paused = false;
  pauseScreen.classList.add("hidden");
  resetJoystick();
  bankRun();
  resetRun();
  cinematicTime = 0;
  shockwave = 0;
  hitFlash = 0;
  player.visible = false;

  menu.classList.remove("hidden");
  cinematic.classList.add("hidden");
  hud.classList.add("hidden");

  cinematicMessage.textContent = "";
  statusText.textContent = "SYSTEM ONLINE";
}

moveButton.addEventListener("click", startGame);
// ===== PAUSE =====
// Manual: the PAUSE button. Automatic: the phone locks, the app goes to the background
// or the page loses focus. The game never resumes by itself: the player taps RESUME.
function pauseGame() {
  if (paused || (mode !== "game" && mode !== "ending")) return;
  paused = true;
  resetJoystick();
  // the ending cutscene can be paused but not skipped
  if (mode === "ending") quitButton.classList.add("hidden");
  else quitButton.classList.remove("hidden");
  pauseScreen.classList.remove("hidden");
}

function resumeGame() {
  if (!paused) return;
  paused = false;
  pauseScreen.classList.add("hidden");
}

pauseButton.addEventListener("click", pauseGame);
resumeButton.addEventListener("click", resumeGame);
quitButton.addEventListener("click", returnToMenu);

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    pauseGame();
  } else {
    // the screen size can be wrong after the phone was locked: measure again
    resize();
    setTimeout(resize, 250);
  }
});
window.addEventListener("pagehide", pauseGame);
window.addEventListener("blur", pauseGame);
window.addEventListener("pageshow", () => {
  resize();
  setTimeout(resize, 250);
});

function updateJoystick(event) {
  const rect = joystick.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;

  let dx = event.clientX - centerX;
  let dy = event.clientY - centerY;

  const distance = Math.hypot(dx, dy);
  const limit = Math.min(JOYSTICK_RADIUS, rect.width * 0.3);

  if (distance > limit) {
    dx = (dx / distance) * limit;
    dy = (dy / distance) * limit;
  }

  joystickInput.x = dx / limit;
  joystickInput.y = dy / limit;

  joystickKnob.style.transform =
    `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
}

function resetJoystick() {
  joystickInput.x = 0;
  joystickInput.y = 0;
  joystickInput.active = false;
  joystickKnob.style.transform = "translate(-50%, -50%)";
}

joystick.addEventListener("pointerdown", (event) => {
  if (mode !== "game" || paused) return;
  if (spritevButtonLockActive()) { event.preventDefault(); resetJoystick(); return; }

  event.preventDefault();
  joystickInput.active = true;
  joystick.setPointerCapture(event.pointerId);
  updateJoystick(event);
});

joystick.addEventListener("pointermove", (event) => {
  if (!joystickInput.active || mode !== "game" || paused) return;
  if (spritevButtonLockActive()) { event.preventDefault(); resetJoystick(); return; }
  event.preventDefault();
  updateJoystick(event);
});

joystick.addEventListener("pointerup", resetJoystick);
joystick.addEventListener("pointercancel", resetJoystick);
joystick.addEventListener("lostpointercapture", resetJoystick);

function update(dt) {
  elapsed += dt;
  swarmT += dt;
  const gameScale = mode === "game" && typeof RaidBoss !== "undefined" && RaidBoss.active() &&
    typeof RaidBoss.timeScale === "function" ? RaidBoss.timeScale() : 1;
  const gameDt = dt * Math.max(0.1, Math.min(1, gameScale || 1));

  threats.forEach((threat) => {
    threat.angle += threat.speed * dt;
  });

  if (mode === "cinematic") {
    updateCinematicScene(dt);
  }

  if (mode === "ending" && ending) {
    const done = TutorialEnd.update(ending, dt, bossApi);
    if (done) {
      if (fight) finishGalleryFight();
      else endTutorialToOS();
    }
  }

  if (mode === "game" && typeof Raid !== "undefined" && Raid.active) Raid.tick(typeof RaidBoss !== "undefined" && RaidBoss.frozen() ? 0 : gameDt);
  if (mode === "game" && typeof Raid !== "undefined" && Raid.active && Raid.introActive()) {
    Raid.updateIntro(gameDt, player, cam, width, height);
  } else if (mode === "game") {
    if (slowTime > 0) slowTime = Math.max(0, slowTime - gameDt);
    const shipSpeed = freezeTime > 0 || (typeof RaidBoss !== "undefined" && RaidBoss.frozen()) ? 0 : Loadout.ship().speed * Hardware.speedMult() * (slowTime > 0 ? 0.6 : 1);
    player.x += joystickInput.x * shipSpeed * gameDt;
    player.y += joystickInput.y * shipSpeed * gameDt;

    const jmag = Math.hypot(joystickInput.x, joystickInput.y);
    if (jmag > 0.15 && freezeTime <= 0) {
      const want = Math.atan2(joystickInput.x, -joystickInput.y);
      let diff = want - (player.angle || 0);
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      player.angle = (player.angle || 0) + diff * Math.min(1, dt * 14);
    }

    if (arena) clampToArena(player, 14);
    if (typeof Raid !== "undefined" && Raid.active) {
      Raid.collide(player, 12);
      if (typeof RaidBoss !== "undefined" && RaidBoss.cameraOwned()) RaidBoss.updateCamera(dt, cam);
      else Raid.updateCamera(gameDt, player, cam, width, height);
    } else updateCamera(dt);

    updateWaves(gameDt);
    const wormFrozen = typeof RaidBoss !== "undefined" && RaidBoss.frozen();
    if (isBossPhase()) {
      updateBoss(gameDt);
    } else if (!wormFrozen) {
      updateSpecials(gameDt);
      updateBugs(gameDt);
    }
    if (!wormFrozen) updateWeapons(gameDt);
    if (typeof RaidBoss !== "undefined" && RaidBoss.active()) RaidBoss.update(dt);
    updateBossControls();
    updateOcButton();
  }

  if (hitFlash > 0) {
    hitFlash = Math.max(0, hitFlash - dt);
  }
}

function render() {
  drawBackground();

  if (mode === "menu") {
    drawMenuScene(swarmT);
  }

  if (mode === "cinematic") {
    drawCinematic();
  }

  if (mode === "game" || mode === "gameover") {
    ctx.save();
    const wsh = typeof RaidBoss !== "undefined" ? RaidBoss.shake() : null;
    const wz = typeof RaidBoss !== "undefined" ? RaidBoss.zoom() : 1;
    ctx.translate(Math.round(width / 2), Math.round(height / 2));
    if (wz !== 1) ctx.scale(wz, wz);
    ctx.translate(Math.round(-cam.x + (wsh ? wsh.x : 0)), Math.round(-cam.y + (wsh ? wsh.y : 0)));
    if (typeof Raid !== "undefined" && Raid.active) Raid.drawWorld(ctx, cam, width, height, elapsed);
    drawBugs();
    drawBossWorld();
    if (typeof RaidBoss !== "undefined") RaidBoss.drawWorld(ctx, cam, width, height, elapsed);
    drawWeapons();
    drawPlayer();
    drawFloats();
    drawFreezeFx();
    ctx.restore();

    if (hitFlash > 0) {
      ctx.fillStyle = `rgba(57,255,20,${hitFlash * 0.5})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  if (mode === "ending" && ending) {
    ctx.save();
    ctx.translate(Math.round(width / 2 - cam.x), Math.round(height / 2 - cam.y));
    drawPlayer();
    TutorialEnd.drawWorld(ending, ctx);
    ctx.restore();
    TutorialEnd.drawScreen(ending, ctx, width, height);
  }

  if (mode === "game") {
    if (!(typeof Raid !== "undefined" && Raid.active && Raid.introActive())) drawWaveBanner();
    drawBossHud();
    if (typeof Raid !== "undefined" && Raid.active) Raid.drawScreen(ctx, width, height);
    if (typeof RaidBoss !== "undefined") RaidBoss.drawScreen(ctx, width, height);
  }

  if (mode === "gameover") {
    drawGameOver();
  }
}

let frameErrors = 0;
let errBox = null;
function frameError(err) {
  frameErrors++;
  try {
    if (!errBox) {
      errBox = document.createElement("div");
      errBox.style.cssText = "position:fixed;left:0;right:0;bottom:70px;z-index:99999;padding:8px 10px;background:rgba(40,0,0,.88);color:#ff6b6b;font:11px/1.35 monospace;white-space:pre-wrap;word-break:break-all;pointer-events:none;";
      document.body.appendChild(errBox);
    }
    const where = String((err && err.stack) || err).split("\n").slice(0, 3).join("\n");
    errBox.textContent = "GAME ERROR (send a screenshot of this):\n" + where;
    errBox.style.display = "block";
    clearTimeout(errBox._t);
    errBox._t = setTimeout(() => {
      errBox.style.display = "none";
    }, 20000);
    console.error(err);
  } catch (e) {}
  // the same error every frame for a while = the game cannot go on: leave the raid safely
  if (frameErrors >= 30) {
    frameErrors = 0;
    try {
      if (typeof RaidBoss !== "undefined") RaidBoss.reset();
      if (typeof Raid !== "undefined" && Raid.active) {
        leaveRaid();
        OS.showDesktop({ openApp: "browser", result: { page: "raids" } });
      }
    } catch (e2) {}
  }
}

function loop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000 || 0, 0.05);
  lastTime = timestamp;

  if (width > 0 && height > 0) {
    // k1: an error in one frame must never freeze the whole game: show it on screen and keep going
    try {
      if (!paused) update(dt);
      render();
      frameErrors = 0;
    } catch (err) {
      frameError(err);
    }
  }

  // background music (src/music.js) decides by itself what to play
  // l1: an error here used to stop the whole loop (frozen screen): now it can never stop the game
  try {
    if (typeof Music !== "undefined") {
      Music.update({ mode: typeof DiskMaze !== "undefined" && DiskMaze.silenceMusic() ? "disk" : mode, paused: paused, phase: typeof RaidBoss !== "undefined" && RaidBoss.bossMusic() ? "boss_worm" : wavePhase, bugs: bugs.length, ram: ram });
    }
    // overclock aura + sounds (src/oc-fx.js)
    if (typeof OcFx !== "undefined") OcFx.update({ mode: mode, paused: paused, oc: Hardware.oc }, dt);
  } catch (e) {
    console.error(e);
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);

// ===== BACK BUTTON LOCK (k1) =====
// The phone's Back button does nothing on this site: only the buttons of the game work.
// A spare history entry is kept in front of the page; every Back press is answered by putting it back.
(function () {
  let needPush = true;
  function push() {
    try {
      history.pushState({ gh: 1 }, "", location.href);
      needPush = false;
    } catch (e) {}
  }
  push();
  // browsers only keep an entry that was added after a touch, so it is added again on touches
  window.addEventListener("pointerdown", () => {
    if (needPush) push();
  }, true);
  window.addEventListener("popstate", () => {
    needPush = true;
    push();
  });
})();
