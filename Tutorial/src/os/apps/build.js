// build.exe: the computer diagram (what is installed) + the HDD/SSD storage (what you own).
// Design by Pablo (sketch of 2026-12-05). All the rules live in Inventory (src/player/inventory.js),
// the "does it really work together" rules live in Compat (src/compat.js, real hardware, no BIOS).
//   1. tap a part in the storage to select it (the slots it can go in light up green)
//   2. tap the slot where it goes (a part already there goes back to storage)
//   3. with nothing selected, tap a RAM stick to take it out
//   4. HOLD a part (touch: press and hold; ship: hold the joystick still over it) = its info card.
//      A part from the storage has a SELL button there (asks Enter / Cancel first).
// Top bar: SYSTEM OK = the PC can boot. A red slot = that part does not work with the rest.
// Parts are shown as pictures with the glow of their rarity (src/partart.js).
// Storage cells are GB: a part takes as many cells as its size (RAM 1, CPU 4, board 5, GPU 6).
OSApps.register({
  id: "build",
  title: "build.exe",
  maximized: true,
  open(win) {
    const root = document.createElement("div");
    root.className = "bd";
    win.body.appendChild(root);
    win.body.classList.add("bd-body");
    if (win.body.parentElement) win.body.parentElement.classList.add("bd-main");
    let sel = -1; // index in Inventory.owned()
    const MSG0 = "TAP A PART IN THE STORAGE, THEN A SLOT  |  HOLD A PART FOR INFO";
    let msg = MSG0;
    let ov = null; // the info card
    let frozen = [];
    let lock = null;

    function h(tag, cls, text) {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text !== undefined) el.textContent = text;
      return el;
    }
    // a hyphen inside a model name (DDR-266) must never break the line
    function nb(s) {
      return String(s).replace(/(DDR\d?)-(\d)/g, "$1\u2011$2");
    }

    // ---- the info card: hold a part ----
    function closeInfo() {
      if (!ov) return;
      ov.remove();
      ov = null;
      frozen.forEach((e) => e.classList.add("os-hot"));
      frozen = [];
      if (lock) {
        win.body.style.overflow = lock.was;
        lock = null;
      }
    }
    // o = { type, level, idx (a part of the storage: it can be sold), bad (problems of an installed part) }
    function openInfo(o) {
      closeInfo();
      const sc = win.body;
      if (getComputedStyle(sc).position === "static") sc.style.position = "relative";
      ov = h("div", "pa-ov");
      ov.style.top = sc.scrollTop + "px";
      ov.style.height = sc.clientHeight + "px";
      lock = { was: sc.style.overflow };
      sc.style.overflow = "hidden";
      const card = PartArt.card(o.type, o.level);

      // does it work with this PC?
      let fit = null;
      if (o.idx !== undefined) fit = Compat.partFits(o.type, o.level);
      else if (o.bad) fit = o.bad.length ? { ok: false, why: o.bad[0] } : { ok: true, why: "" };
      if (fit) {
        card.appendChild(
          h("div", "pa-fit " + (fit.ok ? "pa-fit-ok" : "pa-fit-bad"), fit.ok ? "WORKS WITH YOUR PC" : "DOES NOT FIT: " + fit.why)
        );
      }

      const actions = h("div", "pa-actions");
      card.appendChild(actions);
      const close = h("div", "pa-close", "CLOSE");

      function showButtons() {
        actions.innerHTML = "";
        if (o.idx !== undefined) {
          const value = Store.sellPrice(o.type, o.level);
          const sell = h("div", "pa-sell", "SELL  +" + value + " krept");
          actions.appendChild(sell);
          win.hot(sell, askSell);
        }
        actions.appendChild(close);
        win.hot(close, closeInfo);
      }
      // second step: Enter / Cancel so a wrong tap never sells a part
      function askSell() {
        const row = Hardware.parts[o.type][o.level];
        const value = Store.sellPrice(o.type, o.level);
        actions.innerHTML = "";
        actions.appendChild(h("div", "pa-ask", "Sell " + row.name + " for " + value + " krept?"));
        const two = h("div", "pa-two");
        const no = h("div", "pa-close", "CANCEL");
        const yes = h("div", "pa-sell pa-yes", "ENTER");
        two.appendChild(no);
        two.appendChild(yes);
        actions.appendChild(two);
        win.hot(no, showButtons);
        win.hot(yes, () => {
          const r = Inventory.sell(o.idx);
          closeInfo();
          sel = -1;
          if (r.ok) {
            msg = ("SOLD " + row.name + "  +" + r.krept + " KREPT").toUpperCase();
            win.say("SOLD  +" + r.krept + " KREPT", 2200);
          } else {
            msg = r.msg.toUpperCase();
            win.say(r.msg, 2400);
          }
          render();
        });
      }

      showButtons();
      ov.appendChild(card);
      // while the card is open only the card can be tapped
      frozen = [];
      root.querySelectorAll(".os-hot").forEach((e) => {
        e.classList.remove("os-hot");
        frozen.push(e);
      });
      win.hot(ov, closeInfo);
      sc.appendChild(ov);
    }

    // one slot of the diagram
    function slot(key, type, label, rep) {
      const el = h("div", "bd-slot bd-" + type);
      el.appendChild(h("small", "", label));
      let level = 0;
      let locked = false;
      let bad = [];
      if (key.indexOf("ram") === 0) {
        const i = Number(key.slice(3));
        level = Inventory.ram()[i];
        locked = i >= Inventory.ramSlots();
        bad = rep.ram[i] || [];
      } else {
        level = Hardware.installed[key];
        if (key === "cpu") bad = rep.cpu;
        else if (key === "gpu") bad = rep.gpu;
        else if (key === "mobo") bad = rep.system;
      }
      if (locked) {
        el.classList.add("bd-locked");
        el.appendChild(h("b", "", "LOCKED"));
      } else if (level) {
        const row = Hardware.parts[type][level];
        const pic = PartArt.box(row.id, "", false, row.img);
        if (pic) el.appendChild(pic);
        el.appendChild(h("b", "", nb(row.name)));
        // the GPU number is its damage: say so
        el.appendChild(h("em", "", type === "gpu" ? "DAMAGE " + row.label : row.label));
        if (bad.length) {
          el.classList.add("bd-bad");
          el.appendChild(h("i", "bd-badtxt", "DOES NOT FIT"));
        }
      } else {
        el.appendChild(h("b", "", "EMPTY"));
      }
      // while a part is selected, light up the slots it can go in
      const part = sel >= 0 ? Inventory.owned()[sel] : null;
      if (part && part.type === type && !locked && Compat.canInstall(key, part.level).ok) el.classList.add("bd-ok");
      win.hot(el, () => onSlot(key, type, locked));
      if (level && !locked) win.hold(el, () => openInfo({ type: type, level: level, bad: bad }));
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
      if (!r.ok) win.say(r.msg, 2800);
      render();
    }

    function render() {
      closeInfo();
      root.innerHTML = "";
      const rep = Compat.report();
      const boot = Compat.boot();

      // ---- does the PC work? ----
      const st = h("div", "bd-status " + (boot.ok ? "bd-st-ok" : "bd-st-bad"));
      st.appendChild(h("b", "", boot.ok ? "SYSTEM OK  |  THE PC CAN BOOT" : "THE PC WILL NOT BOOT"));
      if (!boot.ok) {
        boot.problems.slice(0, 3).forEach((p) => st.appendChild(h("small", "", p)));
        if (boot.problems.length > 3) st.appendChild(h("small", "", "+" + (boot.problems.length - 3) + " more"));
      }
      root.appendChild(st);

      // ---- diagram ----
      const ramRow = h("div", "bd-ramrow");
      for (let i = 0; i < 4; i++) ramRow.appendChild(slot("ram" + i, "ram", "RAM " + (i + 1), rep));
      root.appendChild(ramRow);
      root.appendChild(h("div", "bd-wire"));
      const mid = h("div", "bd-mid");
      mid.appendChild(slot("cpu", "cpu", "CPU", rep));
      mid.appendChild(slot("mobo", "mobo", "MOTHERBOARD", rep));
      mid.appendChild(slot("gpu", "gpu", "GPU", rep));
      root.appendChild(mid);
      root.appendChild(h("div", "bd-wire"));
      const diskRow = h("div", "bd-diskrow");
      diskRow.appendChild(slot("disk", "disk", "HDD/SSD", rep));
      root.appendChild(diskRow);

      // ---- storage: one cell per GB, a part spans as many cells as its size. No empty cells are drawn:
      //      the bar under the title shows how full the disk is. ----
      const inv = h("div", "bd-inv");
      const head = h("div", "bd-inv-head");
      head.appendChild(h("b", "", "HDD/SSD STORAGE"));
      head.appendChild(h("span", "", "GB " + Inventory.used() + "/" + Inventory.capacity()));
      inv.appendChild(head);
      const bar = h("div", "bd-bar");
      const fill = h("i");
      fill.style.width = Math.min(100, (Inventory.used() / Math.max(1, Inventory.capacity())) * 100) + "%";
      bar.appendChild(fill);
      inv.appendChild(bar);
      const cells = h("div", "bd-cells");
      const owned = Inventory.owned();
      owned.forEach((p, i) => {
        const info = Hardware.parts[p.type][p.level];
        const size = Inventory.sizeOf(p.type);
        const t = h("div", "bd-part bd-" + p.type + (i === sel ? " bd-sel" : ""));
        t.style.gridColumn = "span " + Math.max(size, 1);
        const pic = PartArt.box(info.id, "pa-cell", false);
        if (pic) t.appendChild(pic);
        else t.appendChild(h("b", "", nb(info.name)));
        if (size > 1) t.appendChild(h("small", "bd-lab", nb(info.short || info.name)));
        // a small red mark: this part does not work with the PC as it is now
        if (!Compat.partFits(p.type, p.level).ok) t.appendChild(h("i", "bd-nofit", "\u2715"));
        win.hot(t, () => {
          sel = sel === i ? -1 : i;
          msg = sel >= 0 ? "NOW TAP THE SLOT FOR " + p.type.toUpperCase() : MSG0;
          render();
        });
        win.hold(t, () => openInfo({ type: p.type, level: p.level, idx: i }));
        cells.appendChild(t);
      });
      if (!owned.length) cells.appendChild(h("div", "bd-empty", "NOTHING IN STORAGE  |  BUY PARTS AT glitch://store"));
      inv.appendChild(cells);
      inv.appendChild(h("div", "bd-msg", msg));
      root.appendChild(inv);
    }

    render();
  }
});
