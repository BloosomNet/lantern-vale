// main.js — Lantern Vale's heartbeat: state, input, movement with weight,
// vehicles, the quest chain, and the camera that frames the distance.
import { WORLD, QUESTS, NPCS, scatterScenery, landmarkById, isWater, onRoad, elevationAt, makeRng } from './world.js';
import {
  paintTerrain, drawSceneryItem, drawHouse, drawLandmark, drawCharacter,
  drawCart, drawBoat, drawSlime, drawNpc, drawPickup, drawHud, drawMap, drawTitle,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
let W = 1280, H = 720;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize); resize();

const terrain = paintTerrain();
const { items, houses, pickups } = scatterScenery();
const rng = makeRng(777);
const slimes = Array.from({ length: 14 }, (_, i) => ({
  x: 500 + rng() * 2400, y: 500 + rng() * 1600,
  color: ['#7fd08a', '#e8a2b4', '#9fc6e8', '#f2d06b'][i % 4],
  phase: rng() * 9, vx: 0, vy: 0,
})).filter((s) => !isWater(s.x, s.y));

const state = {
  t: 0, started: false, mapOpen: false,
  player: { x: 420, y: 1760, vx: 0, vy: 0, faceX: 1, moving: false },
  cam: { x: 420, y: 1680 },
  cart: { x: 520, y: 1740, vx: 0, vy: 0, faceX: 1, moving: false, wheel: 0 },
  boat: { x: 1840, y: 1460, vx: 0, vy: 0, faceX: 1, moving: false },
  riding: null, questIndex: 0, lit: 0, litSet: new Set(),
  hearts: 5, stamina: 1, coins: 0, herbs: 0,
  waypoint: null, toast: '', toastT: 0, hurtT: 0, particles: [],
};
const quest = () => QUESTS[state.questIndex] || null;
function toast(msg) { state.toast = msg; state.toastT = 5; statusEl.textContent = msg; }

// ---- input ---------------------------------------------------------------
const keys = new Set();
window.addEventListener('keydown', (e) => {
  keys.add(e.key.toLowerCase());
  if (e.key === 'Enter') state.started = true;
  if (e.key.toLowerCase() === 'm' && state.started) state.mapOpen = !state.mapOpen;
  if (e.key.toLowerCase() === 'e' && state.started) toggleRide();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', (e) => {
  if (!state.started) { state.started = true; return; }
  if (state.mapOpen) { state.mapOpen = false; return; }
  state.waypoint = { x: state.cam.x + (e.clientX - W / 2), y: state.cam.y + (e.clientY - H / 2) };
  toast('Waypoint set — follow the pink cross on your map.');
});

function toggleRide() {
  const p = state.player;
  if (state.riding) {
    const v = state[state.riding];
    p.x = v.x + 56; p.y = v.y + 30;
    toast(state.riding === 'cart' ? 'You step down from the cart.' : 'You hop ashore.');
    state.riding = null;
    return;
  }
  if (Math.hypot(p.x - state.cart.x, p.y - state.cart.y) < 110) {
    state.riding = 'cart'; toast('Riding the cart — roads are fast, grass is slow.');
  } else if (Math.hypot(p.x - state.boat.x, p.y - state.boat.y) < 130) {
    state.riding = 'boat'; toast('Sailing! Cross the lake to Minnow Harbour.');
  } else toast('No cart or boat near enough to ride.');
}

// ---- movement: acceleration and friction give the walk its weight --------
function moveBody(body, dt, maxSpeed, accel, friction) {
  let ax = 0, ay = 0;
  if (keys.has('a') || keys.has('arrowleft')) ax -= 1;
  if (keys.has('d') || keys.has('arrowright')) ax += 1;
  if (keys.has('w') || keys.has('arrowup')) ay -= 1;
  if (keys.has('s') || keys.has('arrowdown')) ay += 1;
  const len = Math.hypot(ax, ay) || 1;
  body.vx += (ax / len) * accel * dt;
  body.vy += (ay / len) * accel * dt;
  const damp = Math.exp(-friction * dt);
  if (!ax) body.vx *= damp;
  if (!ay) body.vy *= damp;
  const sp = Math.hypot(body.vx, body.vy);
  if (sp > maxSpeed) { body.vx *= maxSpeed / sp; body.vy *= maxSpeed / sp; }
  body.x = Math.max(50, Math.min(WORLD.w - 50, body.x + body.vx * dt));
  body.y = Math.max(60, Math.min(WORLD.h - 40, body.y + body.vy * dt));
  body.moving = sp > 14;
  if (Math.abs(body.vx) > 8) body.faceX = body.vx > 0 ? 1 : -1;
  return sp;
}

