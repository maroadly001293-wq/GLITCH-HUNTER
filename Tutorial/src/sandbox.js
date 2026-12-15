// ===== SANDBOX ZONE =====
// A closed test arena inside the real game, to try things without playing for hours.
// It is opened by the code "hot-banana" in cmd.exe (codes live in src/os/commands.js).
//   * it looks like the normal game, but nothing spawns by itself
//   * on PAUSE two extra buttons appear: ENEMIES and PARTS
//   * NOTHING is saved here: krept, records, the real build and the tutorial flag stay untouched,
//     and the real build is put back when you leave
// The arena is a map (MAP button on the pause screen): THE-TERMINAL (empty, no raid), SLOUME-A (first raid, THE-WORM)
// or EUCLID'S-RAGE (second raid, EUCLID). ENEMIES = ENTITIES (one slot per raid) + BOSSES with their pictures.
// PARTS shows every part as a picture with the glow of its rarity (src/partart.js); HOLD a part for its info card.
// Needs from main.js: spawnBug(tier), spawnSpecial(kind), sandboxBoss(id), sandboxWorm(), sandboxClear(), bugs,
// resumeGame(), refreshHardwareHud(). Needs Inventory.sandbox*() from src/player/inventory.js.
const Sandbox = (function () {
  const MAX_ALIVE = 50; // creatures alive at the same time (keeps the phone fast)

  const gameEl = document.getElementById("game");
  const resumeBtn = document.getElementById("resumeButton");

  let active = false;
  let allowBad = false; // PARTS: put parts that do not fit together
  let pick = {}; // ENEMIES: how many of each kind will be spawned
  let msg = "";
  let panel = null;

  // raid = true: needs a raid map (not the terminal)
  const KINDS = [
    { id: "bug0", label: "BUG - SMALL", spawn: () => spawnBug(0) },
    { id: "bug1", label: "BUG - MEDIUM", spawn: () => spawnBug(1) },
    { id: "bug2", label: "BUG - BIG", spawn: () => spawnBug(2) },
    { id: "glitch", label: "GLITCH", spawn: () => spawnSpecial("glitch") },
    { id: "popup", label: "POP-UP", spawn: () => spawnSpecial("popup") },
    { id: "link", label: "MISLEADING LINK", raid: true, spawn: () => Raid.spawnLink() },
    { id: "sentry", label: "SENTRY", raid: true, spawn: () => Raid.spawnSentry() },
    { id: "vertex", label: "VERTEX", raid: true, spawn: () => Euclid.spawnEnemy("vertex") },
    { id: "ortho", label: "ORTHO", raid: true, spawn: () => Euclid.spawnEnemy("ortho") },
    { id: "radius", label: "RADIUS", raid: true, spawn: () => Euclid.spawnEnemy("radius") },
    { id: "compass", label: "COMPASS", raid: true, spawn: () => Euclid.spawnEnemy("compass") },
    { id: "leech", label: "LEECH", raid: true, spawn: () => CoreBay.spawnEnemy("leech") },
    { id: "splicer", label: "SPLICER", raid: true, spawn: () => CoreBay.spawnEnemy("splicer") },
    { id: "trojan", label: "TROJAN", raid: true, spawn: () => CoreBay.spawnEnemy("trojan") },
    { id: "breaker", label: "RAM-BREAKER", raid: true, spawn: () => CoreBay.spawnEnemy("breaker") },
    { id: "hkq", label: "SQUARE", raid: true, spawn: () => Haker.spawnEnemy("hkq") },
    { id: "hkc", label: "CIRCLE", raid: true, spawn: () => Haker.spawnEnemy("hkc") },
    { id: "hkt", label: "TRIANGLE", raid: true, spawn: () => Haker.spawnEnemy("hkt") }
  ];

  // k3: the creatures are filed by raid
  const GROUPS = [
    { id: "raid1", title: "THE FIRST RAID", kinds: ["bug0", "bug1", "bug2", "glitch", "popup", "link", "sentry"] },
    { id: "raid2", title: "EUCLID'S RAGE", kinds: ["vertex", "ortho", "radius", "compass"] },
    { id: "raid3", title: "CORE-BAY", kinds: ["leech", "splicer", "trojan", "breaker"] },
    { id: "raid5", title: "THE-HAKER SWARM", kinds: ["hkq", "hkc", "hkt"] }
  ];
  let openGroup = { raid1: false, raid2: false, raid3: false, raid5: false };

  function kindById(id) {
    return KINDS.find((k) => k.id === id);
  }
  function locked(k) {
    return !!k.raid && typeof sandboxMapKey === "function" && sandboxMapKey() === "terminal";
  }

  const PART_TYPES = [
    ["ram", "RAM"],
    ["cpu", "CPU"],
    ["gpu", "GPU"],
    ["mobo", "MOTHERBOARD"]
  ];

  function h(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function btn(label, fn, cls) {
    const b = h("button", "sbx-b" + (cls ? " " + cls : ""), label);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }

  // ---------- the two buttons on the pause screen ----------
  const bar = h("div", "sbx-pause");
  bar.appendChild(btn("ENEMIES", openEnemies, "sbx-top"));
  bar.appendChild(btn("PARTS", openParts, "sbx-top"));
  // k3: MAP cycles THE-TERMINAL -> SLOUME-A -> EUCLID'S-RAGE
  const mapBtn = btn("", () => {
    sandboxSetMap(sandboxNextMap());
    updateMapBtn();
  }, "sbx-top sbx-map");
  function updateMapBtn() {
    mapBtn.textContent = "MAP: " + sandboxMapInfo().name;
  }
  bar.appendChild(mapBtn);
  // p1: AIM tries the ACCURACY levels (0..10) in the sandbox. Nothing is bought, nothing is saved.
  const aimBtn = btn("", () => {
    if (typeof Upgrades === "undefined") return;
    Upgrades.cycleTest();
    updateAimBtn();
  }, "sbx-top");
  function updateAimBtn() {
    if (typeof Upgrades === "undefined") return;
    const t = Upgrades.testLevel();
    aimBtn.textContent = "AIM: " + (t === null ? "YOURS (LV " + Upgrades.aimLevel() + ")" : "TEST LV " + t);
  }
  bar.appendChild(aimBtn);
  resumeBtn.insertAdjacentElement("afterend", bar);

  panel = h("div", "sbx-panel");
  gameEl.appendChild(panel);

  function showPanel() {
    panel.classList.add("sbx-on");
    panel.scrollTop = 0;
  }
  function closePanel() {
    closeInfo();
    panel.classList.remove("sbx-on");
    panel.innerHTML = "";
    msg = "";
  }

  // ---- the info card of a part (hold it) ----
  let infoEl = null;
  let infoAt = 0;
  function closeInfo() {
    if (infoEl) {
      infoEl.remove();
      infoEl = null;
    }
  }
  function openInfo(type, level) {
    closeInfo();
    infoEl = h("div", "pa-ov pa-ov-game");
    const card = PartArt.card(type, level);
    card.appendChild(btn("CLOSE", closeInfo, "sbx-wide"));
    infoEl.appendChild(card);
    infoEl.addEventListener("click", (e) => {
      if (e.target === infoEl && performance.now() - infoAt > 400) closeInfo();
    });
    infoAt = performance.now();
    gameEl.appendChild(infoEl);
  }
  function closeAndPlay() {
    closePanel();
    resumeGame();
  }

  // ======================= ENEMIES =======================
  function alive() {
    return bugs.length;
  }
  function picked() {
    return KINDS.reduce((n, k) => n + (pick[k.id] || 0), 0);
  }
  function addPick(id, n) {
    const room = Math.max(0, MAX_ALIVE - alive() - picked());
    pick[id] = (pick[id] || 0) + Math.min(n, room);
    drawEnemies();
  }

  // ---- the pictures of the bosses ----
  function euclidPic() {
    const cv = h("canvas", "sbx-pic");
    cv.width = 96;
    cv.height = 96;
    const g = cv.getContext("2d");
    g.shadowColor = "#ff2d2d";
    g.shadowBlur = 12;
    g.fillStyle = "#2a0606";
    g.strokeStyle = "#ff2d2d";
    g.lineWidth = 4;
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(48, 10);
    g.lineTo(86, 78);
    g.lineTo(10, 78);
    g.closePath();
    g.fill();
    g.stroke();
    g.shadowBlur = 0;
    g.fillStyle = "#ffe600";
    g.fillRect(36, 52, 8, 5);
    g.fillRect(52, 52, 8, 5);
    return cv;
  }
  function wormPic() {
    const im = h("img", "sbx-pic");
    im.src = "assets/worm/worm_pack/head.png";
    im.alt = "THE-WORM";
    return im;
  }
  function virusPic(def) {
    try {
      const sp = getBossSprites(def)[0];
      const cv = h("canvas", "sbx-pic");
      cv.width = 96;
      cv.height = Math.max(1, Math.round((96 * sp.height) / sp.width));
      const g = cv.getContext("2d");
      g.imageSmoothingEnabled = false;
      g.drawImage(sp, 0, 0, cv.width, cv.height);
      return cv;
    } catch (e) {
      return h("div", "sbx-pic");
    }
  }

  // go to the map a boss needs (the arena restarts), then start the fight
  function fightOn(mapKey, start) {
    if (mapKey && sandboxMapKey() !== mapKey) {
      sandboxSetMap(mapKey);
      updateMapBtn();
    }
    if (start()) {
      pick = {};
      closePanel();
      resumeGame();
    } else {
      msg = "A BOSS IS ALREADY HERE. CLEAR ALL FIRST.";
      drawEnemies();
    }
  }

  function bossCard(pic, name, mapName, onFight) {
    const card = h("div", "sbx-boss");
    card.appendChild(pic);
    const info = h("div", "sbx-binfo");
    info.appendChild(h("b", "", name));
    info.appendChild(h("small", "", "MAP: " + mapName));
    card.appendChild(info);
    card.appendChild(btn("FIGHT", onFight, "sbx-red sbx-fight"));
    return card;
  }

  function drawEnemies() {
    panel.innerHTML = "";
    panel.appendChild(h("div", "sbx-title", "ENTITIES"));
    panel.appendChild(h("div", "sbx-sub", "ALIVE " + alive() + "   NEW " + picked() + "   MAX " + MAX_ALIVE));

    // the creatures, one slot per raid
    GROUPS.forEach((g) => {
      const open = openGroup[g.id];
      const n = g.kinds.reduce((t, id) => t + (pick[id] || 0), 0);
      panel.appendChild(
        btn((open ? "v " : "> ") + g.title + (n ? "   (" + n + " NEW)" : ""), () => {
          openGroup[g.id] = !openGroup[g.id];
          drawEnemies();
        }, "sbx-wide sbx-grp")
      );
      if (!open) return;
      g.kinds.forEach((id) => {
        const k = kindById(id);
        const row = h("div", "sbx-row" + (locked(k) ? " sbx-dim" : ""));
        row.appendChild(h("span", "sbx-name", k.label + (locked(k) ? " (RAID MAP ONLY)" : "")));
        if (!locked(k)) {
          row.appendChild(
            btn("-", () => {
              pick[k.id] = Math.max(0, (pick[k.id] || 0) - 1);
              drawEnemies();
            }, "sbx-sq")
          );
          row.appendChild(h("b", "sbx-num", String(pick[k.id] || 0)));
          row.appendChild(btn("+", () => addPick(k.id, 1), "sbx-sq"));
          row.appendChild(btn("+5", () => addPick(k.id, 5), "sbx-sq"));
        }
        panel.appendChild(row);
      });
    });

    // the bosses, with their pictures
    panel.appendChild(h("div", "sbx-sub", "BOSSES"));
    BossRegistry.list().forEach((id) => {
      const def = BossRegistry.get(id);
      panel.appendChild(bossCard(virusPic(def), def.name, "ANY", () => fightOn(null, () => sandboxBoss(id))));
    });
    panel.appendChild(bossCard(wormPic(), "THE-WORM", "SLOUME-A", () => fightOn("sloume", sandboxWorm)));
    panel.appendChild(bossCard(euclidPic(), "EUCLID", "EUCLID'S-RAGE", () => fightOn("euclid", sandboxEuclid)));
    panel.appendChild(bossCard(CoreBay.pic(), "OVERWRITE", "CORE-BAY", () => fightOn("corebay", CoreBay.sandboxBoss)));
    panel.appendChild(bossCard(Haker.pic(), "THE-HAKER", "HAKER-HALL", () => fightOn("haker", Haker.sandboxBoss)));
    if (msg) panel.appendChild(h("div", "sbx-msg", msg));

    const acts = h("div", "sbx-acts");
    acts.appendChild(
      btn("CLEAR ALL", () => {
        sandboxClear();
        pick = {};
        msg = "";
        drawEnemies();
      })
    );
    acts.appendChild(
      btn("BACK", () => {
        pick = {};
        closePanel();
      })
    );
    acts.appendChild(
      btn("OK", () => {
        KINDS.forEach((k) => {
          if (locked(k)) return;
          for (let i = 0; i < (pick[k.id] || 0); i++) {
            if (bugs.length < MAX_ALIVE) k.spawn();
          }
        });
        pick = {};
        closeAndPlay();
      }, "sbx-ok")
    );
    panel.appendChild(acts);
  }

  function openEnemies() {
    pick = {};
    msg = "";
    drawEnemies();
    showPanel();
  }

  // ======================= PARTS =======================
  function errorsOf(b) {
    if (typeof PartsDB === "undefined") return [];
    return PartsDB.checkBuild(b).errors.filter((e) => e !== "No motherboard selected");
  }

  function currentBuild() {
    const H = Hardware;
    const slots = Inventory.ramSlots();
    return {
      motherboard: H.mobo().part,
      cpu: H.cpu().part,
      gpu: H.gpu().part,
      rams: Inventory.ram()
        .map((l, i) => (l && i < slots && H.parts.ram[l] ? H.parts.ram[l].part : null))
        .filter(Boolean)
    };
  }

  // Can this part go in? Returns { ok, msg, ramIdx }. ok=false with a message = it does not fit.
  function evaluate(type, level) {
    const H = Hardware;
    const row = H.parts[type] && H.parts[type][level];
    if (!row) return { ok: false, msg: "UNKNOWN PART", ramIdx: -1, noSlot: true };
    const ramArr = Inventory.ram();
    const slots = Inventory.ramSlots();
    const b = { motherboard: H.mobo().part, cpu: H.cpu().part, gpu: H.gpu().part };
    let sticks = ramArr.map((l, i) => (l && i < slots && H.parts.ram[l] ? H.parts.ram[l].part : null));
    let ramIdx = -1;

    if (type === "ram") {
      ramIdx = ramArr.findIndex((l, i) => i < slots && !l);
      if (ramIdx < 0) {
        return { ok: false, msg: "NO FREE RAM SLOT. TAP A STICK TO REMOVE IT.", ramIdx: -1, noSlot: true };
      }
      sticks[ramIdx] = row.part;
    } else if (type === "cpu") {
      b.cpu = row.part;
    } else if (type === "gpu") {
      b.gpu = row.part;
    } else if (type === "mobo") {
      b.motherboard = row.part;
      const n = row.ramSlots || slots;
      sticks = sticks.map((s, i) => (i < n ? s : null));
    }
    b.rams = sticks.filter(Boolean);

    const before = errorsOf(currentBuild());
    const fresh = errorsOf(b).filter((e) => before.indexOf(e) === -1);
    return { ok: fresh.length === 0, msg: fresh[0] || "", ramIdx: ramIdx, noSlot: false };
  }

  function install(type, level) {
    const ev = evaluate(type, level);
    if (ev.noSlot || (!ev.ok && !allowBad)) {
      msg = (ev.msg || "DOES NOT FIT").toUpperCase();
      drawParts();
      return;
    }
    Inventory.sandboxSet(type === "ram" ? "ram" + ev.ramIdx : type, level);
    msg = ev.ok ? "INSTALLED" : "INSTALLED - UNSTABLE BUILD";
    refreshHardwareHud();
    drawParts();
  }

  // which installed parts do not fit the rest of the build (shown as UNSTABLE)
  function badFlags() {
    const H = Hardware;
    const out = { cpu: false, gpu: false, mobo: false, ram: [false, false, false, false] };
    const mb = H.mobo().part;
    if (!mb || typeof PartsDB === "undefined") return out;
    const cpu = H.cpu().part;
    out.cpu = PartsDB.cpuOnBoard(cpu, mb).errors.length > 0;
    out.gpu = PartsDB.gpuOnBoard(H.gpu().part, mb).errors.length > 0;
    const slots = Inventory.ramSlots();
    Inventory.ram().forEach((l, i) => {
      const r = l && i < slots ? H.parts.ram[l] : null;
      if (r && r.part) out.ram[i] = PartsDB.ramOnBoard([r.part], mb, cpu).errors.length > 0;
    });
    out.mobo = out.cpu || out.gpu || out.ram.some(Boolean);
    return out;
  }

  function slotEl(key, type, label, bad) {
    const H = Hardware;
    const el = h("div", "sbx-slot sbx-" + type);
    el.appendChild(h("small", "", label));
    let level = 0;
    let locked = false;
    if (key.indexOf("ram") === 0) {
      const i = Number(key.slice(3));
      level = Inventory.ram()[i];
      locked = i >= Inventory.ramSlots();
    } else {
      level = H.installed[key];
    }
    if (locked) {
      el.classList.add("sbx-locked");
      el.appendChild(h("b", "", "LOCKED"));
    } else if (level) {
      const pic = PartArt.box(H.parts[type][level].id, "", false);
      if (pic) el.appendChild(pic);
      el.appendChild(h("b", "", H.parts[type][level].name));
      el.appendChild(h("em", "", H.parts[type][level].label));
      PartArt.longPress(el, () => openInfo(type, level));
    } else {
      el.appendChild(h("b", "", "EMPTY"));
    }
    if (bad && !locked) {
      el.classList.add("sbx-bad");
      el.appendChild(h("i", "sbx-unstable", "UNSTABLE"));
    }
    if (key.indexOf("ram") === 0 && !locked && level) {
      el.addEventListener("click", () => {
        if (PartArt.wasHeld(el)) return;
        Inventory.sandboxSet(key, 0);
        msg = "RAM REMOVED";
        refreshHardwareHud();
        drawParts();
      });
    }
    return el;
  }

  function drawParts() {
    const H = Hardware;
    panel.innerHTML = "";
    panel.appendChild(h("div", "sbx-title", "PARTS"));

    const mode = btn(
      "INCOMPATIBLE PARTS: " + (allowBad ? "ON" : "OFF"),
      () => {
        allowBad = !allowBad;
        msg = allowBad ? "ANY PART CAN BE INSTALLED NOW" : "ONLY PARTS THAT FIT CAN BE INSTALLED";
        drawParts();
      },
      "sbx-wide " + (allowBad ? "sbx-red" : "")
    );
    panel.appendChild(mode);

    const bad = badFlags();
    const diagram = h("div", "sbx-diagram");
    const ramRow = h("div", "sbx-ramrow");
    for (let i = 0; i < 4; i++) ramRow.appendChild(slotEl("ram" + i, "ram", "RAM " + (i + 1), bad.ram[i]));
    diagram.appendChild(ramRow);
    const mid = h("div", "sbx-mid");
    mid.appendChild(slotEl("cpu", "cpu", "CPU", bad.cpu));
    mid.appendChild(slotEl("mobo", "mobo", "MOTHERBOARD", bad.mobo));
    mid.appendChild(slotEl("gpu", "gpu", "GPU", bad.gpu));
    diagram.appendChild(mid);
    const disk = h("div", "sbx-slot sbx-disk");
    disk.appendChild(h("small", "", "HDD/SSD"));
    disk.appendChild(h("b", "", "UNLIMITED"));
    diagram.appendChild(disk);
    panel.appendChild(diagram);

    panel.appendChild(h("div", "sbx-msg", msg || "TAP A PART TO INSTALL IT. TAP A RAM STICK TO REMOVE IT. HOLD A PART FOR INFO."));
    if (bad.mobo) panel.appendChild(h("div", "sbx-warn", "UNSTABLE BUILD: SOME PARTS DO NOT FIT"));

    PART_TYPES.forEach((t) => {
      const type = t[0];
      const rows = H.parts[type] || {};
      panel.appendChild(h("div", "sbx-sub", t[1]));
      const grid = h("div", "sbx-grid");
      Object.keys(rows)
        .map(Number)
        .sort((a, b) => a - b)
        .forEach((level) => {
          const row = rows[level];
          const ev = evaluate(type, level);
          const on = type === "ram" ? Inventory.ram().indexOf(level) !== -1 : H.installed[type] === level;
          const rar = PartArt.rarityOf(row.id);
          const cls = "sbx-part pa-" + rar + (type === "ram" ? " sbx-ramp" : "") + (on ? " sbx-on-slot" : "") + (!ev.ok && !allowBad ? " sbx-no" : "");
          const b = h("button", cls);
          b.type = "button";
          const pic = PartArt.box(row.id, "", false);
          if (pic) b.appendChild(pic);
          b.appendChild(h("b", "", row.name));
          b.appendChild(h("small", "", row.label));
          b.appendChild(h("small", "sbx-rar", PartArt.rarityName(row.id)));
          b.addEventListener("click", () => {
            if (PartArt.wasHeld(b)) return; // the tap that ended a hold
            install(type, level);
          });
          PartArt.longPress(b, () => openInfo(type, level));
          grid.appendChild(b);
        });
      panel.appendChild(grid);
    });

    const acts = h("div", "sbx-acts");
    acts.appendChild(btn("BACK", closePanel));
    acts.appendChild(btn("OK", closeAndPlay, "sbx-ok"));
    panel.appendChild(acts);
  }

  function openParts() {
    msg = "";
    drawParts();
    showPanel();
  }

  // ======================= life cycle (called by main.js) =======================
  return {
    get active() {
      return active;
    },
    max: MAX_ALIVE,
    begin() {
      if (active) return;
      Inventory.sandboxBegin();
      active = true;
      allowBad = false;
      gameEl.classList.add("sandbox-on");
      updateMapBtn();
      updateAimBtn();
    },
    end() {
      if (!active) return;
      if (typeof Upgrades !== "undefined") Upgrades.clearTest();
      closePanel();
      Inventory.sandboxEnd();
      active = false;
      gameEl.classList.remove("sandbox-on");
    }
  };
})();
