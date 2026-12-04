// Apps that are not built yet. They exist so the desktop and the Start menu already show them.
// When one is ready, delete its entry here and create its own file (copy gallery.js).
OSApps.register({
  id: "browser",
  title: "Browser",
  locked: true,
  lockedText: "No connection yet."
});

OSApps.register({
  id: "paint",
  title: "Paint",
  glyph: "\uD83C\uDFA8",
  locked: true,
  lockedText: "UNDER DEVELOPMENT. Unlocks after you buy your first new motherboard."
});
