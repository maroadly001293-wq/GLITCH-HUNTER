// DOOM.EXE: DOOM (shareware, episode 1) as a program of glitch.OS.
// It is unlocked with the code "rip&tear" in cmd.exe (the code lives in src/os/commands.js).
// Once unlocked, a DOOM.EXE icon stays on the desktop and the game can be played any time.
// The game itself is assets/doom/doom.wasm (see assets/doom/README.txt for credits and licences).
// This file only loads it, draws it on a canvas and adds the controls (touch buttons + keyboard).
// Needs src/os/extras.js loaded before it.

(function () {
  const W = 640;
  const H = 400;
  const WASM_URL = "assets/doom/doom.wasm"; // relative to game.html

  // DOOM's own key codes: arrows 172-175, Ctrl (fire) 157, Alt (strafe) 184, Shift (run) 182
  const K = { LEFT: 172, UP: 173, RIGHT: 174, DOWN: 175, FIRE: 157, USE: 32, RUN: 182, ESC: 27, ENTER: 13, TAB: 9, SL: 44, SR: 46 };

  // keyboard (PC): browser key code -> DOOM key code
  function mapKey(k) {
    switch (k) {
      case 8: return 127;
      case 16: return K.RUN;
      case 17: return K.FIRE;
      case 18: return 184;
      case 37: return K.LEFT;
      case 38: return K.UP;
      case 39: return K.RIGHT;
      case 40: return K.DOWN;
      default:
        if (k >= 65 && k <= 90) return k + 32; // letters are lower case in DOOM
        if (k >= 112 && k <= 123) return k + 75; // F1 - F12
        return k;
    }
  }

  // ---------- the engine: loads the wasm, draws every frame on the canvas ----------
  function createEngine(canvas, onEnd) {
    const ctx = canvas.getContext("2d");
    canvas.width = W;
    canvas.height = H;
    let ex = null;
    let memory = null;
    let running = false;
    let raf = 0;

    async function start() {
      memory = new WebAssembly.Memory({ initial: 108 });
      const none = function () {};
      const imports = {
        js: {
          js_console_log: none,
          js_stdout: none,
          js_stderr: none,
          js_draw_screen: function (ptr) {
            const px = new Uint8ClampedArray(memory.buffer, ptr, W * H * 4);
            ctx.putImageData(new ImageData(px, W, H), 0, 0);
          },
          js_milliseconds_since_start: function () {
            return performance.now();
          }
        },
        env: { memory: memory }
      };
      const res = await fetch(WASM_URL);
      if (!res.ok) throw new Error("doom.wasm: HTTP " + res.status);
      const bytes = await res.arrayBuffer();
      const inst = await WebAssembly.instantiate(bytes, imports);
      ex = inst.instance.exports;
      ex.main();
      running = true;
      const loop = function () {
        if (!running) return;
        try {
          ex.doom_loop_step();
        } catch (e) {
          // DOOM ended (for example "Quit game" in its menu)
          running = false;
          ex = null;
          if (onEnd) onEnd(e);
          return;
        }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(raf);
      ex = null;
      memory = null;
    }

    function key(down, code) {
      if (ex && running) {
        try {
          ex.add_browser_event(down ? 0 : 1, code);
        } catch (e) {}
      }
    }

    return { start: start, stop: stop, key: key, isRunning: function () { return running; } };
  }

  // ---------- touch controls: joystick + buttons ----------
  function createControls(root, send, el) {
    const held = {};
    const opts = { run: false, strafe: false };
    const cleanups = [];

    function press(code) {
      if (held[code]) return;
      held[code] = true;
      send(true, code);
    }
    function release(code) {
      if (!held[code]) return;
      held[code] = false;
      send(false, code);
    }
    function releaseAll() {
      Object.keys(held).forEach((c) => release(Number(c)));
    }

    // these elements handle their own touches; the desktop must not see them as "taps"
    function own(node, type, fn) {
      node.addEventListener(type, function (e) {
        e.stopPropagation();
        fn(e);
      });
    }

    function holdButton(label, cls, code) {
      const b = el("div", "dm-btn " + cls, label);
      const down = function (e) {
        try {
          b.setPointerCapture(e.pointerId);
        } catch (err) {}
        b.classList.add("dm-down");
        press(code);
        if (navigator.vibrate) navigator.vibrate(8);
      };
      const up = function () {
        b.classList.remove("dm-down");
        release(code);
      };
      own(b, "pointerdown", down);
      own(b, "pointerup", up);
      own(b, "pointercancel", up);
      own(b, "lostpointercapture", up);
      return b;
    }

    function toggleButton(label, name) {
      const b = el("div", "dm-btn dm-small", label);
      own(b, "pointerdown", function () {
        opts[name] = !opts[name];
        b.classList.toggle("dm-on", opts[name]);
        if (name === "run") {
          if (opts.run) press(K.RUN);
          else release(K.RUN);
        } else {
          // switching strafe on/off: let go of the keys the stick was holding
          release(K.LEFT);
          release(K.RIGHT);
          release(K.SL);
          release(K.SR);
          joyState.l = joyState.r = false;
        }
      });
      return b;
    }

    // row 1: menu keys and switches
    const row1 = el("div", "dm-row");
    [["ESC", K.ESC], ["ENTER", K.ENTER], ["MAP", K.TAB]].forEach(function (a) {
      row1.appendChild(holdButton(a[0], "dm-small", a[1]));
    });
    row1.appendChild(toggleButton("RUN", "run"));
    row1.appendChild(toggleButton("STRAFE", "strafe"));
    root.appendChild(row1);

    // row 2: weapons 1-7
    const row2 = el("div", "dm-row");
    for (let i = 1; i <= 7; i++) row2.appendChild(holdButton(String(i), "dm-small dm-w", 48 + i));
    root.appendChild(row2);

    // row 3: joystick (left) and USE + FIRE (right)
    const row3 = el("div", "dm-pad");
    const joy = el("div", "dm-joy");
    const knob = el("div", "dm-knob");
    joy.appendChild(knob);
    const joyState = { u: false, d: false, l: false, r: false };
    let jid = null;
    let jr = null;

    function joyApply(dx, dy) {
      const t = 0.35;
      const n = { u: dy < -t, d: dy > t, l: dx < -t, r: dx > t };
      if (n.u !== joyState.u) (n.u ? press : release)(K.UP);
      if (n.d !== joyState.d) (n.d ? press : release)(K.DOWN);
      const lk = opts.strafe ? K.SL : K.LEFT;
      const rk = opts.strafe ? K.SR : K.RIGHT;
      if (n.l !== joyState.l) (n.l ? press : release)(lk);
      if (n.r !== joyState.r) (n.r ? press : release)(rk);
      joyState.u = n.u;
      joyState.d = n.d;
      joyState.l = n.l;
      joyState.r = n.r;
    }
    function joyMove(e) {
      if (!jr) return;
      const half = jr.width / 2;
      let dx = (e.clientX - (jr.left + half)) / half;
      let dy = (e.clientY - (jr.top + half)) / half;
      const len = Math.hypot(dx, dy);
      if (len > 1) {
        dx /= len;
        dy /= len;
      }
      knob.style.transform = "translate(" + dx * half * 0.6 + "px," + dy * half * 0.6 + "px)";
      joyApply(dx, dy);
    }
    function joyEnd() {
      jid = null;
      knob.style.transform = "translate(0,0)";
      joyApply(0, 0);
    }
    own(joy, "pointerdown", function (e) {
      if (jid !== null) return;
      jid = e.pointerId;
      jr = joy.getBoundingClientRect();
      try {
        joy.setPointerCapture(e.pointerId);
      } catch (err) {}
      joyMove(e);
    });
    own(joy, "pointermove", function (e) {
      if (jid === e.pointerId) joyMove(e);
    });
    own(joy, "pointerup", function (e) {
      if (jid === e.pointerId) joyEnd();
    });
    own(joy, "pointercancel", function (e) {
      if (jid === e.pointerId) joyEnd();
    });
    own(joy, "lostpointercapture", function (e) {
      if (jid === e.pointerId) joyEnd();
    });
    row3.appendChild(joy);

    const acts = el("div", "dm-acts");
    acts.appendChild(holdButton("USE", "dm-use", K.USE));
    acts.appendChild(holdButton("FIRE", "dm-fire", K.FIRE));
    row3.appendChild(acts);
    root.appendChild(row3);

    // keyboard (PC); ignored while the player types in the address bar
    function onKey(down) {
      return function (e) {
        const t = e.target;
        if (t && t.tagName && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
        if (e.keyCode === 116 || e.keyCode === 122 || e.keyCode === 123) return; // F5, F11, F12 stay the browser's
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        send(down, mapKey(e.keyCode));
        e.preventDefault();
      };
    }
    const kd = onKey(true);
    const ku = onKey(false);
    document.addEventListener("keydown", kd);
    document.addEventListener("keyup", ku);
    cleanups.push(function () {
      document.removeEventListener("keydown", kd);
      document.removeEventListener("keyup", ku);
    });

    return {
      destroy: function () {
        releaseAll();
        cleanups.forEach(function (f) {
          f();
        });
      }
    };
  }

  // ---------- unlock: the icon on the desktop ----------
  const KEY = "glitchHunterDoom";
  function unlocked() {
    try {
      return localStorage.getItem(KEY) === "1";
    } catch (e) {
      return false;
    }
  }
  const DoomGame = {
    isUnlocked: unlocked,
    unlock: function () {
      try {
        localStorage.setItem(KEY, "1");
      } catch (e) {}
      OSExtras.changed();
    }
  };
  window.DoomGame = DoomGame;
  OSExtras.add(function () {
    return unlocked() ? [{ id: "doom", label: "DOOM.EXE", img: "src/os/icons/doom.png", app: "doom" }] : [];
  });

  // ---------- the program ----------
  OSApps.register({
    id: "doom",
    title: "DOOM.EXE",
    maximized: true,
    open: function (win, ctx) {
      function el(tag, cls, text) {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text !== undefined) e.textContent = text;
        return e;
      }
      let engine = null;
      let controls = null;

      const box = el("div", "dm");
      win.body.appendChild(box);
      box.appendChild(el("div", "dm-title", "DOOM"));
      box.appendChild(el("div", "dm-sub", "Shareware episode 1 \u2022 id Software, 1993"));

      const screen = el("div", "dm-screen");
      const canvas = document.createElement("canvas");
      canvas.className = "dm-canvas";
      screen.appendChild(canvas);

      const splash = el("div", "dm-splash");
      const status = el("div", "dm-status", "Press PLAY.");
      const play = el("div", "dm-play", "PLAY");
      splash.appendChild(status);
      splash.appendChild(play);
      let ctrlMode = "touch";
      try {
        ctrlMode = localStorage.getItem("glitchHunterDeskControl") || "touch";
      } catch (e) {}
      if (ctrlMode === "ship") {
        splash.appendChild(
          el("small", "dm-dim", "Tip: the touch buttons need the touch control mode (Start menu). A keyboard works in any mode.")
        );
      }
      screen.appendChild(splash);
      box.appendChild(screen);

      const pad = el("div", "dm-controls");
      box.appendChild(pad);
      const quit = el("div", "dm-quit", "Quit game");
      quit.style.display = "none";
      box.appendChild(quit);
      box.appendChild(
        el("small", "dm-dim dm-credit", "DOOM \u00a9 id Software. Free shareware episode. No sound in this version. Credits: assets/doom/README.txt")
      );

      function halt(message) {
        if (controls) controls.destroy();
        controls = null;
        if (engine) engine.stop();
        engine = null;
        pad.innerHTML = "";
        quit.style.display = "none";
        splash.style.display = "";
        play.style.display = "";
        play.textContent = "PLAY";
        screen.classList.remove("dm-live");
        status.textContent = message || "Press PLAY.";
      }

      function startPlay() {
        if (engine) return;
        status.textContent = "Loading doom.wasm (6.8 MB) ...";
        play.style.display = "none";
        engine = createEngine(canvas, function () {
          halt("DOOM ended. Press PLAY to start again.");
        });
        engine
          .start()
          .then(function () {
            if (!engine) return;
            splash.style.display = "none";
            screen.classList.add("dm-live");
            quit.style.display = "";
            controls = createControls(pad, engine.key, el);
          })
          .catch(function (e) {
            halt("Could not load DOOM (" + (e && e.message ? e.message : e) + ").");
            play.textContent = "TRY AGAIN";
          });
      }

      win.hot(play, startPlay);
      win.hot(quit, function () {
        halt("Back at the start. Press PLAY.");
      });

      // closing the window stops the game and lets go of the keys
      win.onClose = function () {
        if (controls) controls.destroy();
        controls = null;
        if (engine) engine.stop();
        engine = null;
      };

      // opened by the code in cmd.exe: start right away
      if (ctx && ctx.result === "play") startPlay();
    }
  });
})();
