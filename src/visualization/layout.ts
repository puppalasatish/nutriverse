import type { DataIndex } from '../data/dataIndex.ts';
import type { RankResult, RankedFood } from '../ranking/rankFoods.ts';
import type { Rect } from './physics.ts';

export interface Viewport {
  width: number;
  height: number;
  /** Free area for the focal cluster (below the header, beside side panels). */
  focus: Rect;
  /** UI surfaces orbs must stay clear of. */
  exclusions: Rect[];
  compact: boolean;
}

export type OrbRole = 'idle' | 'primary' | 'secondary' | 'tertiary' | 'ambient';

export interface OrbTarget {
  id: string;
  x: number;
  y: number;
  r: number;
  alpha: number;
  glow: number;
  role: OrbRole;
  label: boolean;
  z: number;
  wander: number;
  /** Index into `zones` for multi-goal scenes. */
  zone: number | null;
  /** Shown in both selected goals. */
  shared: boolean;
}

export interface HubTarget {
  id: string;
  x: number;
  y: number;
  color: string;
  label: string;
  foodIds: string[];
}

export interface ZoneTarget {
  id: string;
  x: number;
  y: number;
  r: number;
  color: string;
  label: string;
  icon: string;
  labelX: number;
  labelY: number;
}

export interface SceneLayout {
  orbs: OrbTarget[];
  hubs: HubTarget[];
  zones: ZoneTarget[];
  links: { from: string; to: string; color: string }[];
  unit: number;
  center: { x: number; y: number };
}

export const ZONE_COLORS = ['#4ade80', '#22d3ee', '#fbbf24'] as const;
export const LABEL_PAD = 26;
const GAP = 14;

/** Base orb radius for this viewport (spec: U = clamp(min(w,h)·0.075, 34, 80)). */
export const unitFor = (w: number, h: number) => Math.max(34, Math.min(80, Math.min(w, h) * 0.075));

/** Deterministic PRNG so the idle universe looks the same on every visit. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const inflate = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: r.w + by * 2, h: r.h + by * 2 });
const circleHitsRect = (x: number, y: number, r: number, rect: Rect) => {
  const cx = Math.max(rect.x, Math.min(x, rect.x + rect.w));
  const cy = Math.max(rect.y, Math.min(y, rect.y + rect.h));
  return (x - cx) ** 2 + (y - cy) ** 2 < r * r;
};

/** How many foods float at idle: enough to feel alive, never crowded. */
export function idleCount(vp: Viewport): number {
  const u = unitFor(vp.width, vp.height);
  const blocked = vp.exclusions.reduce((s, r) => s + r.w * r.h, 0);
  const free = Math.max(0, vp.width * vp.height - blocked);
  return Math.max(16, Math.min(34, Math.round(free / (u * u * 8.5))));
}

/**
 * Idle universe: best-candidate sampling spreads orbs evenly around the hero
 * text; a random depth drives size, opacity and which labels show.
 */
export function idleLayout(foodIds: string[], vp: Viewport, seed = 7): SceneLayout {
  const u = unitFor(vp.width, vp.height);
  const rand = mulberry32(seed);
  const placed: { x: number; y: number; r: number }[] = [];
  const orbs: OrbTarget[] = [];
  const depths = foodIds.map(() => rand());
  foodIds.forEach((id, i) => {
    const depth = depths[i]!;
    const r = u * (0.5 + 0.55 * depth);
    const label = depth > 0.7;
    const pad = label ? LABEL_PAD : 0;
    let best: { x: number; y: number; score: number } | null = null;
    for (let k = 0; k < 40; k++) {
      const x = r + 8 + rand() * Math.max(1, vp.width - 2 * r - 16);
      const y = r + 8 + rand() * Math.max(1, vp.height - 2 * r - pad - 16);
      if (vp.exclusions.some((ex) => circleHitsRect(x, y + pad / 2, r + pad / 2, inflate(ex, 10)))) continue;
      let nearest = Infinity;
      for (const p of placed) nearest = Math.min(nearest, Math.hypot(p.x - x, p.y - y) - p.r - r);
      const score = Math.min(nearest, 400);
      if (!best || score > best.score) best = { x, y, score };
    }
    const pos = best ?? { x: rand() * vp.width, y: rand() < 0.5 ? r + 8 : vp.height - r - 8, score: 0 };
    placed.push({ x: pos.x, y: pos.y, r });
    orbs.push({
      id,
      x: pos.x,
      y: pos.y,
      r,
      alpha: 0.45 + 0.55 * depth,
      glow: 0.12 + 0.25 * depth,
      role: 'idle',
      label,
      z: depth,
      wander: 16 + 14 * (1 - depth),
      zone: null,
      shared: false,
    });
  });
  return { orbs, hubs: [], zones: [], links: [], unit: u, center: { x: vp.width / 2, y: vp.height / 2 } };
}

