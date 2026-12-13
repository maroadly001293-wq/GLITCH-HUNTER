// ===== STORE (Browser > glitch://store) =====
// The shop page + the buying rules. Texts and prices live in src/store-data.js (STORE_DATA).
// Needs: PartsDB (parts/), Hardware, Inventory, Wallet, BrowserNotify (browser.js).
//   Store.buildPage(page, b)  fills the Browser page (b = the browser helper object)
//   Store.check(type, part)   -> { ok, why }  can this part be bought right now?
//   Store.buy(type, part)     -> { ok, msg }  spends krept and puts the part in the HDD/SSD storage
// To add a category or reorder them, edit CATS. To add a part: add its JSON in /parts, run
// node parts/build-index.js, then add its lines to STORE_DATA (with a rarity). Part pictures (optional):
// assets/store/parts/<part id>.webp (big) and assets/store/parts/t/<part id>.webp (small); a missing picture is hidden.
// The picture and its rarity glow are drawn by src/partart.js.
const Store = (function () {
  const CATS = [
    { type: "CPU", key: "cpu", title: "CPU", sub: "Processors", img: "assets/store/cat-cpu.jpg" },
    { type: "GPU", key: "gpu", title: "GPU", sub: "Graphics cards", img: "assets/store/cat-gpu.jpg" },
    { type: "Motherboard", key: "mobo", title: "MOTHERBOARD", sub: "Motherboards", img: "assets/store/cat-mobo.jpg" },
    { type: "RAM", key: "ram", title: "RAM", sub: "Memory sticks", img: "assets/store/cat-ram.jpg" },
    // the disk is an upgrade, not a part: buying a bigger one replaces yours at once (img null = placeholder banner)
    { type: "Disk", key: "disk", title: "HDD / SSD", sub: "Storage disks", img: null }
  ];
  const PART_IMG = "assets/store/parts/";
  const SINGLE = {}; // no limit: any part can be bought again and again (free HDD/SSD space is the only limit)
  const SELL_RATE = 0.5; // selling gives back this share of the price (so buying and selling is never a money machine)

  function info(p) {
    return (typeof STORE_DATA !== "undefined" && STORE_DATA[p.id]) || {};
  }
  function yearOf(p) {
    return info(p).year || p.year || "";
  }
  function priceOf(p) {
    const i = info(p);
    if (typeof i.price === "number") return i.price;
    if (p.game && typeof p.game.price === "number") return p.game.price;
    return null;
  }
  function nameOf(cat, p) {
    const row = Hardware.parts[cat.key] && Hardware.parts[cat.key][p.tier];
    return row ? row.name : p.brand + " " + p.name;
  }
  function sizeOf(cat) {
    return Inventory.sizeOf(cat.key);
  }
  function isDisk(cat) {
    return cat.key === "disk";
  }
  function ownedCount(cat, p) {
    return Inventory.owned().filter((o) => o.type === cat.key && o.level === p.tier).length;
  }
  function installedNow(cat, p) {
    if (isDisk(cat)) return Hardware.installed.disk === p.tier ? 1 : 0;
    if (cat.key === "ram") return Inventory.ram().filter((l) => l === p.tier).length;
    return Hardware.installed[cat.key] === p.tier ? 1 : 0;
  }
  function partsOf(cat) {
    if (isDisk(cat)) {
      // disks are not in /parts: they come from Hardware.parts.disk (one row per size)
      return Object.keys(Hardware.parts.disk)
        .map(Number)
        .sort((a, b) => a - b)
        .map((l) => {
          const r = Hardware.parts.disk[l];
          return { id: "disk-" + r.gb + "gb", type: "Disk", tier: l, brand: "", name: r.name, year: null, gb: r.gb, img: r.img };
        });
    }
    return typeof PartsDB !== "undefined" ? PartsDB.byType(cat.type) : [];
  }

  // Can this part be bought right now? Storage is checked first: no room = no purchase.
  function check(cat, p) {
    if (!Hardware.parts[cat.key] || !Hardware.parts[cat.key][p.tier]) return { ok: false, why: "This part is not in the game yet" };
    if (isDisk(cat) && p.tier <= Hardware.installed.disk) return { ok: false, why: "You already have this size or bigger" };
    if (SINGLE[cat.key] && (installedNow(cat, p) || ownedCount(cat, p))) return { ok: false, why: "You already have this part" };
    const need = sizeOf(cat);
    const free = Inventory.free();
    if (!isDisk(cat) && free < need) return { ok: false, why: "NOT ENOUGH STORAGE: needs " + need + " GB, only " + free + " GB free" };
    const price = priceOf(p);
    if (price === null) return { ok: false, why: "The price is not set yet" };
    if (!Wallet.can(price)) return { ok: false, why: "NOT ENOUGH KREPT: " + (price - Wallet.get()) + " more needed" };
    return { ok: true, why: "" };
  }

  // Spend and add in one go: if the part cannot be stored, the krept is given back.
  function buy(cat, p) {
    const c = check(cat, p);
    if (!c.ok) return { ok: false, msg: c.why };
    const price = priceOf(p);
    if (price > 0 && !Wallet.spend(price)) return { ok: false, msg: "NOT ENOUGH KREPT" };
    const r = isDisk(cat) ? Inventory.upgradeDisk(p.tier) : Inventory.add(cat.key, p.tier);
    if (!r.ok) {
      if (price > 0) Wallet.add(price);
      return { ok: false, msg: r.msg };
    }
    const name = nameOf(cat, p);
    if (typeof BrowserNotify !== "undefined") {
      BrowserNotify.push(isDisk(cat) ? "Disk upgraded: " + name + " (" + p.gb + " GB total)." : "Bought " + name + " (" + sizeOf(cat) + " GB). It is waiting in build.exe.");
    }
    return { ok: true, msg: "Bought " + name };
  }

  // what the store pays for a part (key = "cpu" | "gpu" | "mobo" | "ram", level = tier)
  function sellPrice(key, level) {
    const row = Hardware.parts[key] && Hardware.parts[key][level];
    const p = row && row.part;
    const price = p ? priceOf(p) : null;
    return price ? Math.floor(price * SELL_RATE) : 0;
  }

  function buildPage(page, b) {
    const el = b.el;
    page.classList.add("st-page");
    page.appendChild(el("div", "br-h", "Parts store"));

    // ---- wallet + storage bar ----
    const bar = el("div", "br-card st-wallet");
    const wl = el("div", "st-w");
    wl.appendChild(el("small", "br-dim", "WALLET"));
    const wv = el("b", "st-wv", "");
    wl.appendChild(wv);
    const dl = el("div", "st-w st-wr");
    dl.appendChild(el("small", "br-dim", "HDD/SSD STORAGE"));
    const dv = el("b", "st-dv", "");
    dl.appendChild(dv);
    bar.appendChild(wl);
    bar.appendChild(dl);
    page.appendChild(bar);
    function refreshBar() {
      wv.textContent = Wallet.get() + " krept";
      dv.textContent = Inventory.used() + " / " + Inventory.capacity() + " GB";
    }
    refreshBar();
    const onWallet = () => refreshBar();
    Wallet.on(onWallet);

    // ---- the four category slots ----
    const lists = {};
    const rowsOf = {};
    let openCat = null;
    let pop = null;
    let frozen = [];
    let lockedScroll = null;

    function setOpen(key) {
      openCat = openCat === key ? null : key;
      CATS.forEach((c) => lists[c.key].classList.toggle("st-open", c.key === openCat));
    }

    function renderRows(cat) {
      const list = lists[cat.key];
      list.innerHTML = "";
      partsOf(cat).forEach((p) => {
        const row = el("div", "st-row");
        row.appendChild(PartArt.box(p.id, "pa-thumb", false, p.img)); // small picture with the glow of its rarity
        const t = el("div", "st-rt");
        t.appendChild(el("b", "", nameOf(cat, p)));
        t.appendChild(el("small", "br-dim", yearOf(p) + "  |  " + (isDisk(cat) ? "capacity " + p.gb + " GB" : sizeOf(cat) + " GB")));
        if (!isDisk(cat) && typeof Compat !== "undefined" && !Compat.partFits(cat.key, p.tier).ok) {
          t.appendChild(el("small", "st-nofit", "DOES NOT FIT YOUR PC"));
        }
        row.appendChild(t);
        const inst = installedNow(cat, p);
        const own = ownedCount(cat, p);
        let tag = "";
        if (isDisk(cat) && !inst && p.tier < Hardware.installed.disk) tag = "OLD";
        else if (inst && own) tag = "IN USE +" + own;
        else if (inst) tag = "IN USE";
        else if (own) tag = own > 1 ? "OWNED x" + own : "OWNED";
        if (tag) row.appendChild(el("span", "st-tag", tag));
        b.hot(row, () => openDetail(cat, p));
        list.appendChild(row);
      });
    }

    CATS.forEach((cat) => {
      const box = el("div", "st-cat");
      const head = el("div", "st-head");
      head.appendChild(el("div", "st-title", cat.title));
      if (cat.img) {
        const im = document.createElement("img");
        im.className = "st-catimg";
        im.alt = "";
        im.src = cat.img;
        head.appendChild(im);
      } else {
        head.appendChild(el("div", "st-catimg st-ph", cat.title));
      }
      head.appendChild(el("small", "st-count br-dim", partsOf(cat).length + " parts  \u25BE"));
      b.hot(head, () => setOpen(cat.key));
      box.appendChild(head);
      const list = el("div", "st-list");
      lists[cat.key] = list;
      box.appendChild(list);
      page.appendChild(box);
      rowsOf[cat.key] = true;
      renderRows(cat);
    });

    // ---- p1: UPGRADES (ACCURACY: 10 levels, opens after EUCLID'S-RAGE) ----
    let offUp = null;
    if (typeof Upgrades !== "undefined") {
      const A = Upgrades.AIM;
      const upBox = el("div", "st-cat st-up");
      page.appendChild(upBox);
      const renderUp = () => {
        upBox.innerHTML = "";
        const open = Upgrades.aimUnlocked();
        const lv = Upgrades.aimLevel();
        const head = el("div", "st-head");
        head.appendChild(el("div", "st-title", "UPGRADES"));
        upBox.appendChild(head);
        const card = el("div", "st-upcard" + (open ? "" : " st-uplocked"));
        card.appendChild(el("div", "st-pt", A.name + (open ? "   LV " + lv + " / 10" : "")));
        if (!open) {
          card.appendChild(el("div", "st-desc", "LOCKED  \u{1F512}"));
          card.appendChild(el("small", "br-dim", A.unlockText));
          upBox.appendChild(card);
          return;
        }
        const pips = el("div", "st-pips");
        for (let i = 1; i <= 10; i++) pips.appendChild(el("span", "st-pip" + (i <= lv ? " st-pip-on" : "")));
        card.appendChild(pips);
        card.appendChild(el("div", "st-desc", lv ? A.levels[lv - 1].txt : "Your bullets fly straight. Moving enemies dodge them."));
        const price = Upgrades.priceNext();
        if (price === null) {
          card.appendChild(el("div", "st-joke", "MAX LEVEL. The bullet never lets go."));
        } else {
          card.appendChild(el("small", "br-dim", "NEXT  LV " + (lv + 1) + ":  " + A.levels[lv].txt));
          card.appendChild(el("div", "st-joke", "\u201C" + A.joke + "\u201D"));
          const msg = el("div", "st-msg", Wallet.can(price) ? "" : "NOT ENOUGH KREPT: " + Upgrades.fmt(price - Wallet.get()) + " more needed");
          card.appendChild(msg);
          const buyBtn = el("div", "br-btn st-enter" + (Wallet.can(price) ? "" : " st-off"), "Buy LV " + (lv + 1) + "  -  " + Upgrades.fmt(price) + " krept");
          b.hot(buyBtn, () => {
            const r = Upgrades.buyAim();
            if (r.ok) {
              renderUp();
              refreshBar();
              if (b.say) b.say("UPGRADED", 1800);
            } else {
              msg.textContent = r.msg;
              if (b.say) b.say(r.msg, 2400);
            }
          });
          card.appendChild(buyBtn);
        }
        upBox.appendChild(card);
      };
      renderUp();
      const onWallet2 = () => renderUp();
      Wallet.on(onWallet2);
      offUp = () => Wallet.off(onWallet2);
    }

    // ---- the small details window: Cancel / Enter ----
    function freeze() {
      frozen = [];
      b.root.querySelectorAll(".os-hot").forEach((e) => {
        if (pop && pop.contains(e)) return;
        e.classList.remove("os-hot");
        frozen.push(e);
      });
    }
    function thaw() {
      frozen.forEach((e) => e.classList.add("os-hot"));
      frozen = [];
    }
    function closeDetail() {
      if (!pop) return;
      pop.remove();
      pop = null;
      thaw();
      if (lockedScroll) {
        lockedScroll.el.style.overflow = lockedScroll.was;
        lockedScroll = null;
      }
    }

    function openDetail(cat, p) {
      closeDetail();
      const d = info(p);
      const need = sizeOf(cat);
      const price = priceOf(p);

      pop = el("div", "st-ov");
      const sc = b.root.parentElement; // the scrolling window body
      if (sc) {
        pop.style.top = sc.scrollTop + "px";
        pop.style.height = sc.clientHeight + "px";
        lockedScroll = { el: sc, was: sc.style.overflow };
        sc.style.overflow = "hidden";
      }
      const card = el("div", "st-pop");
      card.appendChild(el("div", "st-pt", nameOf(cat, p)));
      const sub = el("small", "br-dim", cat.sub + "  |  " + yearOf(p));
      if (!isDisk(cat)) {
        sub.appendChild(document.createTextNode("  |  "));
        sub.appendChild(el("span", "pa-name pa-" + PartArt.rarityOf(p.id), PartArt.rarityName(p.id)));
      }
      card.appendChild(sub);
      card.appendChild(PartArt.box(p.id, "pa-big", true, p.img)); // the big picture: under the name, above the text and the joke
      if (d.desc) card.appendChild(el("div", "st-desc", d.desc));
      if (d.joke) card.appendChild(el("div", "st-joke", "\u201C" + d.joke + "\u201D"));

      const facts = el("div", "st-facts");
      const free = Inventory.free();
      const fSize = el("div", "st-fact" + (!isDisk(cat) && free < need ? " st-bad" : ""));
      fSize.appendChild(el("small", "br-dim", isDisk(cat) ? "CAPACITY" : "STORAGE"));
      fSize.appendChild(el("b", "", isDisk(cat) ? p.gb + " GB  (now " + Inventory.capacity() + ")" : need + " GB  (" + free + " free)"));
      const fPrice = el("div", "st-fact");
      fPrice.appendChild(el("small", "br-dim", "PRICE"));
      fPrice.appendChild(el("b", "", price === null ? "soon" : price + " krept"));
      facts.appendChild(fSize);
      facts.appendChild(fPrice);
      if (!isDisk(cat) && price) {
        const fSell = el("div", "st-fact");
        fSell.appendChild(el("small", "br-dim", "SELLS FOR"));
        fSell.appendChild(el("b", "", sellPrice(cat.key, p.tier) + " krept"));
        facts.appendChild(fSell);
      }
      card.appendChild(facts);

      if (!isDisk(cat) && typeof Compat !== "undefined") {
        // buying is always allowed (you may buy for a future build); this only tells the truth about your PC today
        const fit = Compat.partFits(cat.key, p.tier);
        card.appendChild(el("div", "st-fit " + (fit.ok ? "st-fit-ok" : "st-fit-bad"), fit.ok ? "FITS YOUR PC" : "DOES NOT FIT YOUR PC: " + fit.why));
      }
      const msg = el("div", "st-msg", "");
      const c0 = check(cat, p);
      if (!c0.ok) msg.textContent = c0.why;
      card.appendChild(msg);

      const row = el("div", "br-row st-btns");
      const cancel = el("div", "br-btn", "Cancel");
      const enter = el("div", "br-btn st-enter" + (c0.ok ? "" : " st-off"), "Enter");
      b.hot(cancel, closeDetail);
      b.hot(enter, () => {
        const r = buy(cat, p);
        if (r.ok) {
          closeDetail();
          renderRows(cat);
          refreshBar();
          if (b.say) b.say("PURCHASED", 1800);
        } else {
          msg.textContent = r.msg;
          if (b.say) b.say(r.msg, 2400);
        }
      });
      row.appendChild(cancel);
      row.appendChild(enter);
      card.appendChild(row);
      pop.appendChild(card);
      b.root.appendChild(pop);
      freeze();
    }

    // leaving the page: close the window, stop listening to the wallet
    b.onLeave(() => {
      closeDetail();
      Wallet.off(onWallet);
      if (offUp) offUp();
    });
  }

  return { buildPage: buildPage, check: check, buy: buy, sellPrice: sellPrice, SELL_RATE: SELL_RATE, cats: CATS };
})();
