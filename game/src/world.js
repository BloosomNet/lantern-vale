// world.js — the vale itself: terrain, biomes, roads, landmarks, beacons.
// One job: describe Lantern Vale as data every other file can trust.

export const WORLD = { w: 3200, h: 2400 };

// Seeded random so the vale is the same for every traveller.
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

// Smooth value noise for hills and moisture.
function noise(x, y, scale) {
  const gx = x / scale, gy = y / scale;
  const x0 = Math.floor(gx), y0 = Math.floor(gy);
  const fx = gx - x0, fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0), b = hash2(x0 + 1, y0), c = hash2(x0, y0 + 1), d = hash2(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export const LAKE = { x: 2180, y: 1420, rx: 520, ry: 340 };
export const PEAK = { x: 2620, y: 380 };

export function elevationAt(x, y) {
  const dPeak = Math.hypot(x - PEAK.x, y - PEAK.y) / 900;
  const dLake = Math.hypot((x - LAKE.x) / LAKE.rx, (y - LAKE.y) / LAKE.ry);
  let e = noise(x, y, 620) * 0.55 + noise(x, y, 210) * 0.25;
  e += Math.max(0, 1 - dPeak) ** 2 * 0.85;          // the snowy summit, north-east
  e -= Math.max(0, 1 - dLake) ** 2 * 0.9;           // the lake basin, south-east
  e += Math.max(0, (420 - y) / 420) * 0.18;         // northern ridge
  return e;
}
export function moistureAt(x, y) {
  return noise(x + 5000, y + 9000, 540) * 0.7 + noise(x, y, 180) * 0.3;
}
export function isWater(x, y) {
  const d = Math.hypot((x - LAKE.x) / LAKE.rx, (y - LAKE.y) / LAKE.ry);
  return d < 0.94 + noise(x, y, 260) * 0.12;
}

// The road network: village -> windmill -> bridge -> harbour -> observatory,
// with spurs to the ruins and the summit trail. Roads are where the cart flies.
export const ROADS = [
  [[420, 1680], [760, 1560], [1080, 1400], [1420, 1330], [1660, 1360], [1760, 1420]],
  [[1760, 1420], [1960, 1180], [2180, 940], [2380, 700], [2560, 480], [2620, 400]],
  [[1080, 1400], [1040, 1080], [1120, 760], [1280, 520]],
  [[760, 1560], [700, 1880], [820, 2080], [1180, 2160], [1560, 2100], [1900, 1960], [2180, 1820]],
  [[1420, 1330], [1500, 1020], [1620, 760], [1760, 560]],
];
export function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
export function roadDistance(x, y) {
  let best = 1e9;
  for (const road of ROADS)
    for (let i = 0; i + 1 < road.length; i++)
      best = Math.min(best, distToSegment(x, y, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]));
  return best;
}
export const onRoad = (x, y) => roadDistance(x, y) < 34;

export const LANDMARKS = [
  { id: 'village', name: 'Emberwick Village', x: 420, y: 1680, kind: 'village' },
  { id: 'windmill', name: 'Old Windmill', x: 1080, y: 1400, kind: 'windmill' },
  { id: 'lighthouse', name: 'Gullwing Lighthouse', x: 1760, y: 1400, kind: 'lighthouse' },
  { id: 'harbour', name: 'Minnow Harbour', x: 2180, y: 1820, kind: 'harbour' },
  { id: 'ruins', name: 'Sunken Ruins', x: 1280, y: 520, kind: 'ruins' },
  { id: 'observatory', name: 'Starfall Observatory', x: 1760, y: 560, kind: 'observatory' },
  { id: 'summit', name: 'Lantern Summit', x: 2620, y: 400, kind: 'summit' },
  { id: 'grove', name: 'Whisper Grove', x: 700, y: 900, kind: 'grove' },
  { id: 'oasis', name: 'Amber Oasis', x: 420, y: 420, kind: 'oasis' },
];

