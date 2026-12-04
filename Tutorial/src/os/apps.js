// ===== OS APPS REGISTRY =====
// Every program of glitch.OS lives in its own file in src/os/apps/ and calls OSApps.register({...}).
// desktop.js (the window manager) knows nothing about a specific app: it only reads the definition.
// To add an app: create a file in src/os/apps/, add one <script> line in game.html (before desktop.js),
// and put its id in theme.js (icons and/or startApps).
//   id       : unique name used by theme.js
//   title    : window title
//   glyph    : small text icon for the Start menu when the theme has no icon image for it
//   locked   : true = the window only shows an ACCESS LOCKED panel with lockedText
//   open(win, ctx) : builds the window content (not used when locked)
//       win.body          the window body element
//       win.hot(el, fn)   makes el a target the ship can double-tap; fn runs on click
//       win.close()       closes this window
//       ctx.result        extra data given by whoever opened it (for example a fight result)
//       ctx.fight(bossId) leaves the desktop and starts a boss fight
const OSApps = (function () {
  const defs = {};
  const order = [];

  return {
    register(def) {
      defs[def.id] = def;
      if (order.indexOf(def.id) === -1) order.push(def.id);
    },
    get(id) {
      return defs[id] || null;
    },
    list() {
      return order.slice();
    }
  };
})();
