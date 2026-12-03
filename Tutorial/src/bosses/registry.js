// ===== BOSS REGISTRY =====
// Every boss lives in its own file in src/bosses/ and calls BossRegistry.register({...}).
// The game engine (main.js) knows nothing about a specific boss: it only reads the
// definition. To add a boss: copy virus-t7.js, change the data, add one <script> line
// in index.html (before main.js). Bosses appear in the order they are registered.
const BossRegistry = (function () {
  const defs = {};
  const order = [];

  return {
    // a boss appears after every N waves
    every: 6,

    register(def) {
      defs[def.id] = def;
      if (order.indexOf(def.id) === -1) order.push(def.id);
    },

    get(id) {
      return defs[id] || null;
    },

    list() {
      return order.slice();
    },

    isBossWave(wave) {
      return order.length > 0 && wave > 0 && wave % this.every === 0;
    },

    // wave 6 -> boss #1, wave 12 -> boss #2 ... then loops
    forWave(wave) {
      if (!order.length) return null;
      const n = Math.max(0, Math.floor(wave / this.every) - 1);
      return defs[order[n % order.length]];
    },

    // Builds a pixel-art sprite canvas from text rows.
    // '#' = body, 'E' = eye, '.' = empty. A one-cell outline is added around the body.
    buildSprite(rows, scale, bodyColor, eyeColor, outlineColor) {
      const h = rows.length;
      const w = rows[0].length;
      const cv = document.createElement("canvas");
      cv.width = (w + 2) * scale;
      cv.height = (h + 2) * scale;
      const c = cv.getContext("2d");

      const solid = (r, col) =>
        r >= 0 && r < h && col >= 0 && col < w && rows[r][col] !== ".";

      c.fillStyle = outlineColor;
      for (let r = -1; r <= h; r++) {
        for (let col = -1; col <= w; col++) {
          if (solid(r, col)) continue;
          let near = false;
          for (let dr = -1; dr <= 1 && !near; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (solid(r + dr, col + dc)) {
                near = true;
                break;
              }
            }
          }
          if (near) c.fillRect((col + 1) * scale, (r + 1) * scale, scale, scale);
        }
      }

      for (let r = 0; r < h; r++) {
        for (let col = 0; col < w; col++) {
          const ch = rows[r][col];
          if (ch === ".") continue;
          c.fillStyle = ch === "E" ? eyeColor : bodyColor;
          c.fillRect((col + 1) * scale, (r + 1) * scale, scale, scale);
        }
      }
      return cv;
    }
  };
})();
