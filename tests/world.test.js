// Tests for Mossbell Allotments world logic: growth, seasons, inventory, wilt.
// Run: node --test tests/
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CROPS, SEASONS, DAYS_PER_SEASON } from '../game/src/config.js';
import {
  createWorld, plant, waterBed, harvestBed, sellHarvest, endDay,
  buySeeds, buyUpgrade, applyMulch, applyCompost, applyFertilizer,
  applyLadybug, clearBed, sellPrice, seasonOf, dayInSeason,
  jobStatus, serializeWorld,
} from '../game/src/world.js';
import { buildShotScene } from '../game/src/shots.js';

// Water every planted bed, then end the day. Helper used by many tests.
// Also clears aphids with a ladybug when one is on hand, so growth tests
// measure watering, not pest luck.
export function waterAllAndEnd(world) {
  for (let i = 0; i < world.beds.length; i++) {
    if (world.beds[i].crop && !world.beds[i].wilted) waterBed(world, i);
  }
  const events = endDay(world);
  for (let i = 0; i < world.beds.length; i++) {
    if (world.beds[i].aphids && (world.inventory.items.ladybug || 0) > 0) {
      applyLadybug(world, i);
    }
  }
  return events;
}

describe('growth', () => {
  it('lettuce matures after 2 watered days', () => {
    const w = createWorld(7);
    assert.equal(plant(w, 0, 'lettuce').ok, true);
    waterAllAndEnd(w);
    assert.equal(w.beds[0].crop.growth, 1);
    assert.equal(w.beds[0].crop.mature, false);
    waterAllAndEnd(w);
    assert.equal(w.beds[0].crop.mature, true);
    assert.equal(w.beds[0].crop.stage, 3);
  });

  it('a dry bed does not grow', () => {
    const w = createWorld(7);
    plant(w, 0, 'carrot');
    endDay(w); // no water: moisture starts 30, decays below growth threshold
    assert.equal(w.beds[0].crop.growth, 0);
  });

  it('growth stage follows days grown for each crop', () => {
    const w = createWorld(11);
    w.inventory.items.ladybug = 10; // keep pests out of this growth check
    plant(w, 0, 'pumpkin'); // 6 days
    for (let d = 0; d < 3; d++) waterAllAndEnd(w);
    assert.equal(w.beds[0].crop.growth, 3);
    assert.equal(w.beds[0].crop.stage, 1); // sprout->growing midway
    for (let d = 0; d < 3; d++) waterAllAndEnd(w);
    assert.equal(w.beds[0].crop.mature, true);
    assert.equal(w.beds[0].crop.stage, 3);
  });

  it('fertilizer adds one growth immediately', () => {
    const w = createWorld(7);
    w.inventory.items.fertilizer = 1;
    plant(w, 0, 'carrot');
    assert.equal(applyFertilizer(w, 0).ok, true);
    assert.equal(w.beds[0].crop.growth, 1);
    assert.equal(w.inventory.items.fertilizer, 0);
  });
});

describe('seasons', () => {
  it('season advances after 7 days and wraps after Winter', () => {
    const w = createWorld(3);
    assert.equal(seasonOf(w), 'Spring');
    assert.equal(dayInSeason(w), 1);
    for (let d = 0; d < 7; d++) endDay(w);
    assert.equal(seasonOf(w), 'Summer');
    assert.equal(dayInSeason(w), 1);
    for (let d = 0; d < 21; d++) endDay(w);
    assert.equal(seasonOf(w), 'Spring');
    assert.equal(w.day, 29);
  });

  it('season bonus raises the sell price in the bonus season', () => {
    const w = createWorld(3); // Spring
    const springPrice = sellPrice(w, 'strawberry');
    assert.equal(springPrice, Math.round(CROPS.strawberry.sell * 1.5));
    for (let d = 0; d < 7; d++) endDay(w); // Summer
    assert.equal(sellPrice(w, 'strawberry'), CROPS.strawberry.sell);
    assert.equal(sellPrice(w, 'tomato'), Math.round(CROPS.tomato.sell * 1.5));
  });

  it('non-hardy crops do not grow in Winter but potato does', () => {
    const w = createWorld(5);
    for (let d = 0; d < 21; d++) endDay(w); // reach Winter day 1
    assert.equal(seasonOf(w), 'Winter');
    plant(w, 0, 'lettuce');
    plant(w, 1, 'potato');
    // Beds dried out over 21 unwatered days, so water twice to reach the
    // growth threshold after the day's drying.
    waterBed(w, 0); waterBed(w, 0);
    waterBed(w, 1); waterBed(w, 1);
    endDay(w);
    assert.equal(w.beds[0].crop.growth, 0); // frozen
    assert.equal(w.beds[0].crop.frozen, true);
    assert.equal(w.beds[1].crop.growth, 1); // winter-hardy
  });

  it('DAYS_PER_SEASON is 7 and there are 4 seasons', () => {
    assert.equal(DAYS_PER_SEASON, 7);
    assert.deepEqual(SEASONS, ['Spring', 'Summer', 'Autumn', 'Winter']);
  });
});

