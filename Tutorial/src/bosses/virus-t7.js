// ===== BOSS: VIRUS-T7 =====
// Pure data + attack patterns. The engine in main.js runs it.
//
// api given to every hook:
//   api.player            { x, y }  current player position
//   api.hitRadius         player hit radius
//   api.hurt(amount)      damage to the player (RAM %), has built-in grace time
//   api.shoot({...})      fire an enemy bullet {x, y, angle, speed, radius, damage, color, life}
//   api.ring(x, y, r, c)  expanding ring effect
//   api.flash(sec)        quick flash of the boss
//   api.vibrate(pattern)  phone vibration
//
// Attack hooks:
//   windup   seconds of visible warning before the hit
//   onWindup(boss, api)       called once when the warning starts (lock aim here)
//   warn(ctx, boss, api, p)   draws the warning, p goes 0 -> 1 during windup
//   fire(boss, api)           the hit; return true if the attack keeps going
//   update(boss, dt, api)     only if fire returned true; return true when finished
(function () {
  const ROWS = [
    "....##...............##....",
    "....##...##.....##...##....",
    ".........##.....##.........",
    "...###...##.....##...###...",
    "...###.#############.###...",
    "...##..#############..##...",
    "##....###############....##",
    "##..###################..##",
    "##..###################..##",
    "##..###EEEE####EEEE####..##",
    "##..###EEEE####EEEE####..##",
    "##..###EEEE####EEEE####..##",
    ".######EEEE####EEEE#######.",
    ".######EEEE####EEEE#######.",
    "....###################....",
    "....###################....",
    "....###################....",
    ".......####.....####.......",
    ".......####.....####.......",
    ".......####.....####.......",
    "...........................",
    "....##...............##....",
    "....##...............##...."
  ];

  const SLAM_RADIUS = 135;
  const DASH_SPEED = 640;
  const DASH_TIME = 0.5;

  BossRegistry.register({
    id: "virus-t7",
    name: "VIRUS-T7",

    maxHp: 850,
    radius: 46, // hit circle
    reward: 200, // krept on death
    entryRamRelief: 0.5, // entering the fight removes 50% of the current RAM
    contactDamage: 5, // touching the body (has grace time between hits)
    endsTutorial: true, // killing it plays the tutorial-end cutscene (src/cutscenes/tutorial-end.js)

    // look: black body, white eyes, outline color changes per phase
    sprite: {
      rows: ROWS,
      scale: 5,
      body: "#050505",
      eyes: ["#ffffff", "#ffffff", "#ff003c"],
      outline: ["#ffffff", "#ffd23f", "#ff003c"]
    },

    // a phase starts when hp fraction <= from
    phases: [
      { from: 1.0, speed: 22, cooldown: 2.4, attacks: ["spread"] },
      { from: 0.66, speed: 36, cooldown: 1.9, attacks: ["spread", "dash"] },
      { from: 0.33, speed: 48, cooldown: 1.5, attacks: ["spread", "dash", "slam"] }
    ],

    attacks: {
      // fan of bullets, aim is locked when the warning starts so it can be dodged
      spread: {
        windup: 0.9,
        onWindup(b, api) {
          b.data.aim = Math.atan2(api.player.y - b.y, api.player.x - b.x);
        },
        warn(ctx, b, api, p) {
          const n = b.phaseIdx >= 2 ? 5 : 3;
          ctx.save();
          ctx.lineWidth = 2;
          ctx.strokeStyle = "rgba(255,0,60," + (0.15 + 0.45 * p) + ")";
          for (let i = 0; i < n; i++) {
            const a = b.data.aim + (i - (n - 1) / 2) * 0.26;
            ctx.beginPath();
            ctx.moveTo(b.x, b.y);
            ctx.lineTo(b.x + Math.cos(a) * 420, b.y + Math.sin(a) * 420);
            ctx.stroke();
          }
          ctx.restore();
        },
        fire(b, api) {
          const n = b.phaseIdx >= 2 ? 5 : 3;
          for (let i = 0; i < n; i++) {
            api.shoot({
              x: b.x,
              y: b.y,
              angle: b.data.aim + (i - (n - 1) / 2) * 0.26,
              speed: 230 + b.phaseIdx * 25,
              radius: 5,
              damage: 10,
              color: "#ff003c",
              life: 3
            });
          }
          api.flash(0.12);
          return false;
        }
      },

      // locks a direction, then charges in a straight line
      dash: {
        windup: 1.0,
        onWindup(b, api) {
          b.data.angle = Math.atan2(api.player.y - b.y, api.player.x - b.x);
        },
        warn(ctx, b, api, p) {
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.data.angle);
          ctx.fillStyle = "rgba(255,0,60," + (0.1 + 0.25 * p) + ")";
          ctx.fillRect(0, -b.r * 0.75, DASH_SPEED * DASH_TIME + b.r, b.r * 1.5);
          ctx.restore();
        },
        fire(b, api) {
          b.data.t = 0;
          api.flash(0.1);
          return true;
        },
        update(b, dt, api) {
          b.x += Math.cos(b.data.angle) * DASH_SPEED * dt;
          b.y += Math.sin(b.data.angle) * DASH_SPEED * dt;
          b.data.t += dt;
          const d = Math.hypot(api.player.x - b.x, api.player.y - b.y);
          if (d < b.r + api.hitRadius) api.hurt(10);
          return b.data.t >= DASH_TIME;
        }
      },

      // shockwave around the boss, run out of the circle before it closes
      slam: {
        windup: 1.1,
        warn(ctx, b, api, p) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(b.x, b.y, SLAM_RADIUS, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255,0,60," + (0.06 + 0.2 * p) + ")";
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = "rgba(255,0,60,0.75)";
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(b.x, b.y, SLAM_RADIUS * p, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(255,210,63,0.8)";
          ctx.stroke();
          ctx.restore();
        },
        fire(b, api) {
          api.ring(b.x, b.y, SLAM_RADIUS, "#ff003c");
          api.flash(0.25);
          api.vibrate([120, 40, 120]);
          const d = Math.hypot(api.player.x - b.x, api.player.y - b.y);
          if (d < SLAM_RADIUS + api.hitRadius) api.hurt(10);
          return false;
        }
      }
    }
  });
})();
