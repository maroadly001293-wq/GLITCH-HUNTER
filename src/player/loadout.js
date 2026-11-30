// What the player currently uses. The future shop will call Loadout.set(...).
const Loadout = (function () {
  const KEY = "glitchHunterLoadout";
  const state = { ship: "core", weapon: "basic" };

  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved && SHIPS[saved.ship]) state.ship = saved.ship;
    if (saved && WEAPONS[saved.weapon]) state.weapon = saved.weapon;
  } catch (e) {}

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {}
  }

  return {
    ship() {
      return SHIPS[state.ship];
    },
    weapon() {
      return WEAPONS[state.weapon];
    },
    set(shipId, weaponId) {
      if (SHIPS[shipId]) state.ship = shipId;
      if (WEAPONS[weaponId]) state.weapon = weaponId;
      save();
    },
    ids() {
      return { ship: state.ship, weapon: state.weapon };
    }
  };
})();
