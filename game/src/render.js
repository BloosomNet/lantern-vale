// render.js — everything the player sees: terrain, landmarks, character,
// vehicles, HUD, minimap and the full map. Draws state, never changes it.
import { WORLD, LAKE, ROADS, LANDMARKS, elevationAt, moistureAt, isWater, roadDistance, hash2, landmarkById } from './world.js';

const TAU = Math.PI * 2;
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function ellipse(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
}
function poly(ctx, pts, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); ctx.fill();
}

// Terrain is painted once onto an offscreen canvas at half scale: biomes by
// elevation and moisture, sandy shores, dirt roads with pale wheel ruts.
export function paintTerrain() {
  const S = 0.5, c = document.createElement('canvas');
  c.width = WORLD.w * S; c.height = WORLD.h * S;
  const ctx = c.getContext('2d');
  const tile = 32;
  for (let y = 0; y < WORLD.h; y += tile) for (let x = 0; x < WORLD.w; x += tile) {
    const cx = x + tile / 2, cy = y + tile / 2;
    const e = elevationAt(cx, cy), m = moistureAt(cx, cy);
    let col;
    if (isWater(cx, cy)) col = e < -0.25 ? '#28749c' : '#3590b8';
    else if (e > 1.02) col = '#eef3f7';
    else if (e > 0.88) col = '#9aa5ad';
    else if (x + (m - 0.32) * 1100 < 780 && cy + (m - 0.32) * 700 < 760) col = '#e3c07e';
    else if (m > 0.55) col = '#3f7d46';
    else if (m > 0.42) col = '#5da254';
    else col = '#83b95e';
    const v = (hash2(x / tile, y / tile) - 0.5) * 14;
    ctx.fillStyle = shade(col, v);
    ctx.fillRect(x * S - 1, y * S - 1, tile * S + 2, tile * S + 2);
  }
  // Shore sand ring around the lake.
  ctx.strokeStyle = '#ecd9a0'; ctx.lineWidth = 26 * S;
  ctx.beginPath(); ctx.ellipse(LAKE.x * S, LAKE.y * S, LAKE.rx * 0.97 * S, LAKE.ry * 0.97 * S, 0, 0, TAU); ctx.stroke();
  // Roads: dark edge, packed dirt, pale centre.
  for (const [w, col] of [[64, '#8a6a44'], [52, '#c8a068'], [30, '#dcbc84']]) {
    ctx.strokeStyle = col; ctx.lineWidth = w * S; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const road of ROADS) {
      ctx.beginPath(); ctx.moveTo(road[0][0] * S, road[0][1] * S);
      for (let i = 1; i < road.length; i++) {
        const [px, py] = road[i - 1], [qx, qy] = road[i];
        ctx.quadraticCurveTo(px * S, py * S, ((px + qx) / 2) * S, ((py + qy) / 2) * S);
      }
      ctx.lineTo(road.at(-1)[0] * S, road.at(-1)[1] * S); ctx.stroke();
    }
  }
  // Village plaza and harbour boards.
  ellipse(ctx, 420 * S, 1680 * S, 95 * S, 72 * S, '#d9bd8a');
  ctx.fillStyle = '#9a7448'; ctx.fillRect(1980 * S, 1845 * S, 430 * S, 46 * S);
  return c;
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

function shadow(ctx, x, y, rx, ry) { ellipse(ctx, x, y, rx, ry, 'rgba(20,40,25,0.25)'); }

