// ===== HARDWARE (tutorial level) =====
// Only the level 1 CPU and GPU exist for now. RAM stays as the existing overload bar.
// Level 1 is the baseline, so the game feels exactly as before:
//   CPU 1.0 GHz = normal auto-fire rate      (more GHz = faster fire)
//   GPU 100%    = normal bullet damage       (more % = stronger bullets)
// Later parts are just new rows in `parts`; main.js only asks for the multipliers.
const Hardware = (function () {
  const BASE_GHZ = 1.0;
  const BASE_GPU = 100;

  // Every part type has rows by level. Later parts are just new rows.
  //   mobo.ramSlots : how many of the 4 RAM slots this board opens (1, 2 or 4)
  //   disk.gb       : storage capacity of the HDD/SSD (the inventory in My Computer > build)
  const parts = {
    cpu: { 1: { name: "Level 1 CPU", ghz: 1.0, label: "1.0 GHz" } },
    gpu: { 1: { name: "Level 1 GPU", power: 100, label: "100%" } },
    ram: { 1: { name: "Level 1 RAM", label: "RAM L1" } },
    mobo: { 1: { name: "Level 1 Board", ramSlots: 1, label: "1 RAM slot" } },
    disk: { 1: { name: "Level 1 Disk", gb: 20, label: "20 GB" } }
  };

  // Space each part type takes on the disk, in GB (constants decided by Pablo).
  const sizes = { ram: 1, cpu: 4, gpu: 6, mobo: 5, disk: 0 };

  const installed = { cpu: 1, gpu: 1, mobo: 1, disk: 1 };

  return {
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
