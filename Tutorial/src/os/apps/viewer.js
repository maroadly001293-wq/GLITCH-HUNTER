// Document viewer used by files in My Computer (txt = Notepad look, docx = page look).
// Not listed on the desktop or Start menu: apps open it with win.open("viewer", data, key).
//   data = { title, kind: "txt" | "docx", text, onClose? }
//   kind "dev" shows a team note instead of plain text: data.note = { title, sub, entries, signature }
//   (see Developers.js in apps/computer.js)
function buildNote(page, n) {
  function add(parent, cls, text) {
    const el = document.createElement("div");
    el.className = cls;
    el.textContent = text;
    parent.appendChild(el);
    return el;
  }
  add(page, "os-dev-title", n.title || "");
  if (n.sub) add(page, "os-dev-sub", n.sub);
  (n.entries || []).forEach((e) => {
    const card = document.createElement("div");
    card.className = "os-dev-card";
    add(card, "os-dev-name", e.name || "");
    if (e.role) add(card, "os-dev-role", e.role);
    (e.paras || []).forEach((t) => add(card, "os-dev-p", t));
    if (e.credits) add(card, "os-dev-credits", e.credits);
    if (e.quote) add(card, "os-dev-quote", e.quote);
    if (e.tail) add(card, "os-dev-tail", e.tail);
    page.appendChild(card);
  });
  if (n.signature) add(page, "os-dev-sign", n.signature);
}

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
    if (d.kind === "dev" && d.note) buildNote(page, d.note);
    else page.textContent = d.text || "";
    root.appendChild(page);
    win.body.appendChild(root);
  }
});