export function drawSceneryItem(ctx, it, t) {
  const { x, y, s, v } = it;
  shadow(ctx, x + 6 * s, y + 4 * s, 20 * s, 7 * s);
  if (it.kind === 'pine' || it.kind === 'pineSnow') {
    ctx.fillStyle = '#6b4a2f'; ctx.fillRect(x - 3 * s, y - 14 * s, 6 * s, 16 * s);
    const greens = it.kind === 'pineSnow' ? ['#2e5d4f', '#3a7263', '#e8f1f4'] : ['#245c36', '#2f7345', '#3d8a54'];
    for (let i = 0; i < 3; i++) {
      const w = (34 - i * 8) * s, top = y - (26 + i * 20) * s;
      poly(ctx, [[x - w / 2, top + 26 * s], [x + w / 2, top + 26 * s], [x, top]], greens[i]);
    }
  } else if (it.kind === 'oak') {
    ctx.fillStyle = '#7a5636'; ctx.fillRect(x - 4 * s, y - 20 * s, 8 * s, 22 * s);
    const sway = Math.sin(t * 0.8 + v * 9) * 2;
    ellipse(ctx, x + sway, y - 42 * s, 30 * s, 26 * s, '#3e7d3a');
    ellipse(ctx, x - 18 * s + sway, y - 30 * s, 20 * s, 17 * s, '#4c9046');
    ellipse(ctx, x + 16 * s + sway, y - 34 * s, 18 * s, 15 * s, '#5da254');
    ellipse(ctx, x - 6 * s + sway, y - 52 * s, 14 * s, 11 * s, '#74b964');
  } else if (it.kind === 'cactus') {
    ctx.fillStyle = '#3f8a5a';
    roundRect(ctx, x - 6 * s, y - 44 * s, 12 * s, 46 * s, 6 * s); ctx.fill();
    roundRect(ctx, x - 18 * s, y - 32 * s, 8 * s, 20 * s, 4 * s); ctx.fill();
    roundRect(ctx, x + 10 * s, y - 38 * s, 8 * s, 24 * s, 4 * s); ctx.fill();
    ellipse(ctx, x, y - 46 * s, 5 * s, 4 * s, '#e86a92');
  } else if (it.kind === 'rock') {
    poly(ctx, [[x - 20 * s, y], [x - 8 * s, y - 24 * s], [x + 10 * s, y - 30 * s], [x + 22 * s, y]], '#8d979e');
    poly(ctx, [[x - 8 * s, y - 24 * s], [x + 10 * s, y - 30 * s], [x + 6 * s, y]], '#a7b2b9');
  } else if (it.kind === 'bush') {
    ellipse(ctx, x, y - 10 * s, 18 * s, 13 * s, '#35703e');
    ellipse(ctx, x - 8 * s, y - 16 * s, 11 * s, 9 * s, '#47854c');
    if (v > 0.5) { ellipse(ctx, x + 6 * s, y - 14 * s, 3, 3, '#e86a92'); ellipse(ctx, x - 9 * s, y - 10 * s, 3, 3, '#f2d06b'); }
  } else if (it.kind === 'flowers') {
    const cols = ['#f2d06b', '#e86a92', '#ffffff', '#b48ce8'];
    for (let i = 0; i < 7; i++) {
      const fx = x + (hash2(i, v * 99) - 0.5) * 44 * s, fy = y + (hash2(v * 77, i) - 0.5) * 22 * s;
      ellipse(ctx, fx, fy, 3.4, 3.4, cols[i % 4]);
    }
  } else {
    ctx.strokeStyle = '#4c9046'; ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(x + i * 5 * s, y);
      ctx.quadraticCurveTo(x + i * 7 * s, y - 10 * s, x + i * 9 * s, y - 15 * s); ctx.stroke();
    }
  }
}

export function drawHouse(ctx, h) {
  shadow(ctx, h.x + 8, h.y + 6, 52, 14);
  ctx.fillStyle = '#f0e2c8'; ctx.fillRect(h.x - 42, h.y - 52, 84, 54);
  ctx.fillStyle = '#e2d0ac'; ctx.fillRect(h.x - 42, h.y - 52, 84, 8);
  poly(ctx, [[h.x - 52, h.y - 50], [h.x + 52, h.y - 50], [h.x, h.y - 92]], h.roof);
  poly(ctx, [[h.x, h.y - 92], [h.x + 52, h.y - 50], [h.x + 30, h.y - 50]], 'rgba(0,0,0,0.16)');
  ctx.fillStyle = '#7a5636'; roundRect(ctx, h.x - 10, h.y - 34, 20, 36, 8); ctx.fill();
  ctx.fillStyle = '#ffd977'; ctx.fillRect(h.x - 32, h.y - 38, 14, 14); ctx.fillRect(h.x + 18, h.y - 38, 14, 14);
  ctx.strokeStyle = '#7a5636'; ctx.lineWidth = 2;
  ctx.strokeRect(h.x - 32, h.y - 38, 14, 14); ctx.strokeRect(h.x + 18, h.y - 38, 14, 14);
}