/** Spec mapping: relevance → scale, opacity, glow and distance from the centre. */
function radiusFor(f: RankedFood, u: number): number {
  if (f.tier === 'primary') return u * 1.55;
  if (f.tier === 'secondary') return u * (0.92 + 0.28 * f.display);
  return u * (0.52 + 0.38 * f.display);
}

function orbFor(f: RankedFood, u: number, x: number, y: number, zone: number | null): OrbTarget {
  const role: OrbRole = f.tier;
  const r = radiusFor(f, u);
  return {
    id: f.food.id,
    x,
    y,
    r,
    alpha: role === 'tertiary' ? 0.55 + 0.4 * f.display : 1,
    glow: role === 'primary' ? 1 : role === 'secondary' ? 0.5 + 0.3 * f.display : 0.2 + 0.2 * f.display,
    role,
    label: role !== 'tertiary' || f.display >= 0.45,
    z: role === 'primary' ? 3 : role === 'secondary' ? 2 + f.display : 1 + f.display,
    wander: role === 'primary' ? 3 : role === 'secondary' ? 5 : 8,
    zone,
    shared: f.shared,
  };
}

/** Evenly spaced points on an ellipse, starting at `start` radians. */
function ellipsePoints(n: number, cx: number, cy: number, rx: number, ry: number, start: number) {
  return Array.from({ length: n }, (_, k) => {
    const a = start + (k * Math.PI * 2) / Math.max(1, n);
    return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, a };
  });
}

function ambientOrbs(ids: string[], vp: Viewport, u: number): OrbTarget[] {
  const rx = vp.width / 2 - u * 0.55;
  const ry = vp.height / 2 - u * 0.55;
  return ellipsePoints(ids.length, vp.width / 2, vp.height / 2, rx, ry, 0.37).map((p, i) => ({
    id: ids[i]!,
    x: p.x,
    y: p.y,
    r: u * 0.42,
    alpha: 0.12,
    glow: 0,
    role: 'ambient' as const,
    label: false,
    z: 0,
    wander: 10,
    zone: null,
    shared: false,
  }));
}

function singleZone(foods: RankedFood[], focus: Rect, u: number): OrbTarget[] {
  const cx = focus.x + focus.w / 2;
  const cy = focus.y + focus.h / 2;
  const [primary, ...rest] = foods;
  if (!primary) return [];
  const out: OrbTarget[] = [orbFor(primary, u, cx, cy, null)];
  const secondary = rest.filter((f) => f.tier === 'secondary');
  const tertiary = rest.filter((f) => f.tier === 'tertiary');
  const r1 = radiusFor(primary, u);
  const r2 = u * 1.2;
  const r3 = u * 0.9;
  const rx2 = Math.max(r1 + r2, Math.min((r1 + r2 + GAP * 2) * 1.2, focus.w / 2 - r2 - 8));
  const ry2 = Math.max(r1 + r2 * 0.6, Math.min(r1 + r2 + GAP * 2, focus.h / 2 - r2 - LABEL_PAD - 8));
  ellipsePoints(secondary.length, cx, cy, rx2, ry2, -Math.PI / 2 + Math.PI / Math.max(1, secondary.length)).forEach((p, i) =>
    out.push(orbFor(secondary[i]!, u, p.x, p.y, null)),
  );
  const rx3 = Math.max(rx2 + r2 + r3, Math.min((rx2 + r2 + r3 + GAP) * 1.15, focus.w / 2 - r3 - 8));
  const ry3 = Math.max(ry2 + r3, Math.min(ry2 + r2 + r3 + GAP, focus.h / 2 - r3 - LABEL_PAD - 8));
  // Split tertiaries over two rings when one would be overcrowded.
  const perimeter = Math.PI * (3 * (rx3 + ry3) - Math.sqrt((3 * rx3 + ry3) * (rx3 + 3 * ry3)));
  const capacity = Math.max(6, Math.floor(perimeter / (2 * r3 + GAP)));
  const outer = tertiary.slice(0, capacity);
  const overflow = tertiary.slice(capacity);
  ellipsePoints(outer.length, cx, cy, rx3, ry3, -Math.PI / 2 + 0.3).forEach((p, i) => out.push(orbFor(outer[i]!, u, p.x, p.y, null)));
  ellipsePoints(overflow.length, cx, cy, (rx2 + rx3) / 2, (ry2 + ry3) / 2, 0.15).forEach((p, i) =>
    out.push(orbFor(overflow[i]!, u, p.x, p.y, null)),
  );
  return out;
}

