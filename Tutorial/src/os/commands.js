// ===== COMMANDS (the codes of cmd.exe) =====
// The codes of the game live HERE, inside the files. To add a code: add one row to LIST.
// To remove a code: delete its row. Nothing else needs to change.
//   code  : what the player types (any letter case works: Hot-Banana = hot-banana)
//   info  : short note shown next to the code in the file commands.js (My Computer)
//   lines : text printed in cmd.exe when the code runs
//   after : runs about 0.7 s later. ctx comes from the app: ctx.sandbox() starts the sandbox zone
//
// The file commands.js in My Computer is only a memory: it shows the codes that were typed AND
// exist in LIST, numbered in the order of the first use. A code that is used again is not added
// again and never changes its number.
const Commands = (function () {
  const KEY = "glitchHunterCmdLog";

  const LIST = [
    {
      code: "rip&tear",
      info: "DOOM.EXE",
      lines: ["unpacking DOOM.EXE ...", "DOOM.EXE is now on the desktop. Starting it ..."],
      after: (ctx) => {
        if (typeof DoomGame !== "undefined") DoomGame.unlock();
        ctx.openApp("doom", "play");
      }
    },
    {
      code: "chain-breaker",
      info: "opens every raid and difficulty",
      lines: ["breaking every chain ...", "all raids and difficulties are open."],
      after: () => Difficulty.unlockAll()
    },
    {
      code: "chain-me",
      info: "locks the raids again (test)",
      lines: ["forging the chains again ...", "raid progress cleared."],
      after: () => Difficulty.resetAll()
    },
    {
      // typed as big-<amount>-deal, for example big-50000-deal (the amount is read from the text, see run())
      code: "big-N-deal",
      info: "adds krept (big-50000-deal = 50,000)",
      lines: [],
      after: () => {}
    },
    {
      code: "hot-banana",
      info: "sandbox zone",
      lines: ["loading sandbox zone ..."],
      after: (ctx) => ctx.sandbox()
    }
  ];

  let log = [];
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(s)) log = s.filter((x) => typeof x === "string");
  } catch (e) {}

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(log));
    } catch (e) {}
  }

  function find(text) {
    const t = String(text).trim().toLowerCase();
    const m = /^big-(\d{1,12})-deal$/.exec(t);
    if (m) {
      const n = parseInt(m[1], 10);
      return {
        code: "big-N-deal",
        info: "adds krept",
        lines: n > 0 ? ["transferring " + n.toLocaleString("en-US") + " krept ...", "done. a very big deal."] : ["a deal of nothing. nothing happened."],
        after: () => {
          if (n > 0 && typeof Wallet !== "undefined") Wallet.add(n);
        }
      };
    }
    return LIST.find((e) => e.code.toLowerCase() === t) || null;
  }

  return {
    // returns { known, entry, lines }
    run(text) {
      const e = find(text);
      if (!e) {
        return {
          known: false,
          entry: null,
          lines: ["'" + String(text).trim() + "' is not recognized as an internal or external command."]
        };
      }
      if (log.indexOf(e.code) === -1) {
        log.push(e.code);
        save();
      }
      return { known: true, entry: e, lines: e.lines || [] };
    },

    count() {
      return log.length;
    },

    // text of the file commands.js (My Computer)
    fileText() {
      const rows = [];
      log.forEach((code, i) => {
        const e = LIST.find((x) => x.code === code);
        if (e) rows.push(String(i + 1).padStart(2, " ") + "  " + e.code + (e.info ? "    // " + e.info : ""));
      });
      return ["// commands.js", "// the codes you have used, in the order of the first use", ""]
        .concat(rows.length ? rows : ["// (empty)"])
        .join("\n");
    }
  };
})();
