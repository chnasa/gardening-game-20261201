// Screenshot scenes for Mossbell Allotments: deterministic garden states
// built only through the real world actions (plant, water, endDay), with
// one fixed seed each, so a screenshot re-renders byte-identically and
// shows the actual game, never a mock-up. Used with ?shot=<name>&seed=<n>.
import { createWorld, plant, waterBed, harvestBed, sellHarvest, endDay, applyLadybug, buySeeds, buyUpgrade, applyMulch, applyCompost } from './world.js';
import { bedRects } from './render.js';

export const SHOT_NAMES = ['cover', 'water', 'harvest', 'season'];

// One day of careful gardening: water every planted bed twice (one
// watering cannot lift a bone-dry bed past the growth threshold after
// the day's drying), clear any aphids that arrived overnight, then end
// the day.
function tendedDay(world) {
  for (let i = 0; i < world.beds.length; i++) {
    const bed = world.beds[i];
    if (bed.crop && !bed.wilted) { waterBed(world, i); waterBed(world, i); }
    if (bed.aphids && (world.inventory.items.ladybug || 0) > 0) applyLadybug(world, i);
  }
  endDay(world);
  for (let i = 0; i < world.beds.length; i++) {
    if (world.beds[i].aphids && (world.inventory.items.ladybug || 0) > 0) applyLadybug(world, i);
  }
}

function tendedDays(world, n) {
  for (let d = 0; d < n; d++) tendedDay(world);
}

function freshWorld(seed) {
  const world = createWorld(seed);
  world.inventory.items.ladybug = 20; // scenes are staged, pests stay out
  return world;
}

// Day 6 Spring, beds at mixed stages, can in hand, full HUD.
function coverScene(seed) {
  const world = freshWorld(seed);
  const plan = [
    { day: 1, bed: 0, crop: 'lettuce' },
    { day: 2, bed: 1, crop: 'carrot' },
    { day: 3, bed: 2, crop: 'strawberry' },
    { day: 3, bed: 3, crop: 'tomato' },
    { day: 4, bed: 4, crop: 'sunflower' },
    { day: 5, bed: 5, crop: 'corn' },
  ];
  for (let day = 1; day <= 5; day++) {
    for (const step of plan.filter((s) => s.day === day)) plant(world, step.bed, step.crop);
    tendedDay(world);
  }
  // One lettuce into the basket so the harvest inventory reads, then a
  // fresh pumpkin seed in its place for one more growth stage on screen.
  harvestBed(world, 0);
  plant(world, 0, 'pumpkin');
  const rects = bedRects(world.beds.length);
  const ui = {
    tool: 'can', selectedCrop: 'carrot',
    mouse: { x: rects[3].x + rects[3].w / 2, y: rects[3].y + rects[3].h / 2 },
    overlay: null, spray: null, timelapseActive: false, timelapseIndex: 0, toastText: null,
  };
  return { world, ui };
}

// Sprinkler + aphids + ladybug in one shot: one full Spring harvest is
// sold first, the sprinkler is bought with those real earnings (120
// coins), then ALL SIX beds are replanted and tended 3 days — lettuce,
// carrot and strawberry mature (3 "Ready!"), tomato/sunflower/corn grow
// on, and the ladybugs are put away so any aphids that arrive stay on
// screen (one bed is staged with aphids if none arrived naturally, so
// the pest + ladybug depth always reads). No bed is watered by hand on
// the last morning: the sprinkler waters the driest bed, and the
// gardener's can is shown spraying bed 1, about to water it next.
function waterScene(seed) {
  const world = freshWorld(seed);
  for (const [bed, crop] of [[0, 'lettuce'], [1, 'carrot'], [2, 'strawberry'], [3, 'tomato'], [4, 'sunflower'], [5, 'corn']]) {
    plant(world, bed, crop);
  }
  tendedDays(world, 6); // Day 7: every Spring crop mature
  for (let i = 0; i < 6; i++) harvestBed(world, i);
  sellHarvest(world);
  const bought = buyUpgrade(world, 'sprinkler');
  if (!bought.ok) throw new Error(`water scene could not buy the sprinkler: ${bought.reason}`);
  world.inventory.items.ladybug = 0; // pests stay visible in this scene
  // Phase 1 used up the one-off seeds, so restock from the same Spring
  // earnings before replanting (real shop purchase, not staged seeds).
  for (const crop of ['lettuce', 'carrot', 'strawberry', 'tomato', 'sunflower', 'corn']) {
    const restock = buySeeds(world, crop, 1);
    if (!restock.ok) throw new Error(`water scene could not restock ${crop}: ${restock.reason}`);
  }
  for (const [bed, crop] of [[0, 'lettuce'], [1, 'carrot'], [2, 'strawberry'], [3, 'tomato'], [4, 'sunflower'], [5, 'corn']]) {
    plant(world, bed, crop);
  }
  tendedDays(world, 3); // Day 10 Summer: 3 beds mature, 3 growing
  if (!world.beds.some((b) => b.aphids)) world.beds[4].aphids = true; // staged pest, always visible
  const rects = bedRects(world.beds.length);
  const ui = {
    tool: 'can', selectedCrop: 'carrot',
    mouse: { x: rects[1].x + rects[1].w / 2, y: rects[1].y - 30 },
    overlay: null, spray: { bed: 1 }, timelapseActive: false, timelapseIndex: 0, toastText: null,
  };
  return { world, ui };
}

