import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { DataIndex } from '../data/dataIndex.ts';
import { foodArtwork } from '../data/foodArtwork.ts';
import type { Food } from '../data/schema.ts';
import type { RankResult, RankedFood } from '../ranking/rankFoods.ts';
import { idleCount, idleLayout, resultLayout, type OrbTarget, type SceneLayout, type Viewport } from '../visualization/layout.ts';
import type { Rect } from '../visualization/physics.ts';
import type { RendererKind } from '../visualization/renderer.ts';
import { Universe, type UniverseStats } from '../visualization/universe.ts';

export type SceneKind = 'idle' | 'results' | 'calm';

export const SHARED_NOTE = 'Shown prominently because this food appears in both selected wellness goals.';

interface FoodUniverseProps {
  index: DataIndex;
  scene: SceneKind;
  result: RankResult | null;
  /** Foods to glow in the idle sky while the user is still typing. */
  highlightIds: string[];
  selectedId: string | null;
  thinking: boolean;
  reducedMotion: boolean;
  /** Changes whenever the panels around the universe move, so the free space is re-measured. */
  layoutKey: string;
  rendererPreference?: 'auto' | RendererKind;
  onSelect: (id: string) => void;
  onStats?: (stats: UniverseStats) => void;
}

const round = (r: Rect): Rect => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });

/** Reads the free area around every UI surface tagged with `data-exclude="top|right|bottom|left|center"`. */
function measure(host: HTMLElement): Viewport {
  const width = host.clientWidth || window.innerWidth;
  const height = host.clientHeight || window.innerHeight;
  const base = host.getBoundingClientRect();
  const exclusions: Rect[] = [];
  let top = 0;
  let right = width;
  let bottom = height;
  let left = 0;
  for (const el of document.querySelectorAll<HTMLElement>('[data-exclude]')) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const rect = round({ x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height });
    exclusions.push(rect);
    const side = el.dataset.exclude;
    if (side === 'top') top = Math.max(top, rect.y + rect.h);
    else if (side === 'right') right = Math.min(right, rect.x);
    else if (side === 'bottom') bottom = Math.min(bottom, rect.y);
    else if (side === 'left') left = Math.max(left, rect.x + rect.w);
  }
  const pad = 14;
  const focus = round({
    x: left + pad,
    y: top + pad,
    w: Math.max(180, right - left - pad * 2),
    h: Math.max(180, bottom - top - pad * 2),
  });
  return { width: Math.round(width), height: Math.round(height), focus, exclusions, compact: width < 760 };
}

const sameViewport = (a: Viewport | null, b: Viewport) => a !== null && JSON.stringify(a) === JSON.stringify(b);

/** Approximate rendered width of an orb's name pill, so the engine can keep it on screen without measuring the DOM each frame. */
const labelWidth = (name: string, primary: boolean) => Math.min(180, Math.round(name.length * (primary ? 7.8 : 7) + (primary ? 28 : 24)));

/** Featured foods first, then the rest by data confidence — a stable, colourful idle sky. */
function idleOrder(index: DataIndex): string[] {
  const foods = [...index.data.foods].filter((f) => f.image);
  const featured = foods.filter((f) => f.featured);
  const rest = foods.filter((f) => !f.featured).sort((a, b) => b.datasetConfidence - a.datasetConfidence);
  // Interleave groups so neighbours look different.
  const byGroup = new Map<string, Food[]>();
  for (const f of featured) byGroup.set(f.group, [...(byGroup.get(f.group) ?? []), f]);
  const mixed: Food[] = [];
  while (mixed.length < featured.length) {
    for (const list of byGroup.values()) {
      const next = list.shift();
      if (next) mixed.push(next);
    }
  }
  return [...mixed, ...rest].map((f) => f.id);
}

