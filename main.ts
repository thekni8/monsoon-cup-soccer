// Monsoon Cup — hand-in program.
//
// Copies game/ and screenshots/ from this repository into the output
// directory (MAKEFUN_OUTPUT_DIR when set, otherwise /output) and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts.
//
// Run it with Node 22+: `node main.ts` (or `MAKEFUN_OUTPUT_DIR=out node main.ts`).
// It is deterministic: two runs into two empty directories write identical bytes.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO_ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR
  ? resolve(process.env.MAKEFUN_OUTPUT_DIR)
  : '/output';

// The caps this competition's gate holds the entry to.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function clearContents(dir: string): void {
  // The platform may bind-mount the output directory, so remove only what
  // is inside it — never the directory itself.
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    return;
  }
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function copyTree(name: string): void {
  const from = join(REPO_ROOT, name);
  const to = join(OUT_DIR, name);
  if (!existsSync(from)) throw new Error(`missing ${name}/ in ${REPO_ROOT}`);
  cpSync(from, to, { recursive: true });
}

clearContents(OUT_DIR);
copyTree('game');
copyTree('screenshots');

const dossier = buildDossier(OUT_DIR, CAPS);
writeFileSync(join(OUT_DIR, 'dossier.json'), dossier);

const gameCount = readdirSync(join(OUT_DIR, 'game'), { recursive: true }).length;
const shotCount = readdirSync(join(OUT_DIR, 'screenshots')).length;
console.log(`Monsoon Cup handed in: ${gameCount} game entries, ${shotCount} screenshots, dossier ${dossier.length} bytes -> ${OUT_DIR}`);
