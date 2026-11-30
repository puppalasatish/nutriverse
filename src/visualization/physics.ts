/**
 * Small, stable 2D physics for the food universe: critically-damped springs
 * toward layout targets, organic drift, position-based collision resolution,
 * soft walls and exclusion zones that keep orbs off important UI text.
 * Pure functions over plain objects — renderer-agnostic and unit-tested.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Body {
  id: string;
  kind: 'food' | 'hub';
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Current radius, eased toward `tr`. */
  r: number;
  tr: number;
  tx: number;
  ty: number;
  alpha: number;
  ta: number;
  glow: number;
  tg: number;
  /** Drift amplitude in px around the target. */
  wander: number;
  phase: number;
  /** Per-body clock so hovered neighbourhoods can slow down. */
  clock: number;
  /** Extra space reserved under the orb for its label. */
  labelPad: number;
  z: number;
  /** Spring stiffness multiplier (lowered for slow idle glides). */
  k: number;
  /** Fading out; removed once invisible. */
  leaving: boolean;
}

export interface World {
  width: number;
  height: number;
  exclusions: Rect[];
  hoverId: string | null;
  reducedMotion: boolean;
}

export const PHYSICS = {
  stiffness: 7.5,
  damping: 5.0,
  maxDt: 1 / 30,
  gap: 10,
  wallMargin: 6,
  exclusionPad: 14,
  iterations: 2,
} as const;

const ease = (current: number, target: number, rate: number, dt: number) => current + (target - current) * (1 - Math.exp(-rate * dt));

export function createBody(id: string, kind: Body['kind'], x: number, y: number, seed: number): Body {
  return {
    id,
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    r: 0,
    tr: 0,
    tx: x,
    ty: y,
    alpha: 0,
    ta: 0,
    glow: 0,
    tg: 0,
    wander: 0,
    phase: (seed * 2.399963) % (Math.PI * 2),
    clock: 0,
    labelPad: 0,
    z: 0,
    k: 1,
    leaving: false,
  };
}

/** Where the body drifts to right now: target plus two slow, incommensurate sine waves. */
export function driftTarget(b: Body): { x: number; y: number } {
  const t = b.clock;
  const w = b.wander;
  return {
    x: b.tx + (Math.sin(t * 0.31 + b.phase) * 0.7 + Math.sin(t * 0.173 + b.phase * 2.1) * 0.3) * w,
    y: b.ty + (Math.cos(t * 0.27 + b.phase * 1.3) * 0.7 + Math.sin(t * 0.137 + b.phase * 0.7) * 0.3) * w,
  };
}

/** Nutrient hubs draw a small dot but carry a name pill, so they claim the pill's room in collisions. */
const HUB_COLLISION_R = 30;
const collisionR = (b: Body) => (b.kind === 'hub' ? Math.max(b.r, HUB_COLLISION_R) : b.r);

function resolveCollisions(bodies: Body[]) {
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]!;
    if (a.leaving || a.alpha < 0.04) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j]!;
      if (b.leaving || b.alpha < 0.04) continue;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      // Labels sit under orbs: separate a little more vertically.
      const pad = dy > 0 ? a.labelPad : b.labelPad;
      const min = collisionR(a) + collisionR(b) + PHYSICS.gap + pad * 0.6;
      let d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      if (d2 < 1e-4) {
        dx = Math.cos(a.phase + j) * 0.5;
        dy = Math.sin(a.phase + j) * 0.5;
        d2 = dx * dx + dy * dy;
      }
      const d = Math.sqrt(d2);
      const overlap = min - d;
      const nx = dx / d;
      const ny = dy / d;
      // Bigger (more relevant) orbs are heavier and hold their place.
      const ma = a.tr * a.tr * (a.kind === 'hub' ? 0.5 : 1) + 1;
      const mb = b.tr * b.tr * (b.kind === 'hub' ? 0.5 : 1) + 1;
      const wa = mb / (ma + mb);
      const wb = ma / (ma + mb);
      const push = overlap * 0.5;
      a.x -= nx * push * wa;
      a.y -= ny * push * wa;
      b.x += nx * push * wb;
      b.y += ny * push * wb;
      // Remove the approaching velocity component so orbs glide rather than bounce.
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        a.vx += nx * rel * wa;
        a.vy += ny * rel * wa;
        b.vx -= nx * rel * wb;
        b.vy -= ny * rel * wb;
      }
    }
  }
}

/** Pushes a body out of a rectangle (with padding), along the shortest way out. */
export function pushOutOfRect(b: Body, rect: Rect, pad: number, strength: number) {
  const r = b.r + pad;
  const cx = Math.max(rect.x, Math.min(b.x, rect.x + rect.w));
  const cy = Math.max(rect.y, Math.min(b.y, rect.y + rect.h));
  let dx = b.x - cx;
  let dy = b.y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return;
  if (d2 < 1e-6) {
    // Centre is inside the rect: leave through the nearest edge.
    const left = b.x - rect.x;
    const right = rect.x + rect.w - b.x;
    const top = b.y - rect.y;
    const bottom = rect.y + rect.h - b.y;
    const m = Math.min(left, right, top, bottom);
    if (m === left) b.x -= (left + r) * strength;
    else if (m === right) b.x += (right + r) * strength;
    else if (m === top) b.y -= (top + r) * strength;
    else b.y += (bottom + r) * strength;
    return;
  }
  const d = Math.sqrt(d2);
  dx /= d;
  dy /= d;
  b.x += dx * (r - d) * strength;
  b.y += dy * (r - d) * strength;
}

