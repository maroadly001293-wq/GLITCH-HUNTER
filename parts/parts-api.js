// PartsDB - read-only access to all hardware parts + the compatibility engine.
// Load parts-data.js first, then this file. Works anywhere on the site (global PartsDB).
(function (root) {
  'use strict';
  var DATA = (root.PARTS_DATA || []).slice();
  var BY_ID = {};
  DATA.forEach(function (p) { BY_ID[p.id] = p; });

  function resolve(x) { return typeof x === 'string' ? BY_ID[x] : x; }

  var PartsDB = {
    all: function () { return DATA.slice(); },
    get: function (id) { return BY_ID[id] || null; },
    byType: function (type) {
      return DATA.filter(function (p) { return p.type === type; }).sort(function (a, b) { return a.tier - b.tier; });
    },
    types: function () { return ['RAM', 'CPU', 'GPU', 'Motherboard']; },
    search: function (q) {
      q = String(q || '').toLowerCase();
      return DATA.filter(function (p) { return (p.brand + ' ' + p.name + ' ' + p.id).toLowerCase().indexOf(q) !== -1; });
    },

    // Pairwise helpers --------------------------------------------------------
    cpuOnBoard: function (cpu, mb) {
      cpu = resolve(cpu); mb = resolve(mb);
      var r = { errors: [], warnings: [] };
      if (!cpu || !mb) return r;
      if (cpu.specs.socket !== mb.specs.socket) {
        r.errors.push('Socket mismatch: CPU is ' + cpu.specs.socket + ', board is ' + mb.specs.socket);
        return r;
      }
      var hit = (mb.cpuSupport || []).filter(function (s) { return s.family === cpu.family; })[0];
      if (!hit) r.errors.push(cpu.family + ' is not in the ' + mb.name + ' CPU support list');
      else if (hit.biosUpdate) r.warnings.push(mb.name + ' needs a BIOS update for ' + cpu.family);
      return r;
    },
    ramOnBoard: function (rams, mb, cpu) {
      mb = resolve(mb); cpu = resolve(cpu);
      var r = { errors: [], warnings: [] };
      rams = (rams || []).map(resolve).filter(Boolean);
      if (!mb || !rams.length) return r;
      var total = 0;
      rams.forEach(function (m) {
        total += m.specs.capacityGB;
        if (m.specs.ddr !== mb.specs.ramType)
          r.errors.push(m.name + ' is ' + m.specs.ddr + ' but the board takes ' + mb.specs.ramType);
        if (cpu && cpu.specs.imc && cpu.specs.imc.indexOf(m.specs.ddr) === -1)
          r.errors.push(cpu.name + ' memory controller does not support ' + m.specs.ddr);
        if (m.specs.speedMTs > mb.specs.ramMaxMTs)
          r.warnings.push(m.name + ' will run slower (board official max ' + mb.specs.ramMaxMTs + ' MT/s)');
      });
      if (rams.length > mb.specs.ramSlots) r.errors.push('Only ' + mb.specs.ramSlots + ' RAM slots, but ' + rams.length + ' modules');
      if (total > mb.specs.maxRamGB) r.errors.push('Total RAM ' + total + 'GB is over the board max of ' + mb.specs.maxRamGB + 'GB');
      return r;
    },
    gpuOnBoard: function (gpu, mb) {
      gpu = resolve(gpu); mb = resolve(mb);
      var r = { errors: [], warnings: [] };
      if (!gpu || !mb) return r;
      if (gpu.specs.interface !== mb.specs.gpuInterface) {
        r.errors.push(gpu.name + ' is ' + gpu.specs.interface + ' but the board slot is ' + mb.specs.gpuInterface);
        return r;
      }
      if (gpu.specs.interface === 'AGP') {
        var ok = (gpu.specs.agpVoltage || []).some(function (v) { return (mb.specs.agpVoltage || []).indexOf(v) !== -1; });
        if (!ok) r.errors.push('AGP voltage mismatch: card ' + (gpu.specs.agpVoltage || []).join('/') + ', slot ' + (mb.specs.agpVoltage || []).join('/'));
        if (gpu.specs.agpMode > mb.specs.agpMode) r.warnings.push('Card will run at AGP ' + mb.specs.agpMode + 'x instead of ' + gpu.specs.agpMode + 'x');
      } else if (gpu.specs.pcieGen > mb.specs.pcieGen) {
        r.warnings.push('Card is PCIe ' + gpu.specs.pcieGen + '.0, slot is PCIe ' + mb.specs.pcieGen + '.0: it will run at slot speed');
      }
      return r;
    },

    // Full build check: { motherboard, cpu, rams: [..], gpu } (ids or part objects)
    checkBuild: function (b) {
      var mb = resolve(b.motherboard), cpu = resolve(b.cpu), gpu = resolve(b.gpu);
      var parts = [
        this.cpuOnBoard(cpu, mb),
        this.ramOnBoard(b.rams, mb, cpu),
        this.gpuOnBoard(gpu, mb)
      ];
      var errors = [], warnings = [];
      parts.forEach(function (p) { errors = errors.concat(p.errors); warnings = warnings.concat(p.warnings); });
      var uniq = function (a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); };
      errors = uniq(errors); warnings = uniq(warnings);
      if (!mb) errors.push('No motherboard selected');
      return { ok: errors.length === 0 && !!mb, errors: errors, warnings: warnings };
    },

    // Which parts of `type` can be added to a partial build without an error
    compatibleWith: function (type, build) {
      var self = this;
      return this.byType(type).filter(function (p) {
        var b = { motherboard: build.motherboard, cpu: build.cpu, gpu: build.gpu, rams: (build.rams || []).slice() };
        if (type === 'Motherboard') b.motherboard = p;
        else if (type === 'CPU') b.cpu = p;
        else if (type === 'GPU') b.gpu = p;
        else if (type === 'RAM') b.rams.push(p);
        var res = self.checkBuild(b);
        return res.errors.filter(function (e) { return e !== 'No motherboard selected'; }).length === 0;
      });
    }
  };

  root.PartsDB = PartsDB;
})(typeof window !== 'undefined' ? window : globalThis);
