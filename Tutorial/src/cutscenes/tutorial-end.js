// ===== CUTSCENE: END OF THE TUTORIAL =====
// Plays after a boss with `endsTutorial: true` dies (VIRUS-T7).
// The boss crumbles, the screen whitens slowly, red texts hit one by one, then the
// screen fades to black. All timings are in the tables below, in seconds.
//
//   TutorialEnd.create(info)            info: { x, y, def }  boss position and definition
//   TutorialEnd.update(s, dt, hooks)    returns true when the cutscene is finished
//   TutorialEnd.drawWorld(s, ctx)       the crumbling boss (inside the camera transform)
//   TutorialEnd.drawScreen(s, ctx,w,h)  white-out, texts, final black (screen space)
const TutorialEnd = (function () {
  const RED = "#d1001f";

  const T = {
    crumble: 1.2, // boss shakes until here, then falls apart
    whiteFrom: 0.8, // screen starts to whiten slowly
    whiteTo: 4.2,
    blackFrom: 23.6, // final slow fade to black
    blackTo: 26.0,
    end: 26.4
  };

  // short phone vibrations while the boss shakes and breaks
  const PULSES = [
    { t: 0.0, v: [40] },
    { t: 0.4, v: [40] },
    { t: 0.8, v: [60] },
    { t: 1.2, v: [160] }
  ];

  // size = fraction of the screen width (shrinks automatically to fit)
  // style: "soft" = slow fade, "slam" = violent hit, "tremble" = violent hit + shaking letters
  const TEXTS = [
    { lines: ["Is this the end?"], t0: 4.6, fadeIn: 0.7, hold: 1.6, fadeOut: 0.5, size: 0.075, y: 0.5, style: "soft", vibrate: [40] },
    { lines: ["NO!!!"], t0: 7.9, fadeIn: 0.04, hold: 1.0, fadeOut: 0.4, size: 0.2, y: 0.5, style: "slam", vibrate: [250, 60, 250] },
    { lines: ["Absolutely NOT!!!"], t0: 9.9, fadeIn: 0.04, hold: 2.1, fadeOut: 0.5, size: 0.1, y: 0.5, style: "tremble", vibrate: [400, 60, 400, 60, 600] },
    { lines: ["You thought you were", "saving a computer."], t0: 13.2, fadeIn: 1.6, hold: 5.8, fadeOut: 1.0, size: 0.065, y: 0.4, style: "soft" },
    { lines: ["You were unlocking", "a world."], t0: 15.6, fadeIn: 1.6, hold: 3.4, fadeOut: 1.0, size: 0.065, y: 0.58, style: "soft" },
    { lines: ["Congratulations,", "TUTORIAL COMPLETE"], t0: 21.8, fadeIn: 1.0, hold: 1.8, fadeOut: 1.4, size: 0.09, y: 0.5, style: "soft" }
  ];

  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  // the boss body is rebuilt from its pixel rows, so it can fall apart cell by cell
  function buildPieces(info) {
    const sp = info.def.sprite;
    const rows = sp.rows;
    const h = rows.length;
    const w = rows[0].length;
    const last = sp.outline.length - 1;
    const solid = (r, c) => r >= 0 && r < h && c >= 0 && c < w && rows[r][c] !== ".";
    const pieces = [];

    for (let r = -1; r <= h; r++) {
      for (let c = -1; c <= w; c++) {
        let color = null;
        if (solid(r, c)) {
          color = rows[r][c] === "E" ? sp.eyes[Math.min(last, sp.eyes.length - 1)] : sp.body;
        } else {
          let near = false;
          for (let dr = -1; dr <= 1 && !near; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              if (solid(r + dr, c + dc)) {
                near = true;
                break;
              }
            }
          }
          if (near) color = sp.outline[last];
        }
        if (!color) continue;

        const px = info.x + (c + 1 - (w + 2) / 2 + 0.5) * sp.scale;
        const py = info.y + (r + 1 - (h + 2) / 2 + 0.5) * sp.scale;
        pieces.push({
          x: px,
          y: py,
          vx: (px - info.x) * 0.7 + (Math.random() - 0.5) * 50,
          vy: -40 + Math.random() * 70,
          delay: T.crumble + Math.random() * 0.7 + ((r + 1) / (h + 2)) * 0.5,
          age: 0,
          size: sp.scale,
          color: color
        });
      }
    }
    return pieces;
  }

  function textAlpha(item, local) {
    if (local < 0) return 0;
    const out = item.fadeIn + item.hold;
    if (local < item.fadeIn) return clamp01(local / item.fadeIn);
    if (local < out) return 1;
    return clamp01(1 - (local - out) / item.fadeOut);
  }

  function drawLines(ctx, item, px, lh, tremble, t) {
    const n = item.lines.length;
    const cw = px * 0.6;
    for (let i = 0; i < n; i++) {
      const y = (i - (n - 1) / 2) * lh;
      const line = item.lines[i];
      if (!tremble) {
        ctx.fillText(line, 0, y);
        continue;
      }
      for (let k = 0; k < line.length; k++) {
        const jx = Math.sin(t * 47 + k * 5.1) * 3;
        const jy = Math.cos(t * 53 + k * 3.7) * 3;
        ctx.fillText(line[k], (k - (line.length - 1) / 2) * cw + jx, y + jy);
      }
    }
  }

  function drawText(ctx, item, t, w, h) {
    const local = t - item.t0;
    const total = item.fadeIn + item.hold + item.fadeOut;
    if (local < 0 || local > total) return;

    const a = textAlpha(item, local);
    if (a <= 0) return;

    let longest = 1;
    for (const l of item.lines) longest = Math.max(longest, l.length);
    const px = Math.min(w * item.size, (w * 0.9) / (longest * 0.62), 80);
    const lh = px * 1.25;

    ctx.save();
    ctx.translate(w / 2, h * item.y);
    ctx.font = "bold " + px + "px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = RED;

    // violent entrance: a big faint copy slams in from behind the text
    if (item.style !== "soft" && local < 0.3) {
      const k = 1 - local / 0.3;
      ctx.save();
      ctx.globalAlpha = 0.35 * k;
      ctx.scale(1 + 1.4 * k, 1 + 1.4 * k);
      drawLines(ctx, item, px, lh, false, t);
      ctx.restore();
    }

    ctx.globalAlpha = a;
    if (item.style === "slam") {
      const punch = local < 0.18 ? 1 + 0.6 * (1 - local / 0.18) : 1;
      ctx.translate(Math.sin(t * 61) * 3, Math.cos(t * 57) * 3);
      ctx.scale(punch, punch);
    }
    drawLines(ctx, item, px, lh, item.style === "tremble", t);
    ctx.restore();
  }

  // short version for gallery fights: only the crumble and a white fade, no texts
  const SHORT = { crumble: T.crumble, whiteFrom: 0.9, whiteTo: 2.4, blackFrom: 99, blackTo: 100, end: 2.7 };

  return {
    duration: T.end,
    texts: TEXTS,

    create(info) {
      return {
        t: 0,
        x: info.x,
        y: info.y,
        pieces: buildPieces(info),
        short: !!info.short,
        firedPulse: [],
        firedText: []
      };
    },

    update(s, dt, hooks) {
      s.t += dt;

      for (let i = 0; i < PULSES.length; i++) {
        if (!s.firedPulse[i] && s.t >= PULSES[i].t) {
          s.firedPulse[i] = true;
          if (hooks && hooks.vibrate) hooks.vibrate(PULSES[i].v);
        }
      }
      for (let i = 0; !s.short && i < TEXTS.length; i++) {
        if (!s.firedText[i] && s.t >= TEXTS[i].t0) {
          s.firedText[i] = true;
          if (TEXTS[i].vibrate && hooks && hooks.vibrate) hooks.vibrate(TEXTS[i].vibrate);
        }
      }

      for (const p of s.pieces) {
        if (s.t < p.delay) continue;
        p.age += dt;
        p.vy += 260 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      return s.t >= (s.short ? SHORT : T).end;
    },

    drawWorld(s, ctx) {
      const shaking = s.t < T.crumble;
      const jx = shaking ? Math.sin(s.t * 70) * 2.5 : 0;
      const jy = shaking ? Math.cos(s.t * 63) * 2.5 : 0;
      ctx.save();
      if (shaking) ctx.globalAlpha = 0.65 + 0.35 * Math.abs(Math.sin(s.t * 28));
      for (const p of s.pieces) {
        if (s.t < p.delay) {
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x + jx, p.y + jy, p.size, p.size);
        } else {
          const life = 1 - p.age / 1.8;
          if (life <= 0) continue;
          const size = p.size * (0.4 + 0.6 * life);
          ctx.globalAlpha = life;
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x, p.y, size, size);
        }
      }
      ctx.restore();
    },

    drawScreen(s, ctx, w, h) {
      const TM = s.short ? SHORT : T;
      const k = clamp01((s.t - TM.whiteFrom) / (TM.whiteTo - TM.whiteFrom));
      const white = k * k * (3 - 2 * k);
      if (white > 0) {
        ctx.fillStyle = "rgba(255,255,255," + white + ")";
        ctx.fillRect(0, 0, w, h);
      }

      if (!s.short) for (const item of TEXTS) drawText(ctx, item, s.t, w, h);

      const b = clamp01((s.t - TM.blackFrom) / (TM.blackTo - TM.blackFrom));
      if (b > 0) {
        ctx.fillStyle = "rgba(0,0,0," + b + ")";
        ctx.fillRect(0, 0, w, h);
      }
    }
  };
})();