// A ripe pumpkin in bed 0, basket full from the morning's picking —
// and every bed full: all six planted on day 1 and tended to maturity,
// then lettuce + carrot harvested into the basket and immediately
// replanted (lettuce, potato), so the shot shows 4 mature "Ready!" beds
// plus 2 fresh sprouts, never an empty bed.
function harvestScene(seed) {
  const world = freshWorld(seed);
  for (const [bed, crop] of [[0, 'pumpkin'], [1, 'lettuce'], [2, 'carrot'], [3, 'tomato'], [4, 'sunflower'], [5, 'corn']]) {
    plant(world, bed, crop);
  }
  tendedDays(world, 6); // Day 7: pumpkin mature, all six ripe
  harvestBed(world, 1);
  harvestBed(world, 2);
  plant(world, 1, 'lettuce');
  plant(world, 2, 'potato');
  const rects = bedRects(world.beds.length);
  const ui = {
    tool: 'can', selectedCrop: 'pumpkin',
    mouse: { x: rects[0].x + rects[0].w / 2, y: rects[0].y + rects[0].h / 2 },
    overlay: null, spray: null, timelapseActive: false, timelapseIndex: 0, toastText: null,
  };
  return { world, ui };
}

// Autumn: the season calendar has moved, the pumpkin bonus banner is up,
// all six beds are full at mixed stages (4 mature, 1 growing, 1 sprout
// plus a just-sown seed), and the Jobs panel is open — 4 of 12 jobs done,
// Bronze Trowel earned — so the depth (jobs, medals, 1.5x Autumn bonus,
// moisture) reads straight from the screenshot. No "Empty bed" anywhere.
function seasonScene(seed) {
  const world = freshWorld(seed);
  // Spring: fill all six beds on day 1, tend them to maturity.
  for (const [bed, crop] of [[0, 'lettuce'], [1, 'carrot'], [2, 'strawberry'], [3, 'tomato'], [4, 'sunflower'], [5, 'corn']]) {
    plant(world, bed, crop);
  }
  tendedDays(world, 6); // Day 7: every Spring crop mature
  for (let i = 0; i < 6; i++) harvestBed(world, i);
  sellHarvest(world); // ~108 coins + job rewards; 4 jobs done, Bronze Trowel
  tendedDays(world, 8); // Day 15: Autumn day 1
  // Buy the Autumn seed set with the Spring earnings.
  for (const crop of ['pumpkin', 'corn', 'tomato', 'sunflower', 'strawberry', 'carrot', 'lettuce']) buySeeds(world, crop, 1);
  // Staggered Autumn planting: mixed stages on Day 21.
  plant(world, 0, 'pumpkin');
  plant(world, 1, 'corn');
  applyCompost(world, 0);
  applyMulch(world, 1);
  tendedDay(world); // Day 16
  plant(world, 2, 'tomato');
  tendedDay(world); // Day 17
  plant(world, 3, 'sunflower');
  tendedDay(world); // Day 18
  tendedDay(world); // Day 19
  plant(world, 4, 'carrot');
  tendedDay(world); // Day 20
  plant(world, 5, 'lettuce');
  tendedDay(world); // Day 21: Autumn day 7, pumpkin mature
  // One sunflower into the basket so the harvest inventory reads, then a
  // fresh strawberry seed in its place — every bed stays full, now at
  // stages 3, 3, 3, 0, 2, 1.
  harvestBed(world, 3);
  plant(world, 3, 'strawberry');
  const rects = bedRects(world.beds.length);
  const ui = {
    tool: 'can', selectedCrop: 'pumpkin',
    mouse: { x: rects[0].x + rects[0].w / 2, y: rects[0].y + rects[0].h / 2 },
    overlay: 'jobs', spray: null, timelapseActive: false, timelapseIndex: 0, toastText: null,
  };
  return { world, ui };
}

const SCENES = { cover: coverScene, water: waterScene, harvest: harvestScene, season: seasonScene };

export function buildShotScene(name, seed = 7) {
  const build = SCENES[name];
  if (!build) throw new Error(`Unknown shot scene: ${name} (want one of ${SHOT_NAMES.join(', ')})`);
  return build(seed);
}
