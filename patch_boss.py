def patch_file(filepath, old_text, new_text, anchor_text):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    assert anchor_text in content, f"Assertion failed: Anchor '{anchor_text}' not found!"
    assert old_text in content, f"Assertion failed: Target not found!"
    content = content.replace(old_text, new_text, 1)
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)
    print(f"✅ Patched {filepath}")

boss_code = """
// ===== BOSS SYSTEM (v1.0) =====
const bossImg = new Image();
bossImg.src = "assets/virus-t7.png";
const warningImg = new Image();
warningImg.src = "assets/warning.png";

let boss = null;
let bossFlash = 0;

function startBossCinematic() {
  wavePhase = "boss_warning";
  waveTime = 0;
  showBanner("WARNING: BOSS INCOMING", 3.5);
  statusText.textContent = "DANGER DETECTED";
  if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 200]);
}

function initBoss() {
  boss = {
    x: center.x,
    y: center.y - 200,
    r: 50,
    hp: 1000,
    maxHp: 1000,
    phase: 1,
    state: "idle",
    timer: 1.5,
    attackType: null,
    telegraph: 0,
    angle: 0
  };
  wavePhase = "boss_fight";
  showBanner("VIRUS-T7", 3);
  statusText.textContent = "BOSS FIGHT";
}

function updateBoss(dt) {
  if (wavePhase === "boss_warning") {
    waveTime += dt;
    for (const b of bugs) {
      b.fleeing = true;
      b.speed = 400; 
    }
    if (waveTime > 3.5) {
      bugs = []; 
      initBoss();
    }
    return;
  }

  if (wavePhase !== "boss_fight" || !boss) return;

  if (boss.hp < boss.maxHp * 0.33) boss.phase = 3;
  else if (boss.hp < boss.maxHp * 0.66) boss.phase = 2;

  const dx = player.x - boss.x;
  const dy = player.y - boss.y;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = boss.phase === 3 ? 60 : (boss.phase === 2 ? 40 : 25);

  if (boss.state === "idle" || boss.state === "telegraph") {
    boss.x += (dx / dist) * speed * dt;
    boss.y += (dy / dist) * speed * dt;
  }

  boss.timer -= dt;

  if (boss.state === "idle" && boss.timer <= 0) {
    boss.state = "telegraph";
    boss.telegraph = 1.0; 
    if (boss.phase === 3 && Math.random() < 0.3) {
      boss.attackType = "ram"; 
    } else if (boss.phase >= 2 && Math.random() < 0.5) {
      boss.attackType = "dash";
    } else {
      boss.attackType = "shoot";
    }
  } else if (boss.state === "telegraph") {
    boss.telegraph -= dt;
    if (boss.telegraph <= 0) {
      if (boss.attackType === "ram") {
        if (Math.hypot(player.x - boss.x, player.y - boss.y) < 300) {
           hurt(10);
           bossFlash = 0.5;
           if (navigator.vibrate) navigator.vibrate([200, 50, 200]);
        }
      } else if (boss.attackType === "dash") {
        boss.x = player.x;
        boss.y = player.y;
        hurt(5);
        bossFlash = 0.3;
      } else if (boss.attackType === "shoot") {
        for (let i = -1; i <= 1; i++) {
          const a = Math.atan2(dy, dx) + (i * 0.3);
          bullets.push({
            x: boss.x, y: boss.y, px: boss.x, py: boss.y,
            vx: Math.cos(a) * 300, vy: Math.sin(a) * 300,
            life: 2, dmg: 4, len: 10, w: 4, c: "#ff003c"
          });
        }
      }
      boss.state = "idle";
      boss.timer = boss.phase === 3 ? 1.2 : (boss.phase === 2 ? 1.8 : 2.5);
    }
  }

  if (dist < boss.r + PLAYER_HIT_R) {
    hurt(2);
  }

  if (bossFlash > 0) bossFlash -= dt;
}

function drawBoss() {
  if (wavePhase === "boss_warning") {
    if (warningImg.complete) {
      ctx.globalAlpha = 0.5 + Math.sin(elapsed * 10) * 0.5;
      ctx.drawImage(warningImg, center.x - 100, center.y - 100, 200, 200);
      ctx.globalAlpha = 1;
    }
    return;
  }

  if (wavePhase !== "boss_fight" || !boss) return;

  if (boss.state === "telegraph") {
    ctx.fillStyle = "rgba(255, 0, 0, 0.3)";
    if (boss.attackType === "ram") {
      ctx.beginPath();
      ctx.arc(boss.x, boss.y, 300, 0, Math.PI * 2);
      ctx.fill();
    } else if (boss.attackType === "dash") {
      ctx.beginPath();
      ctx.moveTo(boss.x, boss.y);
      ctx.lineTo(player.x, player.y);
      ctx.lineWidth = 20;
      ctx.strokeStyle = "rgba(255, 0, 0, 0.3)";
      ctx.stroke();
    }
  }

  ctx.save();
  if (bossFlash > 0) ctx.globalAlpha = 0.5;
  if (bossImg.complete) {
    const size = 150;
    ctx.drawImage(bossImg, boss.x - size/2, boss.y - size/2, size, size);
  } else {
    ctx.fillStyle = "#ff003c";
    ctx.beginPath();
    ctx.arc(boss.x, boss.y, boss.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const hpBarW = width * 0.8;
  const hpBarX = center.x - hpBarW / 2;
  const hpBarY = 60;
  ctx.fillStyle = "#400000";
  ctx.fillRect(hpBarX, hpBarY, hpBarW, 15);
  ctx.fillStyle = "#ff003c";
  ctx.fillRect(hpBarX, hpBarY, hpBarW * (Math.max(0, boss.hp) / boss.maxHp), 15);
  ctx.strokeStyle = "#fff";
  ctx.strokeRect(hpBarX, hpBarY, hpBarW, 15);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 12px monospace";
  ctx.textAlign = "center";
  ctx.fillText("VIRUS-T7 [PHASE " + boss.phase + "]", center.x, hpBarY - 5);
  ctx.textAlign = "start";
}
"""

