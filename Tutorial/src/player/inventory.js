// ===== INVENTORY / BUILD STATE =====
// What Pablo's computer is made of right now, and what sits in storage.
//   owned  : parts in the HDD/SSD storage (not installed). They take Hardware.sizes[type] GB each.
//   ram    : level of the RAM stick in each of the 4 slots (0 = empty). Only the first
//            `ramSlots` of the installed motherboard can be used, the rest stay closed.
//   cpu / gpu / mobo / disk installed levels live in Hardware.installed.
// Saved in localStorage. The My Computer > build window only calls this module.
const Inventory = (function () {
  const KEY = "glitchHunterBuild";
  let owned = [];
  let ram = [1, 0, 0, 0];
  let snap = null; // the real build, kept while the sandbox zone is open

  function has(type, level) {
    return !!(Hardware.parts[type] && Hardware.parts[type][level]);
  }
  function sizeOf(type) {
    return Hardware.sizes[type] || 0;
  }
  function used() {
    return owned.reduce((n, p) => n + sizeOf(p.type), 0);
  }
  function capacity() {
    return Hardware.parts.disk[Hardware.installed.disk].gb;
  }
  function ramSlots() {
    return Hardware.parts.mobo[Hardware.installed.mobo].ramSlots;
  }
  function fail(msg) {
    return { ok: false, msg: msg };
  }
  function done(msg) {
    save();
    return { ok: true, msg: msg };
  }

  // m1: levels are tiers, and the tiers were renumbered when 27 new parts were added. A save without v:2 holds the OLD
  // levels (old level -> part id -> new level). The list below is the old order and must never change.
  const LEGACY = {"cpu": ["cpu-pentium4-2000", "cpu-athlon64-x2-4800", "cpu-core2-quad-q9650", "cpu-phenom2-x6-1100t", "cpu-core-i7-2600k", "cpu-ryzen5-1600", "cpu-core-i9-9900k", "cpu-ryzen9-5950x", "cpu-core-i9-14900k", "cpu-ryzen9-9950x3d"], "gpu": ["gpu-ati-rage-128-pro", "gpu-nvidia-geforce2-mx400", "gpu-ati-radeon-9600-xt", "gpu-nvidia-geforce-8800-gt", "gpu-ati-radeon-hd-4870", "gpu-nvidia-geforce-gtx-750-ti", "gpu-nvidia-geforce-gtx-1060-6gb", "gpu-amd-radeon-rx-6700-xt", "gpu-nvidia-geforce-rtx-4080-super", "gpu-nvidia-geforce-rtx-5090"], "mobo": ["mb-asus-p4b266", "mb-asus-m2n-e", "mb-asus-p5q-deluxe", "mb-gigabyte-ga-890fxa-ud5", "mb-asus-p8p67-pro", "mb-msi-b350-tomahawk", "mb-msi-mpg-z390-gaming-pro-carbon", "mb-asus-rog-crosshair-viii-hero", "mb-msi-mag-z790-tomahawk-wifi", "mb-asus-rog-crosshair-x870e-hero"], "ram": ["ram-ddr1-1gb", "ram-ddr2-2gb", "ram-ddr3-4gb", "ram-ddr3-8gb", "ram-ddr4-8gb", "ram-ddr4-16gb", "ram-ddr4-32gb", "ram-ddr5-16gb", "ram-ddr5-32gb", "ram-ddr5-64gb"]};
  function fromOld(type, level) {
    const ids = LEGACY[type];
    if (!ids || !level) return level;
    const id = ids[level - 1];
    const rows = Hardware.parts[type] || {};
    const k = Object.keys(rows).find((x) => rows[x].id === id);
    return k ? Number(k) : 0;
  }

  function save() {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({ v: 2, owned: owned, ram: ram, installed: Hardware.installed })
      );
    } catch (e) {}
  }

  function load() {
    let s = null;
    try {
      s = JSON.parse(localStorage.getItem(KEY));
    } catch (e) {}
    if (!s) return;
    if (s.v !== 2) {
      // old save: convert the levels (disks keep their numbers)
      if (s.installed) Object.keys(s.installed).forEach((t) => { if (LEGACY[t]) s.installed[t] = fromOld(t, s.installed[t]) || 1; });
      if (Array.isArray(s.owned)) s.owned = s.owned.map((p) => (p && LEGACY[p.type] ? { type: p.type, level: fromOld(p.type, p.level) } : p));
      if (Array.isArray(s.ram)) s.ram = s.ram.map((l) => fromOld("ram", l));
    }
    if (s.installed) {
      Object.keys(Hardware.installed).forEach((t) => {
        if (has(t, s.installed[t])) Hardware.install(t, s.installed[t]);
      });
    }
    if (Array.isArray(s.owned)) owned = s.owned.filter((p) => p && has(p.type, p.level));
    if (Array.isArray(s.ram) && s.ram.length === 4) {
      ram = s.ram.map((l) => (l && has("ram", l) ? l : 0));
    }
  }

  return {
    owned: () => owned.slice(),
    ram: () => ram.slice(),
    used: used,
    capacity: capacity,
    free: () => capacity() - used(),
    ramSlots: ramSlots,
    sizeOf: sizeOf,

    // put a new part in storage (a purchase, a reward...)
    add(type, level) {
      if (!has(type, level)) return fail("Unknown part");
      if (capacity() - used() < sizeOf(type)) return fail("Not enough storage");
      owned.push({ type: type, level: level });
      return done("Added " + Hardware.parts[type][level].name);
    },

    // install the stored part number `index` into `slot` ("cpu","gpu","mobo","disk","ram0".."ram3")
    install(index, slot) {
      const part = owned[index];
      if (!part) return fail("Select a part first");
      const info = Hardware.parts[part.type][part.level];

      if (slot.indexOf("ram") === 0) {
        if (part.type !== "ram") return fail("This slot takes RAM only");
        const i = Number(slot.slice(3));
        if (i >= ramSlots()) return fail("Locked: needs a board with more RAM slots");
        const fits = Compat.canInstall(slot, part.level); // real rules: DDR generation, CPU memory controller, board limit
        if (!fits.ok) return fail(fits.why);
        const old = ram[i];
        ram[i] = part.level;
        owned.splice(index, 1);
        if (old) owned.push({ type: "ram", level: old });
        return done("Installed " + info.name);
      }

      if (part.type !== slot) return fail("That part does not fit here");
      if (slot === "cpu" || slot === "gpu") {
        // real rules: socket + CPU family, AGP / PCIe slot and voltage. (A new BOARD is always allowed:
        // the parts that do not fit it turn red and the PC will not boot until they are replaced.)
        const fits = Compat.canInstall(slot, part.level);
        if (!fits.ok) return fail(fits.why);
      }
      const old = Hardware.installed[slot];

      if (slot === "mobo") {
        // RAM sticks that no longer have a slot go back to storage
        const slots = info.ramSlots;
        const extra = [];
        ram.forEach((l, i) => {
          if (l && i >= slots) extra.push(i);
        });
        // the new board leaves storage and the old one takes its place, so only the RAM sticks count
        const room = capacity() - used() - extra.length * sizeOf("ram");
        if (room < 0) return fail("Not enough storage for the RAM this board can't hold");
        extra.forEach((i) => {
          owned.push({ type: "ram", level: ram[i] });
          ram[i] = 0;
        });
      }
      if (slot === "disk" && info.gb < used()) {
        return fail("This disk is too small for the parts in storage");
      }

      Hardware.install(slot, part.level);
      owned.splice(index, 1);
      if (old) owned.push({ type: slot, level: old });
      return done("Installed " + info.name);
    },

    // take a RAM stick out of slot i and put it in storage
    removeRam(i) {
      if (!ram[i]) return fail("Empty slot");
      if (capacity() - used() < sizeOf("ram")) return fail("Not enough storage");
      owned.push({ type: "ram", level: ram[i] });
      ram[i] = 0;
      return done("RAM removed");
    },

    // sell a part from the storage (an installed part must be taken out first). The store pays
    // Store.SELL_RATE of its price. Not possible inside the sandbox zone (nothing there is saved).
    sell(index) {
      if (snap) return fail("Nothing can be sold inside the sandbox zone");
      const p = owned[index];
      if (!p) return fail("Select a part first");
      const info = Hardware.parts[p.type][p.level];
      const value = typeof Store !== "undefined" ? Store.sellPrice(p.type, p.level) : 0;
      owned.splice(index, 1);
      save();
      if (value > 0 && typeof Wallet !== "undefined") Wallet.add(value);
      return { ok: true, msg: "Sold " + info.name, krept: value };
    },

    // ---- sandbox zone (src/sandbox.js): free changes that are NEVER saved ----
    sandboxBegin() {
      snap = {
        owned: owned.map((p) => ({ type: p.type, level: p.level })),
        ram: ram.slice(),
        installed: Object.assign({}, Hardware.installed)
      };
    },
    sandboxEnd() {
      if (!snap) return;
      owned = snap.owned;
      ram = snap.ram;
      Object.keys(snap.installed).forEach((t) => Hardware.install(t, snap.installed[t]));
      snap = null;
    },
    // slot: "cpu" | "gpu" | "mobo" | "ram0".."ram3"; level 0 empties a RAM slot. Never calls save().
    sandboxSet(slot, level) {
      if (slot.indexOf("ram") === 0) {
        const i = Number(slot.slice(3));
        if (i >= 0 && i < 4) ram[i] = level && has("ram", level) ? level : 0;
        return;
      }
      if (!has(slot, level)) return;
      Hardware.install(slot, level);
      if (slot === "mobo") {
        const n = ramSlots();
        ram = ram.map((l, i) => (i < n ? l : 0));
      }
    },

    // the store sells bigger disks: the new one replaces the installed one at once
    upgradeDisk(level) {
      if (!has("disk", level)) return fail("Unknown disk");
      if (level <= Hardware.installed.disk) return fail("You already have this size or bigger");
      Hardware.install("disk", level);
      return done("Disk upgraded to " + Hardware.parts.disk[level].name);
    },

    load: load
  };
})();

Inventory.load();
