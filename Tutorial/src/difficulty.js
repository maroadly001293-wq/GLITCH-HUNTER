// ===== DIFFICULTY + RAID PROGRESS (Difficulty) =====
// l1. Three difficulties for every raid (NORMAL / HARD / HACKER) and the chain lock between raids.
//   Raid lock   : raid N+1 opens when raid N was finished on ANY difficulty (NORMAL is enough).
//   Difficulty  : HARD opens after NORMAL, HACKER after HARD (only for challenge + krept; never needed to open the next raid).
//   Multipliers : see LEVELS. Enemy health and boss health x hp, krept x pay, damage to the ship x dmg, enemy speed x spd.
//   Nothing changes in the sandbox, in the tutorial boss fight, or in a gallery replay (practice).
// Saved: localStorage glitchHunterRaidProgress = { done: {raidId: {normal, hard, hacker}}, seen: {raidId: true} }
const Difficulty = (function () {
  const KEY = "glitchHunterRaidProgress";
  const LEVELS = {
    normal: { id: "normal", name: "NORMAL", hp: 1, pay: 1, dmg: 1, spd: 1, color: "#39ff14" },
    hard: { id: "hard", name: "HARD", hp: 2, pay: 2, dmg: 1.5, spd: 1.1, color: "#ff9d00" },
    hacker: { id: "hacker", name: "HACKER", hp: 4, pay: 4, dmg: 2, spd: 1.2, color: "#ff003c" }
  };
  const ORDER = ["normal", "hard", "hacker"];
  let cur = "normal";
  let practice = false;

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && typeof s === "object") return { done: s.done || {}, seen: s.seen || {} };
    } catch (e) {}
    return { done: {}, seen: {} };
  }
  function save(p) {
    try {
      localStorage.setItem(KEY, JSON.stringify(p));
    } catch (e) {}
  }

  function raids() {
    try {
      return Raid.list()
        .slice()
        .sort((a, b) => a.chapter - b.chapter || a.stage - b.stage);
    } catch (e) {
      return [];
    }
  }
  function index(id) {
    return raids().findIndex((r) => r.id === id);
  }
  function doneOf(id) {
    return load().done[id] || {};
  }

  // the multipliers only work inside a real raid (not the sandbox, not a practice replay)
  function live() {
    try {
      return typeof Raid !== "undefined" && Raid.active && !(typeof Sandbox !== "undefined" && Sandbox.active) && !practice;
    } catch (e) {
      return false;
    }
  }
  const L = () => LEVELS[cur] || LEVELS.normal;

  return {
    LEVELS: LEVELS,
    ORDER: ORDER,
    info(lv) {
      return LEVELS[lv] || LEVELS.normal;
    },
    get current() {
      return cur;
    },
    select(lv) {
      cur = LEVELS[lv] ? lv : "normal";
    },
    setPractice(v) {
      practice = !!v;
    },
    get practice() {
      return practice;
    },
    live: live,
    hpMul() {
      return live() ? L().hp : 1;
    },
    dmgMul() {
      return live() ? L().dmg : 1;
    },
    spdMul() {
      return live() ? L().spd : 1;
    },
    payMul() {
      return live() ? L().pay : 1;
    },
    // krept earned: the raid's difficulty multiplies it
    pay(n) {
      return Math.round(n * (live() ? L().pay : 1));
    },
    // damage dealt to a boss is divided by the health multiplier (x2 health = half the damage)
    bossDmg(v) {
      return v / (live() ? L().hp : 1);
    },

    // ------------------------------------------------------------ progress
    // the raid that comes after this one (or null)
    nextRaid(id) {
      const i = index(id);
      const l = raids();
      return i >= 0 && i + 1 < l.length ? l[i + 1] : null;
    },
    raidUnlocked(id) {
      const i = index(id);
      if (i <= 0) return true;
      const prev = raids()[i - 1];
      return !!doneOf(prev.id).normal;
    },
    levelUnlocked(id, lv) {
      if (!this.raidUnlocked(id)) return false;
      const d = doneOf(id);
      if (lv === "normal") return true;
      if (lv === "hard") return !!d.normal;
      return !!d.hard;
    },
    done(id, lv) {
      return !!doneOf(id)[lv];
    },
    // a raid was finished on this difficulty: finishing HARD also counts NORMAL, HACKER counts both
    complete(id, lv) {
      const p = load();
      const d = (p.done[id] = p.done[id] || {});
      const i = ORDER.indexOf(lv);
      for (let k = 0; k <= i; k++) d[ORDER[k]] = true;
      save(p);
      try {
        if (typeof Upgrades !== "undefined") Upgrades.onRaidDone(id);
      } catch (e) {}
    },
    // chains: play the explosion once, the first time the raid is seen open
    needsBreak(id) {
      const i = index(id);
      if (i <= 0) return false;
      return this.raidUnlocked(id) && !load().seen[id];
    },
    markSeen(id) {
      const p = load();
      p.seen[id] = true;
      save(p);
    },
    // players who were already past a raid before this update: nothing to replay
    unlockAll() {
      const p = load();
      raids().forEach((r) => {
        p.done[r.id] = { normal: true, hard: true, hacker: true };
        p.seen[r.id] = true;
      });
      save(p);
    },
    resetAll() {
      save({ done: {}, seen: {} });
    },
    // small synth for the chain explosion (no files)
    sfxBreak() {
      try {
        if (typeof GHAudio === "undefined" || !GHAudio.isOn()) return;
        const ac = GHAudio.context();
        if (!ac) return;
        const t0 = ac.currentTime;
        const out = ac.createGain();
        out.gain.value = 0.5;
        out.connect(ac.destination);
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(110, t0);
        o.frequency.exponentialRampToValueAtTime(30, t0 + 0.8);
        g.gain.setValueAtTime(1, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.8);
        o.connect(g);
        g.connect(out);
        o.start(t0);
        o.stop(t0 + 0.85);
        const n = Math.floor(ac.sampleRate * 0.6);
        const buf = ac.createBuffer(1, n, ac.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
        const s = ac.createBufferSource();
        s.buffer = buf;
        const f = ac.createBiquadFilter();
        f.type = "highpass";
        f.frequency.value = 1800;
        const gg = ac.createGain();
        gg.gain.value = 0.7;
        s.connect(f);
        f.connect(gg);
        gg.connect(out);
        s.start(t0);
      } catch (e) {}
    }
  };
})();
