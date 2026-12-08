// ===== AUDIO (GHAudio) =====
// One place for every sound of the site. Today: the click sound. Music and other effects plug in here later.
//   GHAudio.click()        plays a click now (random one of the click files)
//   GHAudio.isOn()/setOn() the "Sound effects" switch (saved in the browser)
// The click is played automatically for every tap on the menus, the desktop and its apps.
// NOT played in the fight (canvas, joystick, HUD, pause) and not inside DOOM.EXE (its buttons are game controls).
// Files are loaded from assets/sounds/ (relative to game.html). Loaded before src/os/desktop.js.
const GHAudio = (function () {
  const KEY = "glitchHunterSfx";
  const CTRL_KEY = "glitchHunterDeskControl"; // "ship" = the desktop is driven by the ship cursor
  const FILES = { click: ["assets/sounds/click1.mp3", "assets/sounds/click2.mp3"] };
  const VOLUME = 0.55;
  const MIN_GAP_MS = 30; // two clicks closer than this are one

  const SKIP = ".dm, #gameCanvas, #joystick, #gameHUD, #pauseScreen";
  const ZONES = "#osDesktop, #mainMenu, #osBoot, #osPowerBtn";
  const BUTTONS = ".os-hot, .os-icon, .os-task, button, [role=button]";

  let on = true;
  try {
    on = localStorage.getItem(KEY) !== "off";
  } catch (e) {}

  let ctx = null;
  const raw = {}; // name -> [ArrayBuffer]
  const buffers = {}; // name -> [AudioBuffer]
  let decoding = false;
  let last = 0;
  let lastIdx = -1;

  // download the files at once; decode them after the first touch (the phone only allows sound then)
  Object.keys(FILES).forEach((name) => {
    raw[name] = [];
    FILES[name].forEach((url, i) => {
      try {
        fetch(url)
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((ab) => {
            if (ab) raw[name][i] = ab;
          })
          .catch(() => {});
      } catch (e) {}
    });
  });

  function ensureCtx() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === "suspended") ctx.resume();
    } catch (e) {
      return null;
    }
    return ctx;
  }

  function decodeAll() {
    if (decoding || !ctx) return;
    decoding = true;
    Object.keys(raw).forEach((name) => {
      buffers[name] = buffers[name] || [];
      raw[name].forEach((ab, i) => {
        if (!ab || buffers[name][i]) return;
        try {
          const copy = ab.slice(0);
          const p = ctx.decodeAudioData(
            copy,
            (b) => {
              buffers[name][i] = b;
            },
            () => {}
          );
          if (p && p.catch) p.catch(() => {});
        } catch (e) {}
      });
    });
  }

  function play(name) {
    if (!on) return;
    const c = ensureCtx();
    if (!c) return;
    decodeAll();
    const list = (buffers[name] || []).filter(Boolean);
    if (!list.length) {
      // not decoded yet (first tap after loading): try again for the next one
      decoding = false;
      return;
    }
    const now = performance.now();
    if (now - last < MIN_GAP_MS) return;
    last = now;
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === lastIdx) i = (i + 1) % list.length;
    lastIdx = i;
    try {
      const src = c.createBufferSource();
      src.buffer = list[i];
      src.playbackRate.value = 0.97 + Math.random() * 0.06;
      const g = c.createGain();
      g.gain.value = VOLUME;
      src.connect(g);
      g.connect(c.destination);
      src.start();
    } catch (e) {}
  }

  function wanted(t) {
    if (!t || !t.closest) return false;
    if (t.closest(SKIP)) return false;
    if (!t.closest(ZONES)) return false;
    if (!t.closest(BUTTONS)) return false; // scrolling or empty areas stay quiet
    if (t.closest("#osDesktop")) {
      // ship-cursor mode: the clicks come from the ship (desktop.js calls GHAudio.click), not from the finger
      try {
        if (localStorage.getItem(CTRL_KEY) === "ship") return false;
      } catch (e) {}
    }
    return true;
  }

  // on the touch itself (not when the finger lifts): instant, and fast taps do not cut each other
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.isPrimary === false) return;
      ensureCtx(); // wakes the audio on the first touch anywhere
      if (wanted(e.target)) play("click");
    },
    true
  );
  ["touchend", "click"].forEach((ev) => document.addEventListener(ev, ensureCtx, { capture: true, passive: true }));

  return {
    click() {
      play("click");
    },
    play: play,
    context() {
      return ensureCtx();
    },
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
