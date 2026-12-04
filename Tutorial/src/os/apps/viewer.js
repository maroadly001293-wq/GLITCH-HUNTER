// Document viewer used by files in My Computer (txt = Notepad look, docx = page look).
// Not listed on the desktop or Start menu: apps open it with win.open("viewer", data, key).
//   data = { title, kind: "txt" | "docx", text, onClose? }
OSApps.register({
  id: "viewer",
  title: "Document",
  open(win, ctx) {
    const d = ctx.result || {};
    win.setTitle(d.title || "Document");
    if (typeof d.onClose === "function") win.onClose = d.onClose;
    const root = document.createElement("div");
    root.className = "os-doc os-doc-" + (d.kind || "txt");
    root.innerHTML = '<div class="os-ex-menu"><span>File</span><span>Edit</span><span>Format</span><span>Help</span></div>';
    const page = document.createElement("div");
    page.className = "os-doc-page";
    page.textContent = d.text || "";
    root.appendChild(page);
    win.body.appendChild(root);
  }
});
