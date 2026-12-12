// ---------------- raid cards: chains (locked), the explosion (first time open), 3 difficulties (l1) ----------------
const RaidSel = {}; // difficulty chosen for each raid (this session)

// two crossing steel chains + three padlocks, stretched over the card
function raidChainSvg() {
  let s = '<svg viewBox="0 0 300 130" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="130" fill="rgba(0,0,0,.6)"/>';
  const chain = function (x1, y1, x2, y2) {
    const n = 15;
    const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    let o = "";
    for (let i = 0; i <= n; i++) {
      const x = (x1 + ((x2 - x1) * i) / n).toFixed(1);
      const y = (y1 + ((y2 - y1) * i) / n).toFixed(1);
      const wide = i % 2 === 0;
      o += '<ellipse cx="' + x + '" cy="' + y + '" rx="' + (wide ? 9 : 5) + '" ry="' + (wide ? 5 : 9) + '" transform="rotate(' + ang.toFixed(1) + " " + x + " " + y + ')" fill="none" stroke="#2a3138" stroke-width="5.5"/>';
      o += '<ellipse cx="' + x + '" cy="' + y + '" rx="' + (wide ? 9 : 5) + '" ry="' + (wide ? 5 : 9) + '" transform="rotate(' + ang.toFixed(1) + " " + x + " " + y + ')" fill="none" stroke="#9aa7b3" stroke-width="3"/>';
    }
    return o;
  };
  const lock = function (cx, cy) {
    return (
      '<path d="M' + (cx - 7) + " " + (cy - 3) + "v-8a7 7 0 0 1 14 0v8" + '" fill="none" stroke="#2a3138" stroke-width="6"/>' +
      '<path d="M' + (cx - 7) + " " + (cy - 3) + "v-8a7 7 0 0 1 14 0v8" + '" fill="none" stroke="#c3ccd4" stroke-width="3"/>' +
      '<rect x="' + (cx - 12) + '" y="' + (cy - 4) + '" width="24" height="19" rx="3" fill="#c9a227" stroke="#2a2208" stroke-width="2"/>' +
      '<circle cx="' + cx + '" cy="' + (cy + 4.5) + '" r="2.6" fill="#2a2208"/><rect x="' + (cx - 1) + '" y="' + (cy + 5) + '" width="2" height="6" fill="#2a2208"/>'
    );
  };
  s += chain(-5, 8, 305, 122) + chain(-5, 122, 305, 8) + chain(-5, 65, 305, 65);
  s += lock(60, 55) + lock(150, 55) + lock(240, 55);
  return s + "</svg>";
}

// the chains explode: shake, flash, steel pieces fly out, then the card is free
function breakRaidChains(card, over, id) {
  Difficulty.markSeen(id);
  over.classList.add("br-rattle");
  setTimeout(function () {
    Difficulty.sfxBreak();
    try {
      if (navigator.vibrate) navigator.vibrate([70, 30, 140]);
    } catch (e) {}
    const flash = document.createElement("div");
    flash.className = "br-flash";
    card.appendChild(flash);
    try {
      flash.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 520 }).onfinish = function () {
        flash.remove();
      };
    } catch (e) {
      flash.remove();
    }
    const w = card.clientWidth || 280;
    const h = card.clientHeight || 150;
    for (let i = 0; i < 26; i++) {
      const p = document.createElement("div");
      p.className = "br-piece";
      p.style.left = Math.round(w * (0.1 + Math.random() * 0.8)) + "px";
      p.style.top = Math.round(h * (0.15 + Math.random() * 0.7)) + "px";
      card.appendChild(p);
      const dx = (Math.random() - 0.5) * 420;
      const dy = (Math.random() - 0.5) * 300;
      try {
        p.animate(
          [
            { transform: "translate(0,0) rotate(0deg)", opacity: 1 },
            { transform: "translate(" + dx + "px," + dy + "px) rotate(" + (Math.random() * 720 - 360) + "deg)", opacity: 0 }
          ],
          { duration: 650 + Math.random() * 450, easing: "cubic-bezier(.1,.7,.3,1)" }
        ).onfinish = function () {
          p.remove();
        };
      } catch (e) {
        p.remove();
      }
    }
    over.remove();
    card.classList.remove("br-raid-hold");
  }, 1100);
}

