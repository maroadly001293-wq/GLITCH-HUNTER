const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const menu = document.getElementById("mainMenu");
const cinematic = document.getElementById("cinematicText");
const cinematicMessage = document.getElementById("cinematicMessage");
const hud = document.getElementById("gameHUD");
const statusText = document.getElementById("systemStatus");

const moveButton = document.getElementById("moveButton");
const backButton = document.getElementById("backButton");
const joystick = document.getElementById("joystick");
const joystickKnob = document.getElementById("joystickKnob");

const joystickInput = { x: 0, y: 0, active: false };
const PLAYER_SPEED = 240;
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
const hintEl = document.querySelector(".hud-hint");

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
    hintEl.textContent = "SURVIVED " + sec + "s";
  }
}

function resetRun() {
  bugs = [];
  sparks = [];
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
  mode = "game";
  statusText.textContent = "SURVIVAL ACTIVE";
}

function gameOver() {
  mode = "gameover";
  overAt = elapsed;
  resetJoystick();
  statusText.textContent = "SYSTEM OVERLOAD";
}

function hurt(amount) {
  if (mode !== "game") return;
  ram = Math.min(100, ram + amount);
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

function spawnBug() {
  const roll = Math.random();
  const tier = roll < 0.5 ? 0 : roll < 0.85 ? 1 : 2;
  const t = BUG_TIERS[tier];
  // CAMERA (v0.4): spawn in a ring just outside the view
  const spawnAngle = Math.random() * 6.283;
  const spawnDist = Math.hypot(width, height) / 2 + 40;
  const x = player.x + Math.cos(spawnAngle) * spawnDist;
  const y = player.y + Math.sin(spawnAngle) * spawnDist;

  bugs.push({
    x: x,
    y: y,
    tier: tier,
    r: t.radius,
    damage: t.damage,
    speed: t.speed[0] + Math.random() * (t.speed[1] - t.speed[0]),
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
  runTime += dt;
  spawnTimer -= dt;

  const maxBugs = Math.min(BUG_MAX, 5 + Math.floor(runTime / 8));
  if (spawnTimer <= 0 && bugs.length < maxBugs) {
    spawnBug();
    spawnTimer = Math.max(0.35, 1.6 - runTime * 0.02);
  }

  for (const b of bugs) {
    const dx = player.x - b.x;
    const dy = player.y - b.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist > (Math.hypot(width, height) / 2 + 40) * 1.25) {
      b.dead = true;
      continue;
    }
    const ux = dx / dist;
    const uy = dy / dist;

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

function drawGameOver() {
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
  ctx.fillRect(0, 0, width, height);

  ctx.textAlign = "center";
  ctx.fillStyle = "#39ff14";
  ctx.font = "bold 30px monospace";
  ctx.fillText("SYSTEM OVERLOAD", center.x, center.y - 20);

  ctx.font = "18px monospace";
  ctx.fillText("SURVIVED " + Math.floor(runTime) + "s", center.x, center.y + 16);

  ctx.fillStyle = "#159b08";
  ctx.fillText("TAP TO RETRY", center.x, center.y + 52);
  ctx.restore();
}

window.addEventListener("pointerdown", (event) => {
  if (mode !== "gameover") return;
  if (elapsed - overAt < 0.8) return;
  if (event.target && event.target.closest && event.target.closest("button, a")) return;
  startRun();
});

function resize() {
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
  const gridX = inWorld ? (((width / 2 - player.x) % spacing) + spacing) % spacing : 0;
  const gridY = inWorld ? (((height / 2 - player.y) % spacing) + spacing) % spacing : 0;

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

function drawCore(time, damaged = false) {
  const pulse = 1 + Math.sin(time * 2.5) * 0.07;
  const radius = 28 * pulse;

  ctx.save();
  ctx.translate(center.x, center.y);

  ctx.shadowBlur = damaged ? 45 : 30;
  ctx.shadowColor = "#39ff14";

  ctx.strokeStyle = damaged ? "#fff" : "#39ff14";
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.arc(0, 0, radius * 1.7, 0, Math.PI * 2);
  ctx.stroke();

  ctx.rotate(time * 0.35);
  ctx.strokeStyle = "#159b08";
  ctx.lineWidth = 2;

  ctx.strokeRect(-radius * 1.4, -radius * 1.4,
                 radius * 2.8, radius * 2.8);

  ctx.rotate(-time * 0.7);
  ctx.fillStyle = damaged ? "#fff" : "#39ff14";
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.fillStyle = "#001500";
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.48, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawThreats(time) {
  threats.forEach((threat, i) => {
    const angle = threat.angle + time * threat.speed;
    const x = center.x + Math.cos(angle) * threat.radius;
    const y = center.y + Math.sin(angle) * threat.radius;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + time);

    ctx.shadowBlur = 15;
    ctx.shadowColor = "#39ff14";

    ctx.fillStyle = threat.type === 0 ? "#39ff14" :
                    threat.type === 1 ? "#159b08" : "#aaff99";

    if (threat.type === 0) {
      ctx.fillRect(-threat.size, -threat.size,
                   threat.size * 2, threat.size * 2);
    } else if (threat.type === 1) {
      ctx.beginPath();
      ctx.moveTo(0, -threat.size * 1.5);
      ctx.lineTo(threat.size, threat.size);
      ctx.lineTo(-threat.size, threat.size);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, threat.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    if (mode === "menu") {
      ctx.strokeStyle = "rgba(57,255,20,0.08)";
      ctx.beginPath();
      ctx.moveTo(center.x, center.y);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  });
}

function drawPlayer() {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle || 0);

  ctx.shadowBlur = 25;
  ctx.shadowColor = "#39ff14";
  ctx.fillStyle = "#39ff14";

  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(11, 10);
  ctx.lineTo(0, 5);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawShockwave() {
  if (shockwave <= 0) return;

  ctx.save();
  ctx.strokeStyle = `rgba(57,255,20,${shockwave / 160})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(center.x, center.y, 160 - shockwave, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  shockwave -= 5;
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
}

function updateCinematic(dt) {
  cinematicTime += dt;

  if (cinematicTime < 1.4) {
    cinematicMessage.textContent = "CORE CENTER";
  } else if (cinematicTime < 2.8) {
    cinematicMessage.textContent = "WARNING";
    hitFlash = 0.3;
  } else if (cinematicTime < 4.2) {
    cinematicMessage.textContent = "CRITICAL DAMAGE";
    hitFlash = 0.5;
  } else if (cinematicTime < 5.4) {
    cinematicMessage.textContent = "";
    shockwave = Math.max(shockwave, 150);
    player.visible = true;
    player.x = center.x;
    player.y = center.y;
  } else if (cinematicTime < 7.1) {
    cinematicMessage.textContent = "GET OVER HERE!!!";
  } else {
    cinematic.classList.add("hidden");
    hud.classList.remove("hidden");
    mode = "game";
    player.visible = true;
    resetRun();
    statusText.textContent = "SURVIVAL ACTIVE";
  }
}

function returnToMenu() {
  mode = "menu";
  resetJoystick();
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
backButton.addEventListener("click", returnToMenu);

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
  if (mode !== "game") return;

  event.preventDefault();
  joystickInput.active = true;
  joystick.setPointerCapture(event.pointerId);
  updateJoystick(event);
});

joystick.addEventListener("pointermove", (event) => {
  if (!joystickInput.active || mode !== "game") return;
  event.preventDefault();
  updateJoystick(event);
});

joystick.addEventListener("pointerup", resetJoystick);
joystick.addEventListener("pointercancel", resetJoystick);
joystick.addEventListener("lostpointercapture", resetJoystick);

function update(dt) {
  elapsed += dt;

  threats.forEach((threat) => {
    threat.angle += threat.speed * dt;
  });

  if (mode === "cinematic") {
    updateCinematic(dt);
  }

  if (mode === "game") {
    player.x += joystickInput.x * PLAYER_SPEED * dt;
    player.y += joystickInput.y * PLAYER_SPEED * dt;

    const jmag = Math.hypot(joystickInput.x, joystickInput.y);
    if (jmag > 0.15) {
      const want = Math.atan2(joystickInput.x, -joystickInput.y);
      let diff = want - (player.angle || 0);
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      player.angle = (player.angle || 0) + diff * Math.min(1, dt * 14);
    }

    updateBugs(dt);
  }

  if (hitFlash > 0) {
    hitFlash = Math.max(0, hitFlash - dt);
  }
}

function render() {
  drawBackground();
  if (mode !== "game" && mode !== "gameover") {
    drawThreats(elapsed);
  }

  if (mode === "menu") {
    drawCore(elapsed);
  }

  if (mode === "cinematic") {
    drawCore(elapsed, hitFlash > 0);
    drawShockwave();

    if (cinematicTime > 4.2) {
      drawPlayer();
    }

    if (hitFlash > 0) {
      ctx.fillStyle = `rgba(57,255,20,${hitFlash * 0.3})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  if (mode === "game" || mode === "gameover") {
    ctx.save();
    ctx.translate(Math.round(width / 2 - player.x), Math.round(height / 2 - player.y));
    drawBugs();
    drawPlayer();
    ctx.restore();

    if (hitFlash > 0) {
      ctx.fillStyle = `rgba(57,255,20,${hitFlash * 0.5})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  if (mode === "gameover") {
    drawGameOver();
  }
}

function loop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000 || 0, 0.05);
  lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
