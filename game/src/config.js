// Static data for Mossbell Allotments: crops, seasons, jobs, upgrades.
// All numbers the game balances on live here, as data, so tuning never
// touches the simulation code in world.js.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const DAYS_PER_SEASON = 7;
export const SEASON_COLORS = {
  Spring: '#7fb069',
  Summer: '#e9c46a',
  Autumn: '#e76f51',
  Winter: '#8ecae6',
};
export const SEASON_SKY = {
  Spring: ['#bfe3c0', '#e8f5d8'],
  Summer: ['#ffe9a8', '#fff6d8'],
  Autumn: ['#f7c98b', '#fdeeda'],
  Winter: ['#cfe3f2', '#eef6fb'],
};

// Crops: days to mature, seed cost, base sell price, the season that pays
// a bonus, and whether the crop keeps growing through Winter.
export const CROPS = {
  lettuce: {
    id: 'lettuce', name: 'Lettuce', days: 2, cost: 3, sell: 8,
    bonusSeason: null, bonusMult: 1, winterHardy: false,
    sprout: '#8ac926', leaf: '#6a994e', fruit: '#a7c957',
  },
  carrot: {
    id: 'carrot', name: 'Carrot', days: 3, cost: 4, sell: 12,
    bonusSeason: null, bonusMult: 1, winterHardy: false,
    sprout: '#8ac926', leaf: '#588157', fruit: '#e76f51',
  },
  strawberry: {
    id: 'strawberry', name: 'Strawberry', days: 3, cost: 6, sell: 16,
    bonusSeason: 'Spring', bonusMult: 1.5, winterHardy: false,
    sprout: '#8ac926', leaf: '#386641', fruit: '#ef476f',
  },
  tomato: {
    id: 'tomato', name: 'Tomato', days: 4, cost: 6, sell: 20,
    bonusSeason: 'Summer', bonusMult: 1.5, winterHardy: false,
    sprout: '#8ac926', leaf: '#386641', fruit: '#d90429',
  },
  sunflower: {
    id: 'sunflower', name: 'Sunflower', days: 4, cost: 5, sell: 18,
    bonusSeason: null, bonusMult: 1, winterHardy: false,
    sprout: '#8ac926', leaf: '#588157', fruit: '#f4a259',
  },
  corn: {
    id: 'corn', name: 'Corn', days: 5, cost: 8, sell: 26,
    bonusSeason: null, bonusMult: 1, winterHardy: false,
    sprout: '#8ac926', leaf: '#588157', fruit: '#ffd60a',
  },
  potato: {
    id: 'potato', name: 'Potato', days: 3, cost: 4, sell: 11,
    bonusSeason: null, bonusMult: 1, winterHardy: true,
    sprout: '#8ac926', leaf: '#6a994e', fruit: '#bc6c25',
  },
  pumpkin: {
    id: 'pumpkin', name: 'Pumpkin', days: 6, cost: 10, sell: 34,
    bonusSeason: 'Autumn', bonusMult: 1.5, winterHardy: false,
    sprout: '#8ac926', leaf: '#386641', fruit: '#e76f51',
  },
};
export const CROP_LIST = Object.values(CROPS);

// Tools and consumables. 8 crops + 8 tools/items = 16+ parts.
export const ITEMS = {
  mulch: { id: 'mulch', name: 'Mulch', cost: 4, detail: 'Slows drying: moisture falls 8/day instead of 15.' },
  compost: { id: 'compost', name: 'Compost', cost: 6, detail: 'Rich soil: this bed yields double at harvest.' },
  fertilizer: { id: 'fertilizer', name: 'Fertilizer', cost: 8, detail: 'Instantly grows the crop one day.' },
  ladybug: { id: 'ladybug', name: 'Ladybug', cost: 5, detail: 'Clears aphids from one bed.' },
  scarecrow: { id: 'scarecrow', name: 'Scarecrow', cost: 40, detail: 'Aphids never visit while it stands.' },
  hoe: { id: 'hoe', name: 'Hoe', cost: 0, detail: 'Clears a wilted bed so it can be replanted.' },
};