// Landmarks are the horizon: each is tall, coloured and named on the map.
export function drawLandmark(ctx, lm, t, lit) {
  const { x, y } = lm;
  shadow(ctx, x + 10, y + 8, 56, 15);
  if (lm.kind === 'windmill') {
    poly(ctx, [[x - 34, y], [x + 34, y], [x + 20, y - 130], [x - 20, y - 130]], '#f0e2c8');
    poly(ctx, [[x - 30, y - 128], [x + 30, y - 128], [x, y - 168]], '#b5523c');
    ctx.fillStyle = '#7a5636'; roundRect(ctx, x - 11, y - 40, 22, 40, 9); ctx.fill();
    ctx.save(); ctx.translate(x, y - 118); ctx.rotate(t * 0.45);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#fdf6e3'; poly(ctx, [[0, 0], [86, -13], [86, 5]], '#fdf6e3');
      ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(88, -4); ctx.stroke();
    }
    ctx.restore(); ellipse(ctx, x, y - 118, 9, 9, '#8a6a44');
  } else if (lm.kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) {
      const w0 = 34 - i * 3.4, w1 = 34 - (i + 1) * 3.4;
      poly(ctx, [[x - w0, y - i * 34], [x + w0, y - i * 34], [x + w1, y - (i + 1) * 34], [x - w1, y - (i + 1) * 34]], i % 2 ? '#f4efe2' : '#d94f3d');
    }
    ctx.fillStyle = '#33424f'; ctx.fillRect(x - 20, y - 196, 40, 12);
    ellipse(ctx, x, y - 206, 15, 15, lit ? '#ffe98a' : '#bcd6e2');
    poly(ctx, [[x - 22, y - 214], [x + 22, y - 214], [x, y - 244]], '#33424f');
    if (lit) {
      const g = ctx.createRadialGradient(x, y - 206, 4, x, y - 206, 190);
      g.addColorStop(0, 'rgba(255,233,138,0.55)'); g.addColorStop(1, 'rgba(255,233,138,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - 206, 190, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#7a5636'; roundRect(ctx, x - 10, y - 38, 20, 38, 8); ctx.fill();
  } else if (lm.kind === 'observatory') {
    ctx.fillStyle = '#dfe6ee'; ctx.fillRect(x - 52, y - 78, 104, 78);
    ctx.fillStyle = '#b9c8d8'; ctx.fillRect(x - 52, y - 78, 104, 10);
    ctx.beginPath(); ctx.arc(x, y - 78, 54, Math.PI, 0); ctx.fillStyle = '#5a7fa6'; ctx.fill();
    ctx.save(); ctx.translate(x + 18, y - 118); ctx.rotate(-0.62);
    ctx.fillStyle = '#33424f'; roundRect(ctx, 0, -11, 118, 22, 10); ctx.fill();
    ctx.fillStyle = '#c9a24d'; ctx.fillRect(96, -13, 16, 26); ctx.restore();
    ctx.fillStyle = '#ffd977';
    for (let i = 0; i < 4; i++) ctx.fillRect(x - 40 + i * 24, y - 52, 13, 18);
    ctx.fillStyle = '#7a5636'; roundRect(ctx, x - 11, y - 40, 22, 40, 9); ctx.fill();
  } else if (lm.kind === 'ruins') {
    for (let i = 0; i < 5; i++) {
      const cx = x - 84 + i * 42, h = [96, 140, 70, 128, 88][i];
      ctx.fillStyle = '#cfc4ae'; ctx.fillRect(cx - 13, y - h, 26, h);
      ctx.fillStyle = '#b3a78e'; ctx.fillRect(cx - 17, y - h - 10, 34, 12);
      ctx.fillStyle = 'rgba(90,80,60,0.35)'; ctx.fillRect(cx + 5, y - h, 8, h);
    }
    ctx.fillStyle = '#bfb298'; ctx.fillRect(x - 108, y - 158, 150, 16);
    ellipse(ctx, x + 40, y + 6, 60, 12, 'rgba(70,110,90,0.4)');
  } else if (lm.kind === 'summit') {
    poly(ctx, [[x - 195, y + 42], [x, y - 268], [x + 195, y + 42]], '#8d979e');
    poly(ctx, [[x - 76, y - 150], [x, y - 268], [x + 76, y - 150], [x + 30, y - 122], [x, y - 148], [x - 34, y - 120]], '#f4f8fb');
    poly(ctx, [[x, y - 268], [x + 195, y + 42], [x + 52, y + 42]], 'rgba(60,80,100,0.25)');
  } else if (lm.kind === 'village') {
    ellipse(ctx, x, y, 30, 13, '#b9c8d8'); ellipse(ctx, x, y - 4, 22, 9, '#7fb6d9');
    ctx.fillStyle = '#8d979e'; ctx.fillRect(x - 26, y - 44, 8, 44); ctx.fillRect(x + 18, y - 44, 8, 44);
    poly(ctx, [[x - 38, y - 42], [x + 38, y - 42], [x, y - 72]], '#b5523c');
  } else if (lm.kind === 'harbour') {
    ctx.fillStyle = '#8a6a44';
    for (let i = 0; i < 6; i++) ctx.fillRect(x - 120 + i * 44, y - 8, 10, 54);
    ctx.fillRect(x - 140, y - 16, 280, 14);
    // Moored sailboat.
    poly(ctx, [[x + 60, y + 44], [x + 150, y + 44], [x + 132, y + 66], [x + 78, y + 66]], '#8c5a3c');
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x + 105, y + 44); ctx.lineTo(x + 105, y - 62); ctx.stroke();
    poly(ctx, [[x + 108, y - 60], [x + 108, y + 38], [x + 152, y + 38]], '#fdf6e3');
    poly(ctx, [[x + 102, y - 48], [x + 102, y + 38], [x + 66, y + 38]], '#e8a2b4');
  } else if (lm.kind === 'grove') {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      drawSceneryItem(ctx, { kind: 'oak', x: x + Math.cos(a) * 92, y: y + Math.sin(a) * 62, s: 1.5, v: i / 7 }, t);
    }
    ellipse(ctx, x, y, 34, 15, 'rgba(255,233,138,0.5)');
  } else if (lm.kind === 'oasis') {
    ellipse(ctx, x, y, 96, 52, '#3f9db8'); ellipse(ctx, x - 20, y - 8, 52, 24, '#6fc3d9');
    for (let i = 0; i < 6; i++) {
      const px = x + Math.cos(i * 1.15) * 118, py = y + Math.sin(i * 1.15) * 62;
      ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(px + 8, py - 44, px + 20, py - 74); ctx.stroke();
      ctx.strokeStyle = '#3f8a5a'; ctx.lineWidth = 5;
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * TAU;
        ctx.beginPath(); ctx.moveTo(px + 20, py - 74);
        ctx.quadraticCurveTo(px + 20 + Math.cos(a) * 34, py - 74 + Math.sin(a) * 16 - 12, px + 20 + Math.cos(a) * 52, py - 74 + Math.sin(a) * 26 + 8);
        ctx.stroke();
      }
    }
  }
  // Beacon: a lantern post beside every quest landmark, lit once delivered.
  if (['windmill', 'lighthouse', 'harbour', 'observatory', 'summit'].includes(lm.kind)) {
    const bx = x + 74, by = y + 18;
    ctx.fillStyle = '#5a4632'; ctx.fillRect(bx - 4, by - 66, 8, 66);
    ellipse(ctx, bx, by - 78, 17, 20, lit ? '#ffe98a' : '#cfe0ea');
    ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(bx, by - 78, 17, 20, 0, 0, TAU); ctx.stroke();
    if (lit) {
      const g = ctx.createRadialGradient(bx, by - 78, 4, bx, by - 78, 150);
      g.addColorStop(0, 'rgba(255,220,110,0.6)'); g.addColorStop(1, 'rgba(255,220,110,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by - 78, 150, 0, TAU); ctx.fill();
    }
  }
}

