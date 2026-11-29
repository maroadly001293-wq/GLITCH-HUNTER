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

  for (let x = 0; x < width; x += spacing) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  for (let y = 0; y < height; y += spacing) {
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
    statusText.textContent = "SURVIVAL ACTIVE";
  }
}

function returnToMenu() {
  mode = "menu";
  resetJoystick();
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

    player.x = Math.max(18, Math.min(width - 18, player.x));
    player.y = Math.max(18, Math.min(height - 18, player.y));
  }

  if (hitFlash > 0) {
    hitFlash = Math.max(0, hitFlash - dt);
  }
}

function render() {
  drawBackground();
  drawThreats(elapsed);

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

  if (mode === "game") {
    drawPlayer();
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
