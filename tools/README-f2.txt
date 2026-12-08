glitch-raid-0812-f2  (Sloume-A: six waves + the SENTRY enemy)
Needs f1 installed first.
1) Copy the zip to the repo, unzip in the repo root (~/GLITCH-HUNTER) and overwrite.
2) node tools/patch-f2.js        (must print ok/skip lines and DONE)
3) Clear the browser cache. Run: npx http-server -p 8080 -c-1
Test: Browser > Raids > ENTER RAID.

Waves (rules in src/raid.js, RAIDS["ch1-s1"].waves):
 1-2  bugs, misleading links, pop-ups, glitches
 3-4  NEW: SENTRY. Fewer small bugs, fewer pop-ups
 5-6  CROSSFIRE: 2-3 sentries at once, link packs, pop-ups gone, few small bugs
SENTRY knobs: const SENTRY = {hp, walk, flee, near, far, aim, shotSpeed, damage, reload} in src/raid.js.
Map "sloume-a" in src/maps.js.
