PATCH s1  -  THE-HAKER (stage 5) + Arabic language
==================================================
In Termux, inside the GLITCH-HUNTER repo folder:

  git add -A && git commit -m "before patch s1"     # a safe point (optional but wise)
  unzip -o ~/storage/downloads/GLITCH-HUNTER-patch-s1.zip   # new files + tools/patch-s1.js
  node tools/patch-s1.js                            # connects them (all or nothing, makes archive/backup-s1/)
  git add -A && git commit -m "s1: THE-HAKER + Arabic" && git push

Test: open the game > desktop > Browser > Raids > Chapter 1 > stage 5 (opens after stage 4).
Start menu > Language switches English <-> Arabic.
Practice: Photo Gallery > THE-HAKER photo (double tap), or Sandbox > HAKER-HALL > boss card.
