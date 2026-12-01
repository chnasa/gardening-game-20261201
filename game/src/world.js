// World simulation for Mossbell Allotments: beds, moisture, growth, seasons,
// weather, pests, wilting, jobs, upgrades. Pure logic, no DOM, no Date,
// no Math.random — every random draw comes from the world's seeded rng,
// so the same seed and the same actions always replay the same garden.

import {
  CROPS, CROP_LIST, SEASONS, DAYS_PER_SEASON, JOBS, UPGRADES,
  MOISTURE_MAX, MOISTURE_GROW_MIN, MOISTURE_DRY_PER_DAY,
  MOISTURE_DRY_MULCHED, MOISTURE_RAIN, WATER_SMALL_CAN, WATER_BIG_CAN,
  SPRINKLER_WATER, WILT_DRY_DAYS, APHID_CHANCE, WEATHER_TABLE,
  START_COINS, START_SEEDS, START_ITEMS, ITEMS,
} from './config.js';
import { mulberry32, weightedPick } from './random.js';

export const WORLD_VERSION = 1;
const BASE_BEDS = 6;

// Visual growth stage from days grown: 0 seed, 1 sprout, 2 growing, 3 mature.
export function stageOf(crop) {
  if (!crop) return -1;
  if (crop.mature) return 3;
  if (crop.growth <= 0) return 0;
  return crop.growth * 2 <= CROPS[crop.id].days ? 1 : 2;
}

function emptyBed() {
  return {
    crop: null, moisture: 30, mulch: false, compost: false,
    aphids: false, wilted: false, wiltReason: null, wiltTip: null, daysDry: 0,
  };
}

export function createWorld(seed = 1) {
  const rng = mulberry32(seed);
  const harvested = {};
  for (const crop of CROP_LIST) harvested[crop.id] = 0;
  const world = {
    version: WORLD_VERSION,
    seed,
    day: 1,
    coins: START_COINS,
    beds: Array.from({ length: BASE_BEDS }, emptyBed),
    inventory: {
      seeds: { ...START_SEEDS },
      items: { ...START_ITEMS },
      harvested,
    },
    upgrades: { 'big-can': false, sprinkler: false, 'extra-beds': false, 'compost-bin': false },
    jobsDone: {},
    stats: {
      plantedTotal: 0,
      harvested: { ...harvested },
      harvestedInSeason: {},
      earnedBySeason: {},
      wateredDays: 0,
      maxCoins: START_COINS,
    },
    weather: 'sunny',
    scarecrow: false,
    // Which bed the sprinkler watered this morning (null until it acts).
    // The renderer draws the sprinkler spraying that bed, so the picture
    // shows the bed it really watered, not a guess from moisture bars.
    sprinklerBed: null,
    freeMode: true,
    timelapse: [],
    log: [],
  };
  world.rng = rng;
  return world;
}

export function seasonOf(world) {
  return SEASONS[Math.floor((world.day - 1) / DAYS_PER_SEASON) % SEASONS.length];
}

export function dayInSeason(world) {
  return ((world.day - 1) % DAYS_PER_SEASON) + 1;
}

export function sellPrice(world, cropId) {
  const crop = CROPS[cropId];
  const bonus = crop.bonusSeason === seasonOf(world) ? crop.bonusMult : 1;
  return Math.round(crop.sell * bonus);
}

function note(world, text) {
  world.log.unshift({ day: world.day, text });
  if (world.log.length > 30) world.log.length = 30;
}

function trackCoins(world, amount) {
  world.coins += amount;
  if (world.coins > world.stats.maxCoins) world.stats.maxCoins = world.coins;
}

// --- Jobs -----------------------------------------------------------------

function jobIsDone(world, job) {
  const s = world.stats;
  const harvestedIn = (season, cropId) => (s.harvestedInSeason[season] || {})[cropId] || 0;
  switch (job.id) {
    case 'first-sprout': return s.plantedTotal >= 1;
    case 'first-harvest': return Object.values(s.harvested).reduce((a, b) => a + b, 0) >= 1;
    case 'carrot-five': return s.harvested.carrot >= 5;
    case 'spring-120': return (s.earnedBySeason.Spring || 0) >= 120;
    case 'pumpkin-autumn': return harvestedIn('Autumn', 'pumpkin') >= 1;
    case 'sunflower-three': return s.harvested.sunflower >= 3;
    case 'watered-six': return s.wateredDays >= 3;
    case 'strawberry-spring': return harvestedIn('Spring', 'strawberry') >= 1;
    case 'rich-300': return s.maxCoins >= 300;
    case 'tomato-summer': return harvestedIn('Summer', 'tomato') >= 3;
    case 'potato-winter': return harvestedIn('Winter', 'potato') >= 1;
    case 'master-gardener': {
      const done = JOBS.filter((j) => j.id !== 'master-gardener' && jobIsDone(world, j)).length;
      return done >= 6;
    }
    default: return false;
  }
}

