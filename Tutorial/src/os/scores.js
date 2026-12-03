// ===== GALLERY SCORES =====
// Best result per boss: fastest kill time (seconds) and least damage taken (RAM %).
// Saved locally for now; later the same record() call can also push to Supabase.
const GalleryScores = (function () {
  const KEY = "glitchHunterGalleryScores";

  function load() {
    try {
      return JSON.parse(localStorage.getItem(KEY) || "{}") || {};
    } catch (e) {
      return {};
    }
  }

  function save(all) {
    try {
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch (e) {}
  }

  return {
    get(bossId) {
      return load()[bossId] || null;
    },

    // returns { time, damage, bestTime, bestDamage, newTime, newDamage, first }
    record(bossId, run) {
      const all = load();
      const old = all[bossId] || null;
      const time = Math.round(run.time * 10) / 10;
      const damage = Math.round(run.damage * 10) / 10;
      const newTime = !old || time < old.bestTime;
      const newDamage = !old || damage < old.bestDamage;
      all[bossId] = {
        bestTime: newTime ? time : old.bestTime,
        bestDamage: newDamage ? damage : old.bestDamage,
        kills: (old ? old.kills : 0) + 1
      };
      save(all);
      return {
        time: time,
        damage: damage,
        bestTime: all[bossId].bestTime,
        bestDamage: all[bossId].bestDamage,
        newTime: newTime && !!old,
        newDamage: newDamage && !!old,
        first: !old
      };
    },

    fmtTime(sec) {
      const m = Math.floor(sec / 60);
      const s = sec - m * 60;
      return String(m).padStart(2, "0") + ":" + s.toFixed(1).padStart(4, "0");
    }
  };
})();
