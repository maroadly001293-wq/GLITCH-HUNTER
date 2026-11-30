def patch_file(filepath, old_text, new_text, anchor_text):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    assert anchor_text in content, f"Assertion failed: Anchor not found!"
    assert old_text in content, f"Assertion failed: Target not found!"
    content = content.replace(old_text, new_text, 1)
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)
    print(f"✅ Patched {filepath}")

# 1. Add image loading right before drawGameOver
old_death = """function drawGameOver() {
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
  ctx.fillRect(0, 0, width, height);

  ctx.textAlign = "center";
  ctx.fillStyle = "#39ff14";
  ctx.font = "bold 30px monospace";
  ctx.fillText("SYSTEM OVERLOAD", center.x, center.y - 20);

  ctx.font = "18px monospace";
  ctx.fillText("WAVE " + wave + "  |  KILLS " + kills, center.x, center.y + 16);

  ctx.fillStyle = "#ffd23f";
  ctx.fillText("KREPT +" + runKrept + "  (TOTAL " + Wallet.get() + ")", center.x, center.y + 44);

  ctx.fillStyle = "#159b08";
  ctx.fillText("TAP TO RETRY", center.x, center.y + 80);
  ctx.restore();
}"""

new_death = """// ===== DEATH SCREEN & GLITCH (v1.1) =====
const deathSkullImg = new Image();
deathSkullImg.src = "assets/death-skull.png";

function drawGameOver() {
  ctx.save();
  
  // Screen Glitch Effect (Scratch)
  const glitchOffset = Math.random() < 0.1 ? (Math.random() - 0.5) * 10 : 0;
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
  ctx.fillText("WAVE " + wave + "  |  KILLS " + kills, center.x, center.y + 60);

  ctx.fillStyle = "#ffd23f";
  ctx.fillText("KREPT +" + runKrept + "  (TOTAL " + Wallet.get() + ")", center.x, center.y + 90);

  ctx.fillStyle = "#159b08";
  ctx.font = "bold 16px monospace";
  ctx.fillText("[ TAP TO RETRY ]", center.x, center.y + 140);
  
  ctx.restore();
}"""

patch_file("src/main.js", old_death, new_death, "function drawGameOver() {")