/** Brightens the foods the user is describing without reshuffling the whole sky. */
function withHighlights(base: SceneLayout, ids: string[]): SceneLayout {
  if (!ids.length) return base;
  const want = ids.slice(0, 6);
  const wanted = new Set(want);
  const orbs: OrbTarget[] = base.orbs.map((o) => ({ ...o }));
  const present = new Set(orbs.map((o) => o.id));
  let slot = orbs.length - 1;
  for (const id of want) {
    if (present.has(id)) continue;
    while (slot >= 0 && wanted.has(orbs[slot]!.id)) slot--;
    if (slot < 0) break;
    orbs[slot] = { ...orbs[slot]!, id };
    slot--;
  }
  for (const o of orbs) {
    if (wanted.has(o.id)) {
      o.alpha = 1;
      o.glow = 1;
      o.label = true;
      o.r = Math.max(o.r, base.unit * 0.95);
      o.z = 2;
    } else {
      o.alpha *= 0.5;
      o.glow *= 0.4;
    }
  }
  return { ...base, orbs };
}

export function FoodUniverse({
  index,
  scene,
  result,
  highlightIds,
  selectedId,
  thinking,
  reducedMotion,
  layoutKey,
  rendererPreference = 'auto',
  onSelect,
  onStats,
}: FoodUniverseProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [universe] = useState(
    () =>
      new Universe({
        colorFor: (id) => index.foods.get(id)?.image?.color ?? '#4ade80',
        imageFor: (id, size) => {
          const food = index.foods.get(id);
          return food ? foodArtwork(food, size) : null;
        },
        nutrientsFor: (id) => index.foods.get(id)?.nutrients ?? [],
      }),
  );
  const [kind, setKind] = useState<RendererKind | null>(null);
  const [vp, setVp] = useState<Viewport | null>(null);
  const [hover, setHover] = useState<{ id: string; below: boolean } | null>(null);
  const bind = (id: string) => universe.refFor(id);

  useEffect(() => {
    const host = canvasRef.current;
    if (!host) return;
    let alive = true;
    void universe
      .mount(host, host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight, rendererPreference)
      .then((k) => {
        if (alive) setKind(k);
      });
    return () => {
      alive = false;
      universe.unmount();
    };
  }, [universe, rendererPreference]);

  useEffect(() => universe.setStatsListener(onStats ?? null), [universe, onStats]);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const next = measure(host);
        universe.resize(next.width, next.height);
        setVp((prev) => (sameViewport(prev, next) ? prev : next));
      });
    };
    update();
    // Panels fade/slide in; measure again once they have settled.
    const settle = setTimeout(update, 450);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    ro?.observe(host);
    for (const el of document.querySelectorAll('[data-exclude]')) ro?.observe(el);
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(settle);
      ro?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [layoutKey, universe]);

  const order = useMemo(() => idleOrder(index), [index]);
  const baseIdle = useMemo(() => (vp ? idleLayout(order.slice(0, idleCount(vp)), vp) : null), [vp, order]);
  const shown = scene === 'results' && result !== null && result.foods.length > 0 ? result : null;
  const showResults = shown !== null;

  const layout = useMemo<SceneLayout | null>(() => {
    if (!vp || !baseIdle) return null;
    if (shown) {
      const ambient = baseIdle.orbs.map((o) => o.id).slice(0, vp.compact ? 8 : 18);
      return resultLayout(shown, index, ambient, vp);
    }
    if (scene === 'calm') {
      return { ...baseIdle, orbs: baseIdle.orbs.map((o) => ({ ...o, alpha: o.alpha * 0.2, glow: 0, label: false })) };
    }
    return withHighlights(baseIdle, highlightIds);
  }, [vp, baseIdle, shown, index, scene, highlightIds]);

  useEffect(() => {
    if (layout && vp) universe.setScene(layout, showResults ? 'results' : 'idle', vp.exclusions);
  }, [layout, vp, showResults, universe]);

  useEffect(() => universe.setReducedMotion(reducedMotion), [universe, reducedMotion]);
  useEffect(() => universe.setSelected(selectedId), [universe, selectedId]);
  useEffect(() => universe.setThinking(thinking), [universe, thinking]);

  const ranked = useMemo(() => new Map<string, RankedFood>((shown?.foods ?? []).map((f) => [f.food.id, f])), [shown]);
  const interactive = scene !== 'calm' && layout !== null;
  const orbs = useMemo(() => {
    if (!layout) return [];
    const list = layout.orbs.filter((o) => o.role !== 'ambient');
    return showResults ? list.sort((a, b) => (ranked.get(a.id)?.rank ?? 99) - (ranked.get(b.id)?.rank ?? 99)) : list;
  }, [layout, showResults, ranked]);

  const startHover = (id: string) => {
    const pos = universe.positionOf(id);
    universe.setHover(id);
    setHover({ id, below: pos ? pos.y - pos.r < 190 : false });
  };
  const endHover = (id: string) => {
    universe.setHover(null);
    setHover((h) => (h?.id === id ? null : h));
  };

  return (
    <div ref={hostRef} className={`universe universe--${scene}`} data-renderer={kind ?? 'pending'} data-testid="universe">
      <div ref={canvasRef} className="universe__stage" aria-hidden="true" />
      {interactive && (
        <div className="universe__overlay">
          {layout.zones.map((z) => (
            <div key={z.id} className="zone-label" style={{ left: z.labelX, top: z.labelY, '--c': z.color } as CSSProperties} aria-hidden="true">
              <span className="zone-label__icon">{z.icon}</span>
              {z.label}
            </div>
          ))}
          {layout.hubs.map((h) => (
            <div key={h.id} ref={bind(`hub:${h.id}`)} className="hub-label" data-lw={labelWidth(h.label, false) + 12} style={{ '--c': h.color } as CSSProperties} aria-hidden="true">
              <span>{h.label}</span>
            </div>
          ))}
          <ul className="orb-list" aria-label={showResults ? 'Foods, best match first' : 'Explore foods'}>
            {orbs.map((o) => {
              const food = index.foods.get(o.id);
              if (!food) return null;
              const rf = ranked.get(o.id);
              const reason = rf?.reasons[0]?.text ?? food.tagline;
              const isHover = hover?.id === o.id;
              const label = rf
                ? `${food.name}, match ${rf.rank + 1}${rf.shared ? ', in both goals' : ''}. ${reason}`
                : `${food.name}. ${food.tagline}`;
              return (
                <li
                  key={o.id}
                  ref={bind(o.id)}
                  className={`orb orb--${o.role}${o.shared ? ' orb--shared' : ''}${isHover ? ' is-hover' : ''}${selectedId === o.id ? ' is-selected' : ''}`}
                  data-food={o.id}
                  data-lw={o.label || isHover ? labelWidth(food.name, o.role === 'primary') : undefined}
                >
                  <button
                    type="button"
                    className="orb__hit"
                    aria-label={label}
                    onClick={() => onSelect(o.id)}
                    onPointerEnter={() => startHover(o.id)}
                    onPointerLeave={() => endHover(o.id)}
                    onFocus={() => startHover(o.id)}
                    onBlur={() => endHover(o.id)}
                  >
                    {kind === 'dom' && (
                      <img className="orb__img" src={foodArtwork(food, o.r > 70 ? 384 : 192)} alt="" loading="lazy" decoding="async" />
                    )}
                  </button>
                  {(o.label || isHover) && (
                    <span className="orb__label" aria-hidden="true">
                      {food.name}
                    </span>
                  )}
                  {isHover && (
                    <div className={`orb-card${hover.below ? ' orb-card--below' : ''}`} aria-hidden="true">
                      <p className="orb-card__name">
                        {food.name}
                        {food.localNames[0] && <span> · {food.localNames[0]}</span>}
                      </p>
                      <p className="orb-card__reason">{reason}</p>
                      {rf?.shared && <p className="orb-card__shared">{SHARED_NOTE}</p>}
                      <p className="orb-card__hint">Click for details</p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
