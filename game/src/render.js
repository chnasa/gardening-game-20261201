// All drawing for Mossbell Allotments: terraced garden, beds, crops at
// every growth stage, the gardener with the watering can, and the HUD
// (season calendar, seed + harvest inventory, tools, buttons, overlays).
// Canvas 2D only, vector art drawn in code — no image assets, no network.
// Every hit rectangle input.js needs is computed here (bedRects,
// overlayRects) so clicks land exactly where the picture says.
import {
  CANVAS_W, CANVAS_H, CROPS, CROP_LIST, SEASONS, SEASON_COLORS,
  SEASON_SKY, ITEMS, UPGRADES, LAYOUT, MOISTURE_MAX, MOISTURE_GROW_MIN,
} from './config.js';
import { jobsDoneCount, jobStatus, medalsFor, sellPrice, seasonOf, dayInSeason } from './world.js';

// Bed rectangles: 6 beds in 2 rows of 3; 8 beds (extra-beds upgrade) in
// 3 rows, slightly shorter so they still fit above the bottom bar.
export function bedRects(bedCount) {
  const cols = 3;
  const rows = Math.ceil(bedCount / cols);
  const h = bedCount <= 6 ? 130 : 106;
  const gapY = bedCount <= 6 ? 26 : 16;
  const y0 = bedCount <= 6 ? 150 : 132;
  const rects = [];
  for (let i = 0; i < bedCount; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    rects.push({
      x: LAYOUT.beds.x0 + col * (LAYOUT.beds.w + LAYOUT.beds.gapX),
      y: y0 + row * (h + gapY),
      w: LAYOUT.beds.w,
      h,
    });
  }
  return rects;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, align = 'left', weight = '') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function leaf(ctx, x, y, len, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, -len / 2, len * 0.28, len / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// --- Crops ------------------------------------------------------------------

function drawCrop(ctx, cropId, stage, x, baseY, size, frozen, t) {
  const crop = CROPS[cropId];
  const sway = Math.sin(t * 1.2 + x * 0.05) * 2;
  ctx.save();
  ctx.translate(sway, 0);
  if (stage === 0) {
    // Seeds: three plump mounds with a green tip showing.
    ctx.fillStyle = '#a9805a';
    for (const dx of [-size * 0.5, 0, size * 0.5]) {
      ctx.beginPath();
      ctx.arc(x + dx, baseY - 4, 8, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#8ac926';
      ctx.beginPath();
      ctx.arc(x + dx, baseY - 12, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a9805a';
    }
  } else if (stage === 1) {
    // Sprout: a tuft of four fresh leaves, clearly bigger than seeds.
    ctx.strokeStyle = crop.leaf;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x, baseY - size * 0.55);
    ctx.stroke();
    leaf(ctx, x, baseY, size * 1.1, -0.7, crop.sprout);
    leaf(ctx, x, baseY, size * 1.1, 0.7, crop.sprout);
    leaf(ctx, x, baseY, size * 1.0, -0.15, crop.sprout);
    leaf(ctx, x, baseY, size * 1.0, 0.25, crop.leaf);
  } else {
    const tall = cropId === 'sunflower' || cropId === 'corn';
    const h = stage === 2 ? size * 1.1 : size * (tall ? 2.0 : 1.5);
    const mature = stage === 3;
    // Stem.
    ctx.strokeStyle = crop.leaf;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x, baseY - h);
    ctx.stroke();
    if (cropId === 'corn') {
      ctx.beginPath();
      ctx.moveTo(x, baseY);
      ctx.lineTo(x - 8, baseY - h * 0.8);
      ctx.moveTo(x, baseY);
      ctx.lineTo(x + 8, baseY - h * 0.85);
      ctx.stroke();
    }
    // Leaves along the stem.
    leaf(ctx, x, baseY - h * 0.45, size * 0.9, -0.9, crop.leaf);
    leaf(ctx, x, baseY - h * 0.6, size * 0.9, 0.9, crop.leaf);
    if (cropId === 'pumpkin') {
      // Vine curls along the soil.
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, baseY - 4);
      ctx.quadraticCurveTo(x - size, baseY - 12, x - size * 1.4, baseY - 2);
      ctx.moveTo(x, baseY - 4);
      ctx.quadraticCurveTo(x + size, baseY - 12, x + size * 1.4, baseY - 2);
      ctx.stroke();
    }
    // Fruit / head, only when mature (stage 2 shows a small green bud).
    const topY = baseY - h;
    if (cropId === 'sunflower') {
      const r = mature ? size * 0.62 : size * 0.34;
      circle(ctx, x, topY, r, mature ? '#f4a259' : '#8ac926');
      if (mature) circle(ctx, x, topY, r * 0.55, '#7c4a21');
    } else if (cropId === 'corn') {
      if (mature) {
        ctx.fillStyle = crop.fruit;
        rr(ctx, x - 6, topY - 4, 12, size * 0.7, 6);
        ctx.fill();
      }
    } else if (cropId === 'pumpkin') {
      const r = mature ? size * 0.85 : size * 0.45;
      // Big vine leaves sprawling at the base, then the fruit.
      leaf(ctx, x - r * 0.9, baseY - 4, size * 0.9, -1.1, crop.leaf);
      leaf(ctx, x + r * 0.9, baseY - 4, size * 0.9, 1.1, crop.leaf);
      leaf(ctx, x, baseY - r * 0.4, size * 0.8, 0.2, crop.leaf);
      circle(ctx, x, baseY - r * 0.7, r, mature ? crop.fruit : '#8ac926');
      if (mature) {
        // Ribs: curved grooves across the pumpkin + a thick woody stem.
        ctx.strokeStyle = 'rgba(140, 60, 10, 0.55)';
        ctx.lineWidth = 2.5;
        for (const off of [-0.55, -0.2, 0.2, 0.55]) {
          ctx.beginPath();
          ctx.moveTo(x + off * r, baseY - r * 1.55);
          ctx.quadraticCurveTo(x + off * r * 1.35, baseY - r * 0.7, x + off * r, baseY + r * 0.15);
          ctx.stroke();
        }
        ctx.strokeStyle = '#5b7a3e';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x, baseY - r * 1.4);
        ctx.quadraticCurveTo(x + 3, baseY - r * 1.7, x + 9, baseY - r * 1.75);
        ctx.stroke();
        // Highlight so the fruit reads round, not flat.
        ctx.fillStyle = 'rgba(255, 220, 160, 0.5)';
        ctx.beginPath();
        ctx.ellipse(x - r * 0.4, baseY - r * 1.0, r * 0.18, r * 0.3, -0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (cropId === 'lettuce') {
      const r = mature ? size * 0.72 : size * 0.45;
      circle(ctx, x - r * 0.4, topY + r * 0.4, r * 0.7, crop.leaf);
      circle(ctx, x + r * 0.4, topY + r * 0.4, r * 0.7, crop.leaf);
      circle(ctx, x, topY + r * 0.2, r * 0.8, mature ? crop.fruit : crop.leaf);
    } else {
      // Bushy crops: leafy mound with fruit dots when mature.
      const r = mature ? size * 0.75 : size * 0.5;
      circle(ctx, x - r * 0.45, baseY - r * 0.5, r * 0.62, crop.leaf);
      circle(ctx, x + r * 0.45, baseY - r * 0.5, r * 0.62, crop.leaf);
      circle(ctx, x, baseY - r * 0.8, r * 0.7, crop.leaf);
      if (mature) {
        for (const [dx, dy] of [[-r * 0.4, -r * 0.4], [r * 0.35, -r * 0.7], [0, -r * 0.2]]) {
          circle(ctx, x + dx, baseY + dy, r * 0.22, crop.fruit);
        }
      }
    }
  }
  if (frozen) {
    ctx.fillStyle = 'rgba(180, 220, 240, 0.45)';
    ctx.beginPath();
    ctx.arc(x, baseY - size * 0.7, size * 0.9, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, '❄', x, baseY - size * 1.1, 14, '#e0f2fe', 'center');
  }
  ctx.restore();
}

function drawBed(ctx, bed, rect, index, t) {
  // Soil.
  ctx.fillStyle = bed.compost ? '#4a3223' : '#6b4226';
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 14);
  ctx.fill();
  ctx.fillStyle = bed.compost ? '#5d4030' : '#7d5a3a';
  rr(ctx, rect.x + 6, rect.y + 6, rect.w - 12, 16, 8);
  ctx.fill();
  // Ploughed furrows: three darker rows across the soil so the bed
  // reads as worked earth, not a flat brown board.
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 3;
  for (const fy of [0.42, 0.58, 0.74]) {
    ctx.beginPath();
    ctx.moveTo(rect.x + 10, rect.y + rect.h * fy);
    ctx.lineTo(rect.x + rect.w - 10, rect.y + rect.h * fy);
    ctx.stroke();
  }
  // Soil speckles (deterministic per bed, so screenshots stay identical).
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let i = 0; i < 26; i++) {
    const px = rect.x + 12 + (((index * 37 + i * 53) % 97) / 97) * (rect.w - 24);
    const py = rect.y + 26 + (((index * 19 + i * 29) % 89) / 89) * (rect.h - 48);
    ctx.fillRect(px, py, 4, 3);
  }
  ctx.fillStyle = 'rgba(255,235,200,0.14)';
  for (let i = 0; i < 12; i++) {
    const px = rect.x + 12 + (((index * 23 + i * 71) % 97) / 97) * (rect.w - 24);
    const py = rect.y + 30 + (((index * 41 + i * 47) % 83) / 83) * (rect.h - 52);
    ctx.fillRect(px, py, 3, 2);
  }
  // Mulch speckles.
  if (bed.mulch) {
    ctx.fillStyle = '#d9a05b';
    for (let i = 0; i < 14; i++) {
      const px = rect.x + 14 + ((i * 53) % (rect.w - 28));
      const py = rect.y + 30 + ((i * 29) % (rect.h - 44));
      ctx.fillRect(px, py, 7, 2);
    }
  }
  // Bed number tag.
  text(ctx, `${index + 1}`, rect.x + 12, rect.y + 16, 11, 'rgba(255,255,255,0.55)', 'left', 'bold');

  const baseY = rect.y + rect.h - 22;
  if (bed.wilted) {
    // Drooping brown plant + the reason it wilted.
    ctx.strokeStyle = '#8d6e3f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rect.x + rect.w / 2, baseY);
    ctx.quadraticCurveTo(rect.x + rect.w / 2 - 14, baseY - 20, rect.x + rect.w / 2 - 26, baseY - 6);
    ctx.stroke();
    text(ctx, 'Wilted — click with the hoe to clear', rect.x + rect.w / 2, rect.y + rect.h / 2 - 6, 12, '#f4e3c2', 'center', 'bold');
  } else if (bed.crop) {
    const positions = [0.25, 0.5, 0.75];
    for (const frac of positions) {
      drawCrop(ctx, bed.crop.id, bed.crop.stage, rect.x + rect.w * frac, baseY, 38, bed.crop.frozen, t);
    }
    if (bed.crop.mature) {
      const pulse = 0.6 + 0.4 * Math.sin(t * 3);
      ctx.strokeStyle = `rgba(255, 214, 90, ${pulse})`;
      ctx.lineWidth = 3;
      rr(ctx, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, 12);
      ctx.stroke();
      ctx.fillStyle = '#ffd65a';
      rr(ctx, rect.x + rect.w - 66, rect.y + 8, 58, 20, 10);
      ctx.fill();
      text(ctx, 'Ready!', rect.x + rect.w - 37, rect.y + 19, 12, '#5b3a00', 'center', 'bold');
    }
    if (bed.aphids) {
      // A visible pest cluster on the middle plant's leaves, with a
      // ladybug beetle arriving to eat them — the depth (pests + cure)
      // reads straight from the picture.
      const ax = rect.x + rect.w / 2;
      const ay = baseY - 52;
      ctx.fillStyle = '#1a1a1a';
      for (const [dx, dy, r] of [[-14, -6, 3.5], [-4, -14, 3.5], [6, -4, 3.5], [12, -14, 3], [-8, 4, 3], [4, 6, 3], [16, 2, 2.5]]) {
        circle(ctx, ax + dx, ay + dy, r, '#1a1a1a');
      }
      // Ladybug on the leaf just below the aphids.
      const lx = ax + 34;
      const ly = ay + 26;
      circle(ctx, lx, ly, 10, '#d90429');
      ctx.strokeStyle = '#1a1a1a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx, ly - 9);
      ctx.lineTo(lx, ly + 9);
      ctx.stroke();
      circle(ctx, lx - 4, ly - 4, 2, '#1a1a1a');
      circle(ctx, lx + 4, ly + 3, 2, '#1a1a1a');
      circle(ctx, lx + 5, ly - 5, 2, '#1a1a1a');
      circle(ctx, lx - 11, ly - 2, 3, '#1a1a1a');
      text(ctx, 'Aphids!', rect.x + rect.w - 22, rect.y + 34, 12, '#ffd65a', 'right', 'bold');
      circle(ctx, rect.x + rect.w - 22, rect.y + 52, 11, '#d90429');
      text(ctx, '!', rect.x + rect.w - 22, rect.y + 53, 14, '#fff', 'center', 'bold');
    }
  } else {
    text(ctx, 'Empty bed — pick a seed below', rect.x + rect.w / 2, rect.y + rect.h / 2, 12, 'rgba(255,255,255,0.5)', 'center');
  }

  // Moisture bar — only on a planted bed; an empty bed has nothing to
  // water, so a red "dry" bar there is just noise.
  if (bed.crop) {
    const barY = rect.y + rect.h - 10;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    rr(ctx, rect.x + 10, barY, rect.w - 20, 6, 3);
    ctx.fill();
    const frac = bed.moisture / MOISTURE_MAX;
    ctx.fillStyle = bed.moisture < MOISTURE_GROW_MIN ? '#e76f51' : '#4cc9f0';
    if (frac > 0) {
      rr(ctx, rect.x + 10, barY, (rect.w - 20) * frac, 6, 3);
      ctx.fill();
    }
    if (bed.moisture < MOISTURE_GROW_MIN) {
      text(ctx, 'DRY', rect.x + rect.w - 14, barY - 10, 10, '#ffb4a2', 'right', 'bold');
    }
  }
}