// The lantern-bearer: teal cloak, amber scarf, swinging lantern, walk bob.
export function drawCharacter(ctx, p, t) {
  const bob = p.moving ? Math.abs(Math.sin(t * 11)) * 4 : Math.sin(t * 2) * 1.2;
  const x = p.x, y = p.y - bob;
  shadow(ctx, p.x, p.y + 4, 17, 6);
  const step = p.moving ? Math.sin(t * 11) * 9 : 0;
  ctx.strokeStyle = '#4a3a5e'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 5, y - 16); ctx.lineTo(x - 5 + step * p.faceX, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 5, y - 16); ctx.lineTo(x + 5 - step * p.faceX, y); ctx.stroke();
  poly(ctx, [[x - 15, y - 14], [x + 15, y - 14], [x + 10, y - 46], [x - 10, y - 46]], '#1f7d7a');
  poly(ctx, [[x - 15, y - 14], [x, y - 14], [x - 4, y - 46], [x - 10, y - 46]], '#2a9d8f');
  ctx.fillStyle = '#f2c14e'; ctx.fillRect(x - 11, y - 50, 22, 8);
  const scarf = Math.sin(t * 6) * 4 - p.vx * 0.03;
  poly(ctx, [[x - 10, y - 46], [x - 26 + scarf, y - 34], [x - 12, y - 30]], '#f2c14e');
  ellipse(ctx, x, y - 60, 12, 13, '#f2c9a0');
  ctx.beginPath(); ctx.arc(x, y - 63, 12.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fillStyle = '#5a3a6e'; ctx.fill();
  ellipse(ctx, x + p.faceX * 5 - 4, y - 59, 1.8, 2.4, '#26303a');
  ellipse(ctx, x + p.faceX * 5 + 4, y - 59, 1.8, 2.4, '#26303a');
  // Lantern in the leading hand, warm glow always on.
  const lx = x + p.faceX * 20, ly = y - 30 + Math.sin(t * 5) * 2.5;
  const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, 74);
  g.addColorStop(0, 'rgba(255,214,110,0.55)'); g.addColorStop(1, 'rgba(255,214,110,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly, 74, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + p.faceX * 11, y - 40); ctx.lineTo(lx, ly - 10); ctx.stroke();
  ellipse(ctx, lx, ly, 8, 10, '#ffe98a');
  ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(lx, ly, 8, 10, 0, 0, TAU); ctx.stroke();
}

