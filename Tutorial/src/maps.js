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

// Euclid's-rage: Chapter 1 (Regular Internet), stage 2. A big, EMPTY square: nowhere to hide.
// The border is a row of red spikes (touching them hurts, see src/euclid.js). Walls open at random,
// enemies come out, the wall closes. No inner walls, so the survival fight is all about moving.
GameMaps.register({
  id: "euclids-rage",
  name: "Euclid's-rage",
  type: "closed",
  width: 1600,
  height: 1600,
  start: { x: 800, y: 1480 },
  entry: { side: "bottom", x: 800 },
  walls: [],
  spawns: [{ x: 200, y: 200 }, { x: 1400, y: 200 }, { x: 200, y: 1400 }, { x: 1400, y: 1400 }],
  theme: { border: "#ff2d2d" }
});

// Core-Bay: Chapter 1 (Regular Internet), stage 3. The Core (the one that broke in the tutorial) stands in the
// middle as a solid circle: nothing passes through it. Four pylons around it are cover. The raid logic is in src/corebay.js.
GameMaps.register({
  id: "core-bay",
  name: "Core-Bay",
  type: "closed",
  width: 1700,
  height: 1700,
  start: { x: 850, y: 1580 },
  entry: { side: "bottom", x: 850 },
  core: { x: 850, y: 850, r: 62 },
  walls: [
    { t: "circle", x: 850, y: 850, r: 62, core: true },
    { t: "rect", x: 330, y: 330, w: 150, h: 150 },
    { t: "rect", x: 1220, y: 330, w: 150, h: 150 },
    { t: "rect", x: 330, y: 1220, w: 150, h: 150 },
    { t: "rect", x: 1220, y: 1220, w: 150, h: 150 }
  ],
  spawns: [
    { x: 150, y: 150 }, { x: 850, y: 60 }, { x: 1550, y: 150 },
    { x: 60, y: 850 }, { x: 1640, y: 850 },
    { x: 150, y: 1550 }, { x: 1550, y: 1550 },
    { x: 60, y: 450 }, { x: 60, y: 1250 }, { x: 1640, y: 450 }, { x: 1640, y: 1250 },
    { x: 450, y: 60 }, { x: 1250, y: 60 }
  ]
});

// Dying-Disk: Chapter 1 (Regular Internet), stage 4. The map is only a big square: src/disk.js builds a NEW round maze
// inside it every run (the disk is a circle of radius 1700 in the middle) and fixes the start (the disk gate) itself.
GameMaps.register({
  id: "dying-disk",
  name: "Dying-Disk",
  type: "maze",
  width: 3600,
  height: 3600,
  start: { x: 1800, y: 3400 },
  entry: { side: "bottom", x: 1800 },
  walls: [],
  spawns: [{ x: 1800, y: 1500 }, { x: 1500, y: 1800 }, { x: 2100, y: 1800 }, { x: 1800, y: 2100 }]
});

// Haker-Hall: Chapter 1 (Regular Internet), stage 5 (THE-HAKER). A huge hall with a few pillars: the swarm fights here.
// For the boss fight src/haker.js clears the pillars and builds new cover every attack (the map "keeps changing").
GameMaps.register({
  id: "haker-hall",
  name: "Haker-Hall",
  type: "closed",
  width: 2600,
  height: 2200,
  start: { x: 1300, y: 2078 },
  entry: { side: "bottom", x: 1300 },
  walls: [
    { t: "circle", x: 700, y: 600, r: 90 },
    { t: "circle", x: 1900, y: 600, r: 90 },
    { t: "rect", x: 1150, y: 950, w: 300, h: 160 },
    { t: "circle", x: 450, y: 1400, r: 70 },
    { t: "circle", x: 2150, y: 1400, r: 70 },
    { t: "rect", x: 780, y: 1560, w: 160, h: 160 },
    { t: "rect", x: 1660, y: 1560, w: 160, h: 160 }
  ],
  spawns: [
    { x: 150, y: 150 }, { x: 1300, y: 80 }, { x: 2450, y: 150 },
    { x: 80, y: 700 }, { x: 80, y: 1200 }, { x: 80, y: 1700 },
    { x: 2520, y: 700 }, { x: 2520, y: 1200 }, { x: 2520, y: 1700 },
    { x: 300, y: 2100 }, { x: 2300, y: 2100 }, { x: 1300, y: 600 }, { x: 600, y: 1000 }, { x: 2000, y: 1000 }
  ]
});