// Upgrades bought once, from the upgrade shelf.
export const UPGRADES = {
  'big-can': { id: 'big-can', name: 'Big Watering Can', cost: 60, detail: 'Each watering adds +50 moisture instead of +25.' },
  sprinkler: { id: 'sprinkler', name: 'Sprinkler', cost: 120, detail: 'Every morning it waters the driest bed +30.' },
  'extra-beds': { id: 'extra-beds', name: 'Two More Beds', cost: 150, detail: 'Terrace grows from 6 beds to 8.' },
  'compost-bin': { id: 'compost-bin', name: 'Compost Bin', cost: 80, detail: 'One free compost every morning.' },
};

// Moisture rules.
export const MOISTURE_MAX = 100;
export const MOISTURE_GROW_MIN = 25; // a bed this wet or wetter grows overnight
export const MOISTURE_DRY_PER_DAY = 15;
export const MOISTURE_DRY_MULCHED = 8;
export const MOISTURE_RAIN = 45;
export const WATER_SMALL_CAN = 25;
export const WATER_BIG_CAN = 50;
export const SPRINKLER_WATER = 30;
export const WILT_DRY_DAYS = 2; // consecutive dry days before a crop wilts
export const APHID_CHANCE = 0.12; // per planted bed per day
export const WEATHER_TABLE = [['sunny', 60], ['cloudy', 25], ['rain', 15]];

export const START_COINS = 40;
export const START_SEEDS = {
  lettuce: 3, carrot: 2, strawberry: 1, tomato: 1,
  sunflower: 1, corn: 1, potato: 2, pumpkin: 1,
};
export const START_ITEMS = { mulch: 1, compost: 1, fertilizer: 0, ladybug: 1 };

// Contracts: 12 jobs plus a free garden mode that is always on.
export const JOBS = [
  { id: 'first-sprout', title: 'First Sprout', detail: 'Plant any seed.', reward: 10 },
  { id: 'first-harvest', title: 'First Harvest', detail: 'Harvest any crop.', reward: 15 },
  { id: 'carrot-five', title: 'Carrot Crate', detail: 'Harvest 5 carrots in total.', reward: 25 },
  { id: 'spring-120', title: 'Spring Market', detail: 'Earn 120 coins during Spring.', reward: 30 },
  { id: 'pumpkin-autumn', title: 'Autumn Pumpkin', detail: 'Harvest a pumpkin during Autumn.', reward: 40 },
  { id: 'sunflower-three', title: 'Sunflower Row', detail: 'Harvest 3 sunflowers in total.', reward: 25 },
  { id: 'watered-six', title: 'Steady Hands', detail: 'End a day with all beds watered, 3 days in total.', reward: 30 },
  { id: 'strawberry-spring', title: 'Spring Berries', detail: 'Harvest a strawberry during Spring.', reward: 25 },
  { id: 'rich-300', title: 'Full Purse', detail: 'Hold 300 coins at once.', reward: 35 },
  { id: 'tomato-summer', title: 'Summer Sauce', detail: 'Harvest 3 tomatoes during Summer.', reward: 30 },
  { id: 'potato-winter', title: 'Winter Keeper', detail: 'Harvest a potato during Winter.', reward: 35 },
  { id: 'master-gardener', title: 'Master Gardener', detail: 'Complete any 6 jobs.', reward: 50 },
];

// Layout: one source of truth shared by render.js (drawing) and input.js
// (hit-testing), so a click always lands where the picture says it does.
export const LAYOUT = {
  topBar: { x: 0, y: 0, w: 1280, h: 64 },
  beds: {
    x0: 90, y0: 150, w: 300, h: 130, gapX: 40, gapY: 26, cols: 3,
  },
  bottomBar: { x: 0, y: 560, w: 1280, h: 160 },
  seedRow: { x: 24, y: 596, slot: 62, gap: 8 },
  harvestRow: { x: 100, y: 664, slot: 40, gap: 6 },
  toolRow: { x: 600, y: 596, slot: 62, gap: 8 },
  endDayButton: { x: 1146, y: 600, w: 110, h: 52 },
  jobsButton: { x: 1030, y: 660, w: 106, h: 40 },
  shopButton: { x: 1030, y: 600, w: 106, h: 52 },
  timelapseButton: { x: 1146, y: 660, w: 110, h: 40 },
  sellButton: { x: 470, y: 664, w: 110, h: 40 },
};
