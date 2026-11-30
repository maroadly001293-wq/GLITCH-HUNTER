import os

def patch_file(filepath, old_text, new_text, anchor_text):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    assert anchor_text in content, f"Assertion failed: Anchor text not found in {filepath}!"
    assert old_text in content, f"Assertion failed: Target text not found in {filepath}!"
    content = content.replace(old_text, new_text, 1)
    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)
    print(f"✅ Successfully patched {filepath}")

# 1. Patch index.html
html_target = """        <button id="moveButton" class="primary-button">
          MOVE <span>→</span>
        </button>"""
html_new = """        <div class="krept-counter">
          TOTAL KREPT: <strong id="menuKreptValue">0</strong>
        </div>

        <button id="moveButton" class="primary-button">
          MOVE <span>→</span>
        </button>

        <div class="coming-soon-merch">
          <span>COMING SOON!</span>
        </div>"""
patch_file("index.html", html_target, html_new, '<section id="mainMenu" class="screen">')

# 2. Patch styles/main.css
css_new = """/* ===== MENU EXTRAS (v1.0) ===== */
.krept-counter {
  margin-top: 20px;
  font-size: 12px;
  letter-spacing: 2px;
  color: #819181;
}
.krept-counter strong {
  color: var(--green);
  font-size: 16px;
  text-shadow: 0 0 10px var(--green);
}
.coming-soon-merch {
  margin: 20px auto 0;
  padding: 15px;
  border: 1px dashed #254025;
  background: #001000b8;
  color: #506050;
  font-size: 11px;
  letter-spacing: 3px;
  width: 190px;
  text-align: center;
}

/* VIRTUAL JOYSTICK */"""
patch_file("styles/main.css", "/* VIRTUAL JOYSTICK */", css_new, "/* VIRTUAL JOYSTICK */")

# 3. Patch src/main.js
js_target = """function gameOver() {
  mode = "gameover";
  bankRun();
  overAt = elapsed;
  resetJoystick();
  statusText.textContent = "SYSTEM OVERLOAD";
}"""
js_new = """// ===== MENU UI (v1.0) =====
const menuKreptEl = document.getElementById("menuKreptValue");
function updateMenuKrept() {
  if (menuKreptEl && typeof Wallet !== 'undefined') {
    menuKreptEl.textContent = Wallet.get();
  }
}
document.addEventListener("DOMContentLoaded", updateMenuKrept);

function gameOver() {
  mode = "gameover";
  bankRun();
  overAt = elapsed;
  resetJoystick();
  statusText.textContent = "SYSTEM OVERLOAD";
  updateMenuKrept();
}"""
patch_file("src/main.js", js_target, js_new, "function gameOver() {")
