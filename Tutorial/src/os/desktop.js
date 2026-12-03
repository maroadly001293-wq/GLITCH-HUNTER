// ===== glitch.OS : terminal boot + desktop =====
// Flow: terminal asks for ENTER -> fake loading (theme.bootSeconds) -> startup sound -> desktop.
// The player's ship is the mouse cursor. Move it with the joystick; to click, stop on
// something and double-tap the joystick. Look and sound come from theme.js.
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
  const win = $("osWindow");
  const winTitle = $("osWinTitle");
  const winBody = $("osWinBody");
  const tasksEl = $("osTasks");
  const clockEl = $("osClock");
  const startEl = $("osStart");
  const joy = $("osJoy");
  const knob = $("osKnob");
  const cursorEl = $("osCursor");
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
  function buildDesktop() {
    const th = OSTheme.get();
    Object.keys(th.colors).forEach((k) => desk.style.setProperty(k, th.colors[k]));
    wall.className = "os-wallpaper " + th.wallpaper;
    iconsEl.innerHTML = "";
    th.icons.forEach((ic) => {
      const el = document.createElement("div");
      el.className = "os-icon os-hot";
      el.dataset.app = ic.app;
      el.dataset.title = ic.label;
      const img = document.createElement("img");
      img.src = ic.img;
      img.alt = "";
      img.draggable = false;
      const label = document.createElement("span");
      label.textContent = ic.label;
      el.appendChild(img);
      el.appendChild(label);
      iconsEl.appendChild(el);
    });
    startEl.textContent = th.systemName.split(".")[0];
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
  }

  function showDesktop(opts) {
    opts = opts || {};
    hideGameLayers();
    boot.classList.add("hidden");
    buildDesktop();
    drawCursor();
    closeWin();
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

  // ---------- windows / apps ----------
  function openApp(app, result) {
    winBody.innerHTML = "";
    if (app === "gallery") {
      winTitle.textContent = "Photo Gallery";
      buildGallery(result);
    } else {
      winTitle.textContent = "Locked";
      winBody.innerHTML =
        '<div class="os-locked"><div class="os-lock">ACCESS LOCKED</div><div>This app is not available yet.</div></div>';
    }
    win.classList.remove("hidden");
    tasksEl.innerHTML = "";
    const t = document.createElement("div");
    t.className = "os-task";
    t.textContent = winTitle.textContent;
    tasksEl.appendChild(t);
  }

  function closeWin() {
    win.classList.add("hidden");
    tasksEl.innerHTML = "";
  }

  function buildGallery(result) {
    const id = BossRegistry.list()[0];
    const def = id && BossRegistry.get(id);
    if (!def) {
      winBody.textContent = "No photos yet.";
      return;
    }

    if (result) {
      const r = document.createElement("div");
      r.className = "os-result";
      r.innerHTML =
        "<b>TARGET ELIMINATED</b>" +
        "<div>TIME " + GalleryScores.fmtTime(result.time) +
        (result.newTime ? '  <em>NEW RECORD!</em>' : "") + "</div>" +
        "<div>DAMAGE " + result.damage + "%" +
        (result.newDamage ? '  <em>NEW RECORD!</em>' : "") + "</div>";
      winBody.appendChild(r);
    }

    const best = GalleryScores.get(id);
    const card = document.createElement("div");
    card.className = "os-photo os-hot";
    card.dataset.act = "fight";
    card.dataset.boss = id;

    const frame = document.createElement("div");
    frame.className = "os-photo-img";
    const sp = getBossSprites(def)[0];
    const cv = document.createElement("canvas");
    cv.width = 110;
    cv.height = Math.round((110 * sp.height) / sp.width);
    const g = cv.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.drawImage(sp, 0, 0, cv.width, cv.height);
    frame.appendChild(cv);

    const info = document.createElement("div");
    info.className = "os-photo-info";
    info.innerHTML =
      "<b>" + def.name + "</b>" +
      "<div>" + (best
        ? "BEST TIME " + GalleryScores.fmtTime(best.bestTime) +
          "<br>LEAST DAMAGE " + best.bestDamage + "%"
        : "NO RECORD YET") + "</div>" +
      "<small>DOUBLE-TAP TO FIGHT</small>";
    card.appendChild(frame);
    card.appendChild(info);
    winBody.appendChild(card);
  }

  function activate(el) {
    if (el.dataset.app) {
      openApp(el.dataset.app);
    } else if (el.dataset.act === "close") {
      closeWin();
    } else if (el.dataset.act === "fight") {
      running = false;
      desk.classList.add("hidden");
      closeWin();
      startGalleryFight(el.dataset.boss);
    }
  }

  // ---------- cursor + joystick ----------
  function clickAtCursor() {
    cursorEl.classList.remove("os-click");
    void cursorEl.offsetWidth;
    cursorEl.classList.add("os-click");
    if (navigator.vibrate) navigator.vibrate(15);
    if (hot) {
      if (!tipShown) {
        tipShown = true;
        tipEl.classList.add("hidden");
      }
      activate(hot);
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

  function findHot() {
    const list = win.classList.contains("hidden")
      ? iconsEl.querySelectorAll(".os-hot")
      : win.querySelectorAll(".os-hot");
    let best = null;
    let bestArea = Infinity;
    list.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (
        cur.x >= r.left - HOT_SLOP && cur.x <= r.right + HOT_SLOP &&
        cur.y >= r.top - HOT_SLOP && cur.y <= r.bottom + HOT_SLOP
      ) {
        const area = r.width * r.height;
        if (area < bestArea) {
          best = el;
          bestArea = area;
        }
      }
    });
    if (best !== hot) {
      if (hot) hot.classList.remove("os-hover");
      if (best) best.classList.add("os-hover");
      hot = best;
    }
  }
  // the window close button is a target too
  $("osWinClose").classList.add("os-hot");
  $("osWinClose").dataset.act = "close";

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
    cur.x = Math.min(Math.max(cur.x, 0), w);
    cur.y = Math.min(Math.max(cur.y, 0), h);
    cursorEl.style.transform = "translate(" + (cur.x - 18) + "px," + (cur.y - 6) + "px)";

    findHot();
    clockT += dt;
    if (clockT > 20) {
      clockT = 0;
      updateClock();
    }
    requestAnimationFrame(tick);
  }

  // ---------- entry points ----------
  function init() {
    if (completed()) startBoot();
  }

  init();
  return { boot: startBoot, showDesktop: showDesktop, completed: completed };
})();