function buildRaidCard(parent, r, b) {
  const open = Difficulty.raidUnlocked(r.id);
  const breaking = open && Difficulty.needsBreak(r.id);
  const c = b.el("div", "br-card br-raid" + (open && !breaking ? "" : " br-raid-hold"));
  const inner = b.el("div", "br-raid-in");
  inner.appendChild(b.el("b", "", "Stage " + r.stage + " - " + r.stageName));
  inner.appendChild(b.el("div", "", "Map: " + r.mapName));
  inner.appendChild(b.el("small", "br-dim", (r.survival ? "SURVIVAL: stay alive for " + Math.round(r.duration / 60) + " minutes. " + (r.boss ? "Then the boss: " + (r.bossName || r.boss) + "." : "The boss is coming soon.") : r.boss ? "Waves 1-" + r.lastWave + " + boss: " + (r.bossName || r.boss) + "." : "Waves 1-" + r.lastWave + " are open. The boss is coming soon.")));
  c.appendChild(inner);

  if (!open) {
    // locked: chained shut until the raid before it is finished
    const prev = Difficulty.raidUnlocked(r.id) ? null : Raid.list().filter((x) => x.chapter === r.chapter && x.stage === r.stage - 1)[0];
    inner.appendChild(b.el("div", "br-lockline", "LOCKED - finish " + (prev ? "Stage " + prev.stage + " (" + prev.stageName + ")" : "the raid before it") + " first"));
    const over = b.el("div", "br-chains br-rattle-soft");
    over.innerHTML = raidChainSvg();
    c.appendChild(over);
    parent.appendChild(c);
    return;
  }

  // difficulty buttons
  let sel = RaidSel[r.id];
  if (!sel || !Difficulty.levelUnlocked(r.id, sel)) sel = "normal";
  const info = b.el("small", "br-dim", "");
  const showInfo = function (lv) {
    const L = Difficulty.info(lv);
    info.textContent = "Enemy and boss health x" + L.hp + "  |  krept x" + L.pay + "  |  damage to you x" + L.dmg + "  |  enemies faster x" + L.spd;
  };
  showInfo(sel);
  const row = b.el("div", "br-row br-diff");
  Difficulty.ORDER.forEach(function (lv) {
    const L = Difficulty.info(lv);
    const ok = Difficulty.levelUnlocked(r.id, lv);
    const done = Difficulty.done(r.id, lv);
    const btn = b.el("div", "br-btn br-dbtn" + (lv === sel ? " br-on" : "") + (ok ? "" : " br-off"), (ok ? "" : "\uD83D\uDD12 ") + L.name + (done ? " \u2713" : ""));
    b.hot(btn, function () {
      if (!ok) {
        info.textContent = L.name + " is locked: finish " + (lv === "hard" ? "NORMAL" : "HARD") + " first.";
        return;
      }
      RaidSel[r.id] = lv;
      b.reload(true);
    });
    row.appendChild(btn);
  });
  inner.appendChild(row);
  inner.appendChild(info);
  const go = b.el("div", "br-btn", "ENTER RAID" + (sel === "normal" ? "" : " - " + Difficulty.info(sel).name));
  b.hot(go, function () {
    b.startRaid(r.id, sel);
  });
  inner.appendChild(go);
  inner.appendChild(b.el("small", "br-dim", Difficulty.done(r.id, "normal") ? "" : "Finish it on any difficulty to open the next raid."));
  parent.appendChild(c);

  if (breaking) {
    // first time this raid is open: the chains are still on it, then they explode
    const over = b.el("div", "br-chains");
    over.innerHTML = raidChainSvg();
    c.appendChild(over);
    breakRaidChains(c, over, r.id);
  }
}

