// Astral Drift — the hand-in. The game is this directory's game/ folder (plain
// static files a desktop browser loads offline) and screenshots/ (3 or 4 real
// renders of its own code). This program copies both beside /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored make.fun
// library. Node 22, standard library only; no build step, no install.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: game/ holds at most 993 files and 48 MiB, index.html
// at most 1 MiB, screenshots at most 4 files of 256 KiB each, and the dossier
// text the judge reads is capped at 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  const dossierBytes = statSync(join(out, 'dossier.json')).size;
  const shots = existsSync(join(out, 'screenshots'))
    ? readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).length
    : 0;
  console.log(`Astral Drift handed in: ${out}/dossier.json written (${dossierBytes.toLocaleString('en-US')} bytes, ${shots} screenshots).`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error('main.ts: check game/ (at most 993 files, 48 MiB, index.html at most 1 MiB),');
  console.error('main.ts: screenshots/ (3 to 4 images, each at most 256 KiB, PNG or JPEG),');
  console.error('main.ts: and that every file the page loads lives under game/.');
  process.exitCode = 1;
}
