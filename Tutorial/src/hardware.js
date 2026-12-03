// ===== HARDWARE (tutorial level) =====
// Only the level 1 CPU and GPU exist for now. RAM stays as the existing overload bar.
// Level 1 is the baseline, so the game feels exactly as before:
//   CPU 1.0 GHz = normal auto-fire rate      (more GHz = faster fire)
//   GPU 100%    = normal bullet damage       (more % = stronger bullets)
// Later parts are just new rows in `parts`; main.js only asks for the multipliers.
const Hardware = (function () {
  const BASE_GHZ = 1.0;
  const BASE_GPU = 100;

  const parts = {
    cpu: { 1: { name: "Level 1 CPU", ghz: 1.0, label: "1.0 GHz" } },
    gpu: { 1: { name: "Level 1 GPU", power: 100, label: "100%" } }
  };

  const installed = { cpu: 1, gpu: 1 };

  return {
    parts: parts,
    installed: installed,

    install(type, level) {
      if (parts[type] && parts[type][level]) {
        installed[type] = level;
        return true;
      }
      return false;
    },

    cpu() {
      return parts.cpu[installed.cpu];
    },

    gpu() {
      return parts.gpu[installed.gpu];
    },

    fireRateMult() {
      return Hardware.cpu().ghz / BASE_GHZ;
    },

    damageMult() {
      return Hardware.gpu().power / BASE_GPU;
    }
  };
})();
