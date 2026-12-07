#!/usr/bin/env node
// Patch d2: bigger window button (full screen and back), movable windows (drag the title bar),
// movable desktop icons (long press, then drag), and the Recycle Bin (bottom left, above Start).
// New files (come in the zip): Tutorial/src/os/apps/recycle.js and the two bin pictures in src/os/icons/.
// Run from the repo root:   node tools/patch-d2.js
// Safe to run twice. If any edit can not be matched, NOTHING is written and the problem is printed.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(process.cwd(), 'Tutorial');
if (!fs.existsSync(ROOT)) {
  console.error('Run this from the repo root (the folder that contains Tutorial/).');
  process.exit(1);
}
['src/os/apps/recycle.js', 'src/os/icons/recycle-empty.png', 'src/os/icons/recycle-full.png'].forEach((f) => {
  if (!fs.existsSync(path.join(ROOT, f))) {
    console.error('Tutorial/' + f + ' is missing. Unzip the d2 zip in the repo root first.');
    process.exit(1);
  }
});

const files = {};
const log = [];
let failed = 0;

function load(rel) {
  if (!files[rel]) files[rel] = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  return files[rel];
}
function edit(rel, label, skipIf, from, to) {
  let s = load(rel);
  if (s.includes(skipIf)) { log.push('skip  ' + label + ' (already applied)'); return; }
  const i = s.indexOf(from);
  if (i === -1) { failed++; log.push('FAIL  ' + label + '  [' + rel + ']: text not found'); return; }
  if (s.indexOf(from, i + 1) !== -1) { failed++; log.push('FAIL  ' + label + ': text found twice'); return; }
  files[rel] = s.slice(0, i) + to + s.slice(i + from.length);
  log.push('ok    ' + label);
}
function editAll(rel, label, from, to) {
  let s = load(rel);
  if (!s.includes(from)) { log.push('skip  ' + label + ' (already applied)'); return; }
  files[rel] = s.split(from).join(to);
  log.push('ok    ' + label);
}
function append(rel, label, marker, text) {
  let s = load(rel);
  if (s.includes(marker)) { log.push('skip  ' + label + ' (already applied)'); return; }
  files[rel] = s.replace(/\s*$/, '\n') + '\n' + text;
  log.push('ok    ' + label);
}

