// ===== GAME MAPS =====
// Every playable map of the real game lives here, so it can be reused by any raid / stage later.
// To add a map: add one GameMaps.register({...}) block. A raid (src/raid.js) points to a map by its id.
//   id      : unique name
//   name    : name shown to the player
//   type    : "closed" (walled arena) | "loop" | "maze"   (only "closed" is built so far)
//   width, height : size of the world in pixels (bigger than the phone screen, the camera follows the ship)
//   start   : where the ship stands when a raid starts (near the entry wall)
//   entry   : which border wall the ship breaks through in the opening cinematic (bottom, at x)
//   walls   : neon walls inside the map. Hollow shapes the ship, the enemies and the bullets can not pass.
//             { t:"rect", x, y, w, h }  (x,y = top-left corner)   |   { t:"circle", x, y, r }  (x,y = center)
//   spawns  : places where enemies may appear (never one that is on the screen at that moment)
const GameMaps = (function () {
  const maps = {};
  return {
    register(m) {
      maps[m.id] = m;
    },
    get(id) {
      return maps[id] || null;
    },
    list() {
      return Object.keys(maps);
    }
  };
})();

// Sloume-A: Chapter 1 (Regular Internet), stage 1 (The First Raid)
GameMaps.register({
  id: "sloume-a",
  name: "Sloume-A",
  type: "closed",
  width: 1500,
  height: 1800,
  start: { x: 750, y: 1678 },
  entry: { side: "bottom", x: 750 },
  walls: [
    { t: "rect", x: 600, y: 750, w: 300, h: 300 },
    { t: "circle", x: 300, y: 450, r: 110 },
    { t: "circle", x: 1200, y: 1350, r: 110 },
    { t: "rect", x: 1040, y: 330, w: 150, h: 150 },
    { t: "rect", x: 310, y: 1320, w: 150, h: 150 },
    { t: "circle", x: 1220, y: 760, r: 70 },
    { t: "circle", x: 280, y: 1090, r: 70 },
    { t: "circle", x: 750, y: 400, r: 60 },
    { t: "circle", x: 750, y: 1400, r: 60 }
  ],
  spawns: [
    { x: 250, y: 50 }, { x: 750, y: 50 }, { x: 1250, y: 50 },
    { x: 50, y: 450 }, { x: 50, y: 900 }, { x: 50, y: 1350 },
    { x: 1450, y: 450 }, { x: 1450, y: 900 }, { x: 1450, y: 1350 },
    { x: 150, y: 1740 }, { x: 1350, y: 1740 }
  ]
});
// The-Terminal: the VOID map, the same space as the tutorial (see drawBackground() in main.js):
// black, a faint neon-green grid, no walls and no border. It has no size: the camera follows the ship forever.
// Nothing uses it yet (no raid points to it); it is here so the next stage can.
GameMaps.register({
  id: "the-terminal",
  name: "The-Terminal",
  type: "void",
  width: null,
  height: null,
  start: { x: 0, y: 0 },
  entry: null,
  walls: [],
  spawns: [],
  grid: { spacing: 38, color: "rgba(30, 120, 30, 0.10)", background: "#000" }
});
