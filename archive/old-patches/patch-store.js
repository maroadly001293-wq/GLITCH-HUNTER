// Store patch: run once from the repo root:  node tools/patch-store.js
// Edits game.html (new scripts/css, new ?v=) and Tutorial/src/os/apps/browser.js (store page).
const fs = require("fs");
const path = require("path");
function edit(file, fn) {
  const p = path.join(__dirname, "..", file);
  const old = fs.readFileSync(p, "utf8");
  const out = fn(old);
  if (out === old) { console.log("no change:", file); return; }
  fs.mkdirSync(path.join(__dirname, "backup-store"), { recursive: true });
  fs.writeFileSync(path.join(__dirname, "backup-store", path.basename(file) + ".bak"), old);
  fs.writeFileSync(p, out);
  console.log("patched:", file);
}
function must(s, anchor) { if (s.indexOf(anchor) === -1) { console.error("ANCHOR NOT FOUND:", anchor); process.exit(1); } }

edit("Tutorial/game.html", (s) => {
  if (s.indexOf("src/store.js") === -1) {
    const css = '<link rel="stylesheet" href="styles/os.css';
    must(s, css);
    s = s.replace(/(<link rel="stylesheet" href="styles\/os\.css[^>]*>)/, '$1\n  <link rel="stylesheet" href="styles/store.css?v=h1">');
    const inv = /(<script src="src\/player\/inventory\.js[^>]*><\/script>)/;
    must(s, "src/player/inventory.js");
    s = s.replace(inv, '$1\n  <script src="src/store-data.js?v=h1" defer></script>\n  <script src="src/store.js?v=h1" defer></script>');
  }
  return s.replace(/\?v=g1/g, "?v=h1");
});

edit("Tutorial/src/os/apps/browser.js", (s) => {
  if (s.indexOf("Store.buildPage") === -1) {
    const old = `    build(page, b) {
      page.appendChild(b.el("div", "br-h", "Parts store"));
      const w = typeof Wallet !== "undefined" ? Wallet.get() : 0;
      page.appendChild(b.el("div", "br-card", "Your balance: " + w + " krept"));
      page.appendChild(b.el("div", "br-card br-dim", "The shelves are still empty. The parts arrive in the next update."));
    }`;
    must(s, old);
    s = s.replace(old, `    build(page, b) {
      Store.buildPage(page, b);
    }`);
  }
  if (s.indexOf("say: win.say") === -1) {
    const a = "      hot: win.hot,\n";
    must(s, a);
    s = s.replace(a, a + "      say: win.say,\n");
  }
  return s;
});
console.log("done");