function multiZone(
  foods: RankedFood[],
  concernIds: string[],
  focus: Rect,
  u: number,
  index: DataIndex,
): { orbs: OrbTarget[]; zones: ZoneTarget[] } {
  const cx = focus.x + focus.w / 2;
  const cy = focus.y + focus.h / 2;
  const n = concernIds.length;
  const horizontal = focus.w >= focus.h * 1.1;
  const anchors =
    n === 2
      ? horizontal
        ? [{ x: cx - focus.w * 0.27, y: cy }, { x: cx + focus.w * 0.27, y: cy }]
        : [{ x: cx, y: cy - focus.h * 0.27 }, { x: cx, y: cy + focus.h * 0.27 }]
      : [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6].map((a) => ({
          x: cx + Math.cos(a) * focus.w * 0.28,
          y: cy + Math.sin(a) * focus.h * 0.3,
        }));

  const zones: ZoneTarget[] = concernIds.map((id, i) => {
    const c = index.concerns.get(id);
    const a = anchors[i]!;
    const dx = a.x - cx;
    const dy = a.y - cy;
    const len = Math.hypot(dx, dy) || 1;
    const reach = u * 3.1;
    return {
      id,
      x: a.x,
      y: a.y,
      r: u * 3.2,
      color: ZONE_COLORS[i % ZONE_COLORS.length]!,
      label: c?.name ?? id,
      icon: c?.icon ?? '•',
      labelX: Math.max(focus.x + 60, Math.min(focus.x + focus.w - 60, a.x + (dx / len) * reach * (horizontal || n > 2 ? 0.2 : 0))),
      labelY: Math.max(focus.y + 14, Math.min(focus.y + focus.h - 14, a.y - reach * 0.95)),
    };
  });

  const orbs: OrbTarget[] = [];
  const shared = foods.filter((f) => f.shared);
  const solo = foods.filter((f) => !f.shared);
  // The strongest overall food anchors the centre (usually a shared one).
  const centre = shared[0] ?? foods[0]!;
  orbs.push(orbFor(centre, u, cx, cy, null));
  const sharedRest = shared.filter((f) => f !== centre);
  const perp = horizontal ? Math.PI / 2 : 0;
  sharedRest.forEach((f, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    const ring = Math.floor(i / 2) + 1;
    const dist = (u * 1.55 + radiusFor(f, u)) * (0.9 + ring * 0.55);
    orbs.push(orbFor(f, u, cx + Math.cos(perp) * dist * side, cy + Math.sin(perp) * dist * side, null));
  });

  const byZone = concernIds.map(() => [] as RankedFood[]);
  for (const f of solo) {
    if (f === centre) continue;
    let zi = 0;
    concernIds.forEach((id, i) => {
      if ((f.perConcern[id] ?? 0) > (f.perConcern[concernIds[zi]!] ?? 0)) zi = i;
    });
    byZone[zi]!.push(f);
  }
  byZone.forEach((list, zi) => {
    const a = anchors[zi]!;
    const away = Math.atan2(a.y - cy, a.x - cx);
    list.forEach((f, k) => {
      const ringIdx = k < 6 ? 0 : 1;
      const inRing = ringIdx === 0 ? Math.min(6, list.length) : list.length - 6;
      const pos = ringIdx === 0 ? k : k - 6;
      const spread = ringIdx === 0 ? Math.PI * 2 : Math.PI * 1.3;
      const start = ringIdx === 0 ? away : away - spread / 2;
      const angle = start + (pos + 0.5) * (spread / Math.max(1, inRing));
      const dist = ringIdx === 0 ? (k === 0 ? 0 : u * 1.9) : u * 3.2;
      orbs.push(orbFor(f, u, a.x + Math.cos(angle) * dist, a.y + Math.sin(angle) * dist * 0.85, zi));
    });
  });
  return { orbs, zones };
}

