// Mossbell Allotments — game loop and day cycle. Wires the world
// simulation, the canvas renderer, input, synth audio and save/load
// together, and nothing else. Screenshot mode (?shot=<name>&seed=<n>)
// renders one fixed, seeded scene with frozen time so the picture is
// reproducible; normal play runs on wall-clock time for sway and spray.
import { CANVAS_W, CANVAS_H } from './config.js';
import { createWorld, endDay, buySeeds, buyItem, buyUpgrade, jobsDoneCount } from './world.js';
import { drawScene } from './render.js';
import { createUI, bindInput } from './input.js';
import { buildShotScene } from './shots.js';
import { saveGame, loadGame } from './save.js';
import {
  playPlant, playWater, playHarvest, playCoin, playError,
  playEndDay, playJob, toggleMute,
} from './audio.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed') || '1');
const seed = Number.isFinite(seedParam) ? seedParam : 1;

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

let world;
let ui;
let shotMode = false;

if (shotName) {
  // Screenshot scene: built only from real world actions, fixed seed.
  const scene = buildShotScene(shotName, seed);
  world = scene.world;
  ui = scene.ui;
  shotMode = true;
} else {
  world = createWorld(seed);
  ui = createUI();
  ui.overlay = 'help';
}

const sounds = {
  plant: playPlant, water: playWater, harvest: playHarvest,
  coin: playCoin, error: playError, endDay: playEndDay, job: playJob,
};

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function doEndDay() {
  const jobsBefore = jobsDoneCount(world);
  const events = endDay(world);
  const rained = events.some((e) => e.type === 'rain');
  const wilted = events.some((e) => e.type === 'wilt');
  sounds.endDay();
  if (wilted) announce(events.find((e) => e.type === 'wilt').text);
  else if (rained) announce('Rain watered every bed for free.');
  else announce(`Day ${world.day - 1} ended. A new day begins.`);
  if (jobsDoneCount(world) > jobsBefore) sounds.job();
  saveGame(world);
  ui.spray = null;
}

function doBuy(data) {
  let res;
  if (data.kind === 'seed') res = buySeeds(world, data.id, 1);
  else if (data.kind === 'item') res = buyItem(world, data.id, 1);
  else res = buyUpgrade(world, data.id);
  if (res.ok) {
    ui.toastText = `Bought ${data.label} for $${data.price}.`;
    sounds.coin();
  } else {
    ui.toastText = res.reason;
    sounds.error();
  }
}

function doSave() {
  const res = saveGame(world);
  ui.toastText = res.ok ? 'Garden saved.' : `Could not save: ${res.reason}`;
  if (res.ok) sounds.coin();
}

function doLoad() {
  const res = loadGame();
  if (res.ok) {
    // Replace the world's contents in place: input.js and the window
    // handle both hold this same object, so they must keep seeing it.
    for (const key of Object.keys(world)) delete world[key];
    Object.assign(world, res.world);
    ui.toastText = res.fromBackup ? 'Loaded the backup save.' : 'Loaded your saved garden.';
    sounds.coin();
  } else {
    ui.toastText = res.reason;
    sounds.error();
  }
}

function toggleTimelapse() {
  if (world.timelapse.length === 0) {
    ui.toastText = 'Nothing to replay yet — end a day first.';
    sounds.error();
    return;
  }
  ui.timelapseActive = !ui.timelapseActive;
  ui.timelapseIndex = 0;
}

const actions = {
  play: (name) => { if (sounds[name]) sounds[name](); },
  endDay: doEndDay,
  buy: doBuy,
  save: doSave,
  load: doLoad,
  toggleMute: () => {
    const muted = toggleMute();
    ui.toastText = muted ? 'Sound off.' : 'Sound on.';
  },
  toggleTimelapse,
};

bindInput(canvas, world, ui, actions);

// The game object the playtest and screenshots inspect.
window.__MOSSBELL__ = {
  get world() { return world; },
  get ui() { return ui; },
  shotMode,
};

let frames = 0;
let lastTimelapseStep = 0;
let toastSetAt = 0;

function frame(now) {
  // Fixed time in shot mode so the render is reproducible; live time
  // otherwise, for leaf sway, clouds and the spray animation.
  const t = shotMode ? 0 : now / 1000;
  if (ui.timelapseActive && world.timelapse.length > 0 && now - lastTimelapseStep > 500) {
    lastTimelapseStep = now;
    ui.timelapseIndex = (ui.timelapseIndex + 1) % world.timelapse.length;
  }
  if (ui.spray && !shotMode && ui.spray.at && now - ui.spray.at > 450) ui.spray = null;
  if (ui.toastText) {
    if (!toastSetAt) toastSetAt = now;
    else if (now - toastSetAt > 4000) { ui.toastText = null; toastSetAt = 0; }
  } else {
    toastSetAt = 0;
  }
  drawScene(ctx, world, ui, t);
  frames += 1;
  if (frames === 1) window.__MOSSBELL_READY__ = true;
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// Diagnostics for the playtest: frames drawn, canvas non-blank.
window.__MOSSBELL_DIAGNOSTICS__ = {
  get frames() { return frames; },
};
