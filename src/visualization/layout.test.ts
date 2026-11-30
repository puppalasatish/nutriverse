import { describe, expect, it } from 'vitest';
import { index, search } from '../test/fixtures.ts';
import { idleCount, idleLayout, resultLayout, unitFor, type Viewport } from './layout.ts';
import { createBody, pushOutOfRect, settleStatic, step, type Body, type Rect, type World } from './physics.ts';
import { edgeShift } from './universe.ts';

const hero: Rect = { x: 560, y: 300, w: 800, h: 360 };
const desktop: Viewport = {
  width: 1920,
  height: 1080,
  focus: { x: 20, y: 160, w: 1460, h: 820 },
  exclusions: [{ x: 0, y: 0, w: 1920, h: 64 }, hero],
  compact: false,
};
const overlapsRect = (x: number, y: number, r: number, rect: Rect) => {
  const cx = Math.max(rect.x, Math.min(x, rect.x + rect.w));
  const cy = Math.max(rect.y, Math.min(y, rect.y + rect.h));
  return (x - cx) ** 2 + (y - cy) ** 2 < r * r;
};

describe('scene layout', () => {
  it('sizes orbs to the viewport within the spec clamp', () => {
    expect(unitFor(1920, 1080)).toBeCloseTo(80);
    expect(unitFor(375, 667)).toBe(34);
  });

  it('spreads the idle sky without covering the search hero', () => {
    const ids = index.data.foods.map((f) => f.id).slice(0, idleCount(desktop));
    const layout = idleLayout(ids, desktop);
    expect(layout.orbs.length).toBeGreaterThanOrEqual(16);
    for (const o of layout.orbs) expect(overlapsRect(o.x, o.y, o.r * 0.9, hero), o.id).toBe(false);
    expect(idleLayout(ids, desktop)).toEqual(layout);
  });

  it('puts the best match at the centre, biggest and brightest', () => {
    const { result } = search('foods rich in iron');
    const layout = resultLayout(result, index, [], { ...desktop, exclusions: [{ x: 0, y: 0, w: 1920, h: 150 }] });
    const best = layout.orbs.find((o) => o.id === result.foods[0]!.food.id)!;
    const others = layout.orbs.filter((o) => o.role !== 'ambient' && o !== best);
    expect(best.role).toBe('primary');
    expect(Math.max(...others.map((o) => o.r))).toBeLessThanOrEqual(best.r);
    const dist = (o: { x: number; y: number }) => Math.hypot(o.x - layout.center.x, o.y - layout.center.y);
    expect(dist(best)).toBeLessThan(Math.min(...others.map(dist)) + 1);
  });

  it('draws two zones and marks shared foods for multi-goal queries', () => {
    const { result } = search('i cant sleep and feel stressed');
    const layout = resultLayout(result, index, [], desktop);
    expect(layout.zones).toHaveLength(2);
    expect(layout.orbs.some((o) => o.shared)).toBe(true);
  });

  it('keeps every result orb inside a short focus area', () => {
    const { result } = search('foods rich in iron');
    const focus: Rect = { x: 20, y: 300, w: 1460, h: 420 };
    const layout = resultLayout(result, index, [], { ...desktop, focus });
    const shown = layout.orbs.filter((o) => o.role !== 'ambient');
    expect(shown.length).toBeGreaterThan(8);
    for (const o of shown) {
      expect(o.y - o.r, o.id).toBeGreaterThanOrEqual(focus.y);
      expect(o.y + o.r, o.id).toBeLessThanOrEqual(focus.y + focus.h);
    }
  });

  it('nudges name pills of edge orbs back inside the viewport', () => {
    expect(edgeShift(20, 60, 390)).toBe(48);
    expect(edgeShift(380, 60, 390)).toBe(-58);
    expect(edgeShift(195, 60, 390)).toBe(0);
    expect(edgeShift(20, 300, 390)).toBe(0);
  });
});

