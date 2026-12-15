// ===== glitch.OS : terminal boot + desktop =====
// Flow: terminal asks for ENTER -> fake loading (theme.bootSeconds) -> startup sound -> desktop.
// Two control modes (Start menu -> Control): TOUCH (default: tap things directly) and SHIP
// (the ship is the mouse cursor: move it with the joystick; to click, stop on something and
// double-tap the joystick). Look and sound come from theme.js.
// This file is the window manager + Start menu + power (shut down / restart).
// The programs themselves live in src/os/apps/ and register in apps.js.
// Needs these globals from main.js: mode, menu, hud, cinematic, pauseScreen,
// startGalleryFight(), getBossSprites().
const OS = (function () {
  const FLAG = "glitchHunterTutorialComplete";
  const CURSOR_SPEED = 380; // px per second at full joystick
  const HOLD_MS = 150; // a touch shorter than this does not move the cursor
  const TAP_MS = 250; // max length of one tap
  const DOUBLE_MS = 350; // max gap between the two taps
  const HOT_SLOP = 10; // extra px around a target that still counts as "over it"
  const JOY_R = 36;

  const $ = (id) => document.getElementById(id);
  const gameEl = $("game");
  const boot = $("osBoot");
  const bootText = $("osBootText");
  const enterBtn = $("osEnterBtn");
  const desk = $("osDesktop");
  const wall = $("osWallpaper");
  const iconsEl = $("osIcons");
  const winsEl = $("osWindows");
  const menuEl = $("osStartMenu");
  const confirmEl = $("osConfirm");
  const offEl = $("osOff");
  const offText = $("osOffText");
  const powerBtn = $("osPowerBtn");
  const tasksEl = $("osTasks");
  const clockEl = $("osClock");
  const startEl = $("osStart");
  const joy = $("osJoy");
  const knob = $("osKnob");
  const cursorEl = $("osCursor");
  const bubbleEl = $("osBubble");
  let bubbleTimer = null;
  const tipEl = $("osTip");

  let audioCtx = null;
  let waiting = false;
  let running = false;
  let last = 0;
  let clockT = 0;
  let tipShown = true;
  let fly = null;
  const cur = { x: 0, y: 0 };
  const vec = { x: 0, y: 0 };
  let jp = null;
  let lastTap = 0;
  let hot = null;
  let menuOpen = false;
  let confirmKind = null; // "shutdown" | "restart" while the confirmation is open
  const wins = []; // open windows, back to front

  // desktop control mode: "touch" (default) or "ship"; remembered on this phone
  const CTRL_KEY = "glitchHunterDeskControl";
  let ctrl = "touch";
  let padOn = false; // a gamepad is being used (shows the ship even in touch mode)
  let padPrev = { a: false, b: false, s: false };
  try {
    if (localStorage.getItem(CTRL_KEY) === "ship") ctrl = "ship";
  } catch (e) {}

  function completed() {
    try {
      return localStorage.getItem(FLAG) === "1";
    } catch (e) {
      return false;
    }
  }

  // ---------- sound ----------
  function unlockAudio() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) {}
  }

  function playChime() {
    try {
      unlockAudio();
      if (!audioCtx) return;
      const s = OSTheme.get().sound;
      const now = audioCtx.currentTime + 0.05;
      const master = audioCtx.createGain();
      master.gain.value = s.master;
      master.connect(audioCtx.destination);
      s.notes.forEach((n) => {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        const t0 = now + n.t;
        o.type = "sine";
        o.frequency.value = n.f;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(n.v || 0.5, t0 + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.d);
        o.connect(g);
        g.connect(master);
        o.start(t0);
        o.stop(t0 + n.d + 0.05);
      });
    } catch (e) {}
  }

  // ---------- shared screen switching ----------
  function hideGameLayers() {
    menu.classList.add("hidden");
    hud.classList.add("hidden");
    cinematic.classList.add("hidden");
    pauseScreen.classList.add("hidden");
    gameEl.classList.add("os-active");
    mode = "os";
  }

  // ---------- boot terminal ----------
  function startBoot() {
    hideGameLayers();
    desk.classList.add("hidden");
    running = false;
    boot.classList.remove("hidden");
    enterBtn.classList.remove("hidden");
    bootText.textContent = OSTheme.get().systemName + "\n\n> PRESS ENTER TO START";
    bootText.classList.add("os-blink");
    waiting = true;
  }

  function runBoot() {
    if (!waiting) return;
    waiting = false;
    unlockAudio(); // this tap is the user gesture that allows sound
    enterBtn.classList.add("hidden");
    bootText.classList.remove("os-blink");

    const th = OSTheme.get();
    const lines = th.bootLines.map((l) =>
      l.replace("{cpu}", Hardware.cpu().label).replace("{gpu}", Hardware.gpu().label)
    );
    const total = th.bootSeconds * 1000;
    bootText.textContent = th.systemName + "\n\n";
    lines.forEach((line, i) => {
      setTimeout(() => {
        bootText.textContent += line + (i === lines.length - 1 ? "" : "\n");
      }, (total * (i + 0.5)) / lines.length);
    });
    setTimeout(() => {
      bootText.textContent += "OK";
      playChime();
      setTimeout(() => {
        boot.classList.add("hidden");
        showDesktop({ animate: true });
      }, 400);
    }, total);
  }

  enterBtn.addEventListener("click", runBoot);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter") runBoot();
  });

  // ---------- desktop ----------
  // marks an element as a target for the ship: stop on it and double-tap to run fn
  function mark(el, fn) {
    el.classList.add("os-hot");
    el.osClick = fn;
    return el;
  }

  // adds a HOLD action to a marked element (win.hold): touch mode = press and hold ~0.45 s without moving,
  // ship mode = hold the joystick still over it (same as picking up an icon). The tap that ends a
  // long press is ignored (see clickAtCursor).
  function markHold(el, fn) {
    el.osHold = fn;
    let t = null;
    let sx = 0;
    let sy = 0;
    const stop = () => {
      if (t) {
        clearTimeout(t);
        t = null;
      }
    };
    el.addEventListener("pointerdown", (e) => {
      if (ctrl !== "touch" || !e.isPrimary) return;
      sx = e.clientX;
      sy = e.clientY;
      stop();
      t = setTimeout(() => {
        t = null;
        el._held = performance.now();
        if (navigator.vibrate) navigator.vibrate(30);
        fn();
      }, LONG_MS);
    });
    el.addEventListener("pointermove", (e) => {
      if (t && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) stop();
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => el.addEventListener(ev, stop));
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    return el;
  }

  // ---------- desktop icons: free positions, the recycle bin, moving things ----------
  const ICON_W = 92;
  const ICON_H = 104;
  const LONG_MS = 450; // touch mode: hold this long on an icon to pick it up
  const GRAB_MS = 700; // ship mode: hold the joystick still this long over an icon / title bar
  const POS_KEY = "glitchHunterIconPos";
  let binEl = null;
  let grab = null; // ship mode: what the ship is carrying
  let dg = null; // touch mode: a title bar or icon being dragged

  function deskSize() {
    return { w: window.innerWidth, h: window.innerHeight };
  }

  function loadPos() {
    try {
      const o = JSON.parse(localStorage.getItem(POS_KEY) || "{}");
      return o && typeof o === "object" ? o : {};
    } catch (e) {
      return {};
    }
  }

  function savePos(id, left, top) {
    const s = deskSize();
    const o = loadPos();
    o[id] = { x: left / s.w, y: top / s.h };
    try {
      localStorage.setItem(POS_KEY, JSON.stringify(o));
    } catch (e) {}
  }

  // x, y = top-left corner of the icon; kept on the screen and above the taskbar
  function moveIcon(el, x, y) {
    const s = deskSize();
    el.style.left = Math.min(Math.max(x, 0), Math.max(0, s.w - ICON_W)) + "px";
    el.style.top = Math.min(Math.max(y, 0), Math.max(0, s.h - 44 - ICON_H)) + "px";
  }

  function overBin(x, y) {
    if (!binEl) return false;
    const r = binEl.getBoundingClientRect();
    return x >= r.left - 14 && x <= r.right + 14 && y >= r.top - 14 && y <= r.bottom + 14;
  }

  // an icon was let go at (x, y): into the bin, or stays where it is (remembered)
  function dropIcon(el, x, y) {
    el.classList.remove("os-dragging");
    if (binEl) binEl.classList.remove("os-bin-over");
    if (overBin(x, y) && typeof RecycleBin !== "undefined") {
      RecycleBin.add(el.dataset.icon);
      return;
    }
    savePos(el.dataset.icon, parseFloat(el.style.left) || 0, parseFloat(el.style.top) || 0);
  }

  function layoutIcons() {
    const th = OSTheme.get();
    const s = deskSize();
    const binned = typeof RecycleBin !== "undefined" ? RecycleBin.list() : [];
    const saved = loadPos();
    iconsEl.innerHTML = "";
    hot = null;
    const allIcons = th.icons.concat(typeof OSExtras !== "undefined" ? OSExtras.icons() : []);
    allIcons.forEach((ic, idx) => {
      if (binned.indexOf(ic.id) !== -1) return;
      const el = document.createElement("div");
      el.className = "os-icon";
      el.dataset.icon = ic.id;
      const img = document.createElement("img");
      img.src = ic.img;
      img.alt = "";
      img.draggable = false;
      const label = document.createElement("span");
      label.textContent = Lang.t(ic.label);
      el.appendChild(img);
      el.appendChild(label);
      // default place: a grid of 3 columns (tied to the icon's order); a saved place wins
      const cell = (s.w - 16) / 3;
      let x = 8 + (idx % 3) * cell + (cell - ICON_W) / 2;
      let y = 18 + Math.floor(idx / 3) * (ICON_H + 8);
      const p = saved[ic.id];
      if (p && typeof p.x === "number" && typeof p.y === "number") {
        x = p.x * s.w;
        y = p.y * s.h;
      }
      moveIcon(el, x, y);
      mark(el, () => openApp(ic.app));
      iconsEl.appendChild(el);
    });

    // the Recycle Bin: bottom left, above Start. It does not move.
    binEl = document.createElement("div");
    binEl.className = "os-icon os-bin";
    const bi = document.createElement("img");
    bi.src =
      typeof RecycleBin !== "undefined" && RecycleBin.list().length
        ? "src/os/icons/recycle-full.png"
        : "src/os/icons/recycle-empty.png";
    bi.alt = "";
    bi.draggable = false;
    const bl = document.createElement("span");
    bl.textContent = "Recycle Bin";
    binEl.appendChild(bi);
    binEl.appendChild(bl);
    mark(binEl, () => openApp("recycle"));
    iconsEl.appendChild(binEl);
  }

  // a window gets a fixed box the first time it is moved, so it can slide partly off the sides
  function liftWin(w) {
    const r = w.el.getBoundingClientRect();
    w.el.style.width = r.width + "px";
    w.el.style.right = "auto";
    focusWin(w);
  }

  function placeWin(w, left, top) {
    const s = deskSize();
    left = Math.min(Math.max(left, 70 - w.el.offsetWidth), s.w - 70);
    top = Math.min(Math.max(top, 0), s.h - 90);
    w.el.style.left = left + "px";
    w.el.style.top = top + "px";
    w.el.style.maxHeight = Math.max(120, s.h - top - (ctrl === "touch" ? 52 : 210)) + "px";
  }

  // ship mode: hold the joystick still over an icon or a title bar to pick it up,
  // fly the ship, then double-tap to drop it
  function tryGrab() {
    if (!hot) return false;
    if (hot.osHold) {
      hot.osHold();
      if (navigator.vibrate) navigator.vibrate(30);
      return true;
    }
    if (hot.classList.contains("os-icon") && hot.dataset.icon) {
      const r = hot.getBoundingClientRect();
      grab = { kind: "icon", el: hot, ox: cur.x - r.left, oy: cur.y - r.top };
      hot.classList.add("os-dragging");
    } else if (hot.classList.contains("os-titlebar")) {
      const w = wins.filter((x) => x.el.contains(hot))[0];
      if (!w || w.el.classList.contains("os-max")) return false;
      const r = w.el.getBoundingClientRect();
      liftWin(w);
      grab = { kind: "win", w: w, ox: cur.x - r.left, oy: cur.y - r.top };
    } else {
      return false;
    }
    if (navigator.vibrate) navigator.vibrate(30);
    say("DOUBLE-TAP TO DROP", 2500);
    return true;
  }

  function moveGrab() {
    if (grab.kind === "icon") {
      moveIcon(grab.el, cur.x - grab.ox, cur.y - grab.oy);
      if (binEl) binEl.classList.toggle("os-bin-over", overBin(cur.x, cur.y));
    } else {
      placeWin(grab.w, cur.x - grab.ox, cur.y - grab.oy);
    }
  }

  function dropGrab() {
    const g = grab;
    grab = null;
    hideBubble();
    if (g.kind === "icon") dropIcon(g.el, cur.x, cur.y);
  }

  function buildDesktop() {
    const th = OSTheme.get();
    Object.keys(th.colors).forEach((k) => desk.style.setProperty(k, th.colors[k]));
    wall.className = "os-wallpaper " + th.wallpaper;
    layoutIcons();
    startEl.textContent = th.systemName.split(".")[0];
    mark(startEl, toggleMenu);
    buildMenu();
    updateClock();
  }

  function updateClock() {
    const d = new Date();
    clockEl.textContent =
      String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  function drawCursor() {
    const c = cursorEl.querySelector("canvas");
    const g = c.getContext("2d");
    const ship = Loadout.ship();
    g.clearRect(0, 0, c.width, c.height);
    g.translate(18, 21);
    g.shadowBlur = 8;
    g.shadowColor = ship.color;
    g.fillStyle = ship.color;
    g.beginPath();
    ship.shape.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.closePath();
    g.fill();
    g.setTransform(1, 0, 0, 1, 0, 0);
    // on a PC the real mouse pointer is the ship too (its tip is the click point)
    try {
      desk.style.cursor = "url(" + c.toDataURL("image/png") + ") 18 6, auto";
    } catch (e) {}
  }

  function showDesktop(opts) {
    opts = opts || {};
    hideGameLayers();
    boot.classList.add("hidden");
    offEl.classList.add("hidden");
    buildDesktop();
    applyControl();
    drawCursor();
    closeAllWindows();
    closeMenu();
    closeConfirm();
    hideBubble();
    desk.classList.remove("hidden", "os-reveal", "os-fromwhite");
    void desk.offsetWidth; // restart css animations
    if (opts.animate) desk.classList.add("os-reveal");
    if (opts.fromWhite) desk.classList.add("os-fromwhite");

    const w = window.innerWidth;
    const h = window.innerHeight;
    if (opts.animate) {
      fly = { t: -0.8, x0: w / 2, y0: h + 40, x1: w / 2, y1: h * 0.62 };
      cur.x = fly.x0;
      cur.y = fly.y0;
      tipShown = false;
      tipEl.classList.add("hidden");
      setTimeout(() => {
        if (!tipShown) tipEl.classList.remove("hidden");
      }, 2600);
    } else {
      fly = null;
      cur.x = Math.min(Math.max(cur.x, 0), w) || w / 2;
      cur.y = Math.min(Math.max(cur.y, 0), h) || h * 0.62;
    }
    if (opts.openApp) openApp(opts.openApp, opts.result);

    vec.x = vec.y = 0;
    jp = null;
    if (!running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(tick);
    }
  }

  // ---------- speech bubble above the ship (apps call win.say) ----------
  function say(text, ms) {
    bubbleEl.textContent = text;
    bubbleEl.classList.remove("hidden", "os-bubble-pop");
    void bubbleEl.offsetWidth;
    bubbleEl.classList.add("os-bubble-pop");
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(hideBubble, ms || 3000);
    placeBubble();
  }

  function hideBubble() {
    clearTimeout(bubbleTimer);
    bubbleEl.classList.add("hidden");
  }

  function placeBubble() {
    if (bubbleEl.classList.contains("hidden")) return;
    const bw = bubbleEl.offsetWidth;
    const bh = bubbleEl.offsetHeight;
    const x = Math.min(Math.max(cur.x - bw / 2, 6), window.innerWidth - bw - 6);
    const y = Math.max(cur.y - bh - 18, 6);
    bubbleEl.style.transform = "translate(" + x + "px," + y + "px)";
    bubbleEl.style.setProperty("--tail", cur.x - x + "px");
  }

  // ---------- window manager ----------
  function findWin(id) {
    return wins.find((w) => w.id === id) || null;
  }

  function restack() {
    wins.forEach((w, i) => (w.el.style.zIndex = 2 + i));
    wins.forEach((w) => {
      w.tab.classList.remove("os-task-on");
      w.el.classList.remove("os-focus");
    });
    for (let i = wins.length - 1; i >= 0; i--) {
      if (!wins[i].min) {
        wins[i].tab.classList.add("os-task-on");
        wins[i].el.classList.add("os-focus");
        break;
      }
    }
  }

  function focusWin(w) {
    w.min = false;
    w.el.classList.remove("os-min");
    wins.splice(wins.indexOf(w), 1);
    wins.push(w);
    restack();
  }

  function minimizeWin(w) {
    w.min = true;
    w.el.classList.add("os-min");
    restack();
  }

  function closeWin(w) {
    const i = wins.indexOf(w);
    if (i < 0) return;
    if (w.api && typeof w.api.onClose === "function") {
      const f = w.api.onClose;
      w.api.onClose = null;
      f();
    }
    wins.splice(i, 1);
    w.el.remove();
    w.tab.remove();
    restack();
  }

  function closeAllWindows() {
    wins.slice().forEach(closeWin);
  }

  function topWin() {
    for (let i = wins.length - 1; i >= 0; i--) if (!wins[i].min) return wins[i];
    return null;
  }

  // side scrollbar for a window: shows only when the content is taller than the window.
  // The ship uses it like a mouse: double-tap an arrow to scroll a little, or double-tap
  // the track above/below the thumb to scroll a page. A finger drag on the body also works.
  function setupScrollbar(el, body) {
    const sb = el.querySelector(".os-sb");
    const track = el.querySelector(".os-sb-track");
    const thumb = el.querySelector(".os-sb-thumb");
    function upd() {
      const max = body.scrollHeight - body.clientHeight;
      if (max <= 2) {
        sb.classList.add("os-sb-off");
        return;
      }
      sb.classList.remove("os-sb-off");
      const th = track.clientHeight;
      const size = Math.max(24, (th * body.clientHeight) / body.scrollHeight);
      thumb.style.height = size + "px";
      thumb.style.transform = "translateY(" + (th - size) * (body.scrollTop / max) + "px)";
    }
    body.addEventListener("scroll", upd);
    if (window.ResizeObserver) new ResizeObserver(upd).observe(body);
    new MutationObserver(upd).observe(body, { childList: true, subtree: true, characterData: true });
    setTimeout(upd, 0);
    mark(el.querySelector(".os-sb-up"), () => body.scrollBy({ top: -60, behavior: "smooth" }));
    mark(el.querySelector(".os-sb-down"), () => body.scrollBy({ top: 60, behavior: "smooth" }));
    mark(track, () => {
      const r = thumb.getBoundingClientRect();
      const page = body.clientHeight * 0.8;
      if (cur.y < r.top) body.scrollBy({ top: -page, behavior: "smooth" });
      else if (cur.y > r.bottom) body.scrollBy({ top: page, behavior: "smooth" });
    });
  }

  function openApp(id, result, key) {
    const def = OSApps.get(id);
    if (!def) return;
    key = key || id;
    closeMenu();
    let w = findWin(key);
    if (w) {
      focusWin(w);
      return;
    }

    const top = 120 + wins.length * 22;
    const el = document.createElement("div");
    el.className = "os-window";
    el.style.top = top + "px";
    el.style.maxHeight = "calc(100% - " + (top + 210) + "px)";
    el.innerHTML =
      '<div class="os-titlebar"><span class="os-wtitle"></span>' +
      '<span class="os-wbtns"><span class="os-win-min">_</span><span class="os-win-max">&#9633;</span><span class="os-win-x">X</span></span></div>' +
      '<div class="os-win-main"><div class="os-win-body"></div>' +
      '<div class="os-sb os-sb-off"><div class="os-sb-btn os-sb-up">&#9650;</div>' +
      '<div class="os-sb-track"><div class="os-sb-thumb"></div></div>' +
      '<div class="os-sb-btn os-sb-down">&#9660;</div></div></div>';
    el.querySelector(".os-wtitle").textContent = Lang.t(def.title);
    const body = el.querySelector(".os-win-body");
    setupScrollbar(el, body);

    const tab = document.createElement("div");
    tab.className = "os-task";
    tab.textContent = Lang.t(def.title);

    w = { id: key, el: el, tab: tab, body: body, min: false };
    mark(el.querySelector(".os-win-min"), () => minimizeWin(w));
    mark(el.querySelector(".os-win-max"), () => el.classList.toggle("os-max"));
    mark(el.querySelector(".os-titlebar"), () => focusWin(w));
    mark(el.querySelector(".os-win-x"), () => closeWin(w));
    if (def.maximized) el.classList.add("os-max");
    mark(tab, () => {
      if (w.min || w !== topWin()) focusWin(w);
      else minimizeWin(w);
    });

    const api = {
      body: body,
      hot: mark,
      hold: markHold, // hold(el, fn): long press (touch) / hold the ship still (ship) on a marked element
      close: () => closeWin(w),
      say: say,
      open: openApp, // open(appId, data, key): key lets one app have several windows
      setTitle: (t) => {
        el.querySelector(".os-wtitle").textContent = t;
        tab.textContent = t;
      },
      onClose: null // an app can set this to run code when its window closes
    };
    w.api = api;
    if (def.locked) {
      body.innerHTML =
        '<div class="os-locked"><div class="os-lock">ACCESS LOCKED</div><div></div></div>';
      body.querySelector(".os-locked div:last-child").textContent = def.lockedText || "";
    } else {
      def.open(api, {
        result: result,
        fight: (id) => {
          if (bootOk()) startFight(id);
        },
        sandbox: startSandboxRun,
        raid: (id, lv) => {
          if (Difficulty.levelUnlocked(id, lv || "normal") && bootOk()) startRaidRun(id, lv || "normal");
        },
        replay: (id) => {
          if (bootOk()) startReplayRun(id);
        },
        openApp: openApp
      });
    }

    winsEl.appendChild(el);
    tasksEl.appendChild(tab);
    wins.push(w);
    restack();
  }

  function startFight(bossId) {
    running = false;
    desk.classList.add("hidden");
    closeAllWindows();
    closeMenu();
    hideBubble();
    startGalleryFight(bossId);
  }

  // Browser > Raids > ENTER: leave the desktop and start a raid
  function startRaidRun(raidId, lv) {
    running = false;
    desk.classList.add("hidden");
    closeAllWindows();
    closeMenu();
    closeConfirm();
    hideBubble();
    Difficulty.setPractice(false);
    Difficulty.select(lv || "normal");
    startRaid(raidId);
  }

  // Photo Gallery: practice the boss of a raid again (no krept, nothing unlocked)
  function startReplayRun(raidId) {
    running = false;
    desk.classList.add("hidden");
    closeAllWindows();
    closeMenu();
    closeConfirm();
    hideBubble();
    startBossReplay(raidId);
  }

  // the real PC must work (src/compat.js) before a raid or a boss fight. The sandbox zone is free.
  function bootOk() {
    if (typeof Compat === "undefined") return true;
    const b = Compat.boot();
    if (b.ok) return true;
    say("THE PC WILL NOT BOOT: " + b.problems[0] + ". FIX IT IN build.exe", 4800);
    return false;
  }

  // cmd.exe code "hot-banana": leave the desktop and open the sandbox zone
  function startSandboxRun() {
    running = false;
    desk.classList.add("hidden");
    closeAllWindows();
    closeMenu();
    hideBubble();
    startSandbox();
  }

  // ---------- gamepad ----------
  // Stick or d-pad moves the ship, A clicks, B closes the front window, Start opens the menu.
  function setPad(on) {
    if (padOn === on) return;
    padOn = on;
    desk.classList.toggle("os-pad", on);
    if (!on && ctrl === "touch" && hot) {
      hot.classList.remove("os-hover");
      hot = null;
    }
  }

  function pollPad(dt) {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null;
    for (let i = 0; i < list.length; i++) {
      if (list[i] && list[i].connected) {
        pad = list[i];
        break;
      }
    }
    if (!pad) {
      if (padOn) setPad(false);
      return;
    }
    const down = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
    let x = pad.axes[0] || 0;
    let y = pad.axes[1] || 0;
    if (down(14)) x -= 1;
    if (down(15)) x += 1;
    if (down(12)) y -= 1;
    if (down(13)) y += 1;
    const m = Math.hypot(x, y);
    const a = down(0);
    const b = down(1);
    const s = down(9);
    const wasOn = padOn;
    if ((m > 0.25 || a || b || s) && !padOn) setPad(true);
    if (m > 0.25) {
      const k = Math.min(1, m);
      cur.x += (x / m) * k * CURSOR_SPEED * dt;
      cur.y += (y / m) * k * CURSOR_SPEED * dt;
    }
    if (wasOn || ctrl !== "touch") {
      if (a && !padPrev.a) clickAtCursor();
      if (b && !padPrev.b) {
        const t = topWin();
        if (t) closeWin(t);
      }
      if (s && !padPrev.s) toggleMenu();
    }
    padPrev = { a: a, b: b, s: s };
  }

  // ---------- control mode (touch / ship) ----------
  function applyControl() {
    desk.classList.toggle("os-touch", ctrl === "touch");
    if (hot) {
      hot.classList.remove("os-hover");
      hot = null;
    }
    vec.x = vec.y = 0;
    jp = null;
    tp = null;
  }

  function setControl(mode) {
    ctrl = mode;
    try {
      localStorage.setItem(CTRL_KEY, mode);
    } catch (e) {}
    applyControl();
    buildMenu();
  }

  // ---------- Start menu ----------
  function buildMenu() {
    const th = OSTheme.get();
    menuEl.innerHTML = "";
    const head = document.createElement("div");
    head.className = "os-sm-head";
    head.textContent = th.systemName;
    menuEl.appendChild(head);

    th.startApps.forEach((id) => {
      const def = OSApps.get(id);
      if (!def) return;
      const row = document.createElement("div");
      row.className = "os-sm-row";
      const ic = th.icons.find((i) => i.app === id);
      let pic;
      if (ic) {
        pic = document.createElement("img");
        pic.src = ic.img;
        pic.alt = "";
        pic.draggable = false;
      } else {
        pic = document.createElement("i");
        pic.textContent = def.glyph || "\u25A0";
      }
      const name = document.createElement("span");
      name.textContent = Lang.t(def.title);
      row.appendChild(pic);
      row.appendChild(name);
      if (def.locked) {
        const tag = document.createElement("small");
        tag.textContent = Lang.t("LOCKED");
        row.appendChild(tag);
      }
      mark(row, () => openApp(id));
      menuEl.appendChild(row);
    });

    const line = document.createElement("div");
    line.className = "os-sm-line";
    menuEl.appendChild(line);

    const cRow = document.createElement("div");
    cRow.className = "os-sm-row";
    const cPic = document.createElement("i");
    cPic.textContent = "\u2699";
    const cName = document.createElement("span");
    cName.textContent = Lang.t("Control") + ": " + Lang.t(ctrl === "touch" ? "Touch" : "Ship");
    cRow.appendChild(cPic);
    cRow.appendChild(cName);
    mark(cRow, () => askConfirm("control"));
    menuEl.appendChild(cRow);

    // Language: tap to switch English <-> Arabic (saved). The menu and the icon names are rebuilt at once.
    const lRow = document.createElement("div");
    lRow.className = "os-sm-row";
    const lPic = document.createElement("i");
    lPic.textContent = "\u06A9";
    const lName = document.createElement("span");
    lName.textContent = Lang.t("Language") + ": " + (Lang.isAr() ? "\u0627\u0644\u0639\u0631\u0628\u064A\u0629" : "English");
    lRow.appendChild(lPic);
    lRow.appendChild(lName);
    mark(lRow, () => Lang.toggle());
    if (!Lang.deskBound) {
      Lang.deskBound = true;
      Lang.onChange(() => {
        layoutIcons();
        buildMenu();
      });
    }
    menuEl.appendChild(lRow);

    const line2 = document.createElement("div");
    line2.className = "os-sm-line";
    menuEl.appendChild(line2);

    const power = [
      ["restart", "Restart"],
      ["shutdown", "Shut Down"]
    ];
    power.forEach((p) => {
      const row = document.createElement("div");
      row.className = "os-sm-row os-sm-power";
      const pic = document.createElement("i");
      pic.textContent = p[0] === "restart" ? "\u21BB" : "\u23FB";
      const name = document.createElement("span");
      name.textContent = Lang.t(p[1]);
      row.appendChild(pic);
      row.appendChild(name);
      mark(row, () => askConfirm(p[0]));
      menuEl.appendChild(row);
    });
  }

  function openMenu() {
    menuOpen = true;
    menuEl.classList.add("os-open");
    startEl.classList.add("os-start-on");
  }

  function closeMenu() {
    menuOpen = false;
    menuEl.classList.remove("os-open");
    startEl.classList.remove("os-start-on");
  }

  function toggleMenu() {
    if (menuOpen) closeMenu();
    else openMenu();
  }

  // ---------- power: confirmation, shut down, restart ----------
  const CONFIRM_TEXT = {
    shutdown: ["Shut Down", "Turn off the computer? Anything you have open will be closed.", "Shut Down"],
    restart: ["Restart", "Restart the computer? Anything you have open will be closed.", "Restart"]
  };

  function confirmInfo(kind) {
    if (kind === "control") {
      return ctrl === "touch"
        ? ["Control mode", "Switch to SHIP mode? The joystick moves the ship and a double-tap clicks, so touching things directly stops working. Harder, made for experienced players.", "Enter"]
        : ["Control mode", "Switch to TOUCH mode? The ship and the joystick will be hidden and you tap things directly.", "Enter"];
    }
    return CONFIRM_TEXT[kind];
  }

  function askConfirm(kind) {
    closeMenu();
    confirmKind = kind;
    const t = confirmInfo(kind);
    $("osConfirmYes").classList.toggle("os-cbtn-go", kind === "control");
    $("osConfirmTitle").textContent = t[0];
    $("osConfirmText").textContent = t[1];
    $("osConfirmNo").textContent = "Cancel";
    $("osConfirmYes").textContent = t[2];
    confirmEl.classList.remove("hidden");
  }

  function closeConfirm() {
    confirmKind = null;
    confirmEl.classList.add("hidden");
  }

  mark($("osConfirmNo"), closeConfirm);
  mark($("osConfirmYes"), () => {
    const kind = confirmKind;
    closeConfirm();
    if (kind === "control") setControl(ctrl === "touch" ? "ship" : "touch");
    else powerDown(kind === "restart");
  });

  function powerDown(restart) {
    closeAllWindows();
    closeMenu();
    hideBubble();
    offEl.classList.remove("hidden");
    offEl.classList.remove("os-off-in");
    void offEl.offsetWidth;
    offEl.classList.add("os-off-in");
    powerBtn.classList.add("hidden");
    offText.textContent = restart ? "Restarting..." : "Shutting down...";
    setTimeout(() => {
      running = false;
      desk.classList.add("hidden");
      if (restart) {
        offEl.classList.add("hidden");
        startBoot();
      } else {
        offText.textContent = "";
        powerBtn.classList.remove("hidden");
      }
    }, 1600);
  }

  powerBtn.addEventListener("click", () => {
    powerBtn.classList.add("hidden");
    offEl.classList.add("hidden");
    startBoot();
  });

  // ---------- cursor + joystick ----------
  function clickAtCursor() {
    cursorEl.classList.remove("os-click");
    void cursorEl.offsetWidth;
    cursorEl.classList.add("os-click");
    if (navigator.vibrate) navigator.vibrate(15);
    // touch mode plays the click on the finger itself (src/audio.js); the ship makes it here
    if (ctrl === "ship" && typeof GHAudio !== "undefined" && !(hot && hot.closest && hot.closest(".dm"))) GHAudio.click();
    if (grab) {
      dropGrab();
      return;
    }
    if (!tipShown) {
      tipShown = true;
      tipEl.classList.add("hidden");
    }
    if (hot && hot.osClick) {
      if (hot._held && performance.now() - hot._held < 900) {
        hot._held = 0; // this tap only ended a long press
        return;
      }
      hot.osClick();
    } else {
      // a click on nothing: close the Start menu, or bring the window under the ship forward
      const w = windowAt(cur.x, cur.y);
      if (menuOpen) closeMenu();
      else if (w && w !== topWin()) focusWin(w);
    }
  }

  function joyMove(e) {
    const dx = e.clientX - jp.cx;
    const dy = e.clientY - jp.cy;
    const len = Math.hypot(dx, dy) || 1;
    const k = len > JOY_R ? JOY_R / len : 1;
    knob.style.transform =
      "translate(calc(-50% + " + dx * k + "px), calc(-50% + " + dy * k + "px))";
    vec.x = (dx * k) / JOY_R;
    vec.y = (dy * k) / JOY_R;
    if (Math.hypot(e.clientX - jp.sx, e.clientY - jp.sy) > 10) jp.far = true;
  }

  function joyReset() {
    knob.style.transform = "translate(-50%, -50%)";
    vec.x = vec.y = 0;
    jp = null;
  }

  joy.addEventListener("pointerdown", (e) => {
    joy.setPointerCapture(e.pointerId);
    const r = joy.getBoundingClientRect();
    jp = {
      id: e.pointerId,
      cx: r.left + r.width / 2,
      cy: r.top + r.height / 2,
      sx: e.clientX,
      sy: e.clientY,
      t0: performance.now(),
      far: false
    };
    joyMove(e);
  });
  joy.addEventListener("pointermove", (e) => {
    if (jp && jp.id === e.pointerId) joyMove(e);
  });
  joy.addEventListener("pointerup", (e) => {
    if (!jp || jp.id !== e.pointerId) return;
    const now = performance.now();
    const isTap = !jp.far && now - jp.t0 < TAP_MS;
    joyReset();
    if (!isTap) return;
    if (now - lastTap < DOUBLE_MS) {
      lastTap = 0;
      clickAtCursor();
    } else {
      lastTap = now;
    }
  });
  joy.addEventListener("pointercancel", joyReset);

  // TOUCH mode: a quick tap anywhere on the desktop clicks what is under the finger
  // (same targets and layers as the ship). A drag is not a tap; dragging inside a window
  // body scrolls it (the browser does that, it cancels the pointer when scrolling starts).
  let tp = null;
  desk.addEventListener("pointerdown", (e) => {
    if (ctrl !== "touch" || !e.isPrimary) return;
    if (padOn) setPad(false);
    tp = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      t: performance.now(),
      drag: false
    };
  });
  desk.addEventListener("pointermove", (e) => {
    if (ctrl !== "touch" || !tp || tp.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - tp.x, e.clientY - tp.y) > 12) tp.drag = true;
  });
  desk.addEventListener("pointerup", (e) => {
    if (ctrl !== "touch" || !tp || tp.id !== e.pointerId) return;
    const wasDrag = tp.drag;
    const long = performance.now() - tp.t > 600;
    tp = null;
    if (wasDrag || long) return;
    cur.x = e.clientX;
    cur.y = e.clientY;
    fly = null;
    hot = pickHot();
    clickAtCursor();
  });
  desk.addEventListener("pointercancel", () => {
    tp = null;
  });

  // TOUCH mode: move a window by its title bar (press and drag), move a desktop icon with a
  // long press (hold, then drag anywhere; let go over the Recycle Bin to delete the shortcut).
  desk.addEventListener("pointerdown", (e) => {
    if (ctrl !== "touch" || !e.isPrimary) return;
    dg = null;
    const t = e.target;
    if (!t || !t.closest) return;
    const tb = t.closest(".os-titlebar");
    if (tb) {
      if (t.closest(".os-wbtns")) return;
      const w = wins.filter((x) => x.el.contains(tb))[0];
      if (!w || w.el.classList.contains("os-max")) return;
      const r = w.el.getBoundingClientRect();
      dg = {
        kind: "win", id: e.pointerId, w: w, on: false,
        sx: e.clientX, sy: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top
      };
      return;
    }
    const ic = t.closest(".os-icon");
    if (ic && ic.dataset.icon && !menuOpen && !confirmKind) {
      const r = ic.getBoundingClientRect();
      const d = {
        kind: "icon", id: e.pointerId, el: ic, on: false, timer: null,
        sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY,
        ox: e.clientX - r.left, oy: e.clientY - r.top
      };
      d.timer = setTimeout(function () {
        if (dg !== d || d.on) return;
        d.on = true;
        ic.classList.add("os-dragging");
        if (tp) tp.drag = true; // it is not a tap anymore
        if (navigator.vibrate) navigator.vibrate(20);
      }, LONG_MS);
      dg = d;
    }
  });
  desk.addEventListener("pointermove", (e) => {
    if (ctrl !== "touch" || !dg || dg.id !== e.pointerId) return;
    const dist = Math.hypot(e.clientX - dg.sx, e.clientY - dg.sy);
    if (dg.kind === "win") {
      if (!dg.on) {
        if (dist < 6) return;
        dg.on = true;
        liftWin(dg.w);
        if (tp) tp.drag = true;
      }
      placeWin(dg.w, e.clientX - dg.ox, e.clientY - dg.oy);
    } else {
      if (!dg.on) {
        // moved before the long press finished: it is a swipe, not a pick-up
        if (dist > 10) {
          clearTimeout(dg.timer);
          dg = null;
        }
        return;
      }
      dg.lx = e.clientX;
      dg.ly = e.clientY;
      moveIcon(dg.el, e.clientX - dg.ox, e.clientY - dg.oy);
      if (binEl) binEl.classList.toggle("os-bin-over", overBin(e.clientX, e.clientY));
    }
  });
  function endDrag(e) {
    if (!dg || (e && dg.id !== e.pointerId)) return;
    const d = dg;
    dg = null;
    if (d.timer) clearTimeout(d.timer);
    const up = e && e.type === "pointerup";
    if (d.kind === "icon" && d.on) dropIcon(d.el, up ? e.clientX : d.lx, up ? e.clientY : d.ly);
  }
  desk.addEventListener("pointerup", endDrag);
  desk.addEventListener("pointercancel", endDrag);
  // no browser pop-up menu on a long press (image menu, text selection), except inside text fields
  desk.addEventListener("contextmenu", (e) => {
    if (!(e.target.closest && e.target.closest("input, textarea"))) e.preventDefault();
  });

  function inside(r, slop) {
    return (
      cur.x >= r.left - slop && cur.x <= r.right + slop &&
      cur.y >= r.top - slop && cur.y <= r.bottom + slop
    );
  }

  // smallest target under the ship (small buttons win over the big areas around them)
  function smallest(list) {
    let best = null;
    let bestArea = Infinity;
    list.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      if (inside(r, HOT_SLOP)) {
        const area = r.width * r.height;
        if (area < bestArea) {
          best = el;
          bestArea = area;
        }
      }
    });
    return best;
  }

  function windowAt(x, y) {
    for (let i = wins.length - 1; i >= 0; i--) {
      if (wins[i].min) continue;
      const r = wins[i].el.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return wins[i];
    }
    return null;
  }

  // Which target is the ship over? Layers, top first:
  // confirmation box > Start menu > taskbar > windows (front to back) > desktop icons
  function pickHot() {
    if (confirmKind) return smallest(confirmEl.querySelectorAll(".os-hot"));
    if (menuOpen) {
      const m = smallest(menuEl.querySelectorAll(".os-hot"));
      if (m) return m;
    }
    const bar = smallest([startEl].concat(Array.from(tasksEl.querySelectorAll(".os-hot"))));
    if (bar) return bar;
    const w = windowAt(cur.x, cur.y);
    if (w) return smallest(w.el.querySelectorAll(".os-hot")) || (w.el.osClick ? w.el : null);
    return smallest(iconsEl.querySelectorAll(".os-hot"));
  }

  function findHot() {
    const best = pickHot();
    if (best !== hot) {
      if (hot) hot.classList.remove("os-hover");
      if (best) best.classList.add("os-hover");
      hot = best;
    }
  }

  function tick(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const w = window.innerWidth;
    const h = window.innerHeight;

    if (fly) {
      fly.t += dt;
      if (fly.t >= 0) {
        const k = Math.min(1, fly.t / 0.9);
        const e = 1 - Math.pow(1 - k, 3);
        cur.x = fly.x0 + (fly.x1 - fly.x0) * e;
        cur.y = fly.y0 + (fly.y1 - fly.y0) * e;
        if (k >= 1) fly = null;
      }
    } else if (jp && (jp.far || performance.now() - jp.t0 > HOLD_MS)) {
      cur.x += vec.x * CURSOR_SPEED * dt;
      cur.y += vec.y * CURSOR_SPEED * dt;
    }
    if (!fly) pollPad(dt);
    cur.x = Math.min(Math.max(cur.x, 0), w);
    cur.y = Math.min(Math.max(cur.y, 0), h);
    cursorEl.style.transform = "translate(" + (cur.x - 18) + "px," + (cur.y - 6) + "px)";
    placeBubble();

    if (ctrl !== "touch" || padOn) findHot();
    if (grab) moveGrab();
    else if (ctrl === "ship" && jp && !jp.far && !jp.grabbed && performance.now() - jp.t0 > GRAB_MS && tryGrab()) jp.grabbed = true;
    clockT += dt;
    if (clockT > 20) {
      clockT = 0;
      updateClock();
    }
    requestAnimationFrame(tick);
  }

  // ---------- entry points ----------
  function init() {
    if (typeof OSExtras !== "undefined") {
      OSExtras.on(function () {
        desk.classList.remove("os-reveal");
        layoutIcons();
      });
    }
    if (typeof RecycleBin !== "undefined") {
      RecycleBin.on(function () {
        desk.classList.remove("os-reveal");
        layoutIcons();
      });
    }
    if (completed()) startBoot();
  }

  init();
  return { boot: startBoot, showDesktop: showDesktop, completed: completed };
})();
