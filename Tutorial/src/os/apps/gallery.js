// Photo Gallery: one photo per boss. Double-tap a photo to fight that boss again.
// Needs: BossRegistry, GalleryScores, getBossSprites() (main.js).
OSApps.register({
  id: "gallery",
  title: "Photo Gallery",
  open(win, ctx) {
    const body = win.body;
    const id = BossRegistry.list()[0];
    const def = id && BossRegistry.get(id);
    if (!def) {
      body.textContent = "No photos yet.";
      return;
    }

    if (ctx.result) {
      const result = ctx.result;
      const r = document.createElement("div");
      r.className = "os-result";
      r.innerHTML =
        "<b>TARGET ELIMINATED</b>" +
        "<div>TIME " + GalleryScores.fmtTime(result.time) +
        (result.newTime ? '  <em>NEW RECORD!</em>' : "") + "</div>" +
        "<div>DAMAGE " + result.damage + "%" +
        (result.newDamage ? '  <em>NEW RECORD!</em>' : "") + "</div>";
      body.appendChild(r);
    }

    const best = GalleryScores.get(id);
    const card = document.createElement("div");
    card.className = "os-photo";

    const frame = document.createElement("div");
    frame.className = "os-photo-img";
    const sp = getBossSprites(def)[0];
    const cv = document.createElement("canvas");
    cv.width = 110;
    cv.height = Math.round((110 * sp.height) / sp.width);
    const g = cv.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.drawImage(sp, 0, 0, cv.width, cv.height);
    frame.appendChild(cv);

    const info = document.createElement("div");
    info.className = "os-photo-info";
    info.innerHTML =
      "<b>" + def.name + "</b>" +
      "<div>" + (best
        ? "BEST TIME " + GalleryScores.fmtTime(best.bestTime) +
          "<br>LEAST DAMAGE " + best.bestDamage + "%"
        : "NO RECORD YET") + "</div>" +
      "<small>DOUBLE-TAP TO FIGHT</small>";
    card.appendChild(frame);
    card.appendChild(info);
    body.appendChild(card);
    win.hot(card, function () {
      ctx.fight(id);
    });
  }
});
