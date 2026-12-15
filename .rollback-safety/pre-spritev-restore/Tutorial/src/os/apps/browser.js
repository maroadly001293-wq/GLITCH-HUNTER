// Browser: glitch.net. A fake browser inside glitch.OS (no real internet).
// Pages are listed in SITES below. To add a page: add one entry to SITES (and its build function).
//   id       : the address, shown as glitch://<id>
//   title    : name shown in the hints and on tiles
//   words    : extra words that make the hint appear while typing (search keywords)
//   secret   : true = never shown as a hint; opens only when typed exactly (Enter)
//   build(page, b) : fills the page. b.go(id) navigates, b.hot(el, fn) makes el tappable,
//                    b.el(tag, cls, text) creates an element, b.settings / b.saveSettings, b.root,
//                    b.onLeave(fn) = fn runs when the player leaves this page (stop timers, games, listeners)
// Navigation always shows a short loading screen: ~2 s the first time, fast when the page is cached.
// BrowserNotify (bottom of this file's top) is how the rest of the game can send a notification:
//   BrowserNotify.push("New raid unlocked")  ->  bell badge + pop-up + Notifications page.

const BrowserNotify = (function () {
  const KEY = "glitchHunterNotifs";
  let items = [];
  const listeners = [];
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (Array.isArray(raw)) items = raw.filter((x) => x && typeof x.text === "string").slice(0, 30);
  } catch (e) {}

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch (e) {}
  }
  function fire(item) {
    listeners.slice().forEach((fn) => {
      try {
        fn(item);
      } catch (e) {}
    });
  }
  return {
    push(text) {
      const item = { text: String(text), time: Date.now(), read: false };
      items.unshift(item);
      items = items.slice(0, 30);
      save();
      fire(item);
    },
    list() {
      return items.slice();
    },
    unread() {
      return items.filter((x) => !x.read).length;
    },
    markRead() {
      items.forEach((x) => (x.read = true));
      save();
      fire(null);
    },
    clear() {
      items = [];
      save();
      fire(null);
    },
    on(fn) {
      listeners.push(fn);
    },
    off(fn) {
      const i = listeners.indexOf(fn);
      if (i !== -1) listeners.splice(i, 1);
    }
  };
})();

// k3: one raid card (inside its chapter)
const RaidsOpen = {};
// ---------------- raid cards: chains (locked), the explosion (first time open), 3 difficulties (l1) ----------------
const RaidSel = {}; // difficulty chosen for each raid (this session)

// two crossing steel chains + three padlocks, stretched over the card
function raidChainSvg() {
  let s = '<svg viewBox="0 0 300 130" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="130" fill="rgba(0,0,0,.6)"/>';
  const chain = function (x1, y1, x2, y2) {
    const n = 15;
    const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    let o = "";
    for (let i = 0; i <= n; i++) {
      const x = (x1 + ((x2 - x1) * i) / n).toFixed(1);
      const y = (y1 + ((y2 - y1) * i) / n).toFixed(1);
      const wide = i % 2 === 0;
      o += '<ellipse cx="' + x + '" cy="' + y + '" rx="' + (wide ? 9 : 5) + '" ry="' + (wide ? 5 : 9) + '" transform="rotate(' + ang.toFixed(1) + " " + x + " " + y + ')" fill="none" stroke="#2a3138" stroke-width="5.5"/>';
      o += '<ellipse cx="' + x + '" cy="' + y + '" rx="' + (wide ? 9 : 5) + '" ry="' + (wide ? 5 : 9) + '" transform="rotate(' + ang.toFixed(1) + " " + x + " " + y + ')" fill="none" stroke="#9aa7b3" stroke-width="3"/>';
    }
    return o;
  };
  const lock = function (cx, cy) {
    return (
      '<path d="M' + (cx - 7) + " " + (cy - 3) + "v-8a7 7 0 0 1 14 0v8" + '" fill="none" stroke="#2a3138" stroke-width="6"/>' +
      '<path d="M' + (cx - 7) + " " + (cy - 3) + "v-8a7 7 0 0 1 14 0v8" + '" fill="none" stroke="#c3ccd4" stroke-width="3"/>' +
      '<rect x="' + (cx - 12) + '" y="' + (cy - 4) + '" width="24" height="19" rx="3" fill="#c9a227" stroke="#2a2208" stroke-width="2"/>' +
      '<circle cx="' + cx + '" cy="' + (cy + 4.5) + '" r="2.6" fill="#2a2208"/><rect x="' + (cx - 1) + '" y="' + (cy + 5) + '" width="2" height="6" fill="#2a2208"/>'
    );
  };
  s += chain(-5, 8, 305, 122) + chain(-5, 122, 305, 8) + chain(-5, 65, 305, 65);
  s += lock(60, 55) + lock(150, 55) + lock(240, 55);
  return s + "</svg>";
}