function update(dt) {
  state.t += dt;
  if (state.toastT > 0) state.toastT -= dt;
  if (state.hurtT > 0) state.hurtT -= dt;
  const p = state.player;
  if (state.started && !state.mapOpen) {
    if (state.riding === 'cart') {
      const road = onRoad(state.cart.x, state.cart.y);
      const sp = moveBody(state.cart, dt, road ? 430 : 165, 620, 1.6);
      state.cart.wheel += (sp * dt) / 16 * state.cart.faceX;
      p.x = state.cart.x - 6; p.y = state.cart.y - 30; p.vx = state.cart.vx; p.vy = state.cart.vy;
      p.faceX = state.cart.faceX; p.moving = state.cart.moving;
      if (sp > 200 && rng() < 0.5) spawnDust(state.cart.x - state.cart.faceX * 44, state.cart.y);
    } else if (state.riding === 'boat') {
      const before = { x: state.boat.x, y: state.boat.y };
      moveBody(state.boat, dt, 360, 420, 0.9);
      if (!isWater(state.boat.x, state.boat.y) && !nearShore(state.boat.x, state.boat.y)) {
        state.boat.x = before.x; state.boat.y = before.y;
        state.boat.vx *= 0.4; state.boat.vy *= 0.4;
      }
      p.x = state.boat.x - 18; p.y = state.boat.y - 16; p.vx = state.boat.vx; p.vy = state.boat.vy;
      p.faceX = state.boat.faceX; p.moving = false;
    } else {
      const sprint = (keys.has('shift')) && state.stamina > 0.02;
      const uphill = Math.max(0, elevationAt(p.x, p.y) - 0.75);
      const max = (sprint ? 335 : 205) * (1 - uphill * 0.35) * (isWater(p.x, p.y) ? 0.45 : 1);
      const sp = moveBody(p, dt, max, 1500, 7);
      state.stamina = Math.max(0, Math.min(1, state.stamina + (sprint && sp > 220 ? -0.24 : 0.16) * dt));
      if (sp > 260 && rng() < 0.4) spawnDust(p.x, p.y);
    }
    updateQuest(); updatePickups(); updateSlimes(dt); updateNpcs();
  }
  // Camera leads the player a little, so the distance stays in frame.
  const lead = 0.16;
  const tx = p.x + p.vx * lead, ty = p.y + p.vy * lead - 30;
  state.cam.x += (tx - state.cam.x) * Math.min(1, dt * 4.2);
  state.cam.y += (ty - state.cam.y) * Math.min(1, dt * 4.2);
  state.cam.x = Math.max(W / 2 - 80, Math.min(WORLD.w - W / 2 + 80, state.cam.x));
  state.cam.y = Math.max(H / 2 - 60, Math.min(WORLD.h - H / 2 + 60, state.cam.y));
  for (const pt of state.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt; }
  state.particles = state.particles.filter((pt) => pt.life > 0);
}
function nearShore(x, y) {
  for (const [dx, dy] of [[70, 0], [-70, 0], [0, 70], [0, -70]])
    if (isWater(x + dx, y + dy)) return true;
  return false;
}
function spawnDust(x, y) {
  state.particles.push({ x, y, vx: (rng() - 0.5) * 40, vy: -18 - rng() * 26, life: 0.7, r: 5 + rng() * 7, color: 'rgba(230,214,178,0.55)' });
}
function burst(x, y, color, n = 42) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, sp = 60 + rng() * 230;
    state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 90, life: 1.1 + rng() * 0.8, r: 3 + rng() * 4, color });
  }
}

