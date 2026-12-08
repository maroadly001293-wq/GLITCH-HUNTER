// ===== OVERCLOCK EFFECT (OcFx) =====
// The blue flame aura + power-up sound of the OC ("speed breaker"):
//   explosion  (0 - 1 s)   : very strong, big, with a shockwave ring and the burst sound
//   settling   (1 - 2.2 s) : calms down to a smaller steady aura, the hum sound fades in
//   steady                 : flickering aura, the hum loops (its pitch rises as the heat rises)
//   heat       : the flame turns from blue to orange/red while the heat climbs towards OVERHEAT
//   end        : switched off by hand = fades out; OVERHEAT = turns red and drops out fast
// The flame sheets are your GIF (4 frames, black = invisible thanks to additive blending).
// main.js calls OcFx.update(state, dt) every frame and OcFx.draw(ctx, x, y) before the ship.
// The sounds follow the Sound effects switch (Browser > Settings). Loaded after src/music.js.
const OcFx = (function () {
  const SHEETS = { blue: "assets/fx/aura-blue.png", red: "assets/fx/aura-red.png" };
  const FW = 256; // one frame of the sheet
  const FH = 240;
  const FRAMES = 4;
  const FPS = 20; // like the GIF (50 ms a frame)
  const ANCHOR_Y = 0.8; // the ship sits in the hollow of the flame, 80% of the way down
  const SOUNDS = { burst: "assets/sounds/oc-burst.mp3", hum: "assets/sounds/oc-hum.mp3" };
  const HUM_LEN = 3.2;
  const MP3_DELAY = 1105 / 44100;
  const HUM_IN_AT = 1.4; // the hum starts fading in this long after the burst
  const HUM_IN_FOR = 0.8;

  // the timeline of the explosion (seconds) and the sizes (pixels wide)
  const T_POP = 0.12;
  const T_PEAK = 1.0;
  const T_CALM = 2.2;
  const W_PEAK = 250;
  const W_CALM = 125;
  const A_CALM = 0.62;
  const FADE_OFF = 0.35;
  const FADE_HOT = 0.5;
  const HEAT_FROM = 55; // heat % where blue starts turning red

  const imgs = {};
  Object.keys(SHEETS).forEach((k) => {
    try {
      const im = new Image();
      im.src = SHEETS[k];
      imgs[k] = im;
    } catch (e) {}
  });

  const raw = {};
  const bufs = {};
  let decoding = false;
  Object.keys(SOUNDS).forEach((k) => {
    try {
      fetch(SOUNDS[k])
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => {
          if (ab) raw[k] = ab;
        })
        .catch(() => {});
    } catch (e) {}
  });

  let ctxA = null;
  let burst = null; // { src, g, d }
  let hum = null; // { src, g, d }  (g = fades, d = pause switch)
  let pausedNow = false;

  const st = { on: false, t: 0, clock: 0, a: 0, w: 0, glow: 0, heatK: 0, fading: 0, fadeLen: FADE_OFF, last: "ready" };

  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (k) => k * k * (3 - 2 * k);

  function prepare() {
    if (decoding) return;
    ctxA = ctxA || (typeof GHAudio !== "undefined" ? GHAudio.context() : null);
    if (!ctxA || ctxA.state !== "running") return;
    decoding = true;
    Object.keys(raw).forEach((k) => {
      if (bufs[k]) return;
      try {
        const p = ctxA.decodeAudioData(
          raw[k].slice(0),
          (b) => {
            bufs[k] = b;
          },
          () => {}
        );
        if (p && p.catch) p.catch(() => {});
      } catch (e) {}
    });
  }

  function sfxOn() {
    return typeof GHAudio === "undefined" || GHAudio.isOn();
  }

  function killNode(n) {
    if (!n) return;
    try {
      n.src.stop();
    } catch (e) {}
    try {
      n.src.disconnect();
      n.g.disconnect();
      n.d.disconnect();
    } catch (e) {}
  }

  function fadeNode(n, secs) {
    if (!n || !ctxA) return;
    try {
      const now = ctxA.currentTime;
      n.g.gain.cancelScheduledValues(now);
      n.g.gain.setValueAtTime(n.g.gain.value, now);
      n.g.gain.linearRampToValueAtTime(0, now + secs);
      setTimeout(() => killNode(n), secs * 1000 + 100);
    } catch (e) {}
  }

  function startSounds() {
    if (!sfxOn()) return;
    prepare();
    if (!ctxA || ctxA.state !== "running") return;
    const now = ctxA.currentTime;
    try {
      if (bufs.burst) {
        const src = ctxA.createBufferSource();
        const g = ctxA.createGain();
        src.buffer = bufs.burst;
        const d = ctxA.createGain();
        d.gain.value = pausedNow ? 0 : 1;
        src.connect(g);
        g.connect(d);
        d.connect(ctxA.destination);
        src.start(now + 0.02);
        burst = { src: src, g: g, d: d };
      }
      if (bufs.hum) {
        const b = bufs.hum;
        const ls = b.duration - HUM_LEN > 0.02 ? MP3_DELAY : 0;
        const src = ctxA.createBufferSource();
        const g = ctxA.createGain();
        src.buffer = b;
        src.loop = true;
        src.loopStart = ls;
        src.loopEnd = ls + HUM_LEN;
        g.gain.setValueAtTime(0, now);
        g.gain.setValueAtTime(0, now + HUM_IN_AT);
        g.gain.linearRampToValueAtTime(1, now + HUM_IN_AT + HUM_IN_FOR);
        const d = ctxA.createGain();
        d.gain.value = pausedNow ? 0 : 1;
        src.connect(g);
        g.connect(d);
        d.connect(ctxA.destination);
        src.start(now + 0.02, ls);
        hum = { src: src, g: g, d: d };
      }
    } catch (e) {}
  }

  function stopSounds(secs) {
    fadeNode(burst, secs);
    fadeNode(hum, secs);
    burst = null;
    hum = null;
  }

  function hardStop() {
    if (st.on || burst || hum) {
      killNode(burst);
      killNode(hum);
      burst = null;
      hum = null;
    }
    st.on = false;
    st.a = 0;
    st.last = "ready";
  }

  // sounds are silent while the game is paused
  function setPaused(p) {
    if (p === pausedNow) return;
    pausedNow = p;
    [burst, hum].forEach((n) => {
      if (!n || !ctxA) return;
      try {
        n.d.gain.setTargetAtTime(p ? 0 : 1, ctxA.currentTime, 0.05);
      } catch (e) {}
    });
  }

  function activate() {
    st.on = true;
    st.t = 0;
    st.fading = 0;
    st.fadeLen = FADE_OFF;
    st.heatK = 0;
    startSounds();
  }

  function deactivate(overheat) {
    st.fading = 1e-6;
    st.fadeLen = overheat ? FADE_HOT : FADE_OFF;
    stopSounds(st.fadeLen + 0.1);
  }

  function envelope(t) {
    if (t < T_POP) {
      const k = t / T_POP;
      const e = 1 - (1 - k) * (1 - k);
      return { w: lerp(70, W_PEAK, e), a: e, glow: 1 };
    }
    if (t < T_PEAK) {
      return { w: lerp(W_PEAK, W_PEAK * 0.94, (t - T_POP) / (T_PEAK - T_POP)), a: 1, glow: 1 };
    }
    if (t < T_CALM) {
      const e = smooth((t - T_PEAK) / (T_CALM - T_PEAK));
      return { w: lerp(W_PEAK * 0.94, W_CALM, e), a: lerp(1, A_CALM, e), glow: lerp(1, 0.3, e) };
    }
    return { w: W_CALM + 5 * Math.sin(t * 3.1), a: A_CALM + 0.07 * Math.sin(t * 7.3), glow: 0.3 };
  }

  function update(s, dt) {
    if (!s || s.mode !== "game" || !s.oc) {
      if (st.on || burst || hum) hardStop();
      return;
    }
    prepare();
    const state = s.oc.state;
    if (state === "on" && st.last !== "on") activate();
    else if (state !== "on" && st.last === "on" && st.on && !st.fading) deactivate(state === "overheat");
    st.last = state;
    if (!st.on) return;

    if (!s.paused) {
      st.t += dt;
      st.clock += dt;
      const hk = state === "on" ? Math.min(1, Math.max(0, (s.oc.heat - HEAT_FROM) / (100 - HEAT_FROM))) : state === "overheat" ? 1 : st.heatK; // switched off by hand: keeps its color
      st.heatK += (hk - st.heatK) * Math.min(1, dt * 4);
      if (st.fading) st.fading += dt / st.fadeLen;
    }
    const e = envelope(st.t);
    const f = st.fading ? Math.max(0, 1 - st.fading) : 1;
    st.a = e.a * f;
    st.w = e.w * (0.75 + 0.25 * f);
    st.glow = e.glow * f;
    if (st.fading >= 1) {
      st.on = false;
      st.a = 0;
      return;
    }
    // the hum gets higher as the device heats up; it is silent while the game is paused
    if (hum && ctxA) {
      try {
        hum.src.playbackRate.value = 1 + 0.12 * st.heatK;
      } catch (err) {}
    }
    setPaused(!!s.paused);
  }

  function draw(c, x, y) {
    if (!st.on || st.a <= 0.01) return;
    const blue = imgs.blue;
    const red = imgs.red;
    if (!blue || !blue.complete || !blue.naturalWidth) return;
    const w = st.w;
    const h = (w * FH) / FW;
    const k = st.heatK;
    const jx = (Math.random() - 0.5) * 2 * (1 + 3 * st.glow);
    const jy = (Math.random() - 0.5) * 2 * (1 + 3 * st.glow);
    const fr = Math.floor(st.clock * FPS) % FRAMES;
    const sx = fr * FW;

    c.save();
    c.globalCompositeOperation = "lighter";

    // soft glow under the flame (blue, turning orange with the heat)
    const r = w * 0.62;
    const gr = c.createRadialGradient(x, y, 2, x, y, r);
    const cr = Math.round(lerp(90, 255, k));
    const cg = Math.round(lerp(200, 110, k));
    const cb = Math.round(lerp(255, 40, k));
    gr.addColorStop(0, "rgba(" + cr + "," + cg + "," + cb + "," + 0.55 * st.glow * st.a + ")");
    gr.addColorStop(1, "rgba(" + cr + "," + cg + "," + cb + ",0)");
    c.fillStyle = gr;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();

    // the flame (both colors are blended by the heat)
    const dx = x - w / 2 + jx;
    const dy = y - h * ANCHOR_Y + jy;
    if (k < 1) {
      c.globalAlpha = Math.min(1, st.a * (1 - k));
      c.drawImage(blue, sx, 0, FW, FH, dx, dy, w, h);
    }
    if (k > 0 && red && red.complete && red.naturalWidth) {
      c.globalAlpha = Math.min(1, st.a * k);
      c.drawImage(red, sx, 0, FW, FH, dx, dy, w, h);
    }
    // extra power at the explosion: a second, bigger flame on top
    if (st.glow > 0.6) {
      const p = (st.glow - 0.6) / 0.4;
      const w2 = w * 1.25;
      const h2 = h * 1.25;
      c.globalAlpha = Math.min(1, st.a * 0.55 * p);
      c.drawImage(k > 0.5 && red && red.naturalWidth ? red : blue, ((fr + 2) % FRAMES) * FW, 0, FW, FH, x - w2 / 2 - jx, y - h2 * ANCHOR_Y - jy, w2, h2);
    }

    // shockwave ring at the moment of the explosion
    if (st.t < 0.6 && !st.fading) {
      const q = st.t / 0.6;
      c.globalAlpha = (1 - q) * 0.85;
      c.strokeStyle = k > 0.5 ? "#ffb070" : "#bff4ff";
      c.lineWidth = 1 + 5 * (1 - q);
      c.beginPath();
      c.arc(x, y, lerp(12, 210, 1 - (1 - q) * (1 - q)), 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  }

  return { update: update, draw: draw };
})();