// --- Gardener + watering can -----------------------------------------------

function drawCan(ctx, x, y, scale, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#c1121f';
  rr(ctx, -14, -12, 28, 24, 6);
  ctx.fill();
  ctx.fillStyle = '#8d0801';
  rr(ctx, -14, -12, 28, 6, 3);
  ctx.fill();
  // Spout.
  ctx.strokeStyle = '#8d0801';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(12, -4);
  ctx.lineTo(26, -14);
  ctx.stroke();
  circle(ctx, 28, -15, 4, '#8d0801');
  // Handle.
  ctx.strokeStyle = '#5b3a00';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(-14, 0, 9, Math.PI / 2, Math.PI * 1.5);
  ctx.stroke();
  ctx.restore();
}

function drawGardener(ctx, x, y, t, holdingCan) {
  const bob = Math.sin(t * 2) * 1.5;
  ctx.save();
  ctx.translate(x, y + bob);
  // Body: overalls + shirt.
  ctx.fillStyle = '#386641';
  rr(ctx, -13, -34, 26, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#e9c46a';
  rr(ctx, -13, -34, 26, 12, 6);
  ctx.fill();
  // Head + straw hat.
  circle(ctx, 0, -44, 11, '#f1c27d');
  ctx.fillStyle = '#e9c46a';
  ctx.beginPath();
  ctx.ellipse(0, -50, 18, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#bc6c25';
  rr(ctx, -8, -58, 16, 9, 4);
  ctx.fill();
  // Arm toward the can.
  ctx.strokeStyle = '#f1c27d';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(10, -28);
  ctx.lineTo(24, -16);
  ctx.stroke();
  if (holdingCan) drawCan(ctx, 34, -12, 1.5, -0.25);
  ctx.restore();
}

// --- HUD ----------------------------------------------------------------------

function drawTopBar(ctx, world, ui) {
  const bar = LAYOUT.topBar;
  ctx.fillStyle = '#2d5a3d';
  ctx.fillRect(bar.x, bar.y, bar.w, bar.h);
  ctx.fillStyle = '#24492f';
  ctx.fillRect(bar.x, bar.y + bar.h - 4, bar.w, 4);

  // Title + gardener mark.
  leaf(ctx, 34, 26, 16, -0.6, '#a7c957');
  leaf(ctx, 34, 26, 16, 0.6, '#6a994e');
  text(ctx, 'Mossbell Allotments', 52, 26, 22, '#f4ead5', 'left', 'bold');
  text(ctx, 'a community garden on the terraced hill', 52, 46, 11, '#b7d3a8', 'left');

  // Season calendar: 4 seasons x 7 day dots, current day ringed.
  const calX = 470;
  const calW = 380;
  const segW = calW / 4;
  text(ctx, 'Season', calX - 8, 14, 10, '#b7d3a8', 'left', 'bold');
  SEASONS.forEach((season, si) => {
    const x = calX + si * segW;
    const current = season === seasonOf(world);
    ctx.fillStyle = current ? SEASON_COLORS[season] : 'rgba(255,255,255,0.18)';
    rr(ctx, x, 20, segW - 6, 34, 8);
    ctx.fill();
    text(ctx, season.slice(0, 3), x + (segW - 6) / 2, 30, 10, current ? '#1d2b1a' : '#e8f5d8', 'center', 'bold');
    for (let d = 0; d < 7; d++) {
      const dx = x + 12 + d * ((segW - 30) / 6);
      const isToday = current && d === dayInSeason(world) - 1;
      const isPast = current && d < dayInSeason(world) - 1;
      circle(ctx, dx, 46, isToday ? 5 : 3.5, isToday ? '#ffd65a' : isPast ? '#f4ead5' : 'rgba(255,255,255,0.45)');
      if (isToday) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(dx, 46, 7.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  });

  // Weather + day.
  const wx = 880;
  if (world.weather === 'sunny') {
    circle(ctx, wx, 26, 10, '#ffd65a');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.strokeStyle = '#ffd65a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx + Math.cos(a) * 13, 26 + Math.sin(a) * 13);
      ctx.lineTo(wx + Math.cos(a) * 17, 26 + Math.sin(a) * 17);
      ctx.stroke();
    }
  } else if (world.weather === 'rain') {
    circle(ctx, wx, 24, 11, '#b8c4cc');
    ctx.strokeStyle = '#4cc9f0';
    ctx.lineWidth = 2;
    for (const dx of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.moveTo(wx + dx, 38);
      ctx.lineTo(wx + dx - 2, 46);
      ctx.stroke();
    }
  } else {
    circle(ctx, wx - 4, 24, 9, '#e8e8e8');
    circle(ctx, wx + 6, 26, 8, '#cfd8dc');
  }
  text(ctx, `${seasonOf(world)} ${dayInSeason(world)}/7`, wx + 22, 26, 14, '#f4ead5', 'left', 'bold');
  text(ctx, `Day ${world.day}`, wx + 22, 46, 11, '#b7d3a8', 'left');

  // Coins, stars, jobs.
  circle(ctx, 1060, 26, 10, '#ffd65a');
  text(ctx, '$', 1060, 27, 12, '#5b3a00', 'center', 'bold');
  text(ctx, `${world.coins}`, 1076, 26, 16, '#f4ead5', 'left', 'bold');
  text(ctx, `★ ${jobsDoneCount(world)}/12`, 1060, 48, 12, '#ffd65a', 'left', 'bold');
  const medals = medalsFor(world);
  text(ctx, medals.length ? `🏅 ${medals[medals.length - 1]}` : 'No medal yet', 1256, 26, 12, '#f4ead5', 'right');
  text(ctx, 'Free garden', 1180, 48, 11, '#b7d3a8', 'right');
}

function drawBottomBar(ctx, world, ui) {
  const bar = LAYOUT.bottomBar;
  ctx.fillStyle = '#f4ead5';
  ctx.fillRect(bar.x, bar.y, bar.w, bar.h);
  ctx.fillStyle = '#d9c39a';
  ctx.fillRect(bar.x, bar.y, bar.w, 3);

  // Seed inventory.
  text(ctx, 'SEEDS  (click to pick, 1–8)', LAYOUT.seedRow.x, 588, 11, '#5b3a00', 'left', 'bold');
  CROP_LIST.forEach((crop, i) => {
    const x = LAYOUT.seedRow.x + i * (LAYOUT.seedRow.slot + LAYOUT.seedRow.gap);
    const y = LAYOUT.seedRow.y;
    const selected = ui.tool === 'seed' && ui.selectedCrop === crop.id;
    const count = world.inventory.seeds[crop.id] || 0;
    ctx.fillStyle = count > 0 ? '#fffdf5' : '#e8dcc3';
    rr(ctx, x, y, LAYOUT.seedRow.slot, 52, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? '#e76f51' : '#c9b183';
    ctx.lineWidth = selected ? 3 : 1.5;
    rr(ctx, x, y, LAYOUT.seedRow.slot, 52, 10);
    ctx.stroke();
    circle(ctx, x + 31, y + 18, 9, crop.fruit);
    leaf(ctx, x + 31, y + 10, 8, -0.4, crop.leaf);
    text(ctx, crop.name.slice(0, 7), x + 31, y + 36, 10, '#3d2b1f', 'center', 'bold');
    text(ctx, `×${count}  $${crop.cost}`, x + 31, y + 47, 9, '#7a5c3e', 'center');
  });

  // Harvest basket.
  text(ctx, 'BASKET', 24, 676, 11, '#5b3a00', 'left', 'bold');
  const harvested = CROP_LIST.filter((c) => (world.inventory.harvested[c.id] || 0) > 0);
  if (harvested.length === 0) {
    text(ctx, 'empty — harvest ripe crops', LAYOUT.harvestRow.x, 684, 12, '#9a7b52', 'left');
  } else {
    let hx = LAYOUT.harvestRow.x;
    for (const crop of harvested) {
      const n = world.inventory.harvested[crop.id];
      circle(ctx, hx + 8, 684, 8, crop.fruit);
      text(ctx, `×${n}`, hx + 20, 684, 12, '#3d2b1f', 'left', 'bold');
      hx += 52;
    }
  }
  // Sell button.
  const sellTotal = CROP_LIST.reduce((sum, c) => sum + (world.inventory.harvested[c.id] || 0) * sellPrice(world, c.id), 0);
  const sb = LAYOUT.sellButton;
  ctx.fillStyle = sellTotal > 0 ? '#2d5a3d' : '#b9a888';
  rr(ctx, sb.x, sb.y, sb.w, sb.h, 10);
  ctx.fill();
  text(ctx, `Sell all $${sellTotal}`, sb.x + sb.w / 2, sb.y + sb.h / 2, 13, '#fff', 'center', 'bold');

  // Tools.
  text(ctx, 'TOOLS', LAYOUT.toolRow.x, 588, 11, '#5b3a00', 'left', 'bold');
  const tools = [
    { id: 'can', label: 'Can', count: null },
    { id: 'hoe', label: 'Hoe', count: null },
    { id: 'mulch', label: 'Mulch', count: world.inventory.items.mulch },
    { id: 'compost', label: 'Compost', count: world.inventory.items.compost },
    { id: 'fertilizer', label: 'Feed', count: world.inventory.items.fertilizer },
    { id: 'ladybug', label: 'Bug', count: world.inventory.items.ladybug },
  ];
  tools.forEach((tool, i) => {
    const x = LAYOUT.toolRow.x + i * (LAYOUT.toolRow.slot + LAYOUT.toolRow.gap);
    const y = LAYOUT.toolRow.y;
    const selected = ui.tool === tool.id;
    ctx.fillStyle = '#fffdf5';
    rr(ctx, x, y, LAYOUT.toolRow.slot, 52, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? '#e76f51' : '#c9b183';
    ctx.lineWidth = selected ? 3 : 1.5;
    rr(ctx, x, y, LAYOUT.toolRow.slot, 52, 10);
    ctx.stroke();
    if (tool.id === 'can') drawCan(ctx, x + 31, y + 22, 1.0, -0.2);
    else if (tool.id === 'hoe') {
      ctx.strokeStyle = '#8d6e3f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + 22, y + 34);
      ctx.lineTo(x + 40, y + 10);
      ctx.stroke();
      ctx.fillStyle = '#6b7280';
      ctx.fillRect(x + 36, y + 6, 10, 8);
    } else if (tool.id === 'mulch') {
      ctx.fillStyle = '#d9a05b';
      for (let k = 0; k < 5; k++) ctx.fillRect(x + 18 + k * 6, y + 16 + (k % 2) * 5, 8, 3);
    } else if (tool.id === 'compost') {
      ctx.fillStyle = '#4a3223';
      circle(ctx, x + 31, y + 20, 10, '#4a3223');
      leaf(ctx, x + 31, y + 12, 8, 0, '#6a994e');
    } else if (tool.id === 'fertilizer') {
      ctx.fillStyle = '#588157';
      rr(ctx, x + 26, y + 10, 10, 22, 3);
      ctx.fill();
      text(ctx, '+1', x + 31, y + 21, 9, '#fff', 'center', 'bold');
    } else if (tool.id === 'ladybug') {
      circle(ctx, x + 31, y + 20, 9, '#d90429');
      circle(ctx, x + 28, y + 17, 2, '#222');
      circle(ctx, x + 34, y + 23, 2, '#222');
    }
    text(ctx, tool.label, x + 31, y + 40, 10, '#3d2b1f', 'center', 'bold');
    if (tool.count !== null) text(ctx, `×${tool.count}`, x + 52, y + 10, 10, '#7a5c3e', 'right', 'bold');
  });

  // Buttons.
  const buttons = [
    { r: LAYOUT.shopButton, label: 'Shop (B)', bg: '#386641' },
    { r: LAYOUT.endDayButton, label: 'End Day (E)', bg: '#e76f51' },
    { r: LAYOUT.jobsButton, label: 'Jobs (J)', bg: '#7a5c3e' },
    { r: LAYOUT.timelapseButton, label: 'Timelapse (T)', bg: '#588157' },
  ];
  for (const b of buttons) {
    ctx.fillStyle = b.bg;
    rr(ctx, b.r.x, b.r.y, b.r.w, b.r.h, 10);
    ctx.fill();
    text(ctx, b.label, b.r.x + b.r.w / 2, b.r.y + b.r.h / 2, 13, '#fff', 'center', 'bold');
  }

  // Toast: the latest garden news (wilt reasons + tips show here),
  // or a transient message from the last click.
  const msg = ui.toastText || (world.log.length > 0 ? `Day ${world.log[0].day}: ${world.log[0].text}` : null);
  if (msg) {
    ctx.fillStyle = 'rgba(45, 90, 61, 0.92)';
    const w = Math.min(900, ctx.measureText(msg).width + 90);
    rr(ctx, (CANVAS_W - w) / 2, 528, w, 26, 13);
    ctx.fill();
    text(ctx, msg, CANVAS_W / 2, 542, 12, '#f4ead5', 'center');
  }
  // Season bonus banner.
  const season = seasonOf(world);
  const bonus = CROP_LIST.find((c) => c.bonusSeason === season);
  if (bonus) {
    ctx.fillStyle = 'rgba(231, 111, 81, 0.95)';
    rr(ctx, 980, 528, 276, 26, 13);
    ctx.fill();
    text(ctx, `${season} bonus: ${bonus.name} sells 1.5×`, 1118, 542, 12, '#fff', 'center', 'bold');
  }
  // Spray hint.
  if (ui.tool === 'can') text(ctx, 'Click a bed to water it', 640, 576, 11, '#7a5c3e', 'center');
}

// --- Overlays ------------------------------------------------------------------

const SHOP_PANEL = { x: 190, y: 84, w: 900, h: 512 };
const JOBS_PANEL = { x: 290, y: 84, w: 700, h: 512 };
const HELP_PANEL = { x: 340, y: 100, w: 600, h: 480 };

export function overlayRects(ui, world) {
  const rects = [];
  if (ui.overlay === 'shop') {
    const rows = [
      ...CROP_LIST.map((c) => ({ kind: 'seed', id: c.id, label: `${c.name} seed`, price: c.cost })),
      ...Object.values(ITEMS).filter((it) => it.id !== 'hoe').map((it) => ({ kind: 'item', id: it.id, label: it.name, price: it.cost })),
    ];
    rows.forEach((row, i) => {
      const col = i < 6 ? 0 : 1;
      const ri = i % 6;
      const x = SHOP_PANEL.x + 30 + col * 440;
      const y = SHOP_PANEL.y + 66 + ri * 62;
      rects.push({ id: `buy-${row.kind}-${row.id}`, x: x + 340, y, w: 70, h: 30, data: row });
    });
    Object.values(UPGRADES).forEach((up, i) => {
      const x = SHOP_PANEL.x + 30;
      const y = SHOP_PANEL.y + 66 + 6 * 62 + i * 62;
      rects.push({ id: `buy-upgrade-${up.id}`, x: x + 340, y, w: 70, h: 30, data: { kind: 'upgrade', id: up.id, label: up.name, price: up.cost } });
    });
    rects.push({ id: 'close-overlay', x: SHOP_PANEL.x + SHOP_PANEL.w - 110, y: SHOP_PANEL.y + 12, w: 96, h: 30 });
  } else if (ui.overlay === 'jobs') {
    rects.push({ id: 'close-overlay', x: JOBS_PANEL.x + JOBS_PANEL.w - 110, y: JOBS_PANEL.y + 12, w: 96, h: 30 });
  } else if (ui.overlay === 'help') {
    rects.push({ id: 'close-overlay', x: HELP_PANEL.x + HELP_PANEL.w - 110, y: HELP_PANEL.y + 12, w: 96, h: 30 });
  }
  return rects;
}

function drawPanel(ctx, panel, title, subtitle) {
  ctx.fillStyle = 'rgba(20, 30, 20, 0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#f4ead5';
  rr(ctx, panel.x, panel.y, panel.w, panel.h, 16);
  ctx.fill();
  ctx.strokeStyle = '#7a5c3e';
  ctx.lineWidth = 2;
  rr(ctx, panel.x, panel.y, panel.w, panel.h, 16);
  ctx.stroke();
  text(ctx, title, panel.x + 30, panel.y + 30, 22, '#2d5a3d', 'left', 'bold');
  if (subtitle) text(ctx, subtitle, panel.x + 30, panel.y + 54, 12, '#7a5c3e', 'left');
  ctx.fillStyle = '#e76f51';
  rr(ctx, panel.x + panel.w - 110, panel.y + 12, 96, 30, 8);
  ctx.fill();
  text(ctx, 'Close (Esc)', panel.x + panel.w - 62, panel.y + 28, 12, '#fff', 'center', 'bold');
}

function drawShop(ctx, world) {
  drawPanel(ctx, SHOP_PANEL, 'Mossbell Shop', `Coins: ${world.coins} — seeds, tools and upgrades for the garden.`);
  const rows = [
    ...CROP_LIST.map((c) => ({ kind: 'seed', id: c.id, label: `${c.name} seed`, detail: `Grows in ${c.days} days, sells $${c.sell}${c.bonusSeason ? ` (${c.bonusSeason} bonus 1.5×)` : ''}.`, price: c.cost })),
    ...Object.values(ITEMS).filter((it) => it.id !== 'hoe').map((it) => ({ kind: 'item', id: it.id, label: it.name, detail: it.detail, price: it.cost })),
  ];
  rows.forEach((row, i) => {
    const col = i < 6 ? 0 : 1;
    const ri = i % 6;
    const x = SHOP_PANEL.x + 30 + col * 440;
    const y = SHOP_PANEL.y + 66 + ri * 62;
    text(ctx, row.label, x, y + 10, 14, '#3d2b1f', 'left', 'bold');
    text(ctx, row.detail, x, y + 28, 11, '#7a5c3e', 'left');
    text(ctx, `$${row.price}`, x + 320, y + 10, 14, '#2d5a3d', 'right', 'bold');
    const afford = world.coins >= row.price;
    ctx.fillStyle = afford ? '#2d5a3d' : '#b9a888';
    rr(ctx, x + 340, y, 70, 30, 8);
    ctx.fill();
    text(ctx, 'Buy', x + 375, y + 16, 12, '#fff', 'center', 'bold');
  });
  text(ctx, 'Upgrades', SHOP_PANEL.x + 30, SHOP_PANEL.y + 66 + 6 * 62 - 8, 16, '#2d5a3d', 'left', 'bold');
  Object.values(UPGRADES).forEach((up, i) => {
    const x = SHOP_PANEL.x + 30;
    const y = SHOP_PANEL.y + 66 + 6 * 62 + i * 62;
    const owned = world.upgrades[up.id];
    text(ctx, `${up.name}${owned ? ' — owned' : ''}`, x, y + 10, 14, '#3d2b1f', 'left', 'bold');
    text(ctx, up.detail, x, y + 28, 11, '#7a5c3e', 'left');
    text(ctx, `$${up.cost}`, x + 320, y + 10, 14, '#2d5a3d', 'right', 'bold');
    ctx.fillStyle = owned ? '#b9a888' : world.coins >= up.cost ? '#2d5a3d' : '#b9a888';
    rr(ctx, x + 340, y, 70, 30, 8);
    ctx.fill();
    text(ctx, owned ? 'Owned' : 'Buy', x + 375, y + 16, 12, '#fff', 'center', 'bold');
  });
}

function drawJobs(ctx, world) {
  drawPanel(ctx, JOBS_PANEL, 'Garden Jobs', `${jobsDoneCount(world)} of 12 done — finish jobs to earn coins, stars and medals.`);
  const list = jobStatus(world);
  list.forEach((job, i) => {
    const y = JOBS_PANEL.y + 78 + i * 34;
    circle(ctx, JOBS_PANEL.x + 44, y, 10, job.done ? '#2d5a3d' : '#e8dcc3');
    if (job.done) text(ctx, '✓', JOBS_PANEL.x + 44, y + 1, 12, '#fff', 'center', 'bold');
    text(ctx, job.title, JOBS_PANEL.x + 62, y - 6, 13, job.done ? '#2d5a3d' : '#3d2b1f', 'left', 'bold');
    text(ctx, job.detail, JOBS_PANEL.x + 62, y + 10, 11, '#7a5c3e', 'left');
    text(ctx, job.done ? 'Done' : `+${job.reward} coins`, JOBS_PANEL.x + JOBS_PANEL.w - 40, y, 12, job.done ? '#2d5a3d' : '#7a5c3e', 'right', 'bold');
  });
  const medals = medalsFor(world);
  text(ctx, medals.length ? `Medals: ${medals.join(' · ')}` : 'Medals: 4 jobs → Bronze Trowel, 8 → Silver Spade, 12 → Golden Watering Can', JOBS_PANEL.x + 30, JOBS_PANEL.y + JOBS_PANEL.h - 24, 12, '#7a5c3e', 'left');
}

function drawHelp(ctx) {
  drawPanel(ctx, HELP_PANEL, 'Mossbell Allotments', 'A community garden on the terraced hill.');
  const lines = [
    'Plant seeds, water them every day, and harvest when ripe.',
    'Crops pay off on different schedules: lettuce is quick,',
    'pumpkin is slow — and each season rewards one crop 1.5×.',
    'Moisture carries between days. Rain waters for free.',
    'A dry bed wilts after 2 days — the garden tells you why.',
    '',
    'Click a seed, then a bed, to plant. Click with the can to water.',
    'Click a ripe crop to harvest. Sell the basket for coins.',
    'Finish 12 jobs, buy upgrades, earn medals.',
    '',
    'Keys: 1–8 seeds · C can · H hoe · E end day · B shop',
    'J jobs · T timelapse replay · S save · L load · M mute',
  ];
  lines.forEach((line, i) => text(ctx, line, HELP_PANEL.x + 30, HELP_PANEL.y + 90 + i * 26, 14, '#3d2b1f', 'left'));
  text(ctx, 'Click anywhere to start gardening.', HELP_PANEL.x + HELP_PANEL.w / 2, HELP_PANEL.y + HELP_PANEL.h - 30, 14, '#e76f51', 'center', 'bold');
}

// --- Scene --------------------------------------------------------------------

export function drawScene(ctx, world, ui, t) {
  const season = seasonOf(world);
  const sky = SEASON_SKY[season];
  const grad = ctx.createLinearGradient(0, 0, 0, 560);
  grad.addColorStop(0, sky[0]);
  grad.addColorStop(1, sky[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, 560);

  // Sun + drifting clouds.
  circle(ctx, 1180, 90, 34, 'rgba(255, 214, 90, 0.85)');
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 3; i++) {
    const cx = ((i * 430 + t * 6) % 1400) - 60;
    const cy = 70 + i * 34;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 34, cy + 6, 38, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Terraced hill bands.
  ctx.fillStyle = '#8fae6b';
  ctx.beginPath();
  ctx.moveTo(0, 150);
  ctx.quadraticCurveTo(640, 110, 1280, 150);
  ctx.lineTo(1280, 560);
  ctx.lineTo(0, 560);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7ba05a';
  ctx.beginPath();
  ctx.moveTo(0, 300);
  ctx.quadraticCurveTo(640, 268, 1280, 300);
  ctx.lineTo(1280, 560);
  ctx.lineTo(0, 560);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#6a994e';
  ctx.beginPath();
  ctx.moveTo(0, 440);
  ctx.quadraticCurveTo(640, 414, 1280, 440);
  ctx.lineTo(1280, 560);
  ctx.lineTo(0, 560);
  ctx.closePath();
  ctx.fill();

  // Fence along the top terrace.
  ctx.strokeStyle = '#8d6e3f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(60, 118);
  ctx.lineTo(1220, 118);
  ctx.stroke();
  for (let x = 80; x <= 1210; x += 62) {
    ctx.beginPath();
    ctx.moveTo(x, 108);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }

  // Rain streaks.
  if (world.weather === 'rain') {
    ctx.strokeStyle = 'rgba(76, 201, 240, 0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 40; i++) {
      const rx = (i * 97 + t * 40) % 1300 - 10;
      const ry = (i * 61 + t * 160) % 560;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 14);
      ctx.stroke();
    }
  }

  // Beds: live world, or the timelapse frame when replaying.
  const rects = bedRects(world.beds.length);
  let bedData = world.beds;
  if (ui.timelapseActive && world.timelapse.length > 0) {
    const frame = world.timelapse[Math.min(ui.timelapseIndex, world.timelapse.length - 1)];
    bedData = frame.beds.map((fb) => ({
      crop: fb.crop ? { id: fb.crop, growth: 0, mature: fb.stage === 3, stage: fb.stage, frozen: false } : null,
      moisture: 60, mulch: false, compost: false, aphids: false,
      wilted: fb.wilted, wiltReason: null, wiltTip: null, daysDry: 0,
    }));
  }
  rects.forEach((rect, i) => drawBed(ctx, bedData[i], rect, i, t));

  // Sprinkler (when owned): a post at the corner of the bed it watered
  // this morning — recorded in world.sprinklerBed, falling back to the
  // driest bed for older saves — spraying a fixed arc of droplets over
  // it. Fixed positions (no t), so screenshots stay deterministic.
  if (world.upgrades.sprinkler) {
    let target = world.sprinklerBed;
    if (target === null || target === undefined || !rects[target]) {
      target = 0;
      for (let i = 1; i < bedData.length; i++) {
        if (bedData[i].moisture < bedData[target].moisture) target = i;
      }
    }
    const rect = rects[target];
    if (rect) {
      const px = rect.x + 14;
      const headY = rect.y - 30;
      ctx.strokeStyle = '#5b7a5e';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(px, rect.y + 4);
      ctx.lineTo(px, headY);
      ctx.stroke();
      circle(ctx, px, headY, 11, '#3d5a45');
      circle(ctx, px, headY, 5, '#4cc9f0');
      for (let i = 0; i < 16; i++) {
        const f = i / 15;
        const dx = px + 14 + f * (rect.w * 0.72) + ((i * 37) % 9) - 4;
        const dy = headY + 10 + f * f * 78 - Math.sin(f * Math.PI) * 14;
        circle(ctx, dx, dy, 3.5, 'rgba(76, 201, 240, 0.95)');
      }
      text(ctx, 'Sprinkler', px + 14, headY + 20, 12, '#2d5a3d', 'left', 'bold');
    }
  }

  // Scarecrow (right strip) + compost bin when owned.
  const sx = 1140;
  ctx.strokeStyle = '#8d6e3f';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(sx, 300);
  ctx.lineTo(sx, 380);
  ctx.moveTo(sx - 26, 326);
  ctx.lineTo(sx + 26, 326);
  ctx.stroke();
  circle(ctx, sx, 292, 13, '#f1c27d');
  ctx.fillStyle = '#e9c46a';
  ctx.beginPath();
  ctx.ellipse(sx, 286, 20, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#386641';
  rr(ctx, sx - 24, 306, 48, 40, 8);
  ctx.fill();
  text(ctx, world.scarecrow ? 'Scarecrow on guard' : 'Scarecrow: buy in Shop', sx, 400, 11, '#3d2b1f', 'center');
  if (world.upgrades['compost-bin']) {
    ctx.fillStyle = '#4a3223';
    rr(ctx, 1100, 440, 80, 46, 8);
    ctx.fill();
    text(ctx, 'Compost bin', 1140, 500, 11, '#3d2b1f', 'center');
  }

  // Gardener holding the can, bottom-left of the garden.
  drawGardener(ctx, 46, 520, t, ui.tool === 'can');

  // Spray droplets from the can toward the target bed.
  if (ui.spray) {
    const rect = rects[ui.spray.bed];
    if (rect) {
      const fromX = ui.mouse.x;
      const fromY = ui.mouse.y;
      const toX = rect.x + rect.w / 2;
      const toY = rect.y + rect.h / 2;
      ctx.fillStyle = 'rgba(76, 201, 240, 0.95)';
      for (let i = 0; i < 18; i++) {
        const f = (i / 18) * 0.9 + 0.05;
        const px = fromX + (toX - fromX) * f;
        const py = fromY + (toY - fromY) * f + Math.sin(f * Math.PI) * -42;
        circle(ctx, px + ((i * 37) % 13) - 6, py + ((i * 53) % 11) - 5, 3.5, 'rgba(76, 201, 240, 0.95)');
      }
    }
  }

  // Watering can follows the cursor when the can is the active tool.
  if (ui.tool === 'can' && !ui.overlay && ui.mouse) {
    drawCan(ctx, ui.mouse.x + 18, ui.mouse.y - 8, 1.35, -0.3);
  }

  drawTopBar(ctx, world, ui);
  drawBottomBar(ctx, world, ui);

  // Timelapse banner.
  if (ui.timelapseActive && world.timelapse.length > 0) {
    const frame = world.timelapse[Math.min(ui.timelapseIndex, world.timelapse.length - 1)];
    ctx.fillStyle = 'rgba(45, 90, 61, 0.95)';
    rr(ctx, 390, 74, 500, 40, 12);
    ctx.fill();
    text(ctx, `Watch it grow — Day ${frame.day}, ${frame.season}  (${ui.timelapseIndex + 1}/${world.timelapse.length})`, 640, 95, 15, '#f4ead5', 'center', 'bold');
    text(ctx, 'Click anywhere or press T to stop', 640, 122, 12, '#3d2b1f', 'center', 'bold');
  }

  // Overlays on top.
  if (ui.overlay === 'shop') drawShop(ctx, world);
  else if (ui.overlay === 'jobs') drawJobs(ctx, world);
  else if (ui.overlay === 'help') drawHelp(ctx);
}

// Re-exported for input.js: the shop/jobs/help hit areas.
export { SHOP_PANEL, JOBS_PANEL, HELP_PANEL };