// The task: carry a lantern shard to each beacon, in this order. Each leg
// teaches a way to travel — foot, cart, boat, trail, climb.
export const QUESTS = [
  { beacon: 'windmill', title: 'Shard of Dawn', hint: 'Follow the east road from Emberwick. The cart by the well is faster on roads — press E to ride.', travel: 'cart' },
  { beacon: 'lighthouse', title: 'Shard of Tides', hint: 'Cross the bridge road to Gullwing Lighthouse where the lake meets the shore.', travel: 'foot' },
  { beacon: 'harbour', title: 'Shard of Salt', hint: 'The south road is long. A boat waits at the lighthouse jetty — sail the lake to Minnow Harbour.', travel: 'boat' },
  { beacon: 'observatory', title: 'Shard of Stars', hint: 'Climb the north trail past the ruins road to the Starfall Observatory.', travel: 'foot' },
  { beacon: 'summit', title: 'Shard of Morning', hint: 'The summit trail is steep and cold. Sprint with Shift, rest to recover, light the last beacon.', travel: 'climb' },
];
export const landmarkById = (id) => LANDMARKS.find((l) => l.id === id);

// Scenery placed once, seeded: pines in the wet north, palms at the oasis,
// cacti in the dry west, rocks on the peak, flowers in the meadow.
export function scatterScenery() {
  const rng = makeRng(20261224);
  const items = [];
  for (let i = 0; i < 2600; i++) {
    const x = rng() * WORLD.w, y = rng() * WORLD.h;
    if (isWater(x, y) || onRoad(x, y)) continue;
    if (LANDMARKS.some((l) => Math.hypot(x - l.x, y - l.y) < 130)) continue;
    const e = elevationAt(x, y), m = moistureAt(x, y), r = rng();
    let kind = null;
    if (Math.hypot(x - PEAK.x, y - PEAK.y) < 250) kind = r < 0.55 ? 'rock' : null;
    else if (e > 0.8) kind = r < 0.55 ? 'rock' : 'pineSnow';
    else if (x < 900 && y < 800 && m < 0.45) kind = r < 0.4 ? 'cactus' : 'rock';
    else if (m > 0.52 && y < 1500) kind = r < 0.8 ? 'pine' : 'bush';
    else if (m > 0.4) kind = r < 0.45 ? 'oak' : r < 0.75 ? 'bush' : 'flowers';
    else kind = r < 0.3 ? 'oak' : r < 0.6 ? 'flowers' : 'grass';
    if (kind) items.push({ kind, x, y, s: 0.75 + rng() * 0.7, v: rng() });
  }
  // Village houses ring the well; harbour huts line the shore.
  const houses = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    houses.push({ x: 420 + Math.cos(a) * (120 + (i % 3) * 55), y: 1680 + Math.sin(a) * (95 + (i % 2) * 45), v: hash2(i, 7), roof: ['#b5523c', '#8c5a8e', '#3e7d8c', '#c98a3d'][i % 4] });
  }
  for (let i = 0; i < 5; i++) houses.push({ x: 2020 + i * 85, y: 1905 + (i % 2) * 40, v: hash2(i, 21), roof: '#3e7d8c' });
  // Collectibles reward leaving the road: sun coins and moon herbs.
  const pickups = [];
  for (let i = 0; i < 46; i++) {
    const x = 120 + rng() * (WORLD.w - 240), y = 120 + rng() * (WORLD.h - 240);
    if (!isWater(x, y)) pickups.push({ kind: i % 3 ? 'coin' : 'herb', x, y, taken: false });
  }
  return { items, houses, pickups };
}

export const NPCS = [
  { name: 'Mabel the Baker', x: 470, y: 1620, color: '#e8a2b4', line: 'Five beacons, five shards. The cart loves the road, love — off it, not so much.' },
  { name: 'Old Fen', x: 1720, y: 1460, color: '#9fc6e8', line: 'Boat at my jetty sails the lake quicker than any road. Mind the deep blue.' },
  { name: 'Pip', x: 1120, y: 1340, color: '#b8e6a2', line: 'I hid sun coins off the paths. Explorers find them. Road-followers do not.' },
  { name: 'Astrid', x: 1810, y: 620, color: '#d9c2f0', line: 'From the observatory you can see the summit beacon. Almost there, lantern-bearer.' },
];
