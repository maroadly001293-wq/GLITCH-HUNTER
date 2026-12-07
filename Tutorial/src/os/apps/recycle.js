// Recycle Bin: drag a desktop icon onto it (long press the icon, move it over the bin, let go).
// It only keeps the deleted desktop shortcuts: they can be restored here. The apps themselves
// still open from the Start menu. desktop.js reads RecycleBin to hide the icons and to swap the
// bin picture (empty / full). Nothing in the bin is ever really deleted.
const RecycleBin = (function () {
  const KEY = "glitchHunterBin";
  let ids = [];
  const listeners = [];
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    if (Array.isArray(raw)) ids = raw.filter((x) => typeof x === "string");
  } catch (e) {}

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(ids));
    } catch (e) {}
    listeners.slice().forEach((fn) => {
      try {
        fn();
      } catch (e) {}
    });
  }
  return {
    list() {
      return ids.slice();
    },
    has(id) {
      return ids.indexOf(id) !== -1;
    },
    add(id) {
      if (ids.indexOf(id) === -1) {
        ids.push(id);
        save();
      }
    },
    restore(id) {
      const i = ids.indexOf(id);
      if (i !== -1) {
        ids.splice(i, 1);
        save();
      }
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

OSApps.register({
  id: "recycle",
  title: "Recycle Bin",
  open(win) {
    const root = document.createElement("div");
    win.body.appendChild(root);

    function render() {
      root.innerHTML = "";
      const note = document.createElement("div");
      note.className = "os-rb-note";
      note.textContent = "Deleted desktop shortcuts. The apps still open from the Start menu.";
      root.appendChild(note);

      const ids = RecycleBin.list();
      if (!ids.length) {
        const e = document.createElement("div");
        e.className = "os-rb-empty";
        e.textContent = "The Recycle Bin is empty.";
        root.appendChild(e);
        return;
      }
      const icons = OSTheme.get().icons.concat(typeof OSExtras !== "undefined" ? OSExtras.icons() : []);
      ids.forEach((id) => {
        const ic = icons.filter((x) => x.id === id)[0];
        const row = document.createElement("div");
        row.className = "os-rb-row";
        if (ic) {
          const img = document.createElement("img");
          img.src = ic.img;
          img.alt = "";
          row.appendChild(img);
        }
        const name = document.createElement("span");
        name.textContent = ic ? ic.label : id;
        row.appendChild(name);
        const btn = document.createElement("div");
        btn.className = "os-rb-btn";
        btn.textContent = "Restore";
        win.hot(btn, () => RecycleBin.restore(id));
        row.appendChild(btn);
        root.appendChild(row);
      });
    }

    render();
    RecycleBin.on(render);
    win.onClose = function () {
      RecycleBin.off(render);
    };
  }
});