patch_file("src/main.js", "function resize() {", boss_code + "\nfunction resize() {", "function resize() {")

old_wave = """  } else if (wavePhase === "break") {
    breakTime += dt;
    if (breakTime >= WAVE_BREAK) startWave(wave + 1);
  }"""
new_wave = """  } else if (wavePhase === "break") {
    breakTime += dt;
    if (breakTime >= WAVE_BREAK) {
      if (wave % 6 === 0) {
        startBossCinematic();
      } else {
        startWave(wave + 1);
      }
    }
  }"""
patch_file("src/main.js", old_wave, new_wave, 'if (breakTime >= WAVE_BREAK) startWave(wave + 1);')

old_update = """    updateWaves(dt);
    updateSpecials(dt);
    updateWeapons(dt);
    updateBugs(dt);"""
new_update = """    updateWaves(dt);
    if (wavePhase === "boss_warning" || wavePhase === "boss_fight") {
      updateBoss(dt);
    } else {
      updateSpecials(dt);
      updateBugs(dt);
    }
    updateWeapons(dt);"""
patch_file("src/main.js", old_update, new_update, 'updateWaves(dt);')

old_bullet_loop = """    for (const b of bugs) {
      if (b.dead) continue;
      if (distToSegment(b.x, b.y, bl.px, bl.py, bl.x, bl.y) < b.r + 3) {"""
new_bullet_loop = """    if (wavePhase === "boss_fight" && boss) {
      if (distToSegment(boss.x, boss.y, bl.px, bl.py, bl.x, bl.y) < boss.r + 3) {
        boss.hp -= bl.dmg;
        bl.life = 0;
        impact(bl.x, bl.y, bl.c, 6);
        if (boss.hp <= 0) {
          boss.hp = 0;
          wavePhase = "break";
          breakTime = 0;
          showBanner("VIRUS-T7 DEFEATED", 3);
          runKrept += 200;
          Wallet.add(200);
          boss = null;
          wave++;
        }
        continue;
      }
    }

    for (const b of bugs) {
      if (b.dead) continue;
      if (distToSegment(b.x, b.y, bl.px, bl.py, bl.x, bl.y) < b.r + 3) {"""
patch_file("src/main.js", old_bullet_loop, new_bullet_loop, 'for (const b of bugs) {')

old_bug_move = """    const ux = dx / dist;
    const uy = dy / dist;

    const weave"""
new_bug_move = """    if (b.fleeing) {
      b.x -= (dx / dist) * b.speed * dt;
      b.y -= (dy / dist) * b.speed * dt;
      b.anim += dt * b.animSpeed;
      b.frame = Math.floor(b.anim) % 2;
      continue;
    }

    const ux = dx / dist;
    const uy = dy / dist;

    const weave"""
patch_file("src/main.js", old_bug_move, new_bug_move, 'const ux = dx / dist;')

old_render = """  if (mode === "game") {
    drawWaveBanner();
  }"""
new_render = """  if (mode === "game") {
    drawWaveBanner();
    drawBoss();
  }"""
patch_file("src/main.js", old_render, new_render, 'drawWaveBanner();')
