glitch-raid-0912-g2  (6 waves + THE-WORM + the sandbox gets LINK, SENTRY and THE-WORM)
Needs f3 installed. This zip has g1 and g2 inside.
1) cp ~/storage/downloads/glitch-raid-g2.zip ~/GLITCH-HUNTER/   (or from /storage/emulated/0/glitch-zips)
2) cd ~/GLITCH-HUNTER && unzip -o glitch-raid-g2.zip
3) node tools/patch-g1.js     then     node tools/patch-g2.js      (each ends with DONE)
4) Clear the browser cache. Run: npx http-server -p 8080 -c-1

Raid: 6 waves, then the worm scene starts when wave 6 ends.
Sandbox (code hot-banana): the arena is now the map Sloume-A. Pause > ENEMIES: MISLEADING LINK, SENTRY, and the button FIGHT THE-WORM.
Tuning: src/worm.js -> const CFG.
