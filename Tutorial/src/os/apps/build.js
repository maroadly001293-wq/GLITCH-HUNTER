// build.exe: the computer diagram (what is installed) + the HDD/SSD storage (what you own).
// Design by Pablo (sketch of 2026-12-05). All the rules live in Inventory (src/player/inventory.js).
//   1. double-tap a part in the storage to select it
//   2. double-tap the slot where it goes (a part already there goes back to storage)
//   3. with nothing selected, double-tap a RAM stick to take it out
// Storage cells are GB: a part takes as many cells as its size (RAM 1, CPU 4, board 5, GPU 6).
OSApps.register({
  id: "build",
  title: "build.exe",
  maximized: true,
  open(win) {
    const root = document.createElement("div");
    root.className = "bd";
    win.body.appendChild(root);
    let sel = -1; // index in Inventory.owned()
    let msg = "SELECT A PART IN THE STORAGE, THEN A SLOT";

    function h(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text !== undefined) el.textContent = text;
      return el;
    }

    // one slot of the diagram
    function slot(key, type, label) {
      const el = h("div", "bd-slot bd-" + type);
      el.appendChild(h("small", "", label));
      let level = 0;
      let locked = false;
      if (key.indexOf("ram") === 0) {
        const i = Number(key.slice(3));
        level = Inventory.ram()[i];
        locked = i >= Inventory.ramSlots();
      } else {
        level = Hardware.installed[key];
      }
      if (locked) {
        el.classList.add("bd-locked");
        el.appendChild(h("b", "", "LOCKED"));
      } else if (level) {
        el.appendChild(h("b", "", Hardware.parts[type][level].name));
        el.appendChild(h("em", "", Hardware.parts[type][level].label));
      } else {
        el.appendChild(h("b", "", "EMPTY"));
      }
      // while a part is selected, light up the slots it can go in
      const part = sel >= 0 ? Inventory.owned()[sel] : null;
      if (part && part.type === type && !locked) el.classList.add("bd-ok");
      win.hot(el, () => onSlot(key, type, locked));
      return el;
    }

    function onSlot(key, type, locked) {
      let r;
      if (sel >= 0) {
        r = Inventory.install(sel, key);
        if (r.ok) sel = -1;
      } else if (key.indexOf("ram") === 0 && !locked && Inventory.ram()[Number(key.slice(3))]) {
        r = Inventory.removeRam(Number(key.slice(3)));
      } else if (locked) {
        r = { ok: false, msg: "Locked: needs a board with more RAM slots" };
      } else {
        r = { ok: false, msg: "SELECT A REPLACEMENT PART IN THE STORAGE FIRST" };
      }
      msg = r.msg.toUpperCase();
      if (!r.ok) win.say(r.msg, 2400);
      render();
    }

    function render() {
      root.innerHTML = "";

      // ---- diagram ----
      const ramRow = h("div", "bd-ramrow");
      for (let i = 0; i < 4; i++) ramRow.appendChild(slot("ram" + i, "ram", "RAM " + (i + 1)));
      root.appendChild(ramRow);
      root.appendChild(h("div", "bd-wire"));
      const mid = h("div", "bd-mid");
      mid.appendChild(slot("cpu", "cpu", "CPU"));
      mid.appendChild(slot("mobo", "mobo", "MOTHERBOARD"));
      mid.appendChild(slot("gpu", "gpu", "GPU"));
      root.appendChild(mid);
      root.appendChild(h("div", "bd-wire"));
      const diskRow = h("div", "bd-diskrow");
      diskRow.appendChild(slot("disk", "disk", "HDD/SSD"));
      root.appendChild(diskRow);

      // ---- storage: one cell per GB, a part spans as many cells as its size ----
      const inv = h("div", "bd-inv");
      const head = h("div", "bd-inv-head");
      head.appendChild(h("b", "", "HDD/SSD STORAGE"));
      head.appendChild(h("span", "", "GB " + Inventory.used() + "/" + Inventory.capacity()));
      inv.appendChild(head);
      const cells = h("div", "bd-cells");
      Inventory.owned().forEach((p, i) => {
        const info = Hardware.parts[p.type][p.level];
        const size = Inventory.sizeOf(p.type);
        const t = h("div", "bd-part bd-" + p.type + (i === sel ? " bd-sel" : ""));
        t.style.gridColumn = "span " + Math.max(size, 1);
        t.appendChild(h("b", "", info.name));
        t.appendChild(h("small", "", size + " GB"));
        win.hot(t, () => {
          sel = sel === i ? -1 : i;
          msg = sel >= 0 ? "NOW TAP THE SLOT FOR " + p.type.toUpperCase() : "SELECT A PART IN THE STORAGE, THEN A SLOT";
          render();
        });
        cells.appendChild(t);
      });
      for (let n = Inventory.free(); n > 0; n--) cells.appendChild(h("div", "bd-cell"));
      inv.appendChild(cells);
      inv.appendChild(h("div", "bd-msg", msg));
      root.appendChild(inv);
    }

    render();
  }
});