export function drawCart(ctx, v, t) {
  const { x, y } = v, f = v.faceX || 1;
  shadow(ctx, x, y + 8, 62, 13);
  // Horse.
  const hx = x + f * 66, trot = v.moving ? Math.sin(t * 13) * 7 : 0;
  ctx.strokeStyle = '#7a4a34'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  for (const [ox, ph] of [[-16, 0], [-6, 1], [14, 1], [24, 0]]) {
    ctx.beginPath(); ctx.moveTo(hx + f * ox, y - 26);
    ctx.lineTo(hx + f * ox + (ph ? trot : -trot), y + 4); ctx.stroke();
  }
  ellipse(ctx, hx, y - 38, 36, 19, '#96603f');
  poly(ctx, [[hx + f * 26, y - 48], [hx + f * 52, y - 66], [hx + f * 62, y - 50], [hx + f * 38, y - 34]], '#96603f');
  ellipse(ctx, hx + f * 56, y - 58, 13, 9, '#a56c46');
  poly(ctx, [[hx + f * 24, y - 54], [hx + f * 44, y - 72], [hx + f * 34, y - 44]], '#4a3226');
  poly(ctx, [[hx - f * 34, y - 46], [hx - f * 48, y - 16], [hx - f * 28, y - 24]], '#4a3226');
  ellipse(ctx, hx + f * 58, y - 60, 2.2, 2.2, '#26303a');
  // Cart with canopy, crates and a spare lantern.
  ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x + f * 26, y - 26); ctx.lineTo(hx - f * 30, y - 34); ctx.stroke();
  ctx.fillStyle = '#a56c46'; roundRect(ctx, x - 46, y - 44, 88, 30, 6); ctx.fill();
  ctx.fillStyle = '#8c5a3c'; ctx.fillRect(x - 46, y - 44, 88, 8);
  poly(ctx, [[x - 50, y - 44], [x + 46, y - 44], [x + 30, y - 84], [x - 34, y - 84]], '#e8e0cc');
  poly(ctx, [[x - 50, y - 44], [x - 6, y - 44], [x - 14, y - 84], [x - 34, y - 84]], '#d94f3d');
  poly(ctx, [[x + 8, y - 44], [x + 46, y - 44], [x + 30, y - 84], [x + 4, y - 84]], '#d94f3d');
  for (const wx of [-30, 28]) {
    ellipse(ctx, x + wx, y - 8, 16, 16, '#6b4a2f');
    ellipse(ctx, x + wx, y - 8, 10, 10, '#c8a068');
    ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 3;
    const a = v.wheel || 0;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x + wx + Math.cos(a + i * 2.1) * 10, y - 8 + Math.sin(a + i * 2.1) * 10);
      ctx.lineTo(x + wx - Math.cos(a + i * 2.1) * 10, y - 8 - Math.sin(a + i * 2.1) * 10);
      ctx.stroke();
    }
  }
  ellipse(ctx, x + f * 40, y - 52, 7, 9, '#ffe98a');
}

