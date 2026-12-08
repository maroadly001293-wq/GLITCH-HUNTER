// ===== MUSIC (Music) =====
// Background music for every play session (the regular run, waves, boss fights, gallery fights, sandbox).
// Never on the menu, the cinematic, the death screen, the ending cutscene, the desktop, or DOOM.EXE.
//   calm   : normal play (a calm loop)
//   action : when the action rises (many enemies or high RAM): faded in on the next bar line
//   boss   : the boss warning, entry and fight (an epic loop that starts at once)
// calm and action are the same tempo (95 BPM) and start together, so the crossfade always lands on the beat.
// main.js calls Music.update(state) every frame; this file decides everything else.
//   Music.isOn() / Music.setOn(bool)   the "Music" switch (Browser > Settings, saved)
// Needs src/audio.js (it owns the audio context). Files: assets/music/ (relative to game.html).
const Music = (function () {
  const KEY = "glitchHunterMusic";
  const BAR = 240 / 95; // one bar of calm/action, in seconds
  const TRACKS = {
    calm: { url: "assets/music/calm.mp3", len: BAR * 4 },
    action: { url: "assets/music/action.mp3", len: BAR * 16 },
    boss: { url: "assets/music/boss.mp3", len: (240 / 150) * 16 }
  };
  const LEVEL = 0.8; // overall music volume (0..1)
  const DUCK = 0.18; // while paused
  const MP3_DELAY = 1105 / 44100; // an mp3 decoder that does not trim its start leaves this much silence

  // when the action starts / stops (with a minimum time in each state so it never flickers)
  const HI_BUGS = 12;
  const HI_RAM = 60;
  const LO_BUGS = 6;
  const LO_RAM = 45;
  const MIN_CALM_MS = 8000;
  const MIN_ACTION_MS = 12000;

  let on = true;
  try {
    on = localStorage.getItem(KEY) !== "off";
  } catch (e) {}

  const raw = {};
  const bufs = {};
  let decoding = false;

  // download now, decode when the audio is awake
  Object.keys(TRACKS).forEach((name) => {
    try {
      fetch(TRACKS[name].url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => {
          if (ab) raw[name] = ab;
        })
        .catch(() => {});
    } catch (e) {}
  });

  let ctx = null;
  let master = null;
  let gains = null; // { calm, action, boss }
  let amb = null; // { t0, calm, action } running sources
  let bossSrc = null;
  let cur = "off"; // what the director wants now
  let intense = false;
  let switchedAt = 0;
  let stopTimer = null;
  let bossStopTimer = null;
  let lastPaused = false;

  function decodeAll() {
    if (decoding || !ctx) return;
    decoding = true;
    Object.keys(raw).forEach((name) => {
      if (bufs[name]) return;
      try {
        const p = ctx.decodeAudioData(
          raw[name].slice(0),
          (b) => {
            bufs[name] = b;
          },
          () => {}
        );
        if (p && p.catch) p.catch(() => {});
      } catch (e) {}
    });
  }
  function ready(names) {
    return names.every((n) => bufs[n]);
  }

  function fade(param, target, when, tau) {
    try {
      const now = ctx.currentTime;
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
      param.setTargetAtTime(target, Math.max(when, now), tau);
    } catch (e) {}
  }

  function buildGraph() {
    if (master) return;
    master = ctx.createGain();
    master.gain.value = LEVEL;
    master.connect(ctx.destination);
    gains = {};
    ["calm", "action", "boss"].forEach((n) => {
      gains[n] = ctx.createGain();
      gains[n].gain.value = 0;
      gains[n].connect(master);
    });
  }

  function makeSource(name, when) {
    const t = TRACKS[name];
    const b = bufs[name];
    const extra = b.duration - t.len;
    const ls = extra > 0.02 ? MP3_DELAY : 0;
    const src = ctx.createBufferSource();
    src.buffer = b;
    src.loop = true;
    src.loopStart = ls;
    src.loopEnd = ls + t.len;
    src.connect(gains[name]);
    src.start(when, ls);
    return src;
  }

  function killSource(s) {
    if (!s) return;
    try {
      s.stop();
    } catch (e) {}
    try {
      s.disconnect();
    } catch (e) {}
  }

  function startAmbient() {
    if (amb) return;
    const t0 = ctx.currentTime + 0.1;
    amb = { t0: t0, calm: makeSource("calm", t0), action: makeSource("action", t0) };
  }

  function stopAmbient() {
    if (!amb) return;
    killSource(amb.calm);
    killSource(amb.action);
    amb = null;
  }

  function stopBoss() {
    killSource(bossSrc);
    bossSrc = null;
  }

  function nextBar() {
    const now = ctx.currentTime;
    if (!amb) return now;
    let k = Math.ceil((now + 0.05 - amb.t0) / BAR);
    if (k < 0) k = 0;
    return amb.t0 + k * BAR;
  }

  function goTo(next) {
    const now = ctx.currentTime;
    clearTimeout(stopTimer);
    if (next === "off") {
      ["calm", "action", "boss"].forEach((n) => fade(gains[n].gain, 0, now, 0.5));
      stopTimer = setTimeout(() => {
        if (cur === "off") {
          stopAmbient();
          stopBoss();
        }
      }, 3500);
      return;
    }
    if (next === "boss") {
      clearTimeout(bossStopTimer);
      if (!bossSrc) bossSrc = makeSource("boss", now + 0.05);
      fade(gains.boss.gain, 1, now, 0.15);
      fade(gains.calm.gain, 0, now, 0.7);
      fade(gains.action.gain, 0, now, 0.7);
      return;
    }
    // calm or action
    const fresh = !amb;
    startAmbient();
    if (bossSrc) {
      fade(gains.boss.gain, 0, now, 0.6);
      clearTimeout(bossStopTimer);
      bossStopTimer = setTimeout(() => {
        if (cur !== "boss") stopBoss();
      }, 4000);
    }
    const quick = fresh || cur === "boss" || cur === "off";
    const when = quick ? now : nextBar(); // crossfade on the beat
    const tau = quick ? 0.5 : 1.0; // about 2 bars to settle
    fade(gains.calm.gain, next === "calm" ? 1 : 0, when, tau);
    fade(gains.action.gain, next === "action" ? 1 : 0, when, tau);
  }

  function decide(s) {
    if (!on) return "off";
    if (!s || s.mode !== "game") return "off";
    if (String(s.phase || "").indexOf("boss_") === 0) return "boss";
    const now = performance.now();
    const hi = s.bugs >= HI_BUGS || s.ram >= HI_RAM;
    const lo = s.bugs <= LO_BUGS && s.ram < LO_RAM;
    if (!intense && hi && now - switchedAt > MIN_CALM_MS) {
      intense = true;
      switchedAt = now;
    } else if (intense && lo && now - switchedAt > MIN_ACTION_MS) {
      intense = false;
      switchedAt = now;
    }
    return intense ? "action" : "calm";
  }

  function update(s) {
    if (typeof GHAudio === "undefined") return;
    let want = decide(s);
    if (want === "off" && cur === "off") return; // nothing to do
    ctx = ctx || GHAudio.context();
    if (!ctx) return;
    if (want !== "off") {
      if (ctx.state !== "running") return; // not unlocked yet: try again next frame
      decodeAll();
      if (!ready(want === "boss" ? ["boss"] : ["calm", "action"])) return;
      buildGraph();
    } else if (!master) {
      cur = "off";
      return;
    }
    if (want === "off") intense = false;
    if (want !== cur) {
      if (cur === "off" && want !== "boss") switchedAt = performance.now();
      goTo(want);
      cur = want;
    }
    const p = !!(s && s.paused);
    if (master && p !== lastPaused) {
      lastPaused = p;
      fade(master.gain, p ? DUCK : LEVEL, ctx.currentTime, 0.15);
    }
  }

  // the phone locked / the app left the screen: stop the clock, and continue where it was
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    try {
      if (document.hidden) ctx.suspend();
      else ctx.resume();
    } catch (e) {}
  });

  return {
    update: update,
    isOn() {
      return on;
    },
    setOn(v) {
      on = !!v;
      try {
        localStorage.setItem(KEY, on ? "on" : "off");
      } catch (e) {}
    }
  };
})();
