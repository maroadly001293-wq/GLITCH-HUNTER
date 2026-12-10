// Disk patch: run once from the repo root:  node tools/patch-disks.js
// Adds the 7 disk sizes to hardware.js and Inventory.upgradeDisk() to inventory.js.
const fs = require("fs");
const path = require("path");
function edit(file, fn) {
  const p = path.join(__dirname, "..", file);
  const old = fs.readFileSync(p, "utf8");
  const out = fn(old);
  if (out === old) { console.log("no change:", file); return; }
  fs.mkdirSync(path.join(__dirname, "backup-store"), { recursive: true });
  fs.writeFileSync(path.join(__dirname, "backup-store", path.basename(file) + ".disks.bak"), old);
  fs.writeFileSync(p, out);
  console.log("patched:", file);
}
function must(s, a) { if (s.indexOf(a) === -1) { console.error("ANCHOR NOT FOUND:", a); process.exit(1); } }

edit("Tutorial/src/hardware.js", (s) => {
  if (s.indexOf('"SSD 1 TB"') !== -1) return s;
  const old = '    disk: { 1: { name: "Level 1 Disk", gb: 20, label: "20 GB" } }';
  must(s, old);
  return s.replace(old, `    // disk sizes: level N = row N. Sold in the store as upgrades (src/store.js). Max = 1 TB.
    disk: {
      1: { name: "HDD 20 GB", gb: 20, label: "20 GB" },
      2: { name: "HDD 32 GB", gb: 32, label: "32 GB" },
      3: { name: "HDD 64 GB", gb: 64, label: "64 GB" },
      4: { name: "SSD 128 GB", gb: 128, label: "128 GB" },
      5: { name: "SSD 256 GB", gb: 256, label: "256 GB" },
      6: { name: "SSD 512 GB", gb: 512, label: "512 GB" },
      7: { name: "SSD 1 TB", gb: 1024, label: "1 TB" }
    }`);
});

edit("Tutorial/src/player/inventory.js", (s) => {
  if (s.indexOf("upgradeDisk") !== -1) return s;
  const a = "    load: load\n  };";
  must(s, a);
  return s.replace(a, `    // the store sells bigger disks: the new one replaces the installed one at once
    upgradeDisk(level) {
      if (!has("disk", level)) return fail("Unknown disk");
      if (level <= Hardware.installed.disk) return fail("You already have this size or bigger");
      Hardware.install("disk", level);
      return done("Disk upgraded to " + Hardware.parts.disk[level].name);
    },

    load: load
  };`);
});
console.log("done");