export function drawBoat(ctx, v, t) {
  const { x, y } = v, f = v.faceX || 1, bob = Math.sin(t * 2.2) * 3;
  ellipse(ctx, x, y + 16, 58, 12, 'rgba(20,70,100,0.35)');
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(x - f * 30, y + 14, 34 + Math.sin(t * 3) * 6, 8, 0, 0, TAU); ctx.stroke();
  poly(ctx, [[x - 56, y - 6 + bob], [x + 58, y - 6 + bob], [x + 38, y + 18 + bob], [x - 36, y + 18 + bob]], '#8c5a3c');
  poly(ctx, [[x - 56, y - 6 + bob], [x + 58, y - 6 + bob], [x + 50, y + 4 + bob], [x - 48, y + 4 + bob]], '#a56c46');
  ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x, y - 6 + bob); ctx.lineTo(x, y - 104 + bob); ctx.stroke();
  const billow = Math.sin(t * 2.6) * 7;
  poly(ctx, [[x + 4, y - 100 + bob], [x + 4, y - 14 + bob], [x + f * (52 + billow), y - 14 + bob]], '#fdf6e3');
  poly(ctx, [[x - 4, y - 88 + bob], [x - 4, y - 14 + bob], [x - f * 40, y - 14 + bob]], '#e86a92');
  poly(ctx, [[x, y - 104 + bob], [x + f * 26, y - 96 + bob], [x, y - 88 + bob]], '#f2c14e');
}

export function drawSlime(ctx, s, t) {
  const squash = 1 + Math.sin(t * 7 + s.phase) * 0.16;
  shadow(ctx, s.x, s.y + 4, 18, 6);
  ellipse(ctx, s.x, s.y - 13 * squash, 19, 15 * squash, s.color);
  ellipse(ctx, s.x - 6, s.y - 20 * squash, 6, 4, 'rgba(255,255,255,0.5)');
  ellipse(ctx, s.x - 6, s.y - 14 * squash, 2.4, 3.2, '#26303a');
  ellipse(ctx, s.x + 6, s.y - 14 * squash, 2.4, 3.2, '#26303a');
}
export function drawNpc(ctx, npc, t) {
  const p = { x: npc.x, y: npc.y, moving: false, faceX: 1, vx: 0 };
  shadow(ctx, npc.x, npc.y + 4, 15, 5);
  poly(ctx, [[npc.x - 13, npc.y - 12], [npc.x + 13, npc.y - 12], [npc.x + 9, npc.y - 42], [npc.x - 9, npc.y - 42]], npc.color);
  ellipse(ctx, npc.x, npc.y - 54, 11, 12, '#f2c9a0');
  ctx.beginPath(); ctx.arc(npc.x, npc.y - 57, 11.5, Math.PI, TAU); ctx.fillStyle = '#4a3226'; ctx.fill();
  ellipse(ctx, npc.x + Math.sin(t * 2 + npc.x) * 6, npc.y - 86 + Math.sin(t * 3) * 3, 10, 10, '#fff8e6');
  ctx.fillStyle = '#8a6a44'; ctx.font = 'bold 13px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('!', npc.x + Math.sin(t * 2 + npc.x) * 6, npc.y - 81 + Math.sin(t * 3) * 3);
}
export function drawPickup(ctx, pk, t) {
  const bob = Math.sin(t * 3.4 + pk.x * 0.01) * 4;
  if (pk.kind === 'coin') {
    ellipse(ctx, pk.x, pk.y - 16 + bob, 10, 12, '#f2c14e');
    ellipse(ctx, pk.x, pk.y - 16 + bob, 6.5, 8.5, '#ffd977');
    ctx.fillStyle = '#b8860b'; ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('S', pk.x, pk.y - 12 + bob);
  } else {
    ctx.strokeStyle = '#3f8a5a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(pk.x, pk.y); ctx.quadraticCurveTo(pk.x + 4, pk.y - 14 + bob, pk.x, pk.y - 24 + bob); ctx.stroke();
    ellipse(ctx, pk.x - 7, pk.y - 18 + bob, 7, 4, '#7fd08a');
    ellipse(ctx, pk.x + 7, pk.y - 22 + bob, 7, 4, '#a8e6a1');
    ellipse(ctx, pk.x, pk.y - 28 + bob, 5, 5, '#d9f2ff');
  }
}