export function refreshJobs(world) {
  for (const job of JOBS) {
    if (!world.jobsDone[job.id] && jobIsDone(world, job)) {
      world.jobsDone[job.id] = true;
      trackCoins(world, job.reward);
      note(world, `Job done: ${job.title} (+${job.reward} coins)`);
    }
  }
}

export function jobStatus(world) {
  return JOBS.map((job) => ({ ...job, done: Boolean(world.jobsDone[job.id]) }));
}

export function jobsDoneCount(world) {
  return JOBS.filter((job) => world.jobsDone[job.id]).length;
}

export function medalsFor(world) {
  const n = jobsDoneCount(world);
  const medals = [];
  if (n >= 4) medals.push('Bronze Trowel');
  if (n >= 8) medals.push('Silver Spade');
  if (n >= 12) medals.push('Golden Watering Can');
  return medals;
}

// --- Bed actions ------------------------------------------------------------

export function plant(world, bedIndex, cropId) {
  const bed = world.beds[bedIndex];
  const crop = CROPS[cropId];
  if (!bed || !crop) return { ok: false, reason: 'No such bed or crop.' };
  if (bed.crop) return { ok: false, reason: 'This bed is already planted.' };
  if (bed.wilted) return { ok: false, reason: 'Clear the wilted plant with the hoe first.' };
  if ((world.inventory.seeds[cropId] || 0) <= 0) return { ok: false, reason: `No ${crop.name} seeds left — buy more in the shop.` };
  world.inventory.seeds[cropId] -= 1;
  bed.crop = { id: cropId, growth: 0, mature: false, stage: 0, frozen: false };
  bed.daysDry = 0;
  world.stats.plantedTotal += 1;
  refreshJobs(world);
  return { ok: true };
}

export function waterBed(world, bedIndex) {
  const bed = world.beds[bedIndex];
  if (!bed) return { ok: false, reason: 'No such bed.' };
  const amount = world.upgrades['big-can'] ? WATER_BIG_CAN : WATER_SMALL_CAN;
  bed.moisture = Math.min(MOISTURE_MAX, bed.moisture + amount);
  if (bed.crop) bed.daysDry = 0;
  return { ok: true, moisture: bed.moisture };
}

export function applyMulch(world, bedIndex) {
  const bed = world.beds[bedIndex];
  if (!bed) return { ok: false, reason: 'No such bed.' };
  if (bed.mulch) return { ok: false, reason: 'This bed is already mulched.' };
  if ((world.inventory.items.mulch || 0) <= 0) return { ok: false, reason: 'No mulch left — buy more in the shop.' };
  world.inventory.items.mulch -= 1;
  bed.mulch = true;
  return { ok: true };
}

export function applyCompost(world, bedIndex) {
  const bed = world.beds[bedIndex];
  if (!bed) return { ok: false, reason: 'No such bed.' };
  if (bed.compost) return { ok: false, reason: 'This bed already has compost.' };
  if ((world.inventory.items.compost || 0) <= 0) return { ok: false, reason: 'No compost left — buy more in the shop.' };
  world.inventory.items.compost -= 1;
  bed.compost = true;
  return { ok: true };
}

export function applyFertilizer(world, bedIndex) {
  const bed = world.beds[bedIndex];
  if (!bed || !bed.crop) return { ok: false, reason: 'Nothing growing here to feed.' };
  if (bed.crop.mature) return { ok: false, reason: 'Already mature — harvest it instead.' };
  if ((world.inventory.items.fertilizer || 0) <= 0) return { ok: false, reason: 'No fertilizer left — buy more in the shop.' };
  world.inventory.items.fertilizer -= 1;
  bed.crop.growth += 1;
  if (bed.crop.growth >= CROPS[bed.crop.id].days) bed.crop.mature = true;
  bed.crop.stage = stageOf(bed.crop);
  return { ok: true };
}

