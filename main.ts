// Emberfall Tactics — make.fun turn-based tactics entry (best-turn-based-tactics-game).
// A two-chapter grid tactics campaign: five unit classes (knight, archer, mage, healer,
// cavalry), terrain that changes the plan (forest, mountain, river, fort), damage forecasts
// with counterattacks, and an enemy force that guards, hunts and heals. The game itself is
// the static game/ folder (index.html + src/*.js, no network, no external assets); this
// program hands it in by copying game/ and screenshots/ to the output directory and writing
// dossier.json with the vendored make.fun library.
//
// Local check:  MAKEFUN_OUTPUT_DIR=/tmp/tactics-out node --experimental-strip-types main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// --- Emberfall Tactics pre-flight: fail loudly here rather than at the gate. ---
const problems: string[] = [];
const need = (rel: string) => {
  if (!existsSync(join(here, rel))) problems.push(`missing ${rel}`);
};
need('game/index.html');
for (const src of ['data.js', 'engine.js', 'render.js', 'audio.js', 'main.js']) {
  need(join('game', 'src', src));
}
const shotsDir = join(here, 'screenshots');
const shots = existsSync(shotsDir)
  ? readdirSync(shotsDir).filter((name) => /\.(png|jpe?g)$/i.test(name)).sort()
  : [];
if (shots.length < 3 || shots.length > 4) {
  problems.push(`screenshots/ must hold 3-4 images, found ${shots.length}`);
}
for (const shot of shots) {
  const bytes = statSync(join(shotsDir, shot)).size;
  if (bytes > 262144) problems.push(`screenshots/${shot} is ${bytes} bytes (max 262144)`);
}
if (problems.length > 0) {
  console.error('Emberfall Tactics pre-flight failed:');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(`Emberfall Tactics: game/ ready, ${shots.length} screenshots (${shots.join(', ')})`);

// --- Hand-in: copy the game and its screenshots, then write the dossier. ---
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier.json written to ${join(out, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: buildDossier refuses this entry: ${err.message}`);
  process.exitCode = 1;
}
