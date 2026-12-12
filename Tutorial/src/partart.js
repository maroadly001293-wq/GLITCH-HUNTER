// ===== PART ART: pictures, rarity glow and the info card of a hardware part =====
// Used by the Browser store, build.exe (storage + slots) and the Sandbox parts panel.
//   PartArt.rarityOf(partId)       -> "common" | "uncommon" | "rare" | "epic" | "brilliant" | "legendary"
//   PartArt.box(partId, cls, big, imgId)  -> a picture box with the glow of its rarity (null if no id).
//                                     big = true loads the large picture, otherwise the small one.
//   evolved parts (store-data.js: evolvedFrom) get twinkling stars in the colour of their aura
//   PartArt.card(type, level)      -> the info card (type = "cpu" | "gpu" | "ram" | "mobo", level = tier)
//   PartArt.longPress(el, fn)      -> plain DOM long press (Sandbox). PartArt.wasHeld(el) ignores the click after it.
// The rarity of a part is written in src/store-data.js (rarity: "rare"), NOT worked out from the price,
// so changing prices never changes a glow. A part with no rarity there counts as "common" (no glow).
// Pictures: assets/store/parts/<part id>.webp (large) and assets/store/parts/t/<part id>.webp (small).
const PartArt = (function () {
  const DIR = "assets/store/parts/";
  const LEVELS = {
    common: "COMMON",
    uncommon: "UNCOMMON",
    rare: "RARE",
    epic: "EPIC",
    brilliant: "BRILLIANT",
    legendary: "LEGENDARY"
  };

  function h(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function data(id) {
    return (typeof STORE_DATA !== "undefined" && id && STORE_DATA[id]) || {};
  }

  function rarityOf(id) {
    const r = data(id).rarity;
    return LEVELS[r] ? r : "common";
  }

  function box(id, cls, big, imgId) {
    if (!id) return null;
    const el = h("div", "pa-box pa-" + rarityOf(id) + (cls ? " " + cls : ""));
    const img = document.createElement("img");
    img.alt = "";
    img.draggable = false;
    img.src = DIR + (big ? "" : "t/") + (imgId || id) + ".webp"; // imgId: the picture file when it is not named like the part (disks)
    img.addEventListener("error", () => el.classList.add("pa-none"));
    el.appendChild(img);
    // m1: an EVOLVED part (evolvedFrom in store-data.js) twinkles with stars in its aura colour
    if (data(id).evolvedFrom) {
      const sp = h("div", "pa-spark");
      for (let i = 0; i < 7; i++) {
        const st = document.createElement("i");
        st.style.left = [4, 90, 48, 18, 78, 96, 30][i] + "%";
        st.style.top = [10, 22, 94, 78, 62, 82, 2][i] + "%";
        st.style.animationDelay = (i * 0.27).toFixed(2) + "s";
        sp.appendChild(st);
      }
      el.appendChild(sp);
    }
    return el;
  }

  function row(part, type, level) {
    return (Hardware.parts[type] && Hardware.parts[type][level]) || null;
  }

  // the facts shown on the card: [label, value]
  function facts(type, r) {
    const s = (r.part && r.part.specs) || {};
    const out = [];
    if (type === "cpu") {
      out.push(["CORES", r.cores + (s.threads ? " / " + s.threads + " threads" : "")]);
      out.push(["CLOCK", r.ghz.toFixed(1) + " GHz" + (r.boostGhz ? "  (boost " + r.boostGhz.toFixed(1) + ")" : "")]);
      if (s.socket) out.push(["SOCKET", s.socket]);
    } else if (type === "gpu") {
      if (s.vramMB) out.push(["MEMORY", (s.vramMB >= 1024 ? s.vramMB / 1024 + " GB" : s.vramMB + " MB") + (s.vramType ? " " + s.vramType : "")]);
      if (s["interface"]) out.push(["SLOT", s["interface"]]);
      out.push(["STYLE", String(r.style || "balanced").toUpperCase()]);
      out.push(["DAMAGE", r.label]);
    } else if (type === "ram") {
      out.push(["CAPACITY", s.capacityGB + " GB " + s.ddr]);
      if (s.speedMTs) out.push(["SPEED", s.speedMTs + " MT/s"]);
    } else if (type === "mobo") {
      if (s.socket) out.push(["SOCKET", s.socket]);
      if (s.ramType) out.push(["MEMORY", s.ramType + ", " + s.ramSlots + " slots"]);
      if (s.gpuInterface) out.push(["GPU SLOT", s.gpuInterface]);
    }
    out.push(["STORAGE", Inventory.sizeOf(type) + " GB"]);
    return out;
  }

  function card(type, level) {
    const r = row(null, type, level);
    const id = r && r.id;
    const rar = rarityOf(id);
    const d = data(id);
    const el = h("div", "pa-card pa-" + rar);
    if (!r) {
      el.appendChild(h("div", "pa-ct", "Unknown part"));
      return el;
    }
    el.appendChild(h("div", "pa-ct", r.name));
    const meta = h("div", "pa-meta");
    meta.appendChild(h("span", "pa-name pa-" + rar, LEVELS[rar]));
    const year = d.year || (r.part && r.part.year) || "";
    if (year) meta.appendChild(document.createTextNode("   |   " + year));
    el.appendChild(meta);
    if (d.evolvedFrom) {
      const rows = Hardware.parts[type] || {};
      const k = Object.keys(rows).find((x) => rows[x].id === d.evolvedFrom);
      el.appendChild(h("div", "pa-evo", "\u2605 EVOLVED FORM OF " + (k ? rows[k].short || rows[k].name : "ANOTHER PART")));
    }
    const pic = box(id, "pa-big", true);
    if (pic) el.appendChild(pic);
    facts(type, r).forEach((f) => {
      const line = h("div", "pa-spec");
      line.appendChild(h("span", "", f[0]));
      line.appendChild(h("b", "", f[1]));
      el.appendChild(line);
    });
    if (d.desc) el.appendChild(h("div", "pa-desc", d.desc));
    if (d.joke) el.appendChild(h("div", "pa-joke", "\u201C" + d.joke + "\u201D"));
    return el;
  }

  // ---- plain DOM long press (the Sandbox). The OS windows use win.hold (src/os/desktop.js). ----
  function longPress(el, fn, ms) {
    ms = ms || 450;
    let t = null;
    let sx = 0;
    let sy = 0;
    const stop = () => {
      if (t) {
        clearTimeout(t);
        t = null;
      }
    };
    el.addEventListener("pointerdown", (e) => {
      if (!e.isPrimary) return;
      sx = e.clientX;
      sy = e.clientY;
      stop();
      t = setTimeout(() => {
        t = null;
        el._held = performance.now();
        if (navigator.vibrate) navigator.vibrate(30);
        fn();
      }, ms);
    });
    el.addEventListener("pointermove", (e) => {
      if (t && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) stop();
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => el.addEventListener(ev, stop));
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  // true once right after a long press: the click that follows it must be ignored
  function wasHeld(el) {
    if (el._held && performance.now() - el._held < 900) {
      el._held = 0;
      return true;
    }
    return false;
  }

  return { rarityOf: rarityOf, rarityName: (id) => LEVELS[rarityOf(id)], box: box, card: card, longPress: longPress, wasHeld: wasHeld };
})();
