// ===== LANGUAGE (English / Arabic) =====
// Lang.t("English text")  ->  the Arabic text when the game is in Arabic and the sentence is in AR below, else the English text.
// Lang.get() -> "en" | "ar".   Lang.set("ar") saves the choice (localStorage glitchHunterLang) and tells every listener.
// The switch is in the desktop: Start menu > Language.
//
// HOW TO TRANSLATE MORE: add one line  "English text": "النص العربي",  to AR below. Nothing else.
// Texts that are built from pieces (numbers, names) are translated piece by piece (see t2 / tn).
// Things not in AR yet simply stay in English: the game never breaks because of a missing line.
const Lang = (function () {
  const KEY = "glitchHunterLang";
  let cur = "en";
  try {
    const s = localStorage.getItem(KEY);
    if (s === "ar" || s === "en") cur = s;
  } catch (e) {}
  const listeners = [];

  const AR = {
    // ---- the Start menu + desktop
    "Language": "اللغة",
    "English": "الإنجليزية",
    "Arabic": "العربية",
    "Control": "التحكم",
    "Touch": "اللمس",
    "Ship": "المركبة",
    "Restart": "إعادة التشغيل",
    "Shut Down": "إيقاف التشغيل",
    "LOCKED": "مقفل",
    "Photo Gallery": "معرض الصور",
    "My Computer": "جهازي",
    "Browser": "المتصفح",
    "Home": "الرئيسية",
    "Store": "المتجر",
    "Raids": "الغارات",
    "Notifications": "الإشعارات",
    "Settings": "الإعدادات",
    "Recycle Bin": "سلة المحذوفات",
    "Paint": "الرسام",
    "UNKNOWN SYSTEM DETECTED": "تم اكتشاف نظام مجهول",
    "THE SYSTEM IS UNDER ATTACK": "النظام تحت الهجوم",
    "TOTAL KREPT:": "مجموع الكريبت:",
    "MOVE": "تحرّك",
    "COMING SOON!": "قريباً!",
    "BACK TO SMART COOKING\u2122": "العودة إلى SMART COOKING\u2122",
    "SURVIVAL PROTOCOL": "بروتوكول البقاء",
    "SURVIVE THE GLITCHES": "اصمد أمام الأخطاء",
    "LOAD": "الحمل",
    "ENTER": "ادخل",
    "MOVE THE SHIP ON A BUTTON, THEN DOUBLE-TAP THE JOYSTICK": "حرّك المركبة على زر، ثم المس عصا التحكم مرتين",
    "POWER ON": "تشغيل",
    "SYSTEM HALTED": "توقف النظام",
    "SANDBOX: HAKER-HALL": "منطقة التجارب: قاعة الهاكر",
    "HAKER-HALL": "قاعة الهاكر",
    "THE-HAKER SWARM": "سرب الهاكر",
    "SQUARE": "مربع",
    "CIRCLE": "دائرة",
    "TRIANGLE": "مثلث",
    "THE SWARM": "السرب",
    "THE-HAKER DEFEATED": "هُزم الهاكر",
    "Chapter": "الفصل",
    "raids": "غارات",
    "tap to open": "المس للفتح",
    "Coming soon": "قريباً",
    // ---- the Raid center
    "Raid center": "مركز الغارات",
    "ENTER RAID": "ادخل الغارة",
    "NORMAL": "عادي",
    "HARD": "صعب",
    "HACKER": "هاكر",
    "Stage": "المرحلة",
    "Map:": "الخريطة:",
    "Chapter 1: Regular Internet": "الفصل 1: الإنترنت العادي",
    "Regular Internet": "الإنترنت العادي",
    "The First Raid": "الغارة الأولى",
    "Euclid's Rage": "غضب إقليدس",
    "Core-Bay": "خليج النواة",
    "Dying Disk": "القرص المحتضر",
    "THE-HAKER": "الهاكر",
    "Sloume-A": "سلوم-أ",
    "Euclid's-rage": "غضب-إقليدس",
    "Core-Bay (map)": "خليج النواة",
    "Dying-Disk": "القرص-المحتضر",
    "Haker-Hall": "قاعة-الهاكر",
    "Finish it on any difficulty to open the next raid.": "أنهِها على أي صعوبة لتفتح الغارة التالية.",
    "ONE DIFFICULTY. No multipliers: this is the last fight of the demo.": "صعوبة واحدة فقط. بدون مضاعفات: هذه آخر معركة في النسخة التجريبية.",
    "THE HALL OF THE HAKER: a huge swarm of simple shapes, then the boss THE-HAKER (\"Spritev\"). One difficulty. Reward: 200,000 krept.": "قاعة الهاكر: سرب ضخم من الأشكال البسيطة، ثم البوس الهاكر (\"سبرايتف\"). صعوبة واحدة. الجائزة: 200,000 كريبت.",
    "SURVIVE": "اصمد",
    // ---- the game
    "SYSTEM ONLINE": "النظام يعمل",
    "RAID ACTIVE": "غارة نشطة",
    "SANDBOX ZONE": "منطقة التجارب",
    "PAUSED": "متوقف مؤقتاً",
    "RESUME": "استمرار",
    "QUIT TO DESKTOP": "الخروج إلى سطح المكتب",
    "QUIT TO MENU": "الخروج إلى القائمة",
    "II PAUSE": "II إيقاف",
    "OVERCLOCK": "رفع السرعة",
    "SYSTEM OVERLOAD": "انهيار النظام",
    "BOSS FIGHT": "معركة البوس",
    "KREPT": "كريبت",
    "KILLS": "القتلى",
    "BOSS:": "البوس:",
    // ---- THE-HAKER, the swarm and the fight
    "SWARM": "السرب",
    "THE-HAKER  \"Spritev\"": "الهاكر  \"سبرايتف\"",
    "[FIREWALL: BREAK THE SHAPES]": "[جدار الحماية: حطّم الأشكال]",
    "CODE FLOOD": "طوفان الشيفرة",
    "PHISHING": "الصيد",
    "NICE FILES": "ملفات جميلة",
    "TIME'S UP": "نفد وقتك",
    "LASER!!!": "ليزززر!!!",
    "FIREWALL": "جدار الحماية",
    "PHASE 2": "المرحلة 2",
    "PHASE 3": "المرحلة 3",
    "FAKE DESKTOP": "سطح مكتب مزيف",
    "MAP SHIFT": "تغيّر الخريطة",
    "BUTTONS DISABLED": "الأزرار معطّلة",
    "BUTTONS + OVERCLOCK LOCKED": "الأزرار + رفع السرعة مقفلة",
    "OVERCLOCK LOCKED": "رفع السرعة مقفل",
    "STOP!!!...": "قف!!!...",
    "Aren't you tired of all this?": "ألم تتعب من كل هذا؟",
    "Congratulations, you've completed the demo.": "مبروك، لقد أكملت النسخة التجريبية.",
    "WITH LOVE : MP001293": "WITH LOVE : MP001293",
    "tap to continue": "المس للمتابعة",
    "This is because you finished your math homework.": "هذا لأنك أنهيت واجب الرياضيات.",
    "Whoa, whoa, whoa!!! Calm down, chill.": "واو، واو، واو!!! اهدأ، استرخِ.",
    "Ow.": "آخ.",
    "...You know what? Enough. EVERYTHING. AT ONCE.": "...تعلم ماذا؟ كفى. كل شيء. دفعة واحدة.",
    // his lines
    "Oh. You made it through the maze. Cute.": "أوه. عبرتَ المتاهة. لطيف.",
    "I am THE-HAKER. Spritev, if you are nice. ...Spritev is my 'professional' name.": "أنا الهاكر. سبرايتف إن كنتَ لطيفاً. ...سبرايتف هو اسمي \"الاحترافي\".",
    "Notice the mask. Serious. Mysterious. ...Anonymous. I mean, anonymous. Lowercase.": "انتبه للقناع. جدي. غامض. ...مجهول. أقصد، مجهول الهوية. بحروف صغيرة.",
    "Free code! Do not read it, just dodge it.": "شيفرة مجانية! لا تقرأها، فقط تفاداها.",
    "I wrote this in an hour. Perfect on the first try.": "كتبتها في ساعة. مثالية من أول محاولة.",
    "Gone fishing. You are the fish.": "ذهبتُ للصيد. وأنت السمكة.",
    "Phishing! Get it? ...Because it is spelled with ph.": "فِشينغ! فهمتها؟ ...لأنها تُكتب بـ ph.",
    "You have such... lovely files. Shame if something ate them.": "عندك ملفات... جميلة جداً. من المؤسف لو أكلها شيء ما.",
    "Do not worry, they only bite a little.": "لا تقلق، هم يعضّون قليلاً فقط.",
    "Time is up! I have always wanted to say that.": "انتهى الوقت! لطالما أردتُ قول هذا.",
    "Buffering... your doom.": "جارٍ التحميل... هلاكك.",
    "LASERS! The classics never die.": "ليزر! الكلاسيكيات لا تموت.",
    "Do not stand in the lines. That is the whole trick.": "لا تقف على الخطوط. هذه هي الحيلة كلها.",
    "Firewall up! Good luck with the shapes.": "جدار الحماية يعمل! بالتوفيق مع الأشكال.",
    "Behold my shield. Free trial, but still.": "انظر إلى درعي. نسخة تجريبية، لكن مع ذلك.",
    "Okay, that firewall was a free trial anyway.": "حسناً، ذلك الجدار كان نسخة تجريبية على أي حال.",
    "Hey! That was expensive. ...It was free. But still.": "هيه! كان غالياً. ...كان مجانياً. لكن مع ذلك.",
    "Ouch. ...I mean: pfft, that tickled.": "آخ. ...أقصد: هه، دغدغني فقط.",
    "Hey, no fair! I am the main character here.": "هيه، هذا ظلم! أنا الشخصية الرئيسية هنا.",
    "Skill issue.": "مشكلة مهارة.",
    "That was a 'ouch' from the 'ouch' department.": "هذه \"آخ\" من قسم الـ\"آخ\".",
    "Delete... what was it... Ctrl something.": "احذف... ما كان... Ctrl شيء ما.",
    "Okay. The warm-up is over. I am getting seriously serious now.": "حسناً. انتهى الإحماء. سأصبح جاداً جداً الآن.",
    "We are... a lot of us. Okay, it is just me. And my mom, she watches.": "نحن... كثيرون. حسناً، أنا فقط. وأمي، هي تتفرج.",
    "You know what? Everything. At once. Multitasking, baby!": "تعلم ماذا؟ كل شيء. دفعة واحدة. تعدد المهام يا صاحبي!",
    "We do not forgive. We do not forget. We do forget the Wi-Fi password.": "لا نسامح. لا ننسى. لكننا ننسى كلمة سر الواي فاي.",
    "Wait, no, no! This is my real desktop! It does not work, it is only a picture! Do not click anything!": "انتظر، لا، لا! هذا سطح مكتبي الحقيقي! لا يعمل، هو مجرد صورة! لا تضغط على شيء!",
    "That folder is private. It says 'homework'. It is empty. Go away.": "ذلك المجلد خاص. مكتوب عليه \"واجب\". إنه فارغ. اذهب بعيداً."
  };

  function t(en) {
    if (cur === "ar") {
      const a = AR[en];
      if (a !== undefined) return a;
    }
    return en;
  }
  // pick between two ready texts
  function pick(en, ar) {
    return cur === "ar" && ar ? ar : en;
  }
  // "Stage 3 - Core-Bay": each piece is translated on its own
  function parts(list) {
    return list.map(t).join("");
  }

  // Every text node that is EXACTLY a sentence of AR is shown in Arabic (and back in English when the language changes).
  // So the fixed texts of the game (HUD, pause, banners...) follow the language without touching the code that writes them.
  function txNode(n) {
    const v = n.nodeValue;
    if (!v || n.__ar === v) return;
    if (cur !== "ar") return;
    const key = v.trim();
    const a = AR[key];
    if (a === undefined) return;
    n.__en = v;
    n.__ar = v.replace(key, a);
    n.nodeValue = n.__ar;
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) return txNode(root);
    const p = root.parentNode;
    if (root.nodeType === 1 && /^(SCRIPT|STYLE|TEXTAREA)$/.test(root.tagName)) return;
    const w = document.createTreeWalker(root, 4);
    let n;
    while ((n = w.nextNode())) txNode(n);
  }
  function revert() {
    const w = document.createTreeWalker(document.body, 4);
    let n;
    while ((n = w.nextNode())) {
      if (n.__ar !== undefined && n.nodeValue === n.__ar) n.nodeValue = n.__en;
      n.__ar = undefined;
    }
  }
  let obs = null;
  function watch() {
    if (obs || typeof MutationObserver === "undefined" || !document.body) return;
    obs = new MutationObserver((list) => {
      if (cur !== "ar") return;
      for (const m of list) {
        if (m.type === "characterData") txNode(m.target);
        else m.addedNodes.forEach((x) => walk(x));
      }
    });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true });
  }

  function apply() {
    try {
      document.documentElement.lang = cur;
      document.body.classList.toggle("lang-ar", cur === "ar");
      watch();
      if (cur === "ar") walk(document.body);
      else revert();
    } catch (e) {}
  }
  document.addEventListener("DOMContentLoaded", apply);
  apply();

  return {
    t: t,
    pick: pick,
    parts: parts,
    AR: AR,
    get() {
      return cur;
    },
    isAr() {
      return cur === "ar";
    },
    set(l) {
      if (l !== "ar" && l !== "en") return;
      cur = l;
      try {
        localStorage.setItem(KEY, l);
      } catch (e) {}
      apply();
      listeners.forEach((f) => {
        try {
          f(l);
        } catch (e) {}
      });
    },
    toggle() {
      this.set(cur === "ar" ? "en" : "ar");
    },
    onChange(f) {
      listeners.push(f);
    }
  };
})();