export function applyLadybug(world, bedIndex) {
  const bed = world.beds[bedIndex];
  if (!bed) return { ok: false, reason: 'No such bed.' };
  if (!bed.aphids) return { ok: false, reason: 'No aphids on this bed.' };
  if ((world.inventory.items.ladybug || 0) <= 0) return { ok: false, reason: 'No ladybugs left — buy more in the shop.' };
  world.inventory.items.ladybug -= 1;
  bed.aphids = false;
  return { ok: true };
}

export function clearBed(world, bedIndex) {
  const bed = world.beds[bedIndex];
  if (!bed) return { ok: false, reason: 'No such bed.' };
  if (!bed.wilted && !bed.crop) return { ok: false, reason: 'Nothing to clear here.' };
  bed.crop = null;
  bed.wilted = false;
  bed.wiltReason = null;
  bed.wiltTip = null;
  bed.daysDry = 0;
  bed.aphids = false;
  bed.moisture = 30;
  return { ok: true };
}

export function harvestBed(world, bedIndex) {
  const bed = world.beds[bedIndex];
  if (!bed || !bed.crop) return { ok: false, reason: 'Nothing growing here.' };
  if (!bed.crop.mature) return { ok: false, reason: 'Not ripe yet — wait for it to mature.' };
  const cropId = bed.crop.id;
  const count = bed.compost ? 2 : 1;
  world.inventory.harvested[cropId] = (world.inventory.harvested[cropId] || 0) + count;
  world.stats.harvested[cropId] = (world.stats.harvested[cropId] || 0) + count;
  const season = seasonOf(world);
  world.stats.harvestedInSeason[season] = world.stats.harvestedInSeason[season] || {};
  world.stats.harvestedInSeason[season][cropId] =
    (world.stats.harvestedInSeason[season][cropId] || 0) + count;
  bed.crop = null;
  bed.compost = false;
  bed.aphids = false;
  bed.daysDry = 0;
  refreshJobs(world);
  return { ok: true, cropId, count };
}

export function sellHarvest(world) {
  let gained = 0;
  for (const crop of CROP_LIST) {
    const n = world.inventory.harvested[crop.id] || 0;
    if (n > 0) {
      gained += n * sellPrice(world, crop.id);
      world.inventory.harvested[crop.id] = 0;
    }
  }
  if (gained > 0) {
    const season = seasonOf(world);
    world.stats.earnedBySeason[season] = (world.stats.earnedBySeason[season] || 0) + gained;
    trackCoins(world, gained);
    note(world, `Sold the harvest for ${gained} coins.`);
    refreshJobs(world);
  }
  return gained;
}

export function buySeeds(world, cropId, count = 1) {
  const crop = CROPS[cropId];
  if (!crop) return { ok: false, reason: 'No such crop.' };
  const price = crop.cost * count;
  if (world.coins < price) return { ok: false, reason: `Need ${price} coins for ${count} ${crop.name} seed(s).` };
  world.coins -= price;
  world.inventory.seeds[cropId] = (world.inventory.seeds[cropId] || 0) + count;
  return { ok: true };
}

export function buyItem(world, itemId, count = 1) {
  const item = ITEMS[itemId];
  if (!item) return { ok: false, reason: 'No such item.' };
  if (itemId === 'scarecrow' && world.scarecrow) return { ok: false, reason: 'The scarecrow already stands.' };
  if (itemId === 'hoe') return { ok: false, reason: 'The hoe is always in your hand — no need to buy it.' };
  const price = item.cost * count;
  if (world.coins < price) return { ok: false, reason: `Need ${price} coins for ${count} ${item.name}(s).` };
  world.coins -= price;
  if (itemId === 'scarecrow') {
    world.scarecrow = true;
    note(world, 'The scarecrow stands guard — aphids stay away.');
  } else {
    world.inventory.items[itemId] = (world.inventory.items[itemId] || 0) + count;
  }
  return { ok: true };
}

export function buyUpgrade(world, upgradeId) {
  const upgrade = UPGRADES[upgradeId];
  if (!upgrade) return { ok: false, reason: 'No such upgrade.' };
  if (world.upgrades[upgradeId]) return { ok: false, reason: 'Already bought.' };
  if (world.coins < upgrade.cost) return { ok: false, reason: `Need ${upgrade.cost} coins for ${upgrade.name}.` };
  world.coins -= upgrade.cost;
  world.upgrades[upgradeId] = true;
  if (upgradeId === 'extra-beds') {
    world.beds.push(emptyBed(), emptyBed());
  }
  note(world, `Bought ${upgrade.name}.`);
  return { ok: true };
}

// --- Day cycle ---------------------------------------------------------------