/** Advances the simulation. `dt` is in seconds and clamped for stability. */
export function step(bodies: Body[], world: World, dtRaw: number): void {
  const dt = Math.min(Math.max(dtRaw, 0), PHYSICS.maxDt);
  if (dt === 0) return;
  const hovered = world.hoverId ? bodies.find((b) => b.id === world.hoverId) : undefined;

  for (const b of bodies) {
    b.r = ease(b.r, b.tr, 6, dt);
    b.alpha = ease(b.alpha, b.ta, b.leaving ? 5 : 3.5, dt);
    b.glow = ease(b.glow, b.tg, 4, dt);

    if (world.reducedMotion) {
      // No drift and no travel: settle in place, only opacity/size ease.
      b.x = b.tx;
      b.y = b.ty;
      b.vx = 0;
      b.vy = 0;
      continue;
    }

    // Hovering an orb calms its neighbourhood so it is easy to read and click.
    let timeScale = 1;
    if (hovered) {
      const d = Math.hypot(b.x - hovered.x, b.y - hovered.y);
      timeScale = d < hovered.r * 4 ? 0.25 + 0.75 * Math.min(1, d / (hovered.r * 4)) : 1;
      if (b === hovered) timeScale = 0.05;
    }
    b.clock += dt * timeScale;
    const goal = driftTarget(b);
    const ax = PHYSICS.stiffness * b.k * (goal.x - b.x) - PHYSICS.damping * b.vx;
    const ay = PHYSICS.stiffness * b.k * (goal.y - b.y) - PHYSICS.damping * b.vy;
    b.vx += ax * dt;
    b.vy += ay * dt;
    if (hovered && timeScale < 1) {
      b.vx *= 0.9 + 0.1 * timeScale;
      b.vy *= 0.9 + 0.1 * timeScale;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }

  if (!world.reducedMotion) {
    for (let k = 0; k < PHYSICS.iterations; k++) resolveCollisions(bodies);
  }

  const m = PHYSICS.wallMargin;
  for (const b of bodies) {
    if (b.leaving) continue;
    // Only settled orbs are kept off UI panels. One still travelling (e.g. an idle orb that started
    // under the dock) passes beneath them; pushing it out through the nearest edge could pin it
    // against the spring, hiding a top match behind a panel.
    const travelling = Math.hypot(b.tx - b.x, b.ty - b.y) > Math.max(b.r * 1.2, 60);
    if (b.alpha > 0.2 && !travelling) {
      for (const rect of world.exclusions) pushOutOfRect(b, rect, PHYSICS.exclusionPad, 0.35);
    }
    // Soft walls: orbs may graze the edge but never escape the viewport.
    const r = b.r;
    const minX = r + m;
    const maxX = world.width - r - m;
    const minY = r + m;
    const maxY = world.height - r - b.labelPad - m;
    if (maxX > minX) {
      if (b.x < minX) {
        b.x += (minX - b.x) * 0.5;
        b.vx = Math.abs(b.vx) * 0.3;
      } else if (b.x > maxX) {
        b.x -= (b.x - maxX) * 0.5;
        b.vx = -Math.abs(b.vx) * 0.3;
      }
    }
    if (maxY > minY) {
      if (b.y < minY) {
        b.y += (minY - b.y) * 0.5;
        b.vy = Math.abs(b.vy) * 0.3;
      } else if (b.y > maxY) {
        b.y -= (b.y - maxY) * 0.5;
        b.vy = -Math.abs(b.vy) * 0.3;
      }
    }
  }
}

/** Resolve target overlaps before displaying a reduced-motion scene, without animating the relaxation. */
export function settleStatic(bodies: Body[], world: World): void {
  const originals = bodies.filter((b) => !b.leaving && b.ta >= 0.04);
  const settled = originals.map((b) => ({
    ...b, x: b.tx, y: b.ty, r: b.tr, alpha: b.ta, vx: 0, vy: 0, k: 0, wander: 0,
  }));
  // Static packing needs hard boundaries, not the animated path's travel bypass or soft walls.
  for (let i = 0; i < 240; i++) {
    resolveCollisions(settled);
    for (const b of settled) {
      for (const rect of world.exclusions) pushOutOfRect(b, rect, PHYSICS.exclusionPad, 1);
      const min = b.r + PHYSICS.wallMargin;
      const maxX = world.width - min;
      const maxY = world.height - min - b.labelPad;
      if (maxX > min) b.x = Math.max(min, Math.min(maxX, b.x));
      if (maxY > min) b.y = Math.max(min, Math.min(maxY, b.y));
    }
  }
  originals.forEach((b, i) => {
    b.x = b.tx = settled[i]!.x;
    b.y = b.ty = settled[i]!.y;
    b.vx = b.vy = 0;
  });
}

/** True once the body has faded out and can be dropped. */
export const isGone = (b: Body) => b.leaving && b.alpha < 0.02;
