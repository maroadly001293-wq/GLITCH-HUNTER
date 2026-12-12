// ===== HARDWARE =====
// Rows now come from the real parts database (parts/ folder, loaded as PartsDB
// BEFORE this file). Level N = tier N in the database, so adding a part there
// adds a level here. The old hand-written level-1 rows stay as a fallback.
//
// Rules decided by Pablo:
//   * Level 1 CPU (Pentium 4, 2.0 GHz) = normal fire rate (x1.0).
//   * Every +0.1 GHz of base clock over level 1 = +10% fire rate (linear).
//     (boost clocks are NOT used here: they are kept for the Overclock mechanic)
//   * RAM is health only (endurance). Overclock = +20% to fire rate, damage, bullet speed, endurance.
//   * Cores change the bullet SPEED itself (not the fire rate): +5% per extra core.
//   * Level 1 GPU = normal damage (x1.0). The damage rule for stronger GPUs is
//     not decided yet, so they give x1.0 until it is (see gpuPower below).
const Hardware = (function () {
  const FIRE_PER_GHZ = 1.0; // +0.1 GHz => +10%
  const BULLET_PER_CORE = 0.05; // +5% bullet speed per extra core (provisional, tune here)

  // GPU "style" (assault rifle vs marksman rifle). Each GPU file has game.style.
  const STYLES = {
    assault: { dmg: 0.8, rate: 1.25 },  // weaker hits, faster fire
    balanced: { dmg: 1.0, rate: 1.0 },
    marksman: { dmg: 1.25, rate: 0.8 }  // stronger hits, slower fire
  };
  // Base damage grows with video memory: +20% per doubling over 32 MB (level 1 = x1.0)
  const VRAM_STEP = 0.2;
  // Overclock ("speed breaker"): +20% to everything for a while, then Overheat cooldown.
  // Buff time 15s (tier 1) .. 60s (tier 10); cooldown 90s .. 30s. Each PCIe/AGP step the
  // card is newer than the board slot: -10% buff time, +10% cooldown.
  // Overheat slows the ship and the fire rate, fading as the load drops: full penalty at 100%,
  // none once it is back in the blue zone (<= 35%).
  const OVERHEAT_PENALTY = 0.5;
  const BLUE_END = 35;
  const REGEN_DELAY = 2; // seconds after switching OC off before the load starts to fall
  const OC = { boost: 0.2, buffMin: 15, buffMax: 60, coolMax: 90, coolMin: 30, gapStep: 0.1 };

  // RAM = health only. Total installed RAM raises the overload limit: +20% per doubling
  // over 1 GB (one 1 GB stick = x1.0).
  const ENDURANCE_STEP = 0.2;

  // ---- fallback rows (used only if PartsDB failed to load) ----
  const parts = {
    cpu: { 1: { name: "Level 1 CPU", ghz: 2.0, label: "2.0 GHz" } },
    gpu: { 1: { name: "Level 1 GPU", power: 100, label: "100%" } },
    ram: { 1: { name: "Level 1 RAM", label: "RAM L1" } },
    mobo: { 1: { name: "Level 1 Board", ramSlots: 3, label: "3 RAM slots" } },
    // disk sizes: level N = row N. Sold in the store as upgrades (src/store.js). Max = 1 TB.
    disk: {
      1: { id: "disk-20gb", img: "disk-hdd", name: "HDD 20 GB", gb: 20, label: "20 GB" },
      2: { id: "disk-32gb", img: "disk-hdd", name: "HDD 32 GB", gb: 32, label: "32 GB" },
      3: { id: "disk-64gb", img: "disk-hdd", name: "HDD 64 GB", gb: 64, label: "64 GB" },
      4: { id: "disk-128gb", img: "disk-ssd", name: "SSD 128 GB", gb: 128, label: "128 GB" },
      5: { id: "disk-256gb", img: "disk-ssd", name: "SSD 256 GB", gb: 256, label: "256 GB" },
      6: { id: "disk-512gb", img: "disk-ssd", name: "SSD 512 GB", gb: 512, label: "512 GB" },
      7: { id: "disk-1024gb", img: "disk-ssd", name: "SSD 1 TB", gb: 1024, label: "1 TB" }
    }
  };

  // ---- fill from the real parts database ----
  const DB = typeof PartsDB !== "undefined" ? PartsDB : null;
  if (DB) {
    const map = { cpu: "CPU", gpu: "GPU", ram: "RAM", mobo: "Motherboard" };
    Object.keys(map).forEach(function (key) {
      const rows = {};
      DB.byType(map[key]).forEach(function (p) {
        const s = p.specs;
        const row = { id: p.id, tier: p.tier, name: p.brand + " " + p.name, part: p };
        // short name for the HUD: no brackets, no "Black Edition", no trailing "GHz"
        row.short = p.name.replace(/\s*\(.*?\)/g, "").replace(/ Black Edition/, "").replace(/ GHz$/, "").trim();
        if (key === "cpu") {
          row.ghz = s.baseMHz / 1000;
          row.cores = s.cores;
          row.boostGhz = s.boostMHz ? s.boostMHz / 1000 : null;
          row.label = row.ghz.toFixed(1) + " GHz";
        } else if (key === "gpu") {
          const st = STYLES[(p.game && p.game.style) || "balanced"] || STYLES.balanced;
          const vramPower = 1 + VRAM_STEP * Math.log2(Math.max(32, s.vramMB) / 32);
          row.style = (p.game && p.game.style) || "balanced";
          row.fireMult = st.rate;
          row.power = Math.round(100 * vramPower * st.dmg * ((p.game && p.game.powerBonus) || 1)); // powerBonus: evolved parts (m1)
          row.label = row.power + "%"; // the HUD shows the damage
        } else if (key === "ram") {
          row.gb = s.capacityGB;
          row.tag = s.ddr + " \u00B7 " + p.brand + " " +
            p.name.replace(/\s*\(.*?\)/g, "").replace(/DDR\d?-\d+\s*/, "").replace(/\s*UDIMM/, "").trim();
          row.label = s.capacityGB + " GB " + s.ddr;
        } else {
          row.ramSlots = s.ramSlots;
          row.label = s.ramSlots + " RAM slots";
        }
        rows[p.tier] = row;
      });
      if (Object.keys(rows).length) parts[key] = rows;
    });
  }

  // Space each part type takes on the disk, in GB (constants decided by Pablo).
  const sizes = { ram: 1, cpu: 4, gpu: 6, mobo: 5, disk: 0 };

  const installed = { cpu: 1, gpu: 1, mobo: 1, disk: 1 };

  // Device heat (0-100). Using abilities adds heat, heat falls by itself with time.
  // Overclock: while ON the heat climbs so that it reaches 100% exactly when the buff time
  // (15-60 s, see overclock()) ends. At 100% = OVERHEAT: forced off and locked until the
  // device has cooled to 0 (90-30 s). Tapping OC again before that switches it off early.
  //   state: "ready" | "on" | "overheat"
  const oc = {
    state: "ready",
    heat: 0,
    idle: 0,
    active() { return oc.state === "on"; },
    heatRate() { return 100 / Hardware.overclock().buffSec; },     // heat per second while ON
    coolRate() { return 100 / Hardware.overclock().cooldownSec; }, // heat per second while cooling
    // seconds left of the buff (ON) or of the forced cooling (OVERHEAT)
    remaining() {
      if (oc.state === "on") return (100 - oc.heat) / oc.heatRate();
      if (oc.state === "overheat") return oc.heat / oc.coolRate();
      return 0;
    },
    start() {
      if (oc.state !== "ready" || oc.heat >= 100 || !Hardware.ocSupport().ok) return false;
      oc.state = "on";
      return true;
    },
    stop() {
      if (oc.state === "on") { oc.state = "ready"; oc.idle = REGEN_DELAY; }
    },
    // any ability can call this to heat the device (future abilities)
    addHeat(n) {
      oc.heat = Math.min(100, oc.heat + n);
      if (oc.heat >= 100) { oc.state = "overheat"; }
    },
    tick(dt) {
      if (oc.state === "on") {
        oc.heat = Math.min(100, oc.heat + oc.heatRate() * dt);
        if (oc.heat >= 100) oc.state = "overheat";
      } else {
        if (oc.state === "ready" && oc.idle > 0) { oc.idle -= dt; return; }
        oc.heat = Math.max(0, oc.heat - oc.coolRate() * dt);
        if (oc.state === "overheat" && oc.heat <= 0) oc.state = "ready";
      }
    },
    reset() { oc.state = "ready"; oc.heat = 0; oc.idle = 0; }
  };
  // slowdown while overheated: 0 (normal) .. OVERHEAT_PENALTY (at 100% load)
  const penalty = () =>
    oc.state === "overheat" ? OVERHEAT_PENALTY * Math.min(1, Math.max(0, (oc.heat - BLUE_END) / (100 - BLUE_END))) : 0;
  const boost = () => (oc.state === "on" ? 1 + OC.boost : 1);

  return {
    oc: oc,
    parts: parts,
    sizes: sizes,
    installed: installed,

    install(type, level) {
      if (parts[type] && parts[type][level]) {
        installed[type] = level;
        return true;
      }
      return false;
    },

    mobo() {
      return parts.mobo[installed.mobo];
    },

    cpu() {
      return parts.cpu[installed.cpu];
    },

    gpu() {
      return parts.gpu[installed.gpu];
    },

    // CPU clock in GHz: +20% while the overclock is ON
    cpuGhz() {
      return Hardware.cpu().ghz * boost();
    },

    // HUD texts: the clock and the damage, both raised while the overclock is ON
    cpuLabel() {
      const c = Hardware.cpu();
      return typeof c.ghz === "number" ? Hardware.cpuGhz().toFixed(1) + " GHz" : c.label;
    },

    gpuLabel() {
      const g = Hardware.gpu();
      return typeof g.power === "number" ? Math.round(g.power * boost()) + "%" : g.label;
    },

    // x1.0 at level 1; +10% per +0.1 GHz of base clock above it
    fireRateMult() {
      const base = parts.cpu[1].ghz;
      const gpuRate = Hardware.gpu().fireMult || 1;
      // the overclock raises the CPU clock (cpuGhz), so the fire rate follows it (no separate +20% here)
      return Math.max(0.1, 1 + (Hardware.cpuGhz() - base) * FIRE_PER_GHZ) * gpuRate * (1 - penalty());
    },

    // x1.0 at level 1 (1 core); +5% bullet speed per extra core (physical cores)
    bulletSpeedMult() {
      const c = Hardware.cpu().cores || 1;
      return (1 + (c - 1) * BULLET_PER_CORE) * boost();
    },

    // ship speed multiplier (only slowed while overheated)
    speedMult() {
      return 1 - penalty();
    },

    // Overclock needs: unlocked CPU + overclock-capable board + RAM in identical pairs (2 or 4)
    ocSupport() {
      const c = Hardware.cpu().part, m = Hardware.mobo().part;
      if (!c || !m) return { ok: false, reason: "NO DATA" };
      if (!c.specs.unlocked) return { ok: false, reason: "UNLOCKED CPU" };
      if (!m.specs.overclock) return { ok: false, reason: "OC BOARD" };
      const sticks = (typeof Inventory !== "undefined" ? Inventory.ram() : []).filter(Boolean);
      if (!sticks.length || sticks.length % 2 || sticks.some((l) => l !== sticks[0])) {
        return { ok: false, reason: "RAM PAIR" };
      }
      return { ok: true, reason: "" };
    },

    // HUD text for the RAM box, e.g. "2x DDR4 · G.SKILL Ripjaws V 16GB"
    ramLabel(levels) {
      const st = (levels || []).filter(Boolean);
      if (!st.length) return "NO RAM";
      const r = parts.ram[st[0]];
      return (st.length > 1 ? st.length + "\u00D7 " : "") + ((r && (r.tag || r.label)) || "RAM");
    },

    // Overclock numbers for the installed GPU + board
    overclock() {
      const t = installed.gpu, n = Object.keys(parts.gpu).length;
      const k = n > 1 ? (t - 1) / (n - 1) : 0;
      let buff = OC.buffMin + (OC.buffMax - OC.buffMin) * k;
      let cool = OC.coolMax - (OC.coolMax - OC.coolMin) * k;
      let gap = 0;
      const g = Hardware.gpu().part, m = Hardware.mobo().part;
      if (g && m) {
        if (g.specs.interface === "PCIe") gap = Math.max(0, g.specs.pcieGen - (m.specs.pcieGen || 0));
        else if (g.specs.interface === "AGP") gap = Math.max(0, (g.specs.agpMode - m.specs.agpMode) / 4);
      }
      buff *= Math.max(0.5, 1 - OC.gapStep * gap);
      cool *= Math.min(1.5, 1 + OC.gapStep * gap);
      return { boost: OC.boost, buffSec: Math.round(buff), cooldownSec: Math.round(cool), slotGap: gap };
    },

    damageMult() {
      return (Hardware.gpu().power / 100) * boost();
    },

    // How much longer the overload bar lasts, from the RAM sticks installed
    // (ramLevels = Inventory.ram(), e.g. [1,0,0,0]). Overclock adds +20% too.
    enduranceMult(ramLevels) {
      let gb = 0;
      (ramLevels || []).forEach((l) => {
        const r = l && parts.ram[l];
        if (r) gb += r.gb || 1;
      });
      return (1 + ENDURANCE_STEP * Math.log2(Math.max(1, gb))) * boost();
    }
  };
})();
