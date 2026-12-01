// Playwright playtest + screenshot capture for Mossbell Allotments.
// Run from the repo root (the static server is started by this script):
//   NODE_PATH=/tmp/pwtest/node_modules node tests/playtest.mjs
// Checks, and exits non-zero on any failure:
//   1. The game loads with 0 console errors, 0 page errors, 0 failed
//      requests and 0 requests outside localhost (no network).
//   2. The real play loop works by mouse: pick a seed, plant it, water
//      it, end two days, harvest it — coins and basket change.
//   3. All 4 screenshot scenes render, are 1280x720, <= 256 KiB, and
//      byte-identical across two renders (seeded determinism).
//   4. A wilted crop shows its reason, and the hoe clears it.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const repo = dirname(here);
const shotsDir = join(repo, 'screenshots');
mkdirSync(shotsDir, { recursive: true });

const CHROME = process.env.CHROME_PATH || `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const PORT = 8123;
const BASE = `http://localhost:${PORT}`;

const failures = [];
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures.push(name);
}

const server = spawn(process.execPath, ['serve.ts', '--port', String(PORT)], {
  cwd: repo, stdio: ['ignore', 'pipe', 'pipe'],
});
const cleanupServer = () => { try { server.kill(); } catch { /* already gone */ } };
process.on('exit', cleanupServer);
process.on('SIGINT', () => { cleanupServer(); process.exit(1); });
await new Promise((resolve) => server.stdout.once('data', resolve));

const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const errors = [];
const externalRequests = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', (err) => errors.push(String(err)));
page.on('requestfailed', (req) => errors.push(`request failed: ${req.url()}`));
page.on('request', (req) => {
  const url = req.url();
  if (!url.startsWith(BASE) && !url.startsWith('data:')) externalRequests.push(url);
});

async function ready() {
  await page.waitForFunction(() => window.__MOSSBELL_READY__ === true, null, { timeout: 10000 });
  await page.waitForTimeout(300);
}

// --- 1. Plain load + play loop by mouse -------------------------------------
await page.goto(`${BASE}/`, { waitUntil: 'load' });
await ready();
const state0 = await page.evaluate(() => ({
  day: window.__MOSSBELL__.world.day,
  coins: window.__MOSSBELL__.world.coins,
  overlay: window.__MOSSBELL__.ui.overlay,
}));
check('game loads, help overlay shown', state0.overlay === 'help' && state0.day === 1, JSON.stringify(state0));

// Dismiss help, plant lettuce in bed 1 (seed slot 0, then bed 1 centre).
await page.mouse.click(640, 360); // dismiss help
await page.mouse.click(24 + 31, 596 + 26); // lettuce seed slot
await page.mouse.click(90 + 150, 150 + 65); // bed 1 centre
const planted = await page.evaluate(() => window.__MOSSBELL__.world.beds[0].crop?.id);
check('click plants lettuce in bed 1', planted === 'lettuce', `crop=${planted}`);

// Water with the can: select can tool, click the bed.
await page.mouse.click(600 + 31, 596 + 26); // can tool slot
await page.mouse.click(90 + 150, 150 + 65);
const moisture = await page.evaluate(() => window.__MOSSBELL__.world.beds[0].moisture);
check('can waters the bed', moisture >= 50, `moisture=${moisture}`);

// End two days via the End Day button, watering in between.
for (let d = 0; d < 2; d++) {
  await page.mouse.click(600 + 31, 596 + 26); // can
  await page.mouse.click(90 + 150, 150 + 65); // water
  await page.mouse.click(1146 + 55, 600 + 26); // End Day
  await page.waitForTimeout(150);
}
const grown = await page.evaluate(() => ({
  mature: window.__MOSSBELL__.world.beds[0].crop?.mature,
  day: window.__MOSSBELL__.world.day,
}));
check('lettuce matures after 2 watered days', grown.mature === true && grown.day === 3, JSON.stringify(grown));

// Harvest by clicking the ripe bed, then sell.
await page.mouse.click(90 + 150, 150 + 65);
const basket = await page.evaluate(() => window.__MOSSBELL__.world.inventory.harvested.lettuce);
check('click harvests into the basket', basket === 1, `lettuce=${basket}`);
await page.mouse.click(470 + 55, 664 + 20); // Sell all
const coins = await page.evaluate(() => window.__MOSSBELL__.world.coins);
check('selling pays coins', coins > state0.coins, `coins ${state0.coins} -> ${coins}`);