// the chains explode: shake, flash, steel pieces fly out, then the card is free
function breakRaidChains(card, over, id) {
  Difficulty.markSeen(id);
  over.classList.add("br-rattle");
  setTimeout(function () {
    Difficulty.sfxBreak();
    try {
      if (navigator.vibrate) navigator.vibrate([70, 30, 140]);
    } catch (e) {}
    const flash = document.createElement("div");
    flash.className = "br-flash";
    card.appendChild(flash);
    try {
      flash.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 520 }).onfinish = function () {
        flash.remove();
      };
    } catch (e) {
      flash.remove();
    }
    const w = card.clientWidth || 280;
    const h = card.clientHeight || 150;
    for (let i = 0; i < 26; i++) {
      const p = document.createElement("div");
      p.className = "br-piece";
      p.style.left = Math.round(w * (0.1 + Math.random() * 0.8)) + "px";
      p.style.top = Math.round(h * (0.15 + Math.random() * 0.7)) + "px";
      card.appendChild(p);
      const dx = (Math.random() - 0.5) * 420;
      const dy = (Math.random() - 0.5) * 300;
      try {
        p.animate(
          [
            { transform: "translate(0,0) rotate(0deg)", opacity: 1 },
            { transform: "translate(" + dx + "px," + dy + "px) rotate(" + (Math.random() * 720 - 360) + "deg)", opacity: 0 }
          ],
          { duration: 650 + Math.random() * 450, easing: "cubic-bezier(.1,.7,.3,1)" }
        ).onfinish = function () {
          p.remove();
        };
      } catch (e) {
        p.remove();
      }
    }
    over.remove();
    card.classList.remove("br-raid-hold");
  }, 1100);
}