function updateQuest() {
  const q = quest(); if (!q) return;
  const dest = landmarkById(q.beacon);
  const bx = dest.x + 74, by = dest.y + 18;
  if (Math.hypot(state.player.x - bx, state.player.y - by) < 95) {
    state.litSet.add(q.beacon); state.lit++;
    burst(bx, by - 78, 'rgba(255,220,110,0.95)', 70);
    state.questIndex++;
    const next = quest();
    toast(next
      ? `${dest.name} beacon lit! Next: ${next.title}. ${next.hint}`
      : 'The last beacon blazes — Lantern Vale glows again. You win!');
    state.hearts = 5;
  }
}
function updatePickups() {
  for (const pk of pickups) {
    if (pk.taken) continue;
    if (Math.hypot(state.player.x - pk.x, state.player.y - pk.y) < 46) {
      pk.taken = true;
      if (pk.kind === 'coin') { state.coins++; toast(`Sun coin found (${state.coins}). Off-road pays.`); }
      else { state.herbs++; state.hearts = Math.min(5, state.hearts + 1); toast('Moon herb — a heart mended.'); }
      burst(pk.x, pk.y - 18, pk.kind === 'coin' ? 'rgba(242,193,78,0.95)' : 'rgba(168,230,161,0.95)', 18);
    }
  }
}
function updateSlimes(dt) {
  const p = state.player;
  for (const s of slimes) {
    const d = Math.hypot(p.x - s.x, p.y - s.y);
    if (d < 330 && !state.riding) {
      s.vx += ((p.x - s.x) / (d || 1)) * 260 * dt;
      s.vy += ((p.y - s.y) / (d || 1)) * 260 * dt;
    } else {
      s.vx += Math.sin(state.t * 0.7 + s.phase) * 60 * dt;
      s.vy += Math.cos(state.t * 0.6 + s.phase) * 60 * dt;
    }
    s.vx *= Math.exp(-2.2 * dt); s.vy *= Math.exp(-2.2 * dt);
    const nx = s.x + s.vx * dt, ny = s.y + s.vy * dt;
    if (!isWater(nx, ny)) { s.x = nx; s.y = ny; }
    if (d < 42 && state.hurtT <= 0 && !state.riding) {
      state.hearts--; state.hurtT = 1.2;
      p.vx += ((p.x - s.x) / (d || 1)) * 330; p.vy += ((p.y - s.y) / (d || 1)) * 330;
      burst(p.x, p.y - 30, 'rgba(232,79,106,0.9)', 16);
      if (state.hearts <= 0) {
        state.hearts = 5; p.x = 420; p.y = 1760; p.vx = p.vy = 0;
        toast('The slimes bounce you home to Emberwick. The shards are safe.');
      } else toast('A slime boops you! Sprint away or ride past.');
    }
  }
}
let npcCooldown = 0;
function updateNpcs() {
  if (state.t < npcCooldown) return;
  for (const npc of NPCS) {
    if (Math.hypot(state.player.x - npc.x, state.player.y - npc.y) < 85) {
      toast(`${npc.name}: “${npc.line}”`);
      npcCooldown = state.t + 9;
      return;
    }
  }
}

