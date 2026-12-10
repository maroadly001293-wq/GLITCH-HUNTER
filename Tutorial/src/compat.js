// ===== COMPAT: does this PC really work? (realistic hardware rules, NO BIOS) =====
// Uses the rules of the parts database (parts/parts-api.js: PartsDB) on the parts that are
// installed right now. The rules, all real:
//   CPU  <-> board : the socket must be the same AND the CPU family must be on the board's list
//   RAM  <-> board : same DDR generation, enough slots, total GB under the board's limit
//   RAM  <-> CPU   : the memory controller of the CPU must speak that DDR generation
//   GPU  <-> board : AGP card needs an AGP slot (and the same voltage), PCIe card needs a PCIe slot
//                    (a newer PCIe card in an older PCIe slot works, only slower: see Hardware.overclock)
// Not simulated on purpose: BIOS versions (a board that "needs a BIOS update" counts as compatible).
//
//   Compat.report()               -> { ok, cpu:[..], gpu:[..], ram:[[..],[..],[..],[..]], system:[..] }
//                                    problems per installed part (empty list = fine)
//   Compat.boot()                 -> { ok, problems:[..] }  can the PC start a raid / a fight?
//   Compat.canInstall(slot, lvl)  -> { ok, why }   slot = "cpu" | "gpu" | "ram0".."ram3" ("mobo" is always allowed:
//                                    after a new board the parts that do not fit it are shown as problems)
//   Compat.partFits(type, level)  -> { ok, why }   would this part work with what is installed now? (store)
// Levels are tiers (Hardware.parts[type][level]). If PartsDB is missing everything counts as compatible.
const Compat = (function () {
  const DB = () => (typeof PartsDB !== "undefined" ? PartsDB : null);

  function part(type, level) {
    const row = level && Hardware.parts[type] && Hardware.parts[type][level];
    return (row && row.part) || null;
  }

  // the BIOS note of the database is ignored (no BIOS in the game)
  function errorsOf(r) {
    return (r && r.errors ? r.errors : []).slice();
  }

  // b = { mobo, cpu, gpu, ram: [part|null x4] }  (database part objects)
  function evaluate(b) {
    const db = DB();
    const out = { cpu: [], gpu: [], ram: [[], [], [], []], system: [] };
    if (!db || !b.mobo) return out;
    if (b.cpu) out.cpu = errorsOf(db.cpuOnBoard(b.cpu, b.mobo));
    if (b.gpu) out.gpu = errorsOf(db.gpuOnBoard(b.gpu, b.mobo));
    const sticks = [];
    b.ram.forEach((m, i) => {
      if (!m) return;
      sticks.push(m);
      // each stick alone: generation vs the board and vs the CPU
      out.ram[i] = errorsOf(db.ramOnBoard([m], b.mobo, b.cpu)).filter(
        (e) => e.indexOf("slots") === -1 && e.indexOf("Total RAM") === -1
      );
    });
    // whole set: total size (board limit and CPU limit) and slot count
    let total = 0;
    sticks.forEach((m) => (total += m.specs.capacityGB || 0));
    if (total > (b.mobo.specs.maxRamGB || 1e9)) {
      out.system.push("Total RAM " + total + " GB is over the board limit of " + b.mobo.specs.maxRamGB + " GB");
    }
    if (b.cpu && b.cpu.specs.maxRamGB && total > b.cpu.specs.maxRamGB) {
      out.system.push("Total RAM " + total + " GB is over the CPU limit of " + b.cpu.specs.maxRamGB + " GB");
    }
    if (sticks.length > (b.mobo.specs.ramSlots || 99)) {
      out.system.push("The board has only " + b.mobo.specs.ramSlots + " RAM slots");
    }
    return out;
  }

  function installedBuild() {
    const levels = typeof Inventory !== "undefined" ? Inventory.ram() : [0, 0, 0, 0];
    return {
      mobo: part("mobo", Hardware.installed.mobo),
      cpu: part("cpu", Hardware.installed.cpu),
      gpu: part("gpu", Hardware.installed.gpu),
      ram: levels.map((l) => part("ram", l))
    };
  }

  function flat(rep) {
    let all = rep.cpu.concat(rep.gpu, rep.system);
    rep.ram.forEach((r) => (all = all.concat(r)));
    return all.filter((e, i) => all.indexOf(e) === i);
  }

  function report() {
    const rep = evaluate(installedBuild());
    rep.ok = flat(rep).length === 0;
    return rep;
  }

  function boot() {
    const b = installedBuild();
    const rep = report();
    const problems = flat(rep);
    if (!b.ram.some(Boolean)) problems.push("No RAM installed");
    return { ok: problems.length === 0, problems: problems };
  }

  const uniq = (a) => a.filter((e, i) => a.indexOf(e) === i);
  const MEMCTRL = "memory controller"; // part of the database message: the CPU does not speak that DDR generation

  // errors of ONE stick against the board and the CPU (generation + memory controller), no totals
  function stickErrors(m, mobo, cpu) {
    const db = DB();
    if (!db || !m || !mobo) return [];
    return errorsOf(db.ramOnBoard([m], mobo, cpu)).filter((e) => e.indexOf("slots") === -1 && e.indexOf("Total RAM") === -1);
  }
  // total GB against the limit of the board and of the CPU
  function totalErrors(sticks, mobo, cpu) {
    const out = [];
    let total = 0;
    sticks.forEach((m) => m && (total += m.specs.capacityGB || 0));
    if (mobo && total > (mobo.specs.maxRamGB || 1e9)) out.push("Total RAM " + total + " GB is over the board limit of " + mobo.specs.maxRamGB + " GB");
    if (cpu && cpu.specs.maxRamGB && total > cpu.specs.maxRamGB) out.push("Total RAM " + total + " GB is over the CPU limit of " + cpu.specs.maxRamGB + " GB");
    return out;
  }

  // Would `level` work if it replaced what is in `slot`? Only what THIS part causes counts: a wrong part that
  // is already installed (for example after a board swap) never blocks fixing another one.
  function canInstall(slot, level) {
    const b = installedBuild();
    const db = DB();
    const p = slot.indexOf("ram") === 0 ? part("ram", level) : part(slot, level);
    if (!db || !p || !b.mobo) return { ok: true, why: "" };
    let errs = [];
    if (slot === "cpu") {
      errs = errorsOf(db.cpuOnBoard(p, b.mobo));
      // a stick of the wrong generation for the board is already flagged: only the sticks that fit the board count here
      b.ram.forEach((m) => {
        if (m && m.specs.ddr === b.mobo.specs.ramType) errs = errs.concat(stickErrors(m, b.mobo, p).filter((e) => e.indexOf(MEMCTRL) !== -1));
      });
      errs = errs.concat(totalErrors(b.ram, null, p));
    } else if (slot === "gpu") {
      errs = errorsOf(db.gpuOnBoard(p, b.mobo));
    } else if (slot.indexOf("ram") === 0) {
      const i = Number(slot.slice(3));
      errs = stickErrors(p, b.mobo, b.cpu);
      const sticks = b.ram.slice();
      sticks[i] = p;
      errs = errs.concat(totalErrors(sticks, b.mobo, b.cpu));
    }
    errs = uniq(errs);
    return errs.length ? { ok: false, why: errs[0] } : { ok: true, why: "" };
  }

  // store / storage: how does a part sit with the PC the player has right now?
  function partFits(type, level) {
    const b = installedBuild();
    const db = DB();
    const p = part(type, level);
    if (!db || !p || !b.mobo) return { ok: true, why: "" };
    let errs = [];
    if (type === "mobo") {
      b.mobo = p;
      const rep = evaluate(b);
      errs = rep.cpu.concat(rep.gpu, rep.ram.reduce((a, r) => a.concat(r), []), rep.system);
    } else if (type === "cpu") {
      errs = errorsOf(db.cpuOnBoard(p, b.mobo));
      // a stick of the wrong generation for the board is already flagged: only the sticks that fit the board count here
      b.ram.forEach((m) => {
        if (m && m.specs.ddr === b.mobo.specs.ramType) errs = errs.concat(stickErrors(m, b.mobo, p).filter((e) => e.indexOf(MEMCTRL) !== -1));
      });
    } else if (type === "gpu") {
      errs = errorsOf(db.gpuOnBoard(p, b.mobo));
    } else if (type === "ram") {
      errs = stickErrors(p, b.mobo, b.cpu);
    }
    errs = uniq(errs);
    return errs.length ? { ok: false, why: errs[0], all: errs } : { ok: true, why: "" };
  }

  return { report: report, boot: boot, canInstall: canInstall, partFits: partFits };
})();
