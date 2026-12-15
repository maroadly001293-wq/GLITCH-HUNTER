# GLITCH HUNTER — project map

Where things live, so the next stage starts clean. (Run: `npx http-server -p 8080 -c-1`)

## Folders
- `Tutorial/` — the game. `game.html` loads everything (order matters, see below).
- `parts/` — hardware database, one JSON per part. After editing: `node parts/build-index.js`.
- `tools/` — current patch scripts only. `archive/` — old patches and backups (not used by the game).

## Source files (`Tutorial/src/`)
- `main.js` — game loop, tutorial, HUD, player, enemies (big; leave it whole for now)
- `raid.js`, `worm.js`, `maps.js` — raids, boss THE-WORM, maps (Sloume-A, Euclid's-rage, The-Terminal = void)
- `euclid-boss.js` — boss EUCLID (rulers, 3 attacks, talking, ending) + RaidBoss (main.js calls it; it picks THE-WORM or EUCLID)
- `euclid.js` — raid 2 (survival 5 min): spiked border, wall openings, enemies VERTEX / ORTHO / RADIUS / COMPASS, krept pay table
- `hardware.js` — part rows built from `parts/`, fire rate / damage / overclock rules
- `compat.js` — real compatibility rules (socket, DDR, AGP/PCIe, RAM limits; no BIOS). Decides if the PC boots
- `player/inventory.js` — storage, install, sell. `player/wallet.js` — krept
- `store.js`, `store-data.js` — glitch://store, prices, rarity, texts. Selling pays 50%
- `partart.js` — part pictures + info card
- `os/` — glitch.OS: `desktop.js` (windows), `apps/` (build, browser, cmd, computer, gallery, doom, ...)

## Load order in game.html (short)
parts-data → parts-api → hardware → inventory → compat → store-data → partart → store → ... → maps → raid → worm → sandbox → main → os/*

## Saved data (localStorage, all start with `glitchHunter`)
Build (owned parts, RAM, installed), Krept, Loadout, TutorialComplete, Theme, Browser, Notifs, CmdLog, Doom, GalleryScores, IconPos, Bin, SchoolFile, DeskControl, Music, Sfx.

## How to add
- **Part**: copy a JSON in `parts/`, `node parts/build-index.js`, add its lines to `store-data.js`, optional pictures in `assets/store/parts/` (+ `t/` thumbnail).
- **Map**: `GameMaps.register({...})` in `maps.js`, point a raid to it by `mapId`.
- **Command code**: one row in `os/commands.js`. **App**: file in `os/apps/` + script line + id in `os/theme.js`.

## Rules decided
- Level-1 PC = P4B266 + Pentium 4 + Rage 128 Pro + 1 GB DDR1.
- A new board is always allowed; parts that do not fit it turn red and the PC will not boot (no raid / boss fight) until fixed. Sandbox is free.
- No limit on copies of a part; the disk size is the only limit. Installed parts take no space.
- Parts sell for 50% of the price; only from storage; not in the sandbox.

## Patch s1: THE-HAKER (stage 5) + Arabic
- Tutorial/src/haker.js : the swarm, the STOP scene, the boss THE-HAKER / "Spritev" (6 attacks, 3 phases, fake desktop) and the whole finale. Everything to tune is in CFG at the top.
- Raid ch1-s5 (tools/patch-s1.js adds it to raid.js; "single: true" = one difficulty). Map "haker-hall" in maps.js.
- Tutorial/src/lang.js : the language system. Lang.t("English text"); the Arabic sentences are in the AR table at the top. Start menu > Language switches English <-> Arabic.
- Tutorial/assets/haker/ : spritev-mask.png (the boss) and with-love.jpg (end screen).
- Tutorial/styles/haker.css : button locks of the boss + Arabic text direction.
