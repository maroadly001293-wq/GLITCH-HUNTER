// ===== UPGRADES (p1): the ACCURACY upgrade =====
// Bought in the Browser store (glitch://store, the UPGRADES card at the bottom).
// It opens when EUCLID'S-RAGE (raid ch1-s2) has been finished on any difficulty.
//
// ACCURACY = how well the bullet hits its target. Before it, a bullet flies in a straight line to where the
// enemy WAS, so moving enemies dodge it. Each level lets the bullet curve toward the enemy it was fired at:
//   levels 1-8 : the bullet turns toward its target (turn = how fast it can turn, in radians per second)
//   level 9    : very strong turn + lives 60% longer + picks a new target when its own target dies
//   level 10   : LOCK-ON. It follows its enemy without stopping and never lets go (see GHOST_AT_MAX).
// Everything you may want to tune is in AIM below (prices, turn speed, texts).
//
// Saved: localStorage glitchHunterUpgrades = { aim: 0..10, notified: true|false }
// Hooks: main.js (fireBullet -> Upgrades.arm, bullet loop -> Upgrades.steer / margin), store.js (the card),
// difficulty.js (Upgrades.onRaidDone), sandbox.js (AIM button: test any level, nothing is saved).
const Upgrades = (function () {
  const KEY = "glitchHunterUpgrades";

  // level 10 bullets fly through walls while they chase their target (a bullet that "never lets go").
  // Set to false if you want walls to stop even those.
  const GHOST_AT_MAX = true;

  const AIM = {
    id: "aim",
    name: "ACCURACY",
    unlockRaid: "ch1-s2",
    unlockText: "Finish EUCLID'S-RAGE (Chapter 1, Raid 2) to unlock",
    joke: "Euclid taught your bullets geometry. This time they did their homework.",
    // price of each level: x3 every level (edit freely)
    prices: [10000, 30000, 90000, 270000, 810000, 2430000, 7290000, 21870000, 65610000, 196830000],
    // turn = radians per second the bullet may turn toward its target. life = multiplier of the bullet life.
    levels: [
      { turn: 0.6, txt: "Bullets lean a little toward their target." },
      { turn: 1.0, txt: "Bullets lean toward their target." },
      { turn: 1.6, txt: "Bullets curve after moving targets." },
      { turn: 2.4, txt: "Bullets take small corners." },
      { turn: 3.4, txt: "Strong curve. Dodging gets hard." },
      { turn: 4.8, txt: "Very strong curve." },
      { turn: 6.5, txt: "Bullets chase hard. Fast enemies struggle." },
      { turn: 9.0, txt: "Almost heat-seeking." },
      { turn: 13, life: 1.6, retarget: true, txt: "Heat-seeking. Lives 60% longer and jumps to a new enemy when its own dies." },
      { turn: Infinity, lock: true, retarget: true, txt: "LOCK-ON. The bullet follows its enemy without stopping and never lets go. Then it jumps to the next one." }
    ]
  };

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && typeof s === "object") return { aim: Math.max(0, Math.min(10, s.aim | 0)), notified: !!s.notified };
    } catch (e) {}
    return { aim: 0, notified: false };
  }
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(st));
    } catch (e) {}
  }
  let st = load();
  let testLevel = null; // sandbox only: tries a level without buying it, never saved

  function sandboxOn() {
    return typeof Sandbox !== "undefined" && Sandbox.active;
  }
  function level() {
    if (testLevel !== null && sandboxOn()) return testLevel;
    return st.aim;
  }
  function unlocked() {
    try {
      return typeof Difficulty !== "undefined" && Difficulty.done(AIM.unlockRaid, "normal");
    } catch (e) {
      return false;
    }
  }
  function priceNext() {
    return st.aim < 10 ? AIM.prices[st.aim] : null;
  }
  function fmt(n) {
    return Number(n).toLocaleString("en-US");
  }

  function buy() {
    if (!unlocked()) return { ok: false, msg: AIM.unlockText };
    if (st.aim >= 10) return { ok: false, msg: "Maximum level reached" };
    const price = AIM.prices[st.aim];
    if (!Wallet.can(price)) return { ok: false, msg: "NOT ENOUGH KREPT: " + fmt(price - Wallet.get()) + " more needed" };
    if (!Wallet.spend(price)) return { ok: false, msg: "NOT ENOUGH KREPT" };
    st.aim++;
    save();
    if (typeof BrowserNotify !== "undefined") BrowserNotify.push("ACCURACY upgraded to level " + st.aim + " / 10.");
    return { ok: true, msg: "ACCURACY level " + st.aim };
  }

  // Difficulty.complete() calls this: the first time EUCLID'S-RAGE is finished, the store gets a notification.
  function onRaidDone(id) {
    if (id !== AIM.unlockRaid || st.notified) return;
    st.notified = true;
    save();
    if (typeof BrowserNotify !== "undefined") BrowserNotify.push("New upgrade in the store: ACCURACY. Your bullets can finally aim.");
  }

  // ------------------------------------------------------------------ the bullets
  function wrap(a) {
    while (a > Math.PI) a -= 6.283185307;
    while (a < -Math.PI) a += 6.283185307;
    return a;
  }

  // a bullet was just fired at `target` (a bug, a boss point, or the tutorial boss)
  function arm(bl, target) {
    const L = level();
    if (!L || !target) return;
    const d = AIM.levels[L - 1];
    let kind = "pseudo"; // a fresh point from RaidBoss.target(): asked again every frame
    if (typeof bugs !== "undefined" && bugs.indexOf(target) !== -1) kind = "bug";
    else if (typeof boss !== "undefined" && target === boss) kind = "boss";
    bl.hm = { turn: d.turn, tg: target, kind: kind, age: 0, lock: !!d.lock, ghost: !!d.lock && GHOST_AT_MAX, retarget: !!d.retarget };
    if (d.life) bl.life *= d.life;
    if (d.lock) bl.c = "#ffd400"; // gold: the bullet that never lets go
  }

  // the bullet's target if it still exists, else null
  function resolve(h) {
    const t = h.tg;
    if (h.kind === "bug") return t && !t.dead && t.hp > 0 ? t : null;
    if (h.kind === "boss") return typeof boss !== "undefined" && boss && boss === t && boss.hp > 0 && wavePhase === "boss_fight" ? boss : null;
    if (typeof RaidBoss !== "undefined") {
      const p = RaidBoss.target();
      if (p) return (h.tg = p);
    }
    return null;
  }

  // levels 9 and 10: when the target is gone, take the nearest enemy that can be reached
  function findNew(bl, h) {
    let best = null;
    let bd = 900;
    if (typeof bugs !== "undefined") {
      for (const b of bugs) {
        if (b.dead || b.hp <= 0) continue;
        const d = Math.hypot(b.x - bl.x, b.y - bl.y);
        if (d >= bd) continue;
        if (!h.ghost && typeof Raid !== "undefined" && Raid.active && Raid.blocked(bl.x, bl.y, b.x, b.y)) continue;
        bd = d;
        best = b;
      }
    }
    if (best) {
      h.tg = best;
      h.kind = "bug";
      return best;
    }
    if (typeof RaidBoss !== "undefined") {
      const p = RaidBoss.target();
      if (p) {
        h.tg = p;
        h.kind = "pseudo";
        return p;
      }
    }
    if (typeof boss !== "undefined" && boss && boss.hp > 0 && wavePhase === "boss_fight") {
      h.tg = boss;
      h.kind = "boss";
      return boss;
    }
    return null;
  }

  // called every frame for a bullet that has bl.hm, BEFORE it moves
  function steer(bl, dt) {
    const h = bl.hm;
    if (!h) return;
    h.age += dt;
    let t = resolve(h);
    if (!t && h.retarget) t = findNew(bl, h);
    if (!t) return;
    const want = Math.atan2(t.y - bl.y, t.x - bl.x);
    const sp = Math.hypot(bl.vx, bl.vy) || 1;
    let cur = Math.atan2(bl.vy, bl.vx);
    if (h.lock) {
      cur = want;
      if (h.age < 8) bl.life = Math.max(bl.life, 0.3); // never lets go (8 s at most, so nothing stays forever)
    } else {
      const df = wrap(want - cur);
      const mx = h.turn * dt;
      cur += Math.max(-mx, Math.min(mx, df));
    }
    bl.vx = Math.cos(cur) * sp;
    bl.vy = Math.sin(cur) * sp;
    bl.angle = cur;
  }

  // how far outside the screen a bullet may fly before it is removed
  function margin(bl) {
    return bl.hm && bl.hm.lock ? 1400 : 8;
  }
  // may this bullet ignore walls right now?
  function ghost(bl) {
    return !!(bl.hm && bl.hm.ghost && resolveSafe(bl.hm));
  }
  function resolveSafe(h) {
    return h.tg && (h.kind !== "bug" || (!h.tg.dead && h.tg.hp > 0));
  }

  return {
    AIM: AIM,
    fmt: fmt,
    aimLevel: () => st.aim,
    level: level,
    aimUnlocked: unlocked,
    priceNext: priceNext,
    buyAim: buy,
    onRaidDone: onRaidDone,
    arm: arm,
    steer: steer,
    margin: margin,
    ghost: ghost,
    // sandbox: cycles 0..10 for testing (nothing is saved or bought)
    testLevel: () => testLevel,
    cycleTest() {
      testLevel = testLevel === null ? 1 : testLevel >= 10 ? 0 : testLevel + 1;
      return testLevel;
    },
    clearTest() {
      testLevel = null;
    }
  };
})();