// ---- HUD -----------------------------------------------------------------
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(18,32,44,0.82)'; roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(242,193,78,0.75)'; ctx.lineWidth = 2; ctx.stroke();
}
export function drawHud(ctx, W, H, state, quest) {
  // Quest card, top-left: the task is always readable at a glance.
  panel(ctx, 18, 16, 372, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f2c14e'; ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(quest ? `LANTERN VALE · ${state.lit}/5 beacons lit` : 'LANTERN VALE · the vale is lit', 36, 42);
  ctx.fillStyle = '#fdf6e3'; ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText(quest ? `Carry the ${quest.title}` : 'Every beacon burns. Thank you.', 36, 70);
  ctx.fillStyle = '#cfe0ea'; ctx.font = '14px Georgia, serif';
  const dest = quest ? landmarkById(quest.beacon) : null;
  ctx.fillText(quest ? `to ${dest.name} · ${Math.round(Math.hypot(state.player.x - dest.x, state.player.y - dest.y) / 10)} paces ${compass(state.player, dest)}` : 'Free roam: coins, herbs and roads await.', 36, 94);
  // Hearts, stamina, purse under the quest card.
  for (let i = 0; i < 5; i++) drawHeart(ctx, 42 + i * 30, 148, i < state.hearts);
  ctx.fillStyle = 'rgba(18,32,44,0.7)'; roundRect(ctx, 196, 138, 130, 15, 7); ctx.fill();
  ctx.fillStyle = '#7fd08a'; roundRect(ctx, 198, 140, 126 * state.stamina, 11, 6); ctx.fill();
  ctx.fillStyle = '#fdf6e3'; ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(`sun coins ${state.coins} · herbs ${state.herbs}`, 36, 182);
  // Controls bar.
  panel(ctx, W / 2 - 430, H - 52, 860, 38);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fdf6e3'; ctx.font = '15px Georgia, serif';
  ctx.fillText(state.riding
    ? 'WASD / arrows steer · E step off · M map · roads are fast, grass is slow'
    : 'WASD / arrows walk · Shift sprint · E ride cart or boat · M map · click sets a waypoint', W / 2, H - 28);
  if (state.toast && state.toastT > 0) {
    ctx.globalAlpha = Math.min(1, state.toastT);
    panel(ctx, W / 2 - 330, 92, 660, 46);
    ctx.fillStyle = '#ffe98a'; ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(state.toast, W / 2, 121);
    ctx.globalAlpha = 1;
  }
}
function drawHeart(ctx, x, y, full) {
  ctx.fillStyle = full ? '#e84f6a' : 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.moveTo(x, y + 9);
  ctx.bezierCurveTo(x - 13, y - 4, x - 6, y - 14, x, y - 6);
  ctx.bezierCurveTo(x + 6, y - 14, x + 13, y - 4, x, y + 9);
  ctx.fill();
}
export function compass(from, to) {
  const a = Math.atan2(to.y - from.y, to.x - from.x);
  const dirs = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
  return dirs[Math.round(((a + TAU) % TAU) / (Math.PI / 4)) % 8];
}

// Minimap and full map share one painter: terrain thumbnail, roads, landmark
// pins with names, the dashed route to the beacon, and the player arrow.
export function drawMap(ctx, terrain, x, y, w, h, state, quest, full) {
  panel(ctx, x - 8, y - 8, w + 16, h + 16);
  ctx.save();
  roundRect(ctx, x, y, w, h, 10); ctx.clip();
  ctx.drawImage(terrain, x, y, w, h);
  const sx = (wx) => x + (wx / WORLD.w) * w, sy = (wy) => y + (wy / WORLD.h) * h;
  // Route: dashed golden line from player to the beacon, via the road bend.
  if (quest) {
    const dest = landmarkById(quest.beacon);
    ctx.strokeStyle = '#ffe98a'; ctx.lineWidth = full ? 4 : 3; ctx.setLineDash([9, 7]);
    ctx.beginPath(); ctx.moveTo(sx(state.player.x), sy(state.player.y));
    ctx.quadraticCurveTo(sx((state.player.x + dest.x) / 2), sy(Math.min(state.player.y, dest.y) - 160), sx(dest.x), sy(dest.y));
    ctx.stroke(); ctx.setLineDash([]);
    const pulse = 8 + Math.sin(state.t * 4) * 3;
    ellipse(ctx, sx(dest.x), sy(dest.y), pulse + 6, pulse + 6, 'rgba(255,233,138,0.45)');
    ellipse(ctx, sx(dest.x), sy(dest.y), 6, 6, '#ffe98a');
  }
  for (const lm of LANDMARKS) {
    const lit = state.litSet.has(lm.id);
    ellipse(ctx, sx(lm.x), sy(lm.y), full ? 6 : 4, full ? 6 : 4, lit ? '#ffe98a' : '#fdf6e3');
    ctx.strokeStyle = '#33424f'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(sx(lm.x), sy(lm.y), full ? 6 : 4, 0, TAU); ctx.stroke();
    if (full) {
      ctx.fillStyle = '#fdf6e3'; ctx.font = 'bold 15px Georgia, serif'; ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 4;
      ctx.fillText(lm.name, sx(lm.x), sy(lm.y) - 12);
      ctx.shadowBlur = 0;
    }
  }
  if (state.waypoint) {
    ctx.strokeStyle = '#e86a92'; ctx.lineWidth = 3;
    const wx = sx(state.waypoint.x), wy = sy(state.waypoint.y);
    ctx.beginPath(); ctx.moveTo(wx - 7, wy - 7); ctx.lineTo(wx + 7, wy + 7);
    ctx.moveTo(wx + 7, wy - 7); ctx.lineTo(wx - 7, wy + 7); ctx.stroke();
  }
  // Player arrow.
  const px = sx(state.player.x), py = sy(state.player.y);
  ctx.save(); ctx.translate(px, py); ctx.rotate(Math.atan2(state.player.vy, state.player.vx || 0.001));
  poly(ctx, [[11, 0], [-7, -7], [-3, 0], [-7, 7]], '#e84f6a');
  ctx.restore();
  ellipse(ctx, px, py, 3.4, 3.4, '#ffffff');
  ctx.restore();
  ctx.fillStyle = '#f2c14e'; ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'left';
  ctx.shadowColor='rgba(0,0,0,0.85)'; ctx.shadowBlur=4; ctx.fillText(full ? 'MAP OF LANTERN VALE — M to close' : 'VALE MAP · M', x + 8, y + h - 8); ctx.shadowBlur=0;
}

export function drawTitle(ctx, W, H, t) {
  ctx.fillStyle = 'rgba(14,26,40,0.45)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe98a'; ctx.font = 'bold 76px Georgia, serif';
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 14;
  ctx.fillText('LANTERN VALE', W / 2, H * 0.34);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fdf6e3'; ctx.font = 'italic 23px Georgia, serif';
  ctx.fillText('Five beacons have gone dark. Carry the shards home —', W / 2, H * 0.34 + 44);
  ctx.fillText('on foot, by horse cart, and by sail across the lake.', W / 2, H * 0.34 + 76);
  const pulse = 0.72 + Math.sin(t * 3) * 0.28;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#f2c14e'; ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('Press Enter or click to begin', W / 2, H * 0.62);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#cfe0ea'; ctx.font = '16px Georgia, serif';
  ctx.fillText('WASD walk · Shift sprint · E ride · M map · click waypoint', W / 2, H * 0.62 + 38);
}
export { roadDistance };