const HELPERS = "  // ---------- desktop icons: free positions, the recycle bin, moving things ----------\n  const ICON_W = 92;\n  const ICON_H = 104;\n  const LONG_MS = 450; // touch mode: hold this long on an icon to pick it up\n  const GRAB_MS = 700; // ship mode: hold the joystick still this long over an icon / title bar\n  const POS_KEY = \"glitchHunterIconPos\";\n  let binEl = null;\n  let grab = null; // ship mode: what the ship is carrying\n  let dg = null; // touch mode: a title bar or icon being dragged\n\n  function deskSize() {\n    return { w: window.innerWidth, h: window.innerHeight };\n  }\n\n  function loadPos() {\n    try {\n      const o = JSON.parse(localStorage.getItem(POS_KEY) || \"{}\");\n      return o && typeof o === \"object\" ? o : {};\n    } catch (e) {\n      return {};\n    }\n  }\n\n  function savePos(id, left, top) {\n    const s = deskSize();\n    const o = loadPos();\n    o[id] = { x: left / s.w, y: top / s.h };\n    try {\n      localStorage.setItem(POS_KEY, JSON.stringify(o));\n    } catch (e) {}\n  }\n\n  // x, y = top-left corner of the icon; kept on the screen and above the taskbar\n  function moveIcon(el, x, y) {\n    const s = deskSize();\n    el.style.left = Math.min(Math.max(x, 0), Math.max(0, s.w - ICON_W)) + \"px\";\n    el.style.top = Math.min(Math.max(y, 0), Math.max(0, s.h - 44 - ICON_H)) + \"px\";\n  }\n\n  function overBin(x, y) {\n    if (!binEl) return false;\n    const r = binEl.getBoundingClientRect();\n    return x >= r.left - 14 && x <= r.right + 14 && y >= r.top - 14 && y <= r.bottom + 14;\n  }\n\n  // an icon was let go at (x, y): into the bin, or stays where it is (remembered)\n  function dropIcon(el, x, y) {\n    el.classList.remove(\"os-dragging\");\n    if (binEl) binEl.classList.remove(\"os-bin-over\");\n    if (overBin(x, y) && typeof RecycleBin !== \"undefined\") {\n      RecycleBin.add(el.dataset.icon);\n      return;\n    }\n    savePos(el.dataset.icon, parseFloat(el.style.left) || 0, parseFloat(el.style.top) || 0);\n  }\n\n  function layoutIcons() {\n    const th = OSTheme.get();\n    const s = deskSize();\n    const binned = typeof RecycleBin !== \"undefined\" ? RecycleBin.list() : [];\n    const saved = loadPos();\n    iconsEl.innerHTML = \"\";\n    hot = null;\n    th.icons.forEach((ic, idx) => {\n      if (binned.indexOf(ic.id) !== -1) return;\n      const el = document.createElement(\"div\");\n      el.className = \"os-icon\";\n      el.dataset.icon = ic.id;\n      const img = document.createElement(\"img\");\n      img.src = ic.img;\n      img.alt = \"\";\n      img.draggable = false;\n      const label = document.createElement(\"span\");\n      label.textContent = ic.label;\n      el.appendChild(img);\n      el.appendChild(label);\n      // default place: a grid of 3 columns (tied to the icon's order); a saved place wins\n      const cell = (s.w - 16) / 3;\n      let x = 8 + (idx % 3) * cell + (cell - ICON_W) / 2;\n      let y = 18 + Math.floor(idx / 3) * (ICON_H + 8);\n      const p = saved[ic.id];\n      if (p && typeof p.x === \"number\" && typeof p.y === \"number\") {\n        x = p.x * s.w;\n        y = p.y * s.h;\n      }\n      moveIcon(el, x, y);\n      mark(el, () => openApp(ic.app));\n      iconsEl.appendChild(el);\n    });\n\n    // the Recycle Bin: bottom left, above Start. It does not move.\n    binEl = document.createElement(\"div\");\n    binEl.className = \"os-icon os-bin\";\n    const bi = document.createElement(\"img\");\n    bi.src =\n      typeof RecycleBin !== \"undefined\" && RecycleBin.list().length\n        ? \"src/os/icons/recycle-full.png\"\n        : \"src/os/icons/recycle-empty.png\";\n    bi.alt = \"\";\n    bi.draggable = false;\n    const bl = document.createElement(\"span\");\n    bl.textContent = \"Recycle Bin\";\n    binEl.appendChild(bi);\n    binEl.appendChild(bl);\n    mark(binEl, () => openApp(\"recycle\"));\n    iconsEl.appendChild(binEl);\n  }\n\n  // a window gets a fixed box the first time it is moved, so it can slide partly off the sides\n  function liftWin(w) {\n    const r = w.el.getBoundingClientRect();\n    w.el.style.width = r.width + \"px\";\n    w.el.style.right = \"auto\";\n    focusWin(w);\n  }\n\n  function placeWin(w, left, top) {\n    const s = deskSize();\n    left = Math.min(Math.max(left, 70 - w.el.offsetWidth), s.w - 70);\n    top = Math.min(Math.max(top, 0), s.h - 90);\n    w.el.style.left = left + \"px\";\n    w.el.style.top = top + \"px\";\n    w.el.style.maxHeight = Math.max(120, s.h - top - (ctrl === \"touch\" ? 52 : 210)) + \"px\";\n  }\n\n  // ship mode: hold the joystick still over an icon or a title bar to pick it up,\n  // fly the ship, then double-tap to drop it\n  function tryGrab() {\n    if (!hot) return false;\n    if (hot.classList.contains(\"os-icon\") && hot.dataset.icon) {\n      const r = hot.getBoundingClientRect();\n      grab = { kind: \"icon\", el: hot, ox: cur.x - r.left, oy: cur.y - r.top };\n      hot.classList.add(\"os-dragging\");\n    } else if (hot.classList.contains(\"os-titlebar\")) {\n      const w = wins.filter((x) => x.el.contains(hot))[0];\n      if (!w || w.el.classList.contains(\"os-max\")) return false;\n      const r = w.el.getBoundingClientRect();\n      liftWin(w);\n      grab = { kind: \"win\", w: w, ox: cur.x - r.left, oy: cur.y - r.top };\n    } else {\n      return false;\n    }\n    if (navigator.vibrate) navigator.vibrate(30);\n    say(\"DOUBLE-TAP TO DROP\", 2500);\n    return true;\n  }\n\n  function moveGrab() {\n    if (grab.kind === \"icon\") {\n      moveIcon(grab.el, cur.x - grab.ox, cur.y - grab.oy);\n      if (binEl) binEl.classList.toggle(\"os-bin-over\", overBin(cur.x, cur.y));\n    } else {\n      placeWin(grab.w, cur.x - grab.ox, cur.y - grab.oy);\n    }\n  }\n\n  function dropGrab() {\n    const g = grab;\n    grab = null;\n    hideBubble();\n    if (g.kind === \"icon\") dropIcon(g.el, cur.x, cur.y);\n  }\n\n";
const LISTENERS = "  // TOUCH mode: move a window by its title bar (press and drag), move a desktop icon with a\n  // long press (hold, then drag anywhere; let go over the Recycle Bin to delete the shortcut).\n  desk.addEventListener(\"pointerdown\", (e) => {\n    if (ctrl !== \"touch\" || !e.isPrimary) return;\n    dg = null;\n    const t = e.target;\n    if (!t || !t.closest) return;\n    const tb = t.closest(\".os-titlebar\");\n    if (tb) {\n      if (t.closest(\".os-wbtns\")) return;\n      const w = wins.filter((x) => x.el.contains(tb))[0];\n      if (!w || w.el.classList.contains(\"os-max\")) return;\n      const r = w.el.getBoundingClientRect();\n      dg = {\n        kind: \"win\", id: e.pointerId, w: w, on: false,\n        sx: e.clientX, sy: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top\n      };\n      return;\n    }\n    const ic = t.closest(\".os-icon\");\n    if (ic && ic.dataset.icon && !menuOpen && !confirmKind) {\n      const r = ic.getBoundingClientRect();\n      const d = {\n        kind: \"icon\", id: e.pointerId, el: ic, on: false, timer: null,\n        sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY,\n        ox: e.clientX - r.left, oy: e.clientY - r.top\n      };\n      d.timer = setTimeout(function () {\n        if (dg !== d || d.on) return;\n        d.on = true;\n        ic.classList.add(\"os-dragging\");\n        if (tp) tp.drag = true; // it is not a tap anymore\n        if (navigator.vibrate) navigator.vibrate(20);\n      }, LONG_MS);\n      dg = d;\n    }\n  });\n  desk.addEventListener(\"pointermove\", (e) => {\n    if (ctrl !== \"touch\" || !dg || dg.id !== e.pointerId) return;\n    const dist = Math.hypot(e.clientX - dg.sx, e.clientY - dg.sy);\n    if (dg.kind === \"win\") {\n      if (!dg.on) {\n        if (dist < 6) return;\n        dg.on = true;\n        liftWin(dg.w);\n        if (tp) tp.drag = true;\n      }\n      placeWin(dg.w, e.clientX - dg.ox, e.clientY - dg.oy);\n    } else {\n      if (!dg.on) {\n        // moved before the long press finished: it is a swipe, not a pick-up\n        if (dist > 10) {\n          clearTimeout(dg.timer);\n          dg = null;\n        }\n        return;\n      }\n      dg.lx = e.clientX;\n      dg.ly = e.clientY;\n      moveIcon(dg.el, e.clientX - dg.ox, e.clientY - dg.oy);\n      if (binEl) binEl.classList.toggle(\"os-bin-over\", overBin(e.clientX, e.clientY));\n    }\n  });\n  function endDrag(e) {\n    if (!dg || (e && dg.id !== e.pointerId)) return;\n    const d = dg;\n    dg = null;\n    if (d.timer) clearTimeout(d.timer);\n    const up = e && e.type === \"pointerup\";\n    if (d.kind === \"icon\" && d.on) dropIcon(d.el, up ? e.clientX : d.lx, up ? e.clientY : d.ly);\n  }\n  desk.addEventListener(\"pointerup\", endDrag);\n  desk.addEventListener(\"pointercancel\", endDrag);\n  // no browser pop-up menu on a long press (image menu, text selection), except inside text fields\n  desk.addEventListener(\"contextmenu\", (e) => {\n    if (!(e.target.closest && e.target.closest(\"input, textarea\"))) e.preventDefault();\n  });\n\n";
const CSS = "/* d2: movable windows and icons, recycle bin, full-screen maximize */\n.os-icons { position: absolute; top: 0; left: 0; right: 0; bottom: 0; display: block; pointer-events: none; }\n.os-icons .os-icon { position: absolute; width: 92px; box-sizing: border-box; pointer-events: auto; -webkit-touch-callout: none; }\n.os-icon.os-dragging { z-index: 8; opacity: .85; transform: scale(1.1); transition: transform .12s; }\n.os-icons .os-bin { left: 10px; top: auto; bottom: calc(52px + env(safe-area-inset-bottom, 0px)); }\n.os-bin img { width: 56px; height: 56px; }\n.os-bin.os-bin-over { background: rgba(255, 255, 255, .3); border-color: var(--os-accent, #39ff14); box-shadow: 0 0 14px var(--os-accent, #39ff14); }\n.os-titlebar { touch-action: none; cursor: grab; }\n.os-window.os-max { left: 0 !important; right: 0 !important; width: auto !important; }\n.os-touch .os-window.os-max { top: 6px !important; height: calc(100% - 56px - env(safe-area-inset-bottom, 0px)); }\n.os-rb-note { margin-bottom: 10px; color: #5a6a86; font-size: 11px; }\n.os-rb-row { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; padding: 6px 8px; background: #fff; border: 1px solid #b9c3d6; border-radius: 6px; }\n.os-rb-row img { width: 36px; height: 36px; object-fit: contain; }\n.os-rb-row span { flex: 1; font-size: 13px; }\n.os-rb-btn { padding: 6px 10px; font-size: 12px; font-weight: bold; background: #e3e8f2; border: 1px solid #8fa0c4; border-radius: 4px; }\n.os-rb-btn.os-hover { background: #cfe0ff; box-shadow: none; }\n.os-rb-empty { padding: 22px 0; text-align: center; color: #5a6a86; }";

