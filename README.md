# Emberfall Tactics

A turn-based grid tactics game in two chapters, built for the make.fun
best-turn-based-tactics-game competition. Lead Bram's band of six across the
river at Ember Ford, seize the fort, then break the Ember Warlord on Ashen Ridge.

make.fun referral v0wjehd6

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). No network, no build step, no external assets.

- **Goal:** defeat every enemy — or end a unit's move on the FORT to seize it.
  Chapter 2 unlocks after Chapter 1; the campaign ends when the Warlord falls.
- **Your phase:** click a blue-ringed unit. Blue tiles are its movement range
  (terrain costs movement), red tiles everywhere it could attack from. Click a
  tile to move, then ATTACK / MEND / WAIT, or UNDO the move.
- **Forecast first:** clicking a ringed target shows damage, hit chance, crit,
  splash and the counterattack before you commit. Defenders counter if you
  stand in their range — the forecast always warns you.
- **Five classes:** Knight (Shield Wall guards adjacent allies), Archer
  (range 2–3, no close counter), Mage (Ember Nova splash), Healer (mend 12 HP),
  Cavalry (move 7, +3 ATK on a 4+ tile charge, cannot climb mountains).
- **Terrain matters:** forest +2 DEF and −15% to be hit, mountain and fort
  +3 DEF, forts heal 4 HP a turn, rivers are crossed only at bridges.
- **Enemy force:** guards hold the fort and ridge until you come close, riders
  hunt your healer and mage, and their acolyte mends the wounded.
- **Keyboard:** arrows/WASD move the cursor, Enter selects/confirms, Esc goes
  back, Tab cycles ready units, E ends the turn, H help, M mute, R restart.
  Sound is synthesized WebAudio bleeps — no audio files.

## Layout

- `game/index.html` — page shell and canvas
- `game/src/data.js` — terrain, unit classes, both campaign maps
- `game/src/engine.js` — movement, combat forecast/resolution, enemy AI
- `game/src/render.js` — terrain tiles, unit silhouettes, panel, popups
- `game/src/audio.js` — WebAudio sound effects
- `game/src/main.js` — input, turn flow, animation, `?shot=1..4` screenshot states
- `main.ts` — copies `game/` + `screenshots/` to the output and writes `dossier.json`
- `screenshots/` — real headless-Chromium renders of the `?shot=` states