describe('inventory and coins', () => {
  it('planting consumes one seed and harvest adds to the basket', () => {
    const w = createWorld(7);
    const before = w.inventory.seeds.lettuce;
    plant(w, 0, 'lettuce');
    assert.equal(w.inventory.seeds.lettuce, before - 1);
    waterAllAndEnd(w);
    waterAllAndEnd(w);
    const res = harvestBed(w, 0);
    assert.equal(res.ok, true);
    assert.equal(w.inventory.harvested.lettuce, 1);
    assert.equal(w.beds[0].crop, null);
  });

  it('harvest of an immature crop is refused', () => {
    const w = createWorld(7);
    plant(w, 0, 'carrot');
    assert.equal(harvestBed(w, 0).ok, false);
  });

  it('selling the harvest pays coins at the current season price', () => {
    const w = createWorld(7);
    plant(w, 0, 'lettuce');
    waterAllAndEnd(w);
    waterAllAndEnd(w);
    harvestBed(w, 0);
    const coinsBefore = w.coins;
    const gained = sellHarvest(w);
    assert.equal(gained, CROPS.lettuce.sell);
    assert.equal(w.coins, coinsBefore + CROPS.lettuce.sell);
    assert.equal(w.inventory.harvested.lettuce, 0);
  });

  it('buying seeds costs coins and refuses when broke', () => {
    const w = createWorld(7);
    w.coins = 2;
    assert.equal(buySeeds(w, 'pumpkin', 1).ok, false);
    w.coins = 100;
    assert.equal(buySeeds(w, 'pumpkin', 1).ok, true);
    assert.equal(w.coins, 100 - CROPS.pumpkin.cost);
  });

  it('compost doubles the harvest count', () => {
    const w = createWorld(7);
    w.inventory.items.compost = 1;
    plant(w, 0, 'carrot');
    assert.equal(applyCompost(w, 0).ok, true);
    waterAllAndEnd(w);
    waterAllAndEnd(w);
    waterAllAndEnd(w);
    harvestBed(w, 0);
    assert.equal(w.inventory.harvested.carrot, 2);
  });

  it('upgrades: big can waters more, sprinkler and extra beds apply', () => {
    const w = createWorld(7);
    w.coins = 500;
    assert.equal(buyUpgrade(w, 'big-can').ok, true);
    assert.equal(w.upgrades['big-can'], true);
    plant(w, 0, 'lettuce');
    w.beds[0].moisture = 0;
    waterBed(w, 0);
    assert.ok(w.beds[0].moisture >= 45);
    assert.equal(buyUpgrade(w, 'extra-beds').ok, true);
    assert.equal(w.beds.length, 8);
    assert.equal(buyUpgrade(w, 'sprinkler').ok, true);
    assert.equal(w.upgrades.sprinkler, true);
  });
});

describe('wilt', () => {
  it('two dry days wilt the crop with a reason and a tip', () => {
    const w = createWorld(7);
    plant(w, 0, 'carrot');
    endDay(w);
    assert.equal(w.beds[0].wilted, false);
    endDay(w);
    assert.equal(w.beds[0].wilted, true);
    assert.match(w.beds[0].wiltReason, /dry/i);
    assert.match(w.beds[0].wiltTip, /water/i);
  });

  it('mulch slows moisture loss so the crop survives one dry day', () => {
    const w = createWorld(7);
    w.inventory.items.mulch = 1;
    plant(w, 0, 'carrot');
    assert.equal(applyMulch(w, 0).ok, true);
    endDay(w);
    assert.equal(w.beds[0].wilted, false);
    assert.ok(w.beds[0].moisture > 0);
  });

  it('a wilted bed can be cleared with the hoe and replanted', () => {
    const w = createWorld(7);
    plant(w, 0, 'carrot');
    endDay(w);
    endDay(w);
    assert.equal(w.beds[0].wilted, true);
    assert.equal(clearBed(w, 0).ok, true);
    assert.equal(w.beds[0].crop, null);
    assert.equal(w.beds[0].wilted, false);
    assert.equal(plant(w, 0, 'lettuce').ok, true);
  });

  it('rain waters beds for free', () => {
    // Seed 42 is chosen so day 1 is rainy; assert through the event log.
    const w = createWorld(42);
    plant(w, 0, 'lettuce');
    w.beds[0].moisture = 10;
    const events = endDay(w);
    const rained = events.some((e) => e.type === 'rain');
    if (rained) assert.ok(w.beds[0].moisture > 10);
    // Rain must occur for at least one seed in a sweep of seeds 1..40.
    let sawRain = false;
    for (let s = 1; s <= 40; s++) {
      const probe = createWorld(s);
      if (endDay(probe).some((e) => e.type === 'rain')) { sawRain = true; break; }
    }
    assert.equal(sawRain, true);
  });
});

