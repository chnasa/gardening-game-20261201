// Mossbell Allotments — hand-in program (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library,
// no network request). This program copies game/ and screenshots/ from
// beside this file to /output and writes /output/dossier.json, the summary
// the judge reads, with the vendored make.fun library.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for
// /output:   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve it locally with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, lstatSync, mkdirSync, openSync, closeSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (from the kit's gate): only text_max_bytes shapes
// the dossier's bytes; the rest refuse an entry the scorer would refuse
// (more than 4 screenshots or one over 256 KiB; more than 993 files in
// game/ or 48 MiB of game files, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function countTree(dir: string): { entries: number; bytes: number; problems: string[] } {
  const problems: string[] = [];
  let entries = 0;
  let bytes = 0;
  const walk = (path: string, shown: string): void => {
    let items;
    try {
      items = readdirSync(path, { withFileTypes: true });
    } catch {
      problems.push(`${shown} cannot be read`);
      return;
    }
    for (const item of items) {
      const child = join(path, item.name);
      const childShown = `${shown}${item.name}`;
      entries += 1;
      if (Buffer.byteLength(item.name) > GAME_PATH_MAX_BYTES) {
        problems.push(`${childShown} has a path over ${GAME_PATH_MAX_BYTES} bytes`);
      }
      const stat = lstatSync(child);
      if (stat.isDirectory()) walk(child, `${childShown}/`);
      else if (stat.isFile()) bytes += stat.size;
      else problems.push(`${childShown} is not a plain file or directory`);
    }
  };
  walk(dir, 'game/');
  return { entries, bytes, problems };
}

function checkShots(dir: string): string[] {
  const problems: string[] = [];
  if (!existsSync(dir)) return ['screenshots/ is missing'];
  const names = readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (names.length === 0) problems.push('screenshots/ holds no image');
  if (names.length > DOSSIER_MAX_IMAGES) {
    problems.push(`screenshots/ has ${names.length} files (max ${DOSSIER_MAX_IMAGES})`);
  }
  const pngHead = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of names) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`screenshots/${name}: bad name (letters, digits, . _ -, 1-128 chars)`);
    }
    const path = join(dir, name);
    const size = lstatSync(path).size;
    if (size > DOSSIER_MAX_BYTES) {
      problems.push(`screenshots/${name} is ${size} bytes (max ${DOSSIER_MAX_BYTES})`);
    }
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = head.equals(pngHead);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
  }
  return problems;
}

function preflight(outDir: string): string[] {
  const problems: string[] = [];
  const gameDir = join(outDir, 'game');
  if (!existsSync(gameDir)) {
    problems.push('game/ is missing');
    return problems;
  }
  const tree = countTree(gameDir);
  problems.push(...tree.problems);
  if (tree.entries > (caps.game_max_files ?? Infinity)) {
    problems.push(`game/ has ${tree.entries} files and directories (max ${caps.game_max_files})`);
  }
  if (tree.bytes > (caps.game_max_bytes ?? Infinity)) {
    problems.push(`game/ comes to ${tree.bytes} bytes (max ${caps.game_max_bytes})`);
  }
  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath)) problems.push('game/index.html is missing');
  else if (lstatSync(indexPath).size > INDEX_HTML_MAX_BYTES) {
    problems.push(`game/index.html is over ${INDEX_HTML_MAX_BYTES} bytes`);
  }
  problems.push(...checkShots(join(outDir, 'screenshots')));
  return problems;
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const problems = preflight(out);
if (problems.length > 0) {
  console.error(`main.ts: entry refused before the dossier (${problems.length} problem${problems.length === 1 ? '' : 's'}):`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exitCode = 1;
} else {
  try {
    const dossier = buildDossier(out, caps);
    writeFileSync(join(out, 'dossier.json'), dossier);
    const tree = countTree(join(out, 'game'));
    console.log(
      `main.ts: wrote ${join(out, 'dossier.json')} (${dossier.length} bytes; ` +
      `game/ ${tree.entries} entries, ${tree.bytes} bytes)`,
    );
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    const extra = preflight(out);
    for (const problem of extra) console.error(`  ${problem}`);
    process.exitCode = 1;
  }
}