function buildRaidCard(parent, r, b) {
  const open = Difficulty.raidUnlocked(r.id);
  const breaking = open && Difficulty.needsBreak(r.id);
  const c = b.el("div", "br-card br-raid" + (open && !breaking ? "" : " br-raid-hold"));
  const inner = b.el("div", "br-raid-in");
  inner.appendChild(b.el("b", "", "Stage " + r.stage + " - " + r.stageName));
  inner.appendChild(b.el("div", "", "Map: " + r.mapName));
  inner.appendChild(b.el("small", "br-dim", (r.blurb ? r.blurb : r.survival ? "SURVIVAL: stay alive for " + Math.round(r.duration / 60) + " minutes. " + (r.boss ? "Then the boss: " + (r.bossName || r.boss) + "." : "The boss is coming soon.") : r.boss ? "Waves 1-" + r.lastWave + " + boss: " + (r.bossName || r.boss) + "." : "Waves 1-" + r.lastWave + " are open. The boss is coming soon.")));
  c.appendChild(inner);

  if (!open) {
    // locked: chained shut until the raid before it is finished
    const prev = Difficulty.raidUnlocked(r.id) ? null : Raid.list().filter((x) => x.chapter === r.chapter && x.stage === r.stage - 1)[0];
    inner.appendChild(b.el("div", "br-lockline", "LOCKED - finish " + (prev ? "Stage " + prev.stage + " (" + prev.stageName + ")" : "the raid before it") + " first"));
    const over = b.el("div", "br-chains br-rattle-soft");
    over.innerHTML = raidChainSvg();
    c.appendChild(over);
    parent.appendChild(c);
    return;
  }

  // The chapter-ending boss is intentionally NORMAL-only: no HARD/HACKER selectors or extra challenge modes.
  if (r.finalOnly) {
    inner.appendChild(b.el("div", "br-final-only", "FINAL ENCOUNTER — NORMAL ONLY"));
    const goFinal = b.el("div", "br-btn br-final-go", "ENTER FINAL RAID");
    b.hot(goFinal, function () { b.startRaid(r.id, "normal"); });
    inner.appendChild(goFinal);
    parent.appendChild(c);
    if (breaking) {
      const over = b.el("div", "br-chains");
      over.innerHTML = raidChainSvg();
      c.appendChild(over);
      breakRaidChains(c, over, r.id);
    }
    return;
  }

  // difficulty buttons
  let sel = RaidSel[r.id];
  if (!sel || !Difficulty.levelUnlocked(r.id, sel)) sel = "normal";
  const info = b.el("small", "br-dim", "");
  const showInfo = function (lv) {
    const L = Difficulty.info(lv);
    info.textContent = "Enemy and boss health x" + L.hp + "  |  krept x" + L.pay + "  |  damage to you x" + L.dmg + "  |  enemies faster x" + L.spd;
  };
  showInfo(sel);
  const row = b.el("div", "br-row br-diff");
  Difficulty.ORDER.forEach(function (lv) {
    const L = Difficulty.info(lv);
    const ok = Difficulty.levelUnlocked(r.id, lv);
    const done = Difficulty.done(r.id, lv);
    const btn = b.el("div", "br-btn br-dbtn" + (lv === sel ? " br-on" : "") + (ok ? "" : " br-off"), (ok ? "" : "\uD83D\uDD12 ") + L.name + (done ? " \u2713" : ""));
    b.hot(btn, function () {
      if (!ok) {
        info.textContent = L.name + " is locked: finish " + (lv === "hard" ? "NORMAL" : "HARD") + " first.";
        return;
      }
      RaidSel[r.id] = lv;
      b.reload(true);
    });
    row.appendChild(btn);
  });
  inner.appendChild(row);
  inner.appendChild(info);
  const go = b.el("div", "br-btn", "ENTER RAID" + (sel === "normal" ? "" : " - " + Difficulty.info(sel).name));
  b.hot(go, function () {
    b.startRaid(r.id, sel);
  });
  inner.appendChild(go);
  inner.appendChild(b.el("small", "br-dim", Difficulty.done(r.id, "normal") ? "" : "Finish it on any difficulty to open the next raid."));
  parent.appendChild(c);

  if (breaking) {
    // first time this raid is open: the chains are still on it, then they explode
    const over = b.el("div", "br-chains");
    over.innerHTML = raidChainSvg();
    c.appendChild(over);
    breakRaidChains(c, over, r.id);
  }
}