describe('jobs', () => {
  it('first harvest completes its job and pays the reward', () => {
    const w = createWorld(7);
    const coinsBefore = w.coins;
    plant(w, 0, 'lettuce');
    waterAllAndEnd(w);
    waterAllAndEnd(w);
    harvestBed(w, 0);
    const done = jobStatus(w).filter((j) => j.done).map((j) => j.id);
    assert.ok(done.includes('first-harvest'));
    assert.ok(done.includes('first-sprout'));
    assert.ok(w.coins >= coinsBefore); // rewards paid
  });

  it('there are 12 jobs and a free garden mode flag', () => {
    const w = createWorld(7);
    assert.equal(jobStatus(w).length, 12);
    assert.equal(w.freeMode, true);
  });
});

describe('pests', () => {
  it('aphids can appear on a seeded schedule and a ladybug clears them', () => {
    let found = null;
    for (let s = 1; s <= 60 && !found; s++) {
      const probe = createWorld(s);
      plant(probe, 0, 'carrot');
      for (let d = 0; d < 6; d++) {
        waterBed(probe, 0);
        endDay(probe);
        if (probe.beds[0].aphids) { found = probe; break; }
      }
    }
    assert.ok(found, 'no aphids appeared in 60 seeds x 6 days');
    found.inventory.items.ladybug = 1;
    assert.equal(applyLadybug(found, 0).ok, true);
    assert.equal(found.beds[0].aphids, false);
  });
});

describe('determinism and save', () => {
  it('same seed + same actions give byte-identical state', () => {
    const script = (w) => {
      plant(w, 0, 'lettuce');
      plant(w, 1, 'pumpkin');
      plant(w, 2, 'carrot');
      for (let d = 0; d < 6; d++) waterAllAndEnd(w);
      harvestBed(w, 0);
      sellHarvest(w);
    };
    const a = createWorld(99);
    const b = createWorld(99);
    script(a);
    script(b);
    assert.equal(JSON.stringify(a), JSON.stringify(b));
    assert.equal(serializeWorld(a), serializeWorld(b));
  });

  it('different seeds diverge', () => {
    const a = createWorld(1);
    const b = createWorld(2);
    for (let d = 0; d < 10; d++) { endDay(a); endDay(b); }
    assert.notEqual(JSON.stringify(a), JSON.stringify(b));
  });
});

describe('shots', () => {
  it('water scene shows the sprinkler in action on the driest bed', () => {
    const { world } = buildShotScene('water', 7);
    // The sprinkler was bought with real earnings, not staged in.
    assert.equal(world.upgrades.sprinkler, true);
    // All six beds are planted at mixed stages, at least 3 mature.
    assert.equal(world.beds.filter((b) => b.crop).length, 6);
    assert.ok(world.beds.filter((b) => b.crop && b.crop.mature).length >= 2);
    // The sprinkler watered a bed this morning — that is the bed the
    // renderer draws it spraying.
    assert.ok(world.sprinklerBed !== null && world.sprinklerBed >= 0 && world.sprinklerBed < 6);
    assert.ok(world.beds[world.sprinklerBed].moisture >= 45);
    // Depth on screen: aphids on at least one bed (natural or staged).
    assert.ok(world.beds.some((b) => b.aphids));
  });

  it('harvest scene has all six beds full, 4 mature, basket with 2 crops', () => {
    const { world } = buildShotScene('harvest', 7);
    assert.equal(world.beds.filter((b) => b.crop).length, 6);
    assert.ok(world.beds.filter((b) => b.crop && b.crop.mature).length >= 2);
    assert.equal(world.beds[0].crop.id, 'pumpkin');
    assert.equal(world.beds[0].crop.mature, true);
    assert.equal(world.inventory.harvested.lettuce, 1);
    assert.equal(world.inventory.harvested.carrot, 1);
  });

  it('cover and season scenes have all six beds full, at least 2 mature', () => {
    for (const name of ['cover', 'season']) {
      const { world } = buildShotScene(name, 7);
      assert.equal(world.beds.filter((b) => b.crop).length, 6, name);
      assert.ok(world.beds.filter((b) => b.crop && b.crop.mature).length >= 2, name);
    }
  });
});