// ---------------- game.html ----------------
edit('game.html', 'load recycle.js', 'apps/recycle.js',
  '  <script src="src/os/apps/browser.js?v=d1" defer></script>\n',
  '  <script src="src/os/apps/browser.js?v=d1" defer></script>\n  <script src="src/os/apps/recycle.js?v=d1" defer></script>\n');
editAll('game.html', 'cache version d1 -> d2', '?v=d1', '?v=d2');

// ---------------- desktop.js ----------------
edit('src/os/desktop.js', 'helpers (icons, bin, moving)', 'function layoutIcons()',
  '  function buildDesktop() {\n', HELPERS + '  function buildDesktop() {\n');

edit('src/os/desktop.js', 'icons are built by layoutIcons()', 'layoutIcons();\n    startEl.textContent',
  '    iconsEl.innerHTML = "";\n' +
  '    th.icons.forEach((ic) => {\n' +
  '      const el = document.createElement("div");\n' +
  '      el.className = "os-icon";\n' +
  '      const img = document.createElement("img");\n' +
  '      img.src = ic.img;\n' +
  '      img.alt = "";\n' +
  '      img.draggable = false;\n' +
  '      const label = document.createElement("span");\n' +
  '      label.textContent = ic.label;\n' +
  '      el.appendChild(img);\n' +
  '      el.appendChild(label);\n' +
  '      mark(el, () => openApp(ic.app));\n' +
  '      iconsEl.appendChild(el);\n' +
  '    });\n',
  '    layoutIcons();\n');

