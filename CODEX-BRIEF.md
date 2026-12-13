# Build: original turn-based tactics game (make.fun best-turn-based-tactics-game-20261213-1600)

Work dir is repo root. Kit at best-turn-based-tactics-game-20261213-1600-kit/ (starter in kit/starter/: main.ts, vendor/makefun-game.ts, game/). Read kit RULES.txt task section.

Deliver:
- game/index.html + game/src/*.js (split files, clear names): complete original turn-based tactics game, canvas, keyboard+mouse, offline, no network, no external assets.
  Must visibly show: grid map (terrain: forest/water/mountain/fort with movement+defense effects), player units (5 classes: knight, archer range 2-3, mage AoE, healer, cavalry) with movement range highlight + attack range, enemy force AI (move+attack, some aggression), turn order/phase banner (Player Phase / Enemy Phase, turn counter), HP bars, damage forecast popup before attack, counterattack, level objective (defeat all enemies / seize fort), victory + defeat screens, restart, 2 maps or campaign progression, cursor + keyboard controls, sound via WebAudio bleeps, polished art (drawn units with distinct silhouettes/colors, terrain tiles, UI panels).
- main.ts at root: based on starter but EDITED with genuinely new lines (header comment with game name + pre-flight checks game/index.html exists, 3-4 screenshots). Copies game/+screenshots/ to output, writes dossier.json via vendor/makefun-game.ts buildDossier. vendor/makefun-game.ts = kit copy unchanged.
- screenshots/ 3-4 PNG 1200x760 <=256KiB real renders: support ?shot=1/2/3 deterministic states (mid-battle with move range shown, attack forecast, enemy phase/victory). Take with headless chromium if available, else leave shot states and note.
- README.md with game name, how to play, referral line: make.fun referral v0wjehd6.
- .gitignore: kit dir, kit.tar.gz, out/, transcripts.tar.gz, muse-usage.jsonl, node_modules.

Game name: invent original, e.g. "Emberfall Tactics". Title screen + how-to panel. Ensure no console errors; test logic headlessly if possible (node --check on JS).
Do NOT git commit (parent does). Report files + how verified.
