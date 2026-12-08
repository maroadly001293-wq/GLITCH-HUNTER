glitch-raid-0812-f3  (Sloume-A: crazy waves 4-6, sentry 100 HP and aims from anywhere)
This zip also contains patch f2 (needed once). Needs f1 installed.
1) Copy the zip to ~/GLITCH-HUNTER, unzip there and overwrite:  unzip -o glitch-raid-f3.zip
2) node tools/patch-f2.js        (ok/skip lines and DONE)
3) Clear the browser cache. Run: npx http-server -p 8080 -c-1

Tuning: src/raid.js -> RAIDS["ch1-s1"].waves (waves 4-6 = the crazy part), const SENTRY = {hp, near, aim, shotSpeed, damage, reload}.