edit('src/os/desktop.js', 'title bar is a target; maximize button', 'os-titlebar"), () => focusWin(w)',
  '    mark(el.querySelector(".os-win-max"), () => el.classList.toggle("os-max"));\n',
  '    mark(el.querySelector(".os-win-max"), () => el.classList.toggle("os-max"));\n' +
  '    mark(el.querySelector(".os-titlebar"), () => focusWin(w));\n');

edit('src/os/desktop.js', 'ship mode: a click drops what the ship carries', 'if (grab) {\n      dropGrab();',
  '    if (navigator.vibrate) navigator.vibrate(15);\n',
  '    if (navigator.vibrate) navigator.vibrate(15);\n' +
  '    if (grab) {\n      dropGrab();\n      return;\n    }\n');

edit('src/os/desktop.js', 'ship mode: carrying and picking up', 'if (grab) moveGrab();',
  '    if (ctrl !== "touch" || padOn) findHot();\n    clockT += dt;\n',
  '    if (ctrl !== "touch" || padOn) findHot();\n' +
  '    if (grab) moveGrab();\n' +
  '    else if (ctrl === "ship" && jp && !jp.far && !jp.grabbed && performance.now() - jp.t0 > GRAB_MS && tryGrab()) jp.grabbed = true;\n' +
  '    clockT += dt;\n');

edit('src/os/desktop.js', 'touch mode: drag windows and icons', 'function endDrag(',
  '  function inside(r, slop) {\n', LISTENERS + '  function inside(r, slop) {\n');

edit('src/os/desktop.js', 'bin changes refresh the desktop', 'RecycleBin.on(function',
  '  function init() {\n',
  '  function init() {\n' +
  '    if (typeof RecycleBin !== "undefined") {\n' +
  '      RecycleBin.on(function () {\n' +
  '        desk.classList.remove("os-reveal");\n' +
  '        layoutIcons();\n' +
  '      });\n' +
  '    }\n');

// ---------------- os.css ----------------
append('styles/os.css', 'd2 styles', '/* d2: movable windows', CSS);

console.log(log.join('\n'));
if (failed) {
  console.error('\n' + failed + ' edit(s) failed. Nothing was written. Send me this output.');
  process.exit(1);
}
Object.keys(files).forEach((rel) => fs.writeFileSync(path.join(ROOT, rel), files[rel]));
console.log('\nDONE. Now clear the browser cache and test.');
