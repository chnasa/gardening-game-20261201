// Input for Mossbell Allotments: mouse + keyboard, one clear job —
// turn a click or key into exactly one world action. Hit rectangles come
// from config.js (HUD) and render.js (beds, overlays) so a click always
// lands where the picture says it does.
import { CROP_LIST, LAYOUT } from './config.js';
import {
  plant, waterBed, harvestBed, sellHarvest, clearBed,
  applyMulch, applyCompost, applyFertilizer, applyLadybug,
} from './world.js';
import { bedRects, overlayRects } from './render.js';

export function createUI() {
  return {
    tool: 'can',
    selectedCrop: 'lettuce',
    mouse: { x: 640, y: 300 },
    overlay: null,
    spray: null,
    timelapseActive: false,
    timelapseIndex: 0,
    toastText: null,
  };
}

function inside(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

function slotAt(list, x, y) {
  for (let i = 0; i < list.length; i++) {
    if (inside(x, y, list[i])) return i;
  }
  return -1;
}

// One bed click: harvest ripe crops first, clear wilted beds, otherwise
// use the selected tool. Returns a short message for the toast line.
export function bedAction(world, ui, bedIndex) {
  const bed = world.beds[bedIndex];
  if (!bed) return 'No such bed.';
  if (bed.wilted) {
    const res = clearBed(world, bedIndex);
    return res.ok ? 'Cleared the wilted bed — plant something new.' : res.reason;
  }
  if (bed.crop && bed.crop.mature) {
    const res = harvestBed(world, bedIndex);
    return res.ok ? `Harvested ${res.count} ${res.cropId} — into the basket.` : res.reason;
  }
  if (ui.tool === 'seed') {
    const res = plant(world, bedIndex, ui.selectedCrop);
    return res.ok ? `Planted ${ui.selectedCrop}. Water it every day.` : res.reason;
  }
  if (ui.tool === 'can') {
    const res = waterBed(world, bedIndex);
    if (res.ok) {
      ui.spray = { bed: bedIndex, at: performance.now() };
      return `Watered bed ${bedIndex + 1} (moisture ${res.moisture}).`;
    }
    return res.reason;
  }
  if (ui.tool === 'hoe') return 'The hoe clears wilted beds — this one is fine.';
  const appliers = { mulch: applyMulch, compost: applyCompost, fertilizer: applyFertilizer, ladybug: applyLadybug };
  const apply = appliers[ui.tool];
  if (apply) {
    const res = apply(world, bedIndex);
    return res.ok ? `Applied ${ui.tool} to bed ${bedIndex + 1}.` : res.reason;
  }
  return 'Pick a seed or a tool first.';
}

export function bindInput(canvas, world, ui, actions) {
  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  function say(text, sound) {
    ui.toastText = text;
    if (sound) actions.play(sound);
  }

  canvas.addEventListener('mousemove', (event) => {
    ui.mouse = toCanvas(event);
  });

  canvas.addEventListener('click', (event) => {
    const pos = toCanvas(event);
    ui.mouse = pos;
    handleClick(world, ui, pos, actions, say);
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === 'escape') {
      ui.overlay = null;
      ui.timelapseActive = false;
      return;
    }
    if (ui.overlay === 'help') {
      ui.overlay = null;
      return;
    }
    if (key >= '1' && key <= '8') {
      const crop = CROP_LIST[Number(key) - 1];
      if (crop) {
        ui.tool = 'seed';
        ui.selectedCrop = crop.id;
      }
      return;
    }
    if (key === 'c') { ui.tool = 'can'; return; }
    if (key === 'h') { ui.tool = 'hoe'; return; }
    if (key === 'e') { actions.endDay(); return; }
    if (key === 'b') { ui.overlay = ui.overlay === 'shop' ? null : 'shop'; return; }
    if (key === 'j') { ui.overlay = ui.overlay === 'jobs' ? null : 'jobs'; return; }
    if (key === 't') { actions.toggleTimelapse(); return; }
    if (key === 's') { actions.save(); return; }
    if (key === 'l') { actions.load(); return; }
    if (key === 'm') { actions.toggleMute(); return; }
  });
}

// Shared by the click handler (and usable from tests through bedAction).
export function handleClick(world, ui, pos, actions, say) {
  // Overlays eat the click first.
  if (ui.overlay) {
    const hits = overlayRects(ui, world);
    for (const hit of hits) {
      if (inside(pos.x, pos.y, hit)) {
        if (hit.id === 'close-overlay') {
          ui.overlay = null;
          return;
        }
        actions.buy(hit.data);
        return;
      }
    }
    // Clicking outside the panel closes it (help closes on any click).
    ui.overlay = null;
    return;
  }

  if (ui.timelapseActive) {
    ui.timelapseActive = false;
    return;
  }

  // Buttons.
  if (inside(pos.x, pos.y, LAYOUT.shopButton)) { ui.overlay = 'shop'; return; }
  if (inside(pos.x, pos.y, LAYOUT.jobsButton)) { ui.overlay = 'jobs'; return; }
  if (inside(pos.x, pos.y, LAYOUT.timelapseButton)) { actions.toggleTimelapse(); return; }
  if (inside(pos.x, pos.y, LAYOUT.endDayButton)) { actions.endDay(); return; }
  if (inside(pos.x, pos.y, LAYOUT.sellButton)) {
    const gained = sellHarvest(world);
    if (gained > 0) say(`Sold the harvest for ${gained} coins.`, 'coin');
    else say('The basket is empty — harvest something first.', 'error');
    return;
  }

  // Seed inventory slots.
  const seedSlots = CROP_LIST.map((_, i) => ({
    x: LAYOUT.seedRow.x + i * (LAYOUT.seedRow.slot + LAYOUT.seedRow.gap),
    y: LAYOUT.seedRow.y, w: LAYOUT.seedRow.slot, h: 52,
  }));
  const seedIndex = slotAt(seedSlots, pos.x, pos.y);
  if (seedIndex >= 0) {
    ui.tool = 'seed';
    ui.selectedCrop = CROP_LIST[seedIndex].id;
    return;
  }

  // Tool slots.
  const toolIds = ['can', 'hoe', 'mulch', 'compost', 'fertilizer', 'ladybug'];
  const toolSlots = toolIds.map((_, i) => ({
    x: LAYOUT.toolRow.x + i * (LAYOUT.toolRow.slot + LAYOUT.toolRow.gap),
    y: LAYOUT.toolRow.y, w: LAYOUT.toolRow.slot, h: 52,
  }));
  const toolIndex = slotAt(toolSlots, pos.x, pos.y);
  if (toolIndex >= 0) {
    ui.tool = toolIds[toolIndex];
    return;
  }

  // Beds.
  const rects = bedRects(world.beds.length);
  const bedIndex = slotAt(rects, pos.x, pos.y);
  if (bedIndex >= 0) {
    const before = JSON.stringify(world.beds[bedIndex]);
    const msg = bedAction(world, ui, bedIndex);
    const changed = JSON.stringify(world.beds[bedIndex]) !== before;
    if (ui.tool === 'can' && changed) say(msg, 'water');
    else if (msg.startsWith('Harvested')) say(msg, 'harvest');
    else if (msg.startsWith('Planted')) say(msg, 'plant');
    else if (msg.startsWith('Cleared') || msg.startsWith('Applied')) say(msg, 'plant');
    else say(msg, 'error');
  }
}
