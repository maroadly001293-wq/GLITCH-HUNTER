glitch-raid-0812-f1  (first real Raid: Chapter 1 "Regular Internet", stage 1 "The First Raid", wave 1 only)
Needs e1, e2, e3 installed first.
1) Unzip in the repo root (~/GLITCH-HUNTER) and overwrite.
2) node tools/patch-f1.js        (must print ok/skip lines and DONE)
3) Clear the browser cache. Run: npx http-server -p 8080 -c-1
Test: glitch.OS > Browser > Raids > ENTER RAID.

New files: src/maps.js (ALL game maps live here), src/raid.js (raid logic, cinematic, link enemy).
Tuning knobs (all in src/raid.js): RAIDS["ch1-s1"].waves[1] (bugs, tiers, when links / pop-ups / glitches appear),
LINK = {hp, speed, dmgMin, dmgMax, hitCd, slow}, the T_* constants = cinematic timing.
Map layout: src/maps.js, "ch1-internet-1" (size, walls, spawns, start).
Rules built in: walls block ship, enemies AND bullets; the ship does not shoot at enemies behind a wall;
wave 1 cleared = back to the Browser with a notification and the krept banked; QUIT keeps the krept; game over = tap to retry (no cinematic).