export function endDay(world) {
  const events = [];
  const season = seasonOf(world);
  const rng = world.rng;

  // Weather first: one draw per day, then one draw per planted bed for aphids.
  const weather = weightedPick(rng, WEATHER_TABLE);
  world.weather = weather;
  if (weather === 'rain') {
    for (const bed of world.beds) bed.moisture = Math.min(MOISTURE_MAX, bed.moisture + MOISTURE_RAIN);
    events.push({ type: 'rain', text: 'Rain watered every bed for free.' });
  }

  // Upgrades that act each morning.
  if (world.upgrades.sprinkler) {
    let driest = null;
    let driestIndex = -1;
    for (let i = 0; i < world.beds.length; i++) {
      const bed = world.beds[i];
      if (!driest || bed.moisture < driest.moisture) { driest = bed; driestIndex = i; }
    }
    if (driest) {
      driest.moisture = Math.min(MOISTURE_MAX, driest.moisture + SPRINKLER_WATER);
      world.sprinklerBed = driestIndex;
    }
  }
  if (world.upgrades['compost-bin']) {
    world.inventory.items.compost = (world.inventory.items.compost || 0) + 1;
  }

  // Each bed: dry out, then grow / freeze / wilt / catch aphids.
  for (const bed of world.beds) {
    bed.moisture = Math.max(0, bed.moisture - (bed.mulch ? MOISTURE_DRY_MULCHED : MOISTURE_DRY_PER_DAY));
    const crop = bed.crop;
    if (!crop || bed.wilted) continue;
    if (bed.aphids) {
      events.push({ type: 'aphids', text: `Aphids are eating the ${CROPS[crop.id].name} — it did not grow today.` });
      continue;
    }
    const hardy = CROPS[crop.id].winterHardy;
    if (season === 'Winter' && !hardy) {
      crop.frozen = true;
      crop.stage = stageOf(crop);
      continue;
    }
    crop.frozen = false;
    if (bed.moisture >= MOISTURE_GROW_MIN) {
      bed.daysDry = 0;
      crop.growth += 1;
      if (crop.growth >= CROPS[crop.id].days) crop.mature = true;
      crop.stage = stageOf(crop);
    } else {
      bed.daysDry += 1;
      if (bed.daysDry >= WILT_DRY_DAYS) {
        bed.wilted = true;
        bed.wiltReason = `${CROPS[crop.id].name} wilted: its bed stayed dry for ${WILT_DRY_DAYS} days.`;
        bed.wiltTip = 'Tip: water every day, or mulch the bed so moisture lasts longer.';
        note(world, bed.wiltReason);
        events.push({ type: 'wilt', text: bed.wiltReason });
      }
    }
    // Aphids arrive on a seeded schedule, unless the scarecrow stands guard.
    // Never in the first three days: the opening days teach planting and
    // watering before the first pest shows up.
    if (world.day >= 4 && !bed.wilted && !world.scarecrow && rng() < APHID_CHANCE) {
      bed.aphids = true;
      events.push({ type: 'aphids', text: `Aphids found the ${CROPS[crop.id].name}! Use a ladybug.` });
    }
  }

  // "Steady Hands" job: every planted bed still watered at day's end.
  const planted = world.beds.filter((bed) => bed.crop && !bed.wilted);
  if (planted.length > 0 && planted.every((bed) => bed.moisture >= MOISTURE_GROW_MIN)) {
    world.stats.wateredDays += 1;
  }

  // Timelapse frame: one snapshot per day for the "Watch it grow" replay.
  world.timelapse.push({
    day: world.day,
    season,
    weather,
    beds: world.beds.map((bed) => ({
      crop: bed.crop ? bed.crop.id : null,
      stage: bed.crop ? bed.crop.stage : -1,
      wilted: bed.wilted,
    })),
  });
  if (world.timelapse.length > 60) world.timelapse.shift();

  world.day += 1;
  refreshJobs(world);
  return events;
}

// --- Save shape --------------------------------------------------------------

export function serializeWorld(world) {
  const { rng, ...rest } = world;
  return JSON.stringify({ ...rest, rngState: rng.state() });
}

export function deserializeWorld(json) {
  const data = JSON.parse(json);
  if (data.version !== WORLD_VERSION) throw new Error(`Save version ${data.version} is not ${WORLD_VERSION}.`);
  const rng = mulberry32(data.seed);
  rng.setState(data.rngState >>> 0);
  const { rngState, ...rest } = data;
  return { ...rest, rng };
}