const BrowserSites = [
  {
    id: "home",
    title: "Home",
    words: ["main", "start", "welcome", "glitch.net"],
    build(page, b) {
      const logo = b.el("div", "br-logo", "glitch.net");
      page.appendChild(logo);
      page.appendChild(b.el("div", "br-sub", "Your way into the net"));
      page.appendChild(b.el("div", "br-note", "Type a page name in the address bar, or tap one:"));
      const grid = b.el("div", "br-tiles");
      BrowserSites.forEach((s) => {
        if (s.secret || s.id === "home") return;
        const t = b.el("div", "br-tile");
        t.appendChild(b.el("b", "", s.title));
        t.appendChild(b.el("small", "", "glitch://" + s.id));
        b.hot(t, () => b.go(s.id));
        grid.appendChild(t);
      });
      page.appendChild(grid);
    }
  },
  {
    id: "store",
    title: "Store",
    words: ["shop", "parts", "buy", "hardware", "krept", "ram", "cpu", "gpu"],
    build(page, b) {
      Store.buildPage(page, b);
    }
  },
  {
    id: "raids",
    title: "Raids",
    words: ["raid", "missions", "map", "maps", "chrome", "play", "mission", "gameplay"],
    build(page, b) {
      page.appendChild(b.el("div", "br-h", "Raid center"));
      if (typeof Compat !== "undefined") {
        const bt = Compat.boot();
        if (!bt.ok) {
          const w = b.el("div", "br-card st-nofit-card");
          w.appendChild(b.el("b", "", "YOUR PC WILL NOT BOOT"));
          bt.problems.slice(0, 3).forEach((pr) => w.appendChild(b.el("small", "br-dim", pr)));
          w.appendChild(b.el("small", "br-dim", "Fix it in My Computer > build.exe before entering a raid."));
          page.appendChild(w);
        }
      }
      const raids = typeof Raid !== "undefined" ? Raid.list() : [];
      if (!raids.length) {
        page.appendChild(b.el("div", "br-card br-dim", "No raids are open yet."));
        return;
      }
      // k3: the raids are wrapped in their chapter (tap the chapter to open it)
      const chapters = {};
      raids.forEach((r) => {
        (chapters[r.chapter] = chapters[r.chapter] || { name: r.chapterName, list: [] }).list.push(r);
      });
      Object.keys(chapters)
        .map(Number)
        .sort((x, y) => x - y)
        .forEach((n) => {
          const ch = chapters[n];
          const open = !!RaidsOpen[n];
          const wrap = b.el("div", "br-card br-chap");
          const head = b.el("div", "br-chap-h", (open ? "v " : "> ") + "Chapter " + n + ": " + ch.name);
          wrap.appendChild(head);
          wrap.appendChild(b.el("small", "br-dim", ch.list.length + " raids" + (open ? "" : "  -  tap to open")));
          b.hot(head, () => {
            RaidsOpen[n] = !RaidsOpen[n];
            b.reload(true);
          });
          if (open) {
            ch.list.forEach((r) => buildRaidCard(wrap, r, b));
            wrap.appendChild(b.el("div", "br-soon", "Coming soon"));
          }
          page.appendChild(wrap);
        });
      // more chapters will come
      page.appendChild(b.el("div", "br-soon", "Coming soon"));
    }
  },
  {
    id: "notifications",
    title: "Notifications",
    words: ["alerts", "bell", "messages", "inbox", "news"],
    build(page, b) {
      page.appendChild(b.el("div", "br-h", "Notifications"));
      const list = BrowserNotify.list();
      if (!list.length) {
        page.appendChild(b.el("div", "br-card br-dim", "Nothing yet. Alerts from the game will show up here."));
        return;
      }
      list.forEach((n) => {
        const c = b.el("div", "br-card");
        c.appendChild(b.el("div", "", n.text));
        c.appendChild(b.el("small", "br-dim", b.ago(n.time)));
        page.appendChild(c);
      });
      const clr = b.el("div", "br-btn", "Clear all");
      b.hot(clr, () => {
        BrowserNotify.clear();
        b.reload(true);
      });
      page.appendChild(clr);
    }
  },
  {
    id: "settings",
    title: "Settings",
    words: ["theme", "options", "dark", "white", "light", "cache", "popup", "sound", "sfx", "mute", "volume", "music"],
    build(page, b) {
      page.appendChild(b.el("div", "br-h", "Settings"));

      const t = b.el("div", "br-card");
      t.appendChild(b.el("div", "", "Theme"));
      const row = b.el("div", "br-row");
      [["dark", "Dark"], ["light", "White"]].forEach((o) => {
        const btn = b.el("div", "br-btn" + (b.settings.theme === o[0] ? " br-on" : ""), o[1]);
        b.hot(btn, () => {
          b.settings.theme = o[0];
          b.saveSettings();
          b.reload(true);
        });
        row.appendChild(btn);
      });
      t.appendChild(row);
      page.appendChild(t);

      const p = b.el("div", "br-card");
      p.appendChild(b.el("div", "", "Pop-up notifications"));
      const pb = b.el("div", "br-btn" + (b.settings.popups ? " br-on" : ""), b.settings.popups ? "On" : "Off");
      b.hot(pb, () => {
        b.settings.popups = !b.settings.popups;
        b.saveSettings();
        b.reload(true);
      });
      p.appendChild(pb);
      page.appendChild(p);

      if (typeof GHAudio !== "undefined") {
        const sd = b.el("div", "br-card");
        sd.appendChild(b.el("div", "", "Sound effects"));
        const sb = b.el("div", "br-btn" + (GHAudio.isOn() ? " br-on" : ""), GHAudio.isOn() ? "On" : "Off");
        b.hot(sb, () => {
          GHAudio.setOn(!GHAudio.isOn());
          b.reload(true);
        });
        sd.appendChild(sb);
        page.appendChild(sd);
      }

      if (typeof Music !== "undefined") {
        const md = b.el("div", "br-card");
        md.appendChild(b.el("div", "", "Music"));
        const mb = b.el("div", "br-btn" + (Music.isOn() ? " br-on" : ""), Music.isOn() ? "On" : "Off");
        b.hot(mb, () => {
          Music.setOn(!Music.isOn());
          b.reload(true);
        });
        md.appendChild(mb);
        page.appendChild(md);
      }

      const c = b.el("div", "br-card");
      c.appendChild(b.el("div", "", "Cache"));
      c.appendChild(b.el("small", "br-dim", "Visited pages open faster. Clearing the cache makes them load slowly again."));
      const cb = b.el("div", "br-btn", "Clear cache");
      b.hot(cb, () => {
        b.clearCache();
        cb.textContent = "Cache cleared";
      });
      c.appendChild(cb);
      page.appendChild(c);
    }
  }
];