// Wilt path, on a fresh seed-7 garden (days 1-2 verified sunny): plant
// a carrot in bed 2 (fresh soil, moisture 30), skip watering for 2 days.
await page.goto(`${BASE}/?seed=7`, { waitUntil: 'load' });
await ready();
await page.mouse.click(640, 360); // dismiss help
await page.mouse.click(24 + 62 + 8 + 31, 596 + 26); // carrot seed slot
await page.mouse.click(430 + 150, 150 + 65); // plant in bed 2
for (let d = 0; d < 2; d++) {
  await page.mouse.click(1146 + 55, 600 + 26); // End Day, no water
  await page.waitForTimeout(150);
}
const wilt = await page.evaluate(() => {
  const bed = window.__MOSSBELL__.world.beds[1];
  return { wilted: bed.wilted, reason: bed.wiltReason, tip: bed.wiltTip };
});
check('dry bed wilts with a reason and a tip', wilt.wilted === true && /dry/i.test(wilt.reason || '') && /water/i.test(wilt.tip || ''), JSON.stringify(wilt));
// Hoe clears it: select hoe, click the bed.
await page.mouse.click(600 + 70 + 31, 596 + 26); // hoe tool slot
await page.mouse.click(430 + 150, 150 + 65);
const cleared = await page.evaluate(() => window.__MOSSBELL__.world.beds[1].crop === null && window.__MOSSBELL__.world.beds[1].wilted === false);
check('hoe clears the wilted bed', cleared === true);

// Timelapse opens and shows frames.
await page.keyboard.press('t');
const tl = await page.evaluate(() => ({
  active: window.__MOSSBELL__.ui.timelapseActive,
  frames: window.__MOSSBELL__.world.timelapse.length,
}));
check('timelapse replay starts', tl.active === true && tl.frames >= 2, JSON.stringify(tl));
await page.keyboard.press('Escape');

// --- 2. Screenshot scenes ----------------------------------------------------
const shots = [
  { name: '1-cover.jpg', query: '?shot=cover&seed=7' },
  { name: '2-water.jpg', query: '?shot=water&seed=7' },
  { name: '3-harvest.jpg', query: '?shot=harvest&seed=7' },
  { name: '4-season.jpg', query: '?shot=season&seed=7' },
];
const hashes = {};
for (const shot of shots) {
  await page.goto(`${BASE}/${shot.query}`, { waitUntil: 'load' });
  await ready();
  const path = join(shotsDir, shot.name);
  await page.screenshot({ path, type: 'jpeg', quality: 88 });
  const buf = readFileSync(path);
  const size = statSync(path).size;
  const meta = await page.evaluate(() => {
    const w = window.__MOSSBELL__.world;
    return { day: w.day, season: ['Spring', 'Summer', 'Autumn', 'Winter'][Math.floor((w.day - 1) / 7) % 4] };
  });
  check(`shot ${shot.name} is 1280x720 JPEG <= 256 KiB`, size <= 262144, `${size} bytes, day ${meta.day} ${meta.season}`);
  hashes[shot.name] = createHash('sha256').update(buf).digest('hex');
  // Render the same scene again: bytes must match (seeded determinism).
  await page.goto(`${BASE}/${shot.query}`, { waitUntil: 'load' });
  await ready();
  const path2 = join(shotsDir, `.${shot.name}.again.jpg`);
  await page.screenshot({ path: path2, type: 'jpeg', quality: 88 });
  const again = createHash('sha256').update(readFileSync(path2)).digest('hex');
  check(`shot ${shot.name} deterministic across renders`, again === hashes[shot.name]);
  const { unlinkSync } = await import('node:fs');
  unlinkSync(path2);
}

// Shot content spot-checks: cover is Spring day 6 with mixed stages,
// season shot is Autumn with a mature pumpkin.
await page.goto(`${BASE}/?shot=cover&seed=7`, { waitUntil: 'load' });
await ready();
const cover = await page.evaluate(() => {
  const w = window.__MOSSBELL__.world;
  return {
    day: w.day,
    stages: w.beds.map((b) => (b.crop ? b.crop.stage : -1)),
    basket: w.inventory.harvested.lettuce,
  };
});
check('cover: Spring day 6, mixed stages, basket has lettuce',
  cover.day === 6 && new Set(cover.stages).size >= 3 && cover.basket === 1, JSON.stringify(cover));
await page.goto(`${BASE}/?shot=season&seed=7`, { waitUntil: 'load' });
await ready();
const season = await page.evaluate(() => {
  const w = window.__MOSSBELL__.world;
  return { day: w.day, pumpkin: w.beds[0].crop?.id, mature: w.beds[0].crop?.mature };
});
check('season: Autumn day 21, pumpkin mature', season.day === 21 && season.pumpkin === 'pumpkin' && season.mature === true, JSON.stringify(season));

// --- 3. Error + network gates -------------------------------------------------
check('0 console/page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
check('0 requests outside localhost', externalRequests.length === 0, externalRequests.slice(0, 3).join(' | '));

await browser.close();
server.kill();

console.log(failures.length === 0 ? '\nALL PLAYTEST CHECKS PASSED' : `\n${failures.length} FAILURES: ${failures.join(', ')}`);
process.exit(failures.length === 0 ? 0 : 1);