function buildHubs(result: RankResult, orbs: OrbTarget[], index: DataIndex, centre: { x: number; y: number }, u: number) {
  const visible = result.foods.filter((f) => orbs.some((o) => o.id === f.food.id)).slice(0, 14);
  const hubs: HubTarget[] = [];
  const links: SceneLayout['links'] = [];
  const ids = result.hubNutrients.slice(0, 4);
  ids.forEach((nid, i) => {
    const nutrient = index.nutrients.get(nid);
    if (!nutrient) return;
    const linked = visible.filter((f) => f.nutrients.includes(nid) || f.food.nutrients.includes(nid)).slice(0, 6);
    if (linked.length < 2) return;
    const targets = linked.map((f) => orbs.find((o) => o.id === f.food.id)!);
    let mx = targets.reduce((s, t) => s + t.x, 0) / targets.length - centre.x;
    let my = targets.reduce((s, t) => s + t.y, 0) / targets.length - centre.y;
    if (Math.hypot(mx, my) < u * 0.8) {
      const a = -Math.PI / 4 + (i * Math.PI * 2) / Math.max(1, ids.length);
      mx = Math.cos(a);
      my = Math.sin(a);
    }
    const len = Math.hypot(mx, my) || 1;
    const dist = u * 2.55;
    hubs.push({
      id: nid,
      x: centre.x + (mx / len) * dist * 1.2,
      y: centre.y + (my / len) * dist,
      color: nutrient.color,
      label: nutrient.shortName.length <= 14 ? nutrient.shortName : nutrient.name,
      foodIds: linked.map((f) => f.food.id),
    });
    for (const f of linked) links.push({ from: `hub:${nid}`, to: f.food.id, color: nutrient.color });
  });
  return { hubs, links };
}

/** Scene for a ranked result: focal cluster, optional goal zones and the nutrient constellation. */
export function resultLayout(result: RankResult, index: DataIndex, ambientIds: string[], vp: Viewport): SceneLayout {
  const base = unitFor(vp.width, vp.height);
  // Keep the cluster inside small focus areas (phones, split screens).
  const u = Math.max(26, Math.min(base, vp.focus.w / 7.4, vp.focus.h / 6.4));
  // Show only as many orbs as comfortably fit (with labels and drift room); the list view keeps the full ranking.
  const cell = (u * 1.7 + GAP) * (u * 1.7 + GAP + LABEL_PAD * 0.6);
  const fit = Math.floor((vp.focus.w * vp.focus.h * 0.6) / cell);
  const maxShown = Math.max(8, Math.min(vp.compact ? 14 : 24, fit));
  const foods = result.foods.slice(0, maxShown);
  const centre = { x: vp.focus.x + vp.focus.w / 2, y: vp.focus.y + vp.focus.h / 2 };
  const multi = result.mode === 'concern' && result.intent.concernIds.length > 1 && foods.some((f) => f.shared);
  let orbs: OrbTarget[];
  let zones: ZoneTarget[] = [];
  if (multi) {
    ({ orbs, zones } = multiZone(foods, result.intent.concernIds.slice(0, 3), vp.focus, u, index));
  } else {
    orbs = singleZone(foods, vp.focus, u);
  }
  // Ring radii have minimums for legibility; on short screens they can poke above the focus,
  // where the header would fight the spring. Targets stay inside and collisions spread the orbs sideways.
  for (const o of orbs) {
    const pad = o.label ? LABEL_PAD : 0;
    const minX = vp.focus.x + o.r;
    const maxX = vp.focus.x + vp.focus.w - o.r;
    const minY = vp.focus.y + o.r;
    const maxY = vp.focus.y + vp.focus.h - o.r - pad;
    o.x = maxX > minX ? Math.min(maxX, Math.max(minX, o.x)) : centre.x;
    o.y = maxY > minY ? Math.min(maxY, Math.max(minY, o.y)) : centre.y;
  }
  const shownIds = new Set(orbs.map((o) => o.id));
  const ambient = ambientOrbs(
    ambientIds.filter((id) => !shownIds.has(id)),
    vp,
    u,
  );
  let hubs: HubTarget[] = [];
  let links: SceneLayout['links'] = [];
  if (!vp.compact || result.mode === 'nutrient') {
    ({ hubs, links } = buildHubs(result, orbs, index, centre, u));
  }
  if (result.mode === 'food' && orbs[0]) {
    const color = result.foods[0]?.food.image?.color ?? '#22d3ee';
    for (const o of orbs.slice(1)) if (o.role === 'secondary') links.push({ from: orbs[0].id, to: o.id, color });
  }
  return { orbs: [...ambient, ...orbs], hubs, zones, links, unit: u, center: centre };
}