OSApps.register({
  id: "browser",
  title: "Browser",
  maximized: true,
  open(win, ctx) {
    const SKEY = "glitchHunterBrowser";
    const settings = { theme: "dark", popups: true };
    try {
      const raw = JSON.parse(localStorage.getItem(SKEY) || "{}");
      if (raw.theme === "light" || raw.theme === "dark") settings.theme = raw.theme;
      if (typeof raw.popups === "boolean") settings.popups = raw.popups;
    } catch (e) {}
    function saveSettings() {
      try {
        localStorage.setItem(SKEY, JSON.stringify(settings));
      } catch (e) {}
    }

    function el(tag, cls, text) {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    }
    function ago(t) {
      const s = Math.max(0, Math.round((Date.now() - t) / 1000));
      if (s < 60) return "just now";
      if (s < 3600) return Math.round(s / 60) + " min ago";
      if (s < 86400) return Math.round(s / 3600) + " h ago";
      return Math.round(s / 86400) + " d ago";
    }

    // ---------- layout ----------
    const root = el("div", "br");
    const bar = el("div", "br-bar");
    const bBack = el("div", "br-nav", "\u25C0");
    const bFwd = el("div", "br-nav", "\u25B6");
    const bReload = el("div", "br-nav", "\u21BB");
    const addr = el("div", "br-addr");
    const lock = el("span", "br-lock", "glitch://");
    const input = document.createElement("input");
    input.type = "text";
    input.className = "br-input";
    input.placeholder = "type a page name";
    input.setAttribute("autocapitalize", "off");
    input.setAttribute("autocomplete", "off");
    input.setAttribute("autocorrect", "off");
    input.setAttribute("spellcheck", "false");
    input.setAttribute("enterkeyhint", "go");
    addr.appendChild(lock);
    addr.appendChild(input);
    const bBell = el("div", "br-nav br-bell", "\uD83D\uDD14");
    const badge = el("span", "br-badge", "");
    bBell.appendChild(badge);
    bar.appendChild(bBack);
    bar.appendChild(bFwd);
    bar.appendChild(bReload);
    bar.appendChild(addr);
    bar.appendChild(bBell);

    const hintsEl = el("div", "br-hints");
    const toast = el("div", "br-toast");
    const view = el("div", "br-view");
    root.appendChild(bar);
    root.appendChild(hintsEl);
    root.appendChild(toast);
    root.appendChild(view);
    win.body.appendChild(root);

    // ---------- state ----------
    const hist = [];
    let idx = -1;
    let current = null; // site id on screen
    let loadTimer = null;
    let loadToken = 0;
    let loading = false;
    const cached = {};
    let closed = false;
    let leaveFn = null; // set by a page through b.onLeave: cleanup when the page is left

    function runLeave() {
      if (!leaveFn) return;
      const f = leaveFn;
      leaveFn = null;
      try {
        f();
      } catch (e) {}
    }

    function applyTheme() {
      root.classList.toggle("br-light", settings.theme === "light");
    }
    applyTheme();

    function find(text) {
      let q = String(text || "").trim().toLowerCase();
      q = q.replace(/^glitch:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
      if (!q) return null;
      return BrowserSites.filter((s) => s.id === q || s.title.toLowerCase() === q)[0] || null;
    }

    function hintsFor(text) {
      const q = String(text || "").trim().toLowerCase().replace(/^glitch:\/\//, "");
      const list = BrowserSites.filter((s) => !s.secret);
      if (!q) return list;
      const starts = [];
      const has = [];
      list.forEach((s) => {
        const hay = [s.id, s.title.toLowerCase()].concat(s.words || []);
        if (hay.some((w) => w.indexOf(q) === 0)) starts.push(s);
        else if (hay.some((w) => w.indexOf(q) !== -1)) has.push(s);
      });
      return starts.concat(has);
    }

    function showHints() {
      hintsEl.innerHTML = "";
      const list = hintsFor(input.value);
      if (!list.length) {
        hintsEl.classList.remove("br-open");
        return;
      }
      list.forEach((s) => {
        const row = el("div", "br-hint");
        row.appendChild(el("b", "", s.title));
        row.appendChild(el("small", "", "glitch://" + s.id));
        win.hot(row, () => {
          input.blur();
          go(s.id);
        });
        hintsEl.appendChild(row);
      });
      hintsEl.classList.add("br-open");
    }
    function hideHints() {
      hintsEl.classList.remove("br-open");
    }

    function updateBadge() {
      const n = BrowserNotify.unread();
      badge.textContent = n > 9 ? "9+" : String(n);
      badge.style.display = n ? "block" : "none";
    }

    function updateNav() {
      bBack.classList.toggle("br-off", idx <= 0);
      bFwd.classList.toggle("br-off", idx >= hist.length - 1);
      bReload.textContent = loading ? "\u2715" : "\u21BB";
    }

    function setAddress(id) {
      input.value = id || "";
    }

    // ---------- loading screen ----------
    function renderLoading(id, dur) {
      view.innerHTML = "";
      const box = el("div", "br-loading");
      box.appendChild(el("div", "br-ltitle", "glitch.net"));
      const msg = el("div", "br-lmsg", "");
      const track = el("div", "br-track");
      const fill = el("div", "br-fill");
      track.appendChild(fill);
      box.appendChild(msg);
      box.appendChild(track);
      box.appendChild(el("small", "br-dim", "glitch://" + id));
      view.appendChild(box);
      const t0 = performance.now();
      function step() {
        const p = Math.min(1, (performance.now() - t0) / dur);
        // fast, then a short stall near the end, like a real page
        const shown = p < 0.6 ? (p / 0.6) * 0.55 : p < 0.78 ? 0.55 + (p - 0.6) * 0.25 : 0.595 + ((p - 0.78) / 0.22) * 0.405;
        fill.style.width = Math.round(shown * 100) + "%";
        msg.textContent = p < 0.3 ? "Finding glitch://" + id + " ..." : p < 0.7 ? "Connecting ..." : "Downloading page ...";
        return p;
      }
      step();
      return step;
    }

    function stopLoading() {
      if (loadTimer) clearInterval(loadTimer);
      loadTimer = null;
      loading = false;
      loadToken++;
    }

    function showPage(site) {
      current = site.id;
      view.innerHTML = "";
      const page = el("div", "br-page");
      site.build(page, api);
      view.appendChild(page);
      setAddress(site.id);
      if (site.id === "notifications") BrowserNotify.markRead();
      updateBadge();
      updateNav();
    }

    function show404(text) {
      current = null;
      view.innerHTML = "";
      const page = el("div", "br-page");
      page.appendChild(el("div", "br-404", "404"));
      page.appendChild(el("div", "br-h", "Page corrupted"));
      const card = el("div", "br-card br-dim");
      card.textContent = "glitch://" + text + " does not exist. Try one of these:";
      page.appendChild(card);
      const grid = el("div", "br-tiles");
      BrowserSites.forEach((s) => {
        if (s.secret) return;
        const t = el("div", "br-tile");
        t.appendChild(el("b", "", s.title));
        t.appendChild(el("small", "", "glitch://" + s.id));
        win.hot(t, () => go(s.id));
        grid.appendChild(t);
      });
      page.appendChild(grid);
      view.appendChild(page);
      setAddress(text);
      updateNav();
    }

    // load(target): target is a site, or a text that matches no page (404)
    function load(site, text, fast) {
      runLeave();
      stopLoading();
      loading = true;
      const token = ++loadToken;
      const id = site ? site.id : text;
      const dur = fast ? 450 : site && cached[site.id] ? 500 : 1500 + Math.round(Math.random() * 1000);
      const step = renderLoading(id, dur);
      setAddress(id);
      updateNav();
      loadTimer = setInterval(function () {
        if (token !== loadToken || closed) return;
        if (step() >= 1) {
          stopLoading();
          if (site) {
            cached[site.id] = true;
            showPage(site);
          } else show404(text);
        }
      }, 50);
    }

    function go(text) {
      hideHints();
      const site = typeof text === "string" ? find(text) : text;
      const label = String(text).trim().replace(/^glitch:\/\//, "") || "home";
      // new place: cut the forward history, then add it
      hist.length = idx + 1;
      hist.push(site ? site.id : "?" + label);
      idx = hist.length - 1;
      load(site, label, false);
    }

    function goHistory(i) {
      if (i < 0 || i >= hist.length) return;
      idx = i;
      const entry = hist[idx];
      if (entry.charAt(0) === "?") load(null, entry.slice(1), true);
      else load(find(entry), entry, true);
    }

    function reload(fast) {
      if (idx < 0) return;
      const entry = hist[idx];
      if (entry.charAt(0) === "?") load(null, entry.slice(1), fast !== false);
      else load(find(entry), entry, fast !== false);
    }

    function clearCache() {
      Object.keys(cached).forEach((k) => delete cached[k]);
    }

    function submit() {
      const text = input.value.trim();
      input.blur();
      hideHints();
      if (!text) return;
      const exact = find(text);
      if (exact) return go(exact);
      const hints = hintsFor(text);
      if (hints.length) return go(hints[0]);
      go(text.toLowerCase().replace(/^glitch:\/\//, ""));
    }

    const api = {
      go: go,
      hot: win.hot,
      say: win.say,
      el: el,
      ago: ago,
      reload: reload,
      clearCache: clearCache,
      settings: settings,
      saveSettings: function () {
        saveSettings();
        applyTheme();
      },
      onLeave: function (fn) {
        leaveFn = fn;
      },
      startRaid: function (raidId, lv) {
        if (ctx && ctx.raid) ctx.raid(raidId, lv);
      },
      root: root
    };

    // ---------- controls ----------
    win.hot(bBack, () => goHistory(idx - 1));
    win.hot(bFwd, () => goHistory(idx + 1));
    win.hot(bReload, () => {
      if (loading) {
        // stop: go back to the page that was on screen
        stopLoading();
        if (current) showPage(BrowserSites.filter((s) => s.id === current)[0]);
        else view.innerHTML = "";
        updateNav();
      } else reload(false);
    });
    win.hot(bBell, () => go("notifications"));
    win.hot(addr, () => {
      input.focus();
      input.select();
    });

    input.addEventListener("focus", () => {
      showHints();
    });
    input.addEventListener("input", showHints);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      } else if (e.key === "Escape") {
        input.blur();
        hideHints();
        setAddress(current);
      }
    });
    // tapping the page (not a hint) closes the hints
    view.addEventListener("pointerdown", () => {
      if (hintsEl.classList.contains("br-open")) {
        input.blur();
        hideHints();
        setAddress(current);
      }
    });

    // ---------- notifications: bell badge + pop-up ----------
    let toastTimer = null;
    function onNotify(item) {
      updateBadge();
      if (item && settings.popups) {
        toast.textContent = item.text;
        toast.classList.add("br-show");
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove("br-show"), 3000);
      }
      if (item && current === "notifications" && !loading) BrowserNotify.markRead();
    }
    BrowserNotify.on(onNotify);
    win.onClose = function () {
      closed = true;
      runLeave();
      stopLoading();
      if (toastTimer) clearTimeout(toastTimer);
      BrowserNotify.off(onNotify);
    };

    updateBadge();
    go(ctx && ctx.result && ctx.result.page ? ctx.result.page : "home");
  }
});
