// patch-m1: only refreshes the browser cache (new ?v=m1 on every script/style of game.html).
// All the new parts, pictures and code come as plain files in the zip: unzip over the project first, then:
//   node tools/patch-m1.js
const fs = require("fs");
const path = require("path");
const f = path.join(__dirname, "..", "Tutorial", "game.html");
let h = fs.readFileSync(f, "utf8");
const n = (h.match(/\?v=[a-z0-9]+/g) || []).length;
h = h.replace(/\?v=[a-z0-9]+/g, "?v=m1");
fs.writeFileSync(f, h);
console.log("OK: " + n + " links now use ?v=m1");
