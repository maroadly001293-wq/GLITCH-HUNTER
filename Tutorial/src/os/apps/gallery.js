// Photo Gallery: one photo per boss. A boss appears here once it was defeated (VIRUS-T7 is always there).
//   VIRUS-T7 : double-tap to fight it again (gallery fight).
//   THE-WORM, EUCLID : shown after you beat them in their raid; double-tap = practice replay of the boss fight only
//                      (no krept, nothing unlocked). Best time + least damage are kept per difficulty.
// Needs: BossRegistry, GalleryScores, Difficulty, getBossSprites() (main.js).
OSApps.register({
  id: "gallery",
  title: "Photo Gallery",
  open(win, ctx) {
    const body = win.body;

    // the bosses of the raids (record key = id, id:hard, id:hacker)
    const RAID_BOSSES = [
      { id: "the-worm", name: "THE-WORM", raid: "ch1-s1", where: "Chapter 1 - The First Raid", draw: drawWorm },
      { id: "euclid", name: "EUCLID", raid: "ch1-s2", where: "Chapter 1 - Euclid's Rage", draw: drawEuclid },
      { id: "overwrite", name: "OVERWRITE", raid: "ch1-s3", where: "Chapter 1 - Core-Bay", draw: drawOverwrite },
      { id: "the-haker", name: "THE-HAKER", raid: "ch1-s5", where: "Chapter 1 - Haker-Hall", draw: (g, w, h) => Haker.drawPhoto(g, w, h) }
    ];

    function drawOverwrite(g, w, h) {
      g.fillStyle = "#080202";
      g.strokeStyle = "#ff3b30";
      g.lineWidth = 3;
      g.fillRect(w * 0.12, h * 0.2, w * 0.76, h * 0.6);
      g.strokeRect(w * 0.12, h * 0.2, w * 0.76, h * 0.6);
      g.fillStyle = "#ff3b30";
      g.fillRect(w * 0.12, h * 0.2, w * 0.76, h * 0.14);
      g.font = "bold 9px monospace";
      g.fillText("> rm -rf core", w * 0.18, h * 0.5);
      g.fillText("> write 0x0", w * 0.18, h * 0.64);
      g.fillRect(w * 0.18, h * 0.68, 6, 8);
    }

    function drawWorm(g, w, h) {
      const img = new Image();
      img.onload = () => {
        g.clearRect(0, 0, w, h);
        const k = Math.min(w / img.width, h / img.height);
        g.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
      };
      img.src = "assets/worm/worm_pack/head.png";
    }
    function drawEuclid(g, w, h) {
      g.strokeStyle = "#ffe600";
      g.fillStyle = "rgba(255,230,0,0.18)";
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(w * 0.5, h * 0.1);
      g.lineTo(w * 0.92, h * 0.88);
      g.lineTo(w * 0.1, h * 0.8);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = "#ffe600";
      g.fillRect(w * 0.4, h * 0.45, 5, 5);
      g.fillRect(w * 0.58, h * 0.47, 5, 5);
    }

    function photo(cv, draw, dark) {
      const g = cv.getContext("2d");
      draw(g, cv.width, cv.height);
      if (dark) cv.style.filter = "brightness(0)";
    }

    function addCard(name, bestLines, hint, drawFn, locked, onTap) {
      const card = document.createElement("div");
      card.className = "os-photo";
      const frame = document.createElement("div");
      frame.className = "os-photo-img";
      const cv = document.createElement("canvas");
      cv.width = 110;
      cv.height = 80;
      frame.appendChild(cv);
      photo(cv, drawFn, locked);
      const info = document.createElement("div");
      info.className = "os-photo-info";
      info.innerHTML = "<b>" + name + "</b><div>" + bestLines + "</div><small>" + hint + "</small>";
      card.appendChild(frame);
      card.appendChild(info);
      body.appendChild(card);
      if (onTap) win.hot(card, onTap);
      card.style.marginBottom = "8px";
    }

    if (ctx.result && ctx.result.time !== undefined) {
      const result = ctx.result;
      const r = document.createElement("div");
      r.className = "os-result";
      r.innerHTML =
        "<b>TARGET ELIMINATED</b>" +
        "<div>TIME " + GalleryScores.fmtTime(result.time) + (result.newTime ? "  <em>NEW RECORD!</em>" : "") + "</div>" +
        "<div>DAMAGE " + result.damage + "%" + (result.newDamage ? "  <em>NEW RECORD!</em>" : "") + "</div>";
      body.appendChild(r);
    }

    // 1) the tutorial boss
    const id = BossRegistry.list()[0];
    const def = id && BossRegistry.get(id);
    if (def) {
      const best = GalleryScores.get(id);
      const sp = getBossSprites(def)[0];
      addCard(
        def.name,
        best ? "BEST TIME " + GalleryScores.fmtTime(best.bestTime) + "<br>LEAST DAMAGE " + best.bestDamage + "%" : "NO RECORD YET",
        "DOUBLE-TAP TO FIGHT",
        (g, w, h) => {
          g.imageSmoothingEnabled = false;
          const hh = Math.round((w * sp.height) / sp.width);
          g.drawImage(sp, 0, (h - hh) / 2, w, hh);
        },
        false,
        () => ctx.fight(id)
      );
    }

    // 2) the raid bosses: kept forever once defeated
    RAID_BOSSES.forEach((rb) => {
      const lines = [];
      let any = false;
      Difficulty.ORDER.forEach((lv) => {
        const rec = GalleryScores.get(rb.id + (lv === "normal" ? "" : ":" + lv));
        if (!rec) return;
        any = true;
        lines.push(
          '<span style="color:' + Difficulty.info(lv).color + '">' + Difficulty.info(lv).name + "</span>  " +
            GalleryScores.fmtTime(rec.bestTime) + "  |  " + rec.bestDamage + "%"
        );
      });
      if (any) {
        addCard(rb.name, lines.join("<br>"), "DOUBLE-TAP: PRACTICE (NO KREPT)", rb.draw, false, () => ctx.replay && ctx.replay(rb.raid));
      } else {
        addCard("???", "NOT DEFEATED YET", rb.where, rb.draw, true, null);
      }
    });
  }
});