describe('physics', () => {
  const world: World = { width: 1200, height: 800, exclusions: [], hoverId: null, reducedMotion: false };
  const body = (id: string, x: number, y: number, r = 40): Body => {
    const b = createBody(id, 'food', x, y, 1);
    b.r = b.tr = r;
    b.alpha = b.ta = 1;
    return b;
  };

  it('settles bodies on their targets', () => {
    const b = body('a', 100, 100);
    b.tx = 600;
    b.ty = 400;
    for (let i = 0; i < 400; i++) step([b], world, 1 / 60);
    expect(Math.hypot(b.x - 600, b.y - 400)).toBeLessThan(2);
  });

  it('separates overlapping orbs and keeps them in the viewport', () => {
    const bodies = [body('a', 600, 400), body('b', 610, 400), body('c', 1190, 790)];
    for (const b of bodies) [b.tx, b.ty] = [b.x, b.y];
    for (let i = 0; i < 240; i++) step(bodies, world, 1 / 60);
    expect(Math.hypot(bodies[0]!.x - bodies[1]!.x, bodies[0]!.y - bodies[1]!.y)).toBeGreaterThan(70);
    for (const b of bodies) {
      expect(b.x).toBeGreaterThanOrEqual(b.r);
      expect(b.x).toBeLessThanOrEqual(world.width - b.r);
      expect(b.y).toBeLessThanOrEqual(world.height - b.r);
    }
  });

  it('pushes orbs out of UI exclusion zones', () => {
    const b = body('a', 500, 500);
    pushOutOfRect(b, { x: 450, y: 450, w: 100, h: 100 }, 10, 1);
    expect(overlapsRect(b.x, b.y, b.r, { x: 450, y: 450, w: 100, h: 100 })).toBe(false);
  });

  it('lets an orb that starts under a panel travel out to its target', () => {
    const b = body('a', 1150, 300);
    b.tx = 400;
    b.ty = 300;
    const docked = { ...world, exclusions: [{ x: 1000, y: 0, w: 200, h: 800 }] };
    for (let i = 0; i < 600; i++) step([b], docked, 1 / 60);
    expect(Math.hypot(b.x - 400, b.y - 300)).toBeLessThan(30);
  });

  it('does not move anything with reduced motion', () => {
    const b = body('a', 100, 100);
    b.tx = 300;
    step([b], { ...world, reducedMotion: true }, 1 / 60);
    expect(b.x).toBe(300);
    expect(b.vx).toBe(0);
  });

  it('separates clamped multi-goal targets before displaying a static scene', () => {
    const vp: Viewport = {
      width: 768, height: 1024, compact: false,
      focus: { x: 20, y: 266, w: 728, h: 500 },
      exclusions: [
        { x: 0, y: 0, w: 768, h: 64 }, { x: 20, y: 70, w: 728, h: 182 },
        { x: 0, y: 852, w: 768, h: 172 }, { x: 84, y: 780, w: 601, h: 52 },
      ],
    };
    const layout = resultLayout(search('tired and constipated').result, index, [], vp);
    const bodies = layout.orbs.map((o, i) => ({
      ...createBody(o.id, 'food', o.x, o.y, i), r: o.r, tr: o.r, ta: o.alpha, alpha: o.alpha, labelPad: 26,
    }));
    for (const [i, h] of layout.hubs.entries()) {
      bodies.push({ ...createBody(`hub:${h.id}`, 'hub', h.x, h.y, i), r: 6, tr: 6, ta: 1, alpha: 1, labelPad: 18 });
    }
    const reduced = { ...world, width: vp.width, height: vp.height, exclusions: vp.exclusions, reducedMotion: true };
    settleStatic(bodies, reduced);
    for (const [i, a] of bodies.entries()) {
      for (const b of bodies.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id}/${b.id}`).toBeGreaterThan(a.r + b.r);
      for (const rect of vp.exclusions) expect(overlapsRect(a.x, a.y, a.r, rect), a.id).toBe(false);
    }
    const positions = bodies.map((b) => ({ x: b.x, y: b.y }));
    for (let i = 0; i < 120; i++) step(bodies, reduced, 1 / 60);
    bodies.forEach((b, i) => {
      expect(b.x).toBeCloseTo(positions[i]!.x, 4);
      expect(b.y).toBeCloseTo(positions[i]!.y, 4);
    });
  });

  it('clamps huge frame gaps (tab switches) for stability', () => {
    const b = body('a', 100, 100);
    b.tx = 900;
    step([b], world, 5);
    expect(b.x).toBeLessThan(200);
  });
});
