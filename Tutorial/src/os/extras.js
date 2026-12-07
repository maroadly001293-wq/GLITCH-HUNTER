// ===== OS EXTRAS =====
// Desktop icons that do not belong to the theme: things the player unlocks (for example DOOM.EXE).
// A feature adds a provider: OSExtras.add(() => [{ id, label, img, app }]) that returns the icons it
// wants on the desktop right now (an empty list while it is still locked). When something changes
// (an unlock), call OSExtras.changed() and the desktop rebuilds its icons.
// Loaded before src/os/desktop.js and before the apps that use it.
const OSExtras = (function () {
  const providers = [];
  const listeners = [];
  return {
    add(fn) {
      providers.push(fn);
    },
    icons() {
      let out = [];
      providers.forEach((p) => {
        try {
          out = out.concat(p() || []);
        } catch (e) {}
      });
      return out;
    },
    changed() {
      listeners.slice().forEach((fn) => {
        try {
          fn();
        } catch (e) {}
      });
    },
    on(fn) {
      listeners.push(fn);
    }
  };
})();