// ---- drawing -------------------------------------------------------------
function draw() {
  const camX = state.cam.x - W / 2, camY = state.cam.y - H / 2;
  ctx.fillStyle = '#2e5d46'; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(terrain, camX * 0.5, camY * 0.5, W * 0.5, H * 0.5, 0, 0, W, H);
  ctx.save();
  ctx.translate(-camX, -camY);
  // Lake sparkle.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 26; i++) {
    const sx = 1750 + hash(i, 3) * 900, sy = 1120 + hash(i, 5) * 620;
    if (!isWater(sx, sy)) continue;
    const wob = Math.sin(state.t * 2 + i) * 8;
    ctx.beginPath(); ctx.moveTo(sx + wob, sy); ctx.lineTo(sx + 34 + wob, sy); ctx.stroke();
  }
  // Objective beacon light pillar, visible across the vale.
  const q = quest();
  if (q) {
    const dest = landmarkById(q.beacon);
    const bx = dest.x + 74, by = dest.y - 60;
    const g = ctx.createLinearGradient(bx, by - 340, bx, by);
    g.addColorStop(0, 'rgba(255,233,138,0)');
    g.addColorStop(1, 'rgba(255,233,138,0.34)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(bx - 13, by); ctx.lineTo(bx + 13, by); ctx.lineTo(bx + 44, by - 340); ctx.lineTo(bx - 44, by - 340);
    ctx.closePath(); ctx.fill();
  }
  // Everything with a base line, sorted so nearer things overlap farther.
  const drawables = [];
  for (const it of items) if (inView(it.x, it.y, camX, camY)) drawables.push([it.y, () => drawSceneryItem(ctx, it, state.t)]);
  for (const h of houses) if (inView(h.x, h.y, camX, camY)) drawables.push([h.y, () => drawHouse(ctx, h)]);
  for (const lm of ['village', 'windmill', 'lighthouse', 'harbour', 'ruins', 'observatory', 'summit', 'grove', 'oasis']
    .map(landmarkById)) if (inView(lm.x, lm.y, camX, camY, 340)) drawables.push([lm.y + 20, () => drawLandmark(ctx, lm, state.t, state.litSet.has(lm.id))]);
  for (const pk of pickups) if (!pk.taken && inView(pk.x, pk.y, camX, camY)) drawables.push([pk.y, () => drawPickup(ctx, pk, state.t)]);
  for (const npc of NPCS) if (inView(npc.x, npc.y, camX, camY)) drawables.push([npc.y, () => drawNpc(ctx, npc, state.t)]);
  for (const s of slimes) if (inView(s.x, s.y, camX, camY)) drawables.push([s.y, () => drawSlime(ctx, s, state.t)]);
  drawables.push([state.cart.y + 6, () => drawCart(ctx, state.cart, state.t)]);
  drawables.push([state.boat.y + 10, () => drawBoat(ctx, state.boat, state.t)]);
  if (!state.riding) drawables.push([state.player.y + 2, () => drawCharacter(ctx, state.player, state.t)]);
  else drawables.push([state.player.y + 30, () => drawCharacter(ctx, state.player, state.t)]);
  drawables.sort((a, b) => a[0] - b[0]);
  for (const [, fn] of drawables) fn();
  // Route dots on the ground toward the beacon.
  if (q && state.started) drawRouteDots(landmarkById(q.beacon));
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.life));
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // Gentle day tint + vignette for polish.
  const day = 0.5 + 0.5 * Math.sin(state.t * 0.02);
  ctx.fillStyle = `rgba(255,190,110,${0.05 + day * 0.04})`; ctx.fillRect(0, 0, W, H);
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(10,20,35,0)'); vg.addColorStop(1, 'rgba(10,20,35,0.34)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  if (state.hurtT > 0.7) { ctx.fillStyle = 'rgba(232,79,106,0.16)'; ctx.fillRect(0, 0, W, H); }
  drawHud(ctx, W, H, state, q);
  if (state.mapOpen) {
    ctx.fillStyle = 'rgba(10,20,35,0.55)'; ctx.fillRect(0, 0, W, H);
    const mh = Math.min(H - 96, 640), mw = mh * (WORLD.w / WORLD.h);
    drawMap(ctx, terrain, (W - mw) / 2, (H - mh) / 2, mw, mh, state, q, true);
  } else {
    drawMap(ctx, terrain, W - 252, 30, 224, 168, state, q, false);
  }
  if (!state.started) drawTitle(ctx, W, H, state.t);
}
function hash(i, salt) {
  let h = (i * 374761393 + salt * 668265263) >>> 0;
  h = Math.imul(h ^ (h >> 13), 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}
function inView(x, y, camX, camY, pad = 160) {
  return x > camX - pad && x < camX + W + pad && y > camY - pad && y < camY + H + pad;
}
function drawRouteDots(dest) {
  const p = state.player;
  const total = Math.hypot(dest.x - p.x, dest.y - p.y);
  ctx.fillStyle = 'rgba(255,233,138,0.85)';
  for (let d = 90; d < Math.min(total, 760); d += 64) {
    const f = d / total, wob = Math.sin(state.t * 5 - d * 0.05) * 3;
    const x = p.x + (dest.x - p.x) * f, y = p.y + (dest.y - p.y) * f + wob;
    ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
  }
}

// ---- screenshot presets: real states of the real game --------------------
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  state.started = true;
  if (shot === 'start') {
    // Cover: village, cart ready, first quest, minimap route to the windmill.
    state.player.x = 585; state.player.y = 1845; state.player.faceX = 1;
    state.cam.x = 610; state.cam.y = 1690;
    toast('Mabel: “Five beacons, five shards. The cart loves the road.”');
  } else if (shot === 'play') {
    // Sailing the lake toward the harbour, lighthouse lit behind.
    state.questIndex = 2; state.lit = 2;
    state.litSet = new Set(['windmill', 'lighthouse']);
    state.riding = 'boat';
    state.boat.x = 2080; state.boat.y = 1520; state.boat.faceX = 1; state.boat.moving = true;
    state.player.x = 2062; state.player.y = 1504;
    state.cam.x = 2040; state.cam.y = 1480;
    state.coins = 7; state.herbs = 2;
    toast('Sailing the lake to Minnow Harbour — faster than the south road.');
  } else if (shot === 'map') {
    state.questIndex = 3; state.lit = 3;
    state.litSet = new Set(['windmill', 'lighthouse', 'harbour']);
    state.player.x = 1500; state.player.y = 1020;
    state.cam.x = 1500; state.cam.y = 990;
    state.mapOpen = true; state.coins = 11;
  } else if (shot === 'end') {
    // Summit beacon lit, all five burning, celebration over the vale.
    state.questIndex = 5; state.lit = 5;
    state.litSet = new Set(['windmill', 'lighthouse', 'harbour', 'observatory', 'summit']);
    state.player.x = 2620; state.player.y = 470;
    state.cam.x = 2560; state.cam.y = 430;
    state.coins = 19; state.herbs = 4;
    burst(2694, 340, 'rgba(255,220,110,0.95)', 60);
    burst(2620, 300, 'rgba(232,106,146,0.9)', 40);
    toast('The last beacon blazes — Lantern Vale glows again. You win!');
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
