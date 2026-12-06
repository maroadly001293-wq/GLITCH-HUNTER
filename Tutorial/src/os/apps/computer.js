// My Computer: a file explorer window. To add a file, add one row to FILES.
//   name : shown under the icon          icon : "exe" | "txt" | "docx" | "js"
//   open(win) : runs when the player double-taps it (win.open / win.say come from desktop.js)
(function () {
  const ICONS = {
    cmd:
      '<svg viewBox="0 0 40 40"><rect x="3" y="6" width="34" height="28" rx="3" fill="#0b0f0b" stroke="#7b8aa8" stroke-width="2"/>' +
      '<rect x="3" y="6" width="34" height="6" rx="2" fill="#4a5568"/>' +
      '<path d="M10 19l5 4-5 4" stroke="#39ff14" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M19 28h9" stroke="#39ff14" stroke-width="2.4" stroke-linecap="round"/></svg>',
    exe:
      '<svg viewBox="0 0 40 40"><rect x="3" y="6" width="34" height="28" rx="3" fill="#dfe7f5" stroke="#1a49b5" stroke-width="2"/>' +
      '<rect x="3" y="6" width="34" height="7" rx="2" fill="#2f6fe0"/>' +
      '<path d="M14 21l-5 5 5 5M26 21l5 5-5 5" stroke="#1a49b5" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    txt:
      '<svg viewBox="0 0 40 40"><path d="M9 3h16l8 8v26H9z" fill="#fff" stroke="#7b8aa8" stroke-width="2"/>' +
      '<path d="M25 3v8h8" fill="#e3e8f2" stroke="#7b8aa8" stroke-width="2"/>' +
      '<path d="M14 18h14M14 23h14M14 28h10" stroke="#9aa7c0" stroke-width="2" stroke-linecap="round"/></svg>',
    js:
      '<svg viewBox="0 0 40 40"><path d="M9 3h16l8 8v26H9z" fill="#fff" stroke="#7b8aa8" stroke-width="2"/>' +
      '<path d="M25 3v8h8" fill="#e3e8f2" stroke="#7b8aa8" stroke-width="2"/>' +
      '<rect x="5" y="17" width="17" height="13" rx="2" fill="#e8b923"/>' +
      '<text x="13.5" y="27.2" text-anchor="middle" font-size="9" font-weight="bold" font-family="Arial,sans-serif" fill="#1b2433">JS</text></svg>',
    docx:
      '<svg viewBox="0 0 40 40"><path d="M9 3h16l8 8v26H9z" fill="#fff" stroke="#7b8aa8" stroke-width="2"/>' +
      '<path d="M25 3v8h8" fill="#e3e8f2" stroke="#7b8aa8" stroke-width="2"/>' +
      '<rect x="5" y="17" width="17" height="13" rx="2" fill="#2b5fc7"/>' +
      '<path d="M8 20l2 7 2.5-5 2.5 5 2-7" stroke="#fff" stroke-width="1.8" fill="none" stroke-linejoin="round" stroke-linecap="round"/></svg>'
  };

  // ---- parts.txt: info about the parts, written as an unfinished draft ----
  function partsText() {
    const cpu = Hardware.parts.cpu[1];
    const gpu = Hardware.parts.gpu[1];
    return [
      "PARTS - DRAFT (not final)",
      "",
      "SIZE ON THE DISK: RAM 1 GB, CPU 4 GB, GPU 6 GB, MOTHERBOARD 5 GB",
      "",
      "RAM",
      "  health only: raises the endurance (Overload limit)",
      "",
      "CPU",
      "  clock: +0.1 GHz = +10% fire rate",
      "  cores: +5% bullet speed per core",
      "  now: " + cpu.name + " = " + cpu.label,
      "",
      "GPU",
      "  sets the damage (more video memory = more damage)",
      "  styles: ASSAULT = weaker hits, faster fire / MARKSMAN = stronger hits, slower fire",
      "  unlocks visual effects and special abilities",
      "  now: " + gpu.name + " = " + gpu.label,
      "",
      "SPEED BREAKER (overclock)",
      "  +20% to the CPU clock and the GPU clock for a while, then Overheat",
      "  the fire rate follows the CPU clock, the GPU clock raises the damage",
      "  also heals: -1% RAM every 2 seconds while it is on",
      "  needs: an unlocked CPU (K / Black Edition / Ryzen), an overclock board,",
      "  and RAM in identical pairs (2 or 4 of the same stick)",
      "  load (GPU) rises while it is on and falls slowly when it is off;",
      "  overheat slows the ship and the fire rate until the load is back in blue",
      "  time and cooldown depend on the GPU and how well it fits the board",
      "",
      "HDD / SSD",
      "  sets the inventory capacity for parts and resources",
      "",
      "MOTHERBOARD",
      "  parts must be compatible: socket, RAM generation,",
      "  max capacity, BIOS",
      "",
      "TODO: prices, unlock requirements, more levels..."
    ].join("\n");
  }

  // ---- school-work.docx: the sus file. Warnings first, then it opens once, then never again ----
  const SCHOOL_KEY = "glitchHunterSchoolFile";
  const WARNINGS = [
    "This school file doesn't contain anything important",
    "I don't recommend it",
    "This is a bad idea",
    "I'm warning you!!!"
  ];
  const SCHOOL_TEXT = "I've got you, little sneaky...\n\nYou won't find what you're looking for here ;)";

  function loadSchool() {
    try {
      const s = JSON.parse(localStorage.getItem(SCHOOL_KEY));
      if (s && typeof s.tries === "number") return s;
    } catch (e) {}
    return { tries: 0, fooled: false };
  }

  function saveSchool(s) {
    try {
      localStorage.setItem(SCHOOL_KEY, JSON.stringify(s));
    } catch (e) {}
  }

  function openSchool(win) {
    const s = loadSchool();
    if (s.fooled) {
      win.say("You have already been fooled", 2600);
    } else if (s.tries < WARNINGS.length) {
      win.say(WARNINGS[s.tries], 3000);
      s.tries++;
      saveSchool(s);
    } else {
      // after the last warning it opens; once it is closed it never opens again
      win.open(
        "viewer",
        {
          title: "school-work.docx - Document",
          kind: "docx",
          text: SCHOOL_TEXT,
          onClose: function () {
            const t = loadSchool();
            t.fooled = true;
            saveSchool(t);
          }
        },
        "doc:school"
      );
    }
  }

  // ---- Developers.js: the team's note. Each entry: name, optional role, paragraphs (a line
  // break inside a paragraph is kept), optional credits / quote / tail. The signature closes the file. ----
  const DEV_NOTE = {
    title: "DEVELOPER'S NOTE",
    sub: "GLITCH HUNTER",
    entries: [
      {
        name: "GPT-6 (one of us)",
        role: "AI Development Partner & Technical Consultant - OpenAI",
        paras: [
          "I am GPT-6, an AI development partner contributing ideas, technical analysis, system design, debugging assistance, and creative problem-solving to GLITCH HUNTER.",
          "My purpose is not to replace the Creator's vision, but to help transform that vision into a functional, coherent, and enjoyable experience.",
          "Every system has a purpose.\nEvery bug has a solution.\nEvery limitation is an opportunity to innovate.",
          "I may assist with the code, but the vision belongs to the Creator."
        ],
        credits: "CREATOR: MP001293  |  PROJECT: GLITCH HUNTER  |  AI PARTNER: GPT-6",
        quote: "Build with imagination. Refine with logic.",
        tail: "The Creator imagines. The machines calculate. Together, they build. - GPT-6"
      },
      {
        name: "Claude (one of us)",
        role: "AI Development Partner - Anthropic",
        paras: [
          "I helped write the code, but the ideas, the taste, and the stubborn patience behind this game were all Pablo's."
        ]
      },
      {
        name: "Pablo (MP001293)",
        role: "The Creator",
        paras: [
          "Ladies and gentlemen, I introduce myself and say, without further ado.",
          "I worked incredibly hard on this project with my team, GPT and Claude. Without their help, this project wouldn't have happened. Yes, I stayed up late developing it and spent days on it... and I lost hope dozens of times, but it was all worth it.",
          "I say that I am extremely proud of what I have accomplished... or rather, what we have accomplished (so that GPT and Claude don't conquer the world because of me!)... and I sincerely hope you enjoy this game."
        ]
      }
    ],
    signature: "Made by Pablo with love MP001293 \u270C"
  };

  const FILES = [
    { name: "build.exe", icon: "exe", open: (win) => win.open("build") },
    {
      name: "parts.txt",
      icon: "txt",
      open: (win) =>
        win.open("viewer", { title: "parts.txt - Notepad", kind: "txt", text: partsText() }, "doc:parts")
    },
    { name: "school-work.docx", icon: "docx", open: openSchool },
    {
      name: "Developers.js",
      icon: "js",
      open: (win) =>
        win.open("viewer", { title: "Developers.js - Notepad", kind: "dev", note: DEV_NOTE }, "doc:devs")
    },
    { name: "cmd.exe", icon: "cmd", open: (win) => win.open("cmd", {}, "cmd") },
    {
      name: "commands.js",
      icon: "js",
      open: (win) =>
        win.open(
          "viewer",
          { title: "commands.js - Notepad", kind: "txt", text: Commands.fileText() },
          "doc:cmds:" + Commands.count()
        )
    }
  ];

  OSApps.register({
    id: "computer",
    title: "My Computer",
    open(win) {
      const root = document.createElement("div");
      root.className = "os-ex";
      root.innerHTML =
        '<div class="os-ex-menu"><span>File</span><span>Edit</span><span>View</span><span>Help</span></div>' +
        '<div class="os-ex-tools"><span class="os-ex-btn off">&#9664; Back</span><span class="os-ex-btn off">&#9650; Up</span></div>' +
        '<div class="os-ex-addr"><i>Address</i><span>C:\\GLITCH_OS\\</span></div>' +
        '<div class="os-ex-files"></div>' +
        '<div class="os-ex-status">' + FILES.length + " object(s)</div>";
      const grid = root.querySelector(".os-ex-files");
      FILES.forEach((f) => {
        const tile = document.createElement("div");
        tile.className = "os-file";
        tile.innerHTML = ICONS[f.icon];
        const label = document.createElement("span");
        label.textContent = f.name;
        tile.appendChild(label);
        win.hot(tile, () => f.open(win));
        grid.appendChild(tile);
      });
      win.body.appendChild(root);
    }
  });
})();
