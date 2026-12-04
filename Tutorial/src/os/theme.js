// ===== OS THEME =====
// Everything the desktop looks and sounds like lives here. To change the look later
// (the player goes deeper into the internet), add a new entry to `themes` and call
// OSTheme.set("id"). desktop.js never hard-codes a name, color, icon or note.
//   wallpaper : css class from styles/os.css (or later an image url)
//   colors    : css variables applied on the desktop root
//   icons     : desktop icons. app = an id registered in src/os/apps/ (OSApps)
//   startApps : programs listed in the Start menu, in order
//   sound     : startup chime as a note list {f: Hz, t: start sec, d: length sec, v: volume}
//   bootLines : text printed on the terminal while the system loads (about bootSeconds)
const OSTheme = (function () {
  const KEY = "glitchHunterTheme";

  const themes = {
    meadow: {
      id: "meadow",
      systemName: "glitch.OS",
      wallpaper: "wp-meadow",
      colors: {
        "--os-task-top": "#3f7be0",
        "--os-task-bottom": "#1c4fb8",
        "--os-start-top": "#52b648",
        "--os-start-bottom": "#2f8a2a",
        "--os-accent": "#39ff14",
        "--os-title-top": "#2f6fe0",
        "--os-title-bottom": "#1a49b5"
      },
      icons: [
        { id: "computer", label: "My Computer", img: "src/os/icons/my-computer.png", app: "computer" },
        { id: "gallery", label: "Photo Gallery", img: "src/os/icons/photo-gallery.png", app: "gallery" },
        { id: "browser", label: "Browser", img: "src/os/icons/browser.png", app: "browser" }
      ],
      // order of the programs in the Start menu (ids from OSApps; behaviour lives in src/os/apps/)
      startApps: ["gallery", "computer", "browser", "paint"],
      bootSeconds: 3,
      bootLines: [
        "BIOS check ................ OK",
        "memory test ............... OK",
        "loading hardware .......... {cpu} / {gpu}",
        "mounting drives ........... OK",
        "starting services ......... OK",
        "loading desktop ........... "
      ],
      sound: {
        master: 0.16,
        notes: [
          { f: 523.25, t: 0.0, d: 1.5, v: 0.8 },
          { f: 659.25, t: 0.22, d: 1.5, v: 0.7 },
          { f: 783.99, t: 0.44, d: 1.6, v: 0.7 },
          { f: 1046.5, t: 0.7, d: 2.2, v: 0.6 },
          { f: 261.63, t: 0.7, d: 2.6, v: 0.5 },
          { f: 392.0, t: 0.7, d: 2.6, v: 0.4 }
        ]
      }
    }
  };

  let current = "meadow";
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && themes[saved]) current = saved;
  } catch (e) {}

  return {
    get() {
      return themes[current];
    },
    set(id) {
      if (!themes[id]) return false;
      current = id;
      try {
        localStorage.setItem(KEY, id);
      } catch (e) {}
      return true;
    },
    list() {
      return Object.keys(themes);
    }
  };
})();
