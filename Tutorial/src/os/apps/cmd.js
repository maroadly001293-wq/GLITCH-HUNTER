// cmd.exe: a small terminal. The player types a code and presses Enter (or taps ENTER).
// The codes themselves live in src/os/commands.js. Opened from My Computer (cmd.exe).
// ctx.sandbox() (given by desktop.js) leaves the desktop and starts the sandbox zone.
OSApps.register({
  id: "cmd",
  title: "cmd.exe",
  open(win, ctx) {
    const PROMPT = "C:\\GLITCH_OS>";
    const root = document.createElement("div");
    root.className = "os-cmd";

    const out = document.createElement("div");
    out.className = "os-cmd-out";

    const row = document.createElement("div");
    row.className = "os-cmd-row";
    const inWrap = document.createElement("div");
    inWrap.className = "os-cmd-in";
    const pr = document.createElement("span");
    pr.textContent = PROMPT;
    const input = document.createElement("input");
    input.type = "text";
    input.setAttribute("autocapitalize", "off");
    input.setAttribute("autocomplete", "off");
    input.setAttribute("autocorrect", "off");
    input.setAttribute("spellcheck", "false");
    input.setAttribute("enterkeyhint", "go");
    inWrap.appendChild(pr);
    inWrap.appendChild(input);
    const go = document.createElement("div");
    go.className = "os-cmd-go";
    go.textContent = "ENTER";
    row.appendChild(inWrap);
    row.appendChild(go);

    root.appendChild(out);
    root.appendChild(row);
    win.body.appendChild(root);

    function print(text, cls) {
      const l = document.createElement("div");
      l.className = "os-cmd-line" + (cls ? " " + cls : "");
      l.textContent = text === "" ? "\u00A0" : text;
      out.appendChild(l);
      win.body.scrollTop = win.body.scrollHeight;
    }

    print("glitch.OS [Version 1.0]");
    print("(c) SMART COOKING");
    print("");

    let busy = false;
    function submit() {
      if (busy) return;
      const text = input.value;
      if (!text.trim()) return;
      input.value = "";
      print(PROMPT + text);
      const r = Commands.run(text);
      r.lines.forEach((l) => print(l, r.known ? "" : "os-cmd-err"));
      print("");
      if (r.known && typeof r.entry.after === "function") {
        busy = true;
        setTimeout(function () {
          busy = false;
          try {
            r.entry.after(ctx);
          } catch (e) {}
        }, 700);
      }
    }

    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        submit();
      }
    });
    win.hot(inWrap, function () {
      input.focus();
    });
    win.hot(go, submit);
  }
});
