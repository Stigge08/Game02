import type { GenerationRecord } from "./generationSettings.js";
import type { MapTerrainData } from "../../shared/mapTerrain.js";

type Point = { x: number; z: number };
type Road = Point & { w: number; d: number };
type Geography = { lakeSide: number; stops: Point[]; roads: Road[]; bridges: Point[]; terrain: MapTerrainData; wet: boolean };
const mid = 48, n = mid * 2 + 1;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const index = (x: number, z: number) => (Math.round(z) + mid) * n + Math.round(x) + mid;
const cached = new WeakMap<GenerationRecord, { key: string; plan: Geography }>();

// Work in heightfield cells until the final road and bridge placement. Reuse
// the same watershed for siting, grading, painting and final route checks.
export function geography(half: number, recipe: GenerationRecord, seed: number): Geography {
  const key = JSON.stringify([half, seed, recipe.settings]);
  const hit = cached.get(recipe);
  if (hit?.key === key) return hit.plan;
  let state = seed;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const phase = Array.from({ length: 10 }, () => random() * Math.PI * 2);
  const step = half / mid;
  const s = recipe.settings;
  const island = !!s.islands;
  const archipelago = s.islands === "pair";
  const lake = s.includeLake || s.terrainStyle === "lake";
  const wet = !!(island || lake || s.river);
  const scale = { flat: 0, lake: 0, rolling: 0.06, hilly: 0.13, mountainous: 0.25 }[s.terrainStyle];
  const ridge = (x: number, z: number) =>
    0.5 + 0.28 * Math.sin(x / 8 + phase[0]) * Math.cos(z / 7 + phase[1])
    + 0.16 * Math.cos((x + z) / 5 + phase[2]) + 0.06 * Math.sin(x / 2 + z / 3 + phase[3]);
  const side = random() < 0.5 ? -1 : 1;
  const sourceOffset = random();
  const isles: (Point & { rx: number; rz: number; angle: number })[] = [];
  if (archipelago) {
    const count = 4 + Math.floor(random() * 14);
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + phase[1];
      const r = 36 + random() * 6;
      isles.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, rx: 3 + random() * 8,
        rz: 3 + random() * 7, angle: random() * Math.PI });
    }
  }
  const hubs = [-1, 1].map(sign => ({ x: sign * (10 + random() * 8), z: -6 - random() * 8 }));
  const bridges: Point[] = [];
  const stops: Point[] = [];
  const lakeX = (random() - 0.5) * 36;
  const branches = Array.from({ length: 1 + Math.floor(random() * 4) }, () =>
    ({ x: (random() - 0.5) * 80, length: 5 + random() * 17, width: 1.4 + random() * 2.5 }));
  const channels: { bank: number; flow: number; start: number; bed: number[]; crossings: Point[] }[] = [];
  const riverCount = s.river ? 1 + Number(random() < 0.32) : archipelago ? Math.floor(random() * 3) : 0;
  for (let k = 0; k < riverCount; k++) {
    const bank = k ? -side : side;
    // Compare the catchments before incision. Prefer the higher headwater.
    const flow = ridge(-39, bank * 29) > ridge(39, bank * 29) ? 1 : -1;
    const bed: number[] = [];
    // Trace a descending valley from either catchment edge. At each step
    // prefer low saddles but retain momentum to avoid zigzagging.
    let z = 25 + random() * 9, velocity = 0;
    for (let i = 0; i < n; i++) {
      const x = flow * (i - mid);
      const gradient = ridge(x, bank * (z + 1)) - ridge(x, bank * (z - 1));
      velocity = velocity * 0.72 - gradient * 2 + Math.sin(i / 5 + phase[4 + k]) * 0.28 + (29 - z) * 0.07;
      z = Math.max(23, Math.min(34, z + velocity));
      bed[mid + x] = bank * z;
    }
    const crossings: Point[] = [];
    // Link the far bank to one or both settlement catchments. Prefer short,
    // straight reaches close to a hub over sharp bends and high approaches.
    // Estimate the detour to share a crossing. Close destinations share a
    // bridge, while widely separated valleys need independent approaches.
    const shared = { x: (hubs[0].x + hubs[1].x) / 2 };
    const sharedRow = bed[mid + Math.round(shared.x)];
    const detour = hubs.reduce((sum, hub) => {
      const row = bed[mid + Math.round(hub.x)];
      return sum + Math.hypot(hub.x - shared.x, hub.z - sharedRow) +
        Math.abs(hub.x - shared.x) - Math.abs(hub.z - row);
    }, 0);
    const targets = detour > 34 + (random() - 0.5) * 6 ? hubs : [shared];
    for (const target of targets) {
      let best = Infinity, at = 0;
      for (let x = -24; x <= 24; x++) {
        if (targets.length === 2 && x * Math.sign(target.x) < 8) continue;
        const i = mid + x;
        const cost = Math.abs(x - target.x) + 3 * Math.abs(bed[i + 2] - bed[i - 2]) +
          4 * ridge(x, bed[i] - bank * 7);
        if (cost < best) { best = cost; at = x; }
      }
      const crossing = { x: at, z: bank * Math.max(bank > 0 && s.mode === "training-range" ? 30 : 25, Math.min(31, Math.round(Math.abs(bed[mid + at])))) };
      crossings.push(crossing);
      bridges.push(crossing);
    }
    const start = -mid + Math.round(19 * ((sourceOffset + k * 0.57) % 1));
    channels.push({ bank, flow, start, bed, crossings });
  }

  const heights = Array.from({ length: n * n }, (_, i) => {
    const x = i % n - mid, z = Math.floor(i / n) - mid;
    const noise = Math.sin(x / 3 + phase[5]) * Math.cos(z / 4 + phase[6]) + 0.48 * Math.sin((x + z) / 2 + phase[7]);
    let inland = Infinity;
    if (island) {
      const u = x + 3 * Math.sin(z / 8 + phase[0]);
      const v = z + 4 * Math.cos(x / 9 + phase[1]);
      inland = 30 - Math.hypot(u * 0.88, v) + 2.7 * noise;
      // Preserve the playable watershed around the central settlements.
      inland = Math.max(inland, Math.min(32 - Math.abs(x), 22 - Math.abs(z)) + noise);
      for (const land of isles) {
        const dx = x - land.x, dz = z - land.z;
        const c = Math.cos(land.angle), t = Math.sin(land.angle);
        inland = Math.max(inland, (1 - Math.hypot((dx*c + dz*t) / land.rx,
          (dz*c - dx*t) / land.rz)) * Math.min(land.rx, land.rz) + noise);
      }
      for (const { bank, crossings } of channels) {
        // Far-bank land grows around the actual route terminals.
        const reach = Math.max(...crossings.map(p => Math.abs(p.x))) + 7;
        inland = Math.max(inland, Math.min(reach - Math.abs(x), 9 - Math.abs(z * bank - 35)) + noise);
      }
      inland = Math.min(inland, 44 - Math.max(Math.abs(x), Math.abs(z)));
    }
    if (lake) {
      inland = Math.hypot((x - lakeX) * 0.66, z - side * 33) - 9 + noise * 1.4;
      for (const pond of branches) inland = Math.min(inland,
        Math.hypot(x - pond.x, z + side * (26 + pond.length / 2)) - pond.width * 1.6 + noise * 0.5);
    }
    let elevation = Math.min(scale * half * ridge(x, z), Math.max(0, inland) * step * 0.34);
    if (inland < 0) elevation = -Math.min(7, -inland * Math.max(1.35, step * 0.56));
    for (const { bank, flow, start, bed, crossings } of channels) {
      const nearest = crossings.reduce((a,b) => Math.abs(x-a.x) < Math.abs(x-b.x) ? a : b);
      const dx = Math.abs(x - nearest.x) * step;
      const blend = clamp((dx - step - 3) / (step * 4));
      const axis = mix(nearest.z, bed[mid + x], blend);
      const downstream = x * flow - start;
      const progress = clamp(downstream / (mid - start));
      const spring = Math.max(0, 1 - Math.abs(downstream) / 5);
      const width = mix(Math.floor(12 / step), 2.45 + progress * 1.65 +
        0.95 * Math.sin(x / 8 + phase[8]) + noise * 0.42 + spring * 2.5, blend);
      const distance = Math.hypot(z - axis, Math.min(0, downstream));
      const depth = 3.95 + progress * 1.6;
      const channel = -depth * clamp((1 - distance / width) * 1.6);
      if (blend === 0 && Math.abs(z - nearest.z) * step < 12 + step) return channel || 0;
      if (archipelago && Math.abs(x) < Math.abs(nearest.x) + 5 && Math.abs(z - axis) < 9) elevation = Math.max(0, elevation);
      if (distance < width) elevation = Math.min(elevation, channel);
      else elevation = Math.min(elevation, (distance - width) * step * 0.32);
      for (const stream of branches) {
        const t = z * bank - Math.abs(bed[mid + Math.round(stream.x)]);
        if (stream.x * flow < start || t <= 0 || t > stream.length || dx < 12 + step) continue;
        const offset = x - stream.x - 2 * Math.sin(t / 3);
        const cut = clamp(1 - Math.abs(offset) / stream.width) * clamp((stream.length - t) / 3);
        if (cut > 0) elevation = Math.min(elevation, -(4.5 - t * 0.08) * cut);
      }
    }
    return Math.round(elevation * 100) / 100 || 0;
  });
  const roads: Road[] = [];
  const center = { x: 0, z: 0 };
  // Relax a string of controls against the same heights used by the final
  // mesh. The spring term keeps bends smooth and the endpoints stay pinned.
  function connect(a: Point, b: Point, width: number, straight = false) {
    const length = Math.hypot(a.x - b.x, a.z - b.z);
    const count = Math.max(3, Math.ceil(length / 3));
    const bend = straight ? 0 : (random() - 0.5) * Math.min(12, length * 0.7);
    const points = Array.from({length: count + 1}, (_, i) => {
      const f = i / count, offset = Math.sin(f * Math.PI) * bend / Math.max(1, length);
      return { x: mix(a.x,b.x,f) + offset * (a.z-b.z), z: mix(a.z,b.z,f) + offset * (b.x-a.x) };
    });
    for (let pass = 0; pass < (straight ? 0 : 6); pass++) {
      for (let i = 1; i < count; i++) {
        const l = points[i-1], r = points[i+1], p = points[i];
        let best = Infinity, next = p;
        for (const dx of [-0.75,0,0.75]) for (const dz of [-0.75,0,0.75]) {
          const x = p.x + dx, z = p.z + dz, j = index(x,z);
          const height = heights[j];
          const slope = Math.hypot(heights[j+1]-heights[j-1], heights[j+n]-heights[j-n]) / step;
          const cost = 0.16 * ((x-(l.x+r.x)/2)**2 + (z-(l.z+r.z)/2)**2) +
            (height < 0 ? 100 : height / step) + slope * 4 + ridge(x,z) * 2;
          if (cost < best) { best = cost; next = {x,z}; }
        }
        points[i] = next;
      }
    }
    const phase = random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const p = points[i], q = points[i+1], l = points[i-1] ?? p, r = points[i+2] ?? q;
      const samples = Math.ceil(Math.hypot(q.x-p.x,q.z-p.z)*step / 1.6) + 1;
      for (let k = 0; k < samples; k++) {
        const t = k / samples;
        const curve = (key: keyof Point) => step * (mix(p[key], q[key], t*t*(3-2*t)) +
          0.5*t*(1-t)*((1-t)*(q[key]-l[key])-t*(r[key]-p[key])));
        const w = width * (1 + 0.14*Math.sin(phase + (i+t)*0.84));
        const x = curve("x");
        let z = curve("z");
        // Keep curved shoulders clear of the entire deck interpolation
        // footprint. Only the straight final approach enters that strip.
        if (!straight) for (const crossing of bridges) {
          if (Math.abs(x - crossing.x * step) > 3 + 2 * step + w) continue;
          const bank = Math.sign(crossing.z);
          const outer = Math.abs(a.z) > Math.abs(crossing.z) && Math.abs(b.z) > Math.abs(crossing.z);
          if (outer && a.z * bank > 0) z = bank * Math.max(bank*z, Math.abs(crossing.z)*step + 12 + w);
          else z = bank * Math.min(bank*z, Math.abs(crossing.z)*step - 12 - w);
        }
        roads.push({x,z,w,d:w});
      }
    }
  }
  for (const hub of hubs) {
    const spawn = {x: Math.sign(hub.x)*20.64, z:5.76};
    connect(spawn, hub, 2.4);
    connect(hub, center, 2.8);
    const spur = {x: hub.x * (0.32 + random()*0.32), z: 10 + random()*6};
    connect(spur, center, 1.5);
    if (random() < 0.7) connect(spawn, spur, 1.8);
  }
  if (s.mode === "training-range") connect({x:0,z:16.32},center,1.9);
  for (const {bank, crossings} of channels) {
    const terminals = crossings.map(p => {
      const start = {x:p.x,z:p.z-bank*12/step};
      const end = {x:p.x,z:p.z+bank*12/step};
      const hub = bank < 0 && crossings.length > 1 ? hubs[Number(p.x > 0)] : center;
      const approach = { x: p.x, z: start.z - bank * 4 / step };
      connect(hub,approach,1.9);
      connect(approach,start,1.7,true);
      const terminal = {x:p.x,z:bank*Math.max(38,31+17/step)};
      connect(end,terminal,1.6,true);
      stops.push({x: terminal.x * step, z: terminal.z * step});
      return terminal;
    });
    if (terminals.length === 2) {
      const first = roads.length;
      connect(terminals[0], terminals[1], 1.5);
      // The service trail stays beyond the abutments even on tiny maps.
      for (let i = first; i < roads.length; i++) {
        roads[i].z = bank * Math.min(42*step, Math.max(31*step+15, bank*roads[i].z));
      }
    }
  }
  const plan = { lakeSide: lake ? side : 0, stops, roads, bridges: bridges.map(p => ({x:p.x*step,z:p.z*step})), wet,
    terrain: { originX:-half, originZ:-half, width:half*2, depth:half*2, resolutionX:n,
      resolutionZ:n, heights, materialId:"grass" as const } };
  cached.set(recipe, {key,plan});
  return plan;
}
