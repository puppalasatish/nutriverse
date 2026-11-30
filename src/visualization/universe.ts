import { LABEL_PAD, type OrbRole, type SceneLayout } from './layout.ts';
import { createBody, isGone, settleStatic, step, type Body, type Rect, type World } from './physics.ts';
import type { GlowVisual, LinkVisual, OrbVisual, RenderFrame, Renderer, RendererKind, RippleVisual } from './renderer.ts';
import { loadImage, makeOrbCanvas, makePlaceholderOrb } from './textures.ts';

export interface UniverseDeps {
  colorFor(id: string): string;
  /** Photo URL closest to `size` px, or null when the food has no photo. */
  imageFor(id: string, size: number): string | null;
  nutrientsFor(id: string): string[];
}

export interface UniverseStats {
  renderer: RendererKind;
  fps: number;
  orbs: number;
  quality: 'high' | 'low';
}

interface Meta {
  role: OrbRole;
  shared: boolean;
  color: string;
}

const HUB_PREFIX = 'hub:';
const RIPPLE_SECONDS = 1.5;
const EDGE = 8;

/** Horizontal offset that keeps a centred element of half-width `half` inside [EDGE, width - EDGE]. */
export function edgeShift(x: number, half: number, width: number): number {
  if (half <= 0 || half * 2 > width - EDGE * 2) return 0;
  if (x - half < EDGE) return Math.round(EDGE - (x - half));
  if (x + half > width - EDGE) return Math.round(width - EDGE - (x + half));
  return 0;
}

function hasWebGl(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

function has2d(): boolean {
  try {
    return Boolean(document.createElement('canvas').getContext('2d'));
  } catch {
    return false;
  }
}

/**
 * Runs the food universe: owns the bodies, steps physics every animation frame,
 * hands a frame description to the renderer and keeps the accessible DOM
 * overlay (buttons + labels) glued to the orbs.
 */
export class Universe {
  kind: RendererKind = 'dom';
  private renderer: Renderer | null = null;
  private readonly bodies = new Map<string, Body>();
  private list: Body[] = [];
  private readonly meta = new Map<string, Meta>();
  private readonly elements = new Map<string, HTMLElement>();
  private readonly lastR = new Map<string, number>();
  private readonly lastLx = new Map<string, number>();
  private readonly occluded = new Map<string, boolean>();
  private readonly artSize = new Map<string, number>();
  private layout: SceneLayout | null = null;
  private mode: 'idle' | 'results' = 'idle';
  private world: World = { width: 0, height: 0, exclusions: [], hoverId: null, reducedMotion: false };
  private time = 0;
  private last = 0;
  private raf = 0;
  private running = false;
  /** Bumped on every mount/unmount so late async work from an old mount is dropped. */
  private generation = 0;
  private host: HTMLElement | null = null;
  private selectedId: string | null = null;
  private thinking = false;
  private ripples: { x: number; y: number; start: number; color: string }[] = [];
  private idlePairs: [string, string][] = [];
  private nextShuffle = 10;
  private quality: 'high' | 'low' = 'high';
  private slowSeconds = 0;
  private fpsFrames = 0;
  private fpsTime = 0;
  private fps = 0;
  private onStats: ((s: UniverseStats) => void) | null = null;
  private readonly binders = new Map<string, (el: HTMLElement | null) => void>();

  constructor(private readonly deps: UniverseDeps) {}

  /** Mounts into `host` with the best available renderer: PixiJS (WebGPU/WebGL) → Canvas2D → plain DOM. */
  async mount(host: HTMLElement, width: number, height: number, prefer: 'auto' | RendererKind = 'auto'): Promise<RendererKind> {
    this.unmount();
    const gen = ++this.generation;
    this.host = host;
    this.world.width = width;
    this.world.height = height;
    let renderer: Renderer | null = null;
    const tryPixi = prefer === 'auto' || prefer === 'webgl' || prefer === 'webgpu';
    const gpuPreference = prefer === 'webgl' ? 'webgl' : prefer === 'webgpu' || 'gpu' in navigator ? 'webgpu' : 'webgl';
    if (tryPixi && (hasWebGl() || gpuPreference === 'webgpu')) {
      try {
        const { PixiRenderer } = await import('./pixiRenderer.ts');
        if (gen !== this.generation) return 'dom';
        renderer = await PixiRenderer.create(host, width, height, gpuPreference);
      } catch (err) {
        console.warn('[universe] GPU renderer failed, falling back to Canvas2D', err);
        renderer = null;
      }
    }
    if (gen !== this.generation) {
      renderer?.destroy();
      return 'dom';
    }
    if (!renderer && prefer !== 'dom' && has2d()) {
      try {
        const { CanvasRenderer } = await import('./canvasRenderer.ts');
        if (gen !== this.generation) return 'dom';
        renderer = CanvasRenderer.create(host, width, height);
      } catch {
        renderer = null;
      }
    }
    if (gen !== this.generation) {
      renderer?.destroy();
      return 'dom';
    }
    this.renderer = renderer;
    this.kind = renderer?.kind ?? 'dom';
    if (this.host && (this.host.clientWidth !== width || this.host.clientHeight !== height) && this.host.clientWidth > 0) {
      this.resize(this.host.clientWidth, this.host.clientHeight);
    }
    renderer?.resize(this.world.width, this.world.height);
    for (const id of this.bodies.keys()) if (!id.startsWith(HUB_PREFIX)) this.ensureArt(id);
    this.start();
    return this.kind;
  }

  bindElement(id: string, el: HTMLElement | null) {
    if (el) this.elements.set(id, el);
    else this.elements.delete(id);
    this.lastR.delete(id);
    this.lastLx.delete(id);
    this.occluded.delete(id);
  }

  /** A stable ref callback per id, so React does not rebind DOM nodes every render. */
  refFor(id: string): (el: HTMLElement | null) => void {
    let fn = this.binders.get(id);
    if (!fn) {
      fn = (el) => this.bindElement(id, el);
      this.binders.set(id, fn);
    }
    return fn;
  }

  setStatsListener(listener: ((s: UniverseStats) => void) | null) {
    this.onStats = listener;
  }

  setReducedMotion(reduced: boolean) {
    if (this.world.reducedMotion === reduced) return;
    this.world.reducedMotion = reduced;
    if (this.layout) this.setScene(this.layout, this.mode, this.world.exclusions);
  }

  setHover(id: string | null) {
    this.world.hoverId = id;
  }

  setSelected(id: string | null) {
    this.selectedId = id;
  }

  setThinking(thinking: boolean) {
    this.thinking = thinking;
  }

  resize(width: number, height: number) {
    if (width === this.world.width && height === this.world.height) return;
    this.world.width = width;
    this.world.height = height;
    this.renderer?.resize(width, height);
  }

  /** Moves every orb toward its new target. New foods drift in; departing ones fade out. */
  setScene(layout: SceneLayout, mode: 'idle' | 'results', exclusions: Rect[]) {
    const first = this.bodies.size === 0;
    const prevMode = this.mode;
    this.layout = layout;
    this.mode = mode;
    this.world.exclusions = exclusions;
    const { center, unit } = layout;
    const keep = new Set<string>();
    let seed = this.bodies.size + 1;

    for (const o of layout.orbs) {
      keep.add(o.id);
      let b = this.bodies.get(o.id);
      if (!b || b.leaving) {
        if (!b) {
          const dx = o.x - center.x;
          const dy = o.y - center.y;
          const len = Math.hypot(dx, dy) || 1;
          const off = first ? unit * 0.6 : unit * 4;
          b = createBody(o.id, 'food', o.x + (dx / len) * off, o.y + (dy / len) * off, seed++);
          this.bodies.set(o.id, b);
        }
        b.leaving = false;
      }
      b.tx = o.x;
      b.ty = o.y;
      b.tr = o.r;
      b.ta = o.alpha;
      b.tg = o.glow;
      b.wander = o.wander;
      b.z = o.z;
      b.k = 1;
      b.labelPad = o.label ? LABEL_PAD : 0;
      this.meta.set(o.id, { role: o.role, shared: o.shared, color: this.deps.colorFor(o.id) });
      this.ensureArt(o.id);
    }

    for (const h of layout.hubs) {
      const id = HUB_PREFIX + h.id;
      keep.add(id);
      let b = this.bodies.get(id);
      if (!b) {
        b = createBody(id, 'hub', center.x, center.y, seed++);
        this.bodies.set(id, b);
      }
      Object.assign(b, { tx: h.x, ty: h.y, tr: 6, ta: 1, tg: 1, wander: 4, z: 5, k: 1, labelPad: 18, leaving: false });
      this.meta.set(id, { role: 'secondary', shared: false, color: h.color });
    }

    for (const b of this.bodies.values()) {
      if (keep.has(b.id)) continue;
      const dx = b.x - center.x;
      const dy = b.y - center.y;
      const len = Math.hypot(dx, dy) || 1;
      b.leaving = true;
      b.ta = 0;
      b.tr = b.tr * 0.6;
      b.tx = b.x + (dx / len) * unit * 3;
      b.ty = b.y + (dy / len) * unit * 3;
    }
    this.list = [...this.bodies.values()];
    if (this.world.reducedMotion) settleStatic(this.list, this.world);

    if (mode === 'idle') this.idlePairs = this.computeIdlePairs(layout);
    if (mode === 'results' && !this.world.reducedMotion) {
      this.ripples.push({ x: center.x, y: center.y, start: this.time, color: '#22d3ee' });
      if (prevMode === 'results') this.ripples.push({ x: center.x, y: center.y, start: this.time + 0.18, color: '#4ade80' });
    }
  }

  private computeIdlePairs(layout: SceneLayout): [string, string][] {
    const ids = layout.orbs.map((o) => o.id);
    const pairs: [string, string][] = [];
    for (let i = 0; i < ids.length; i++) {
      const a = new Set(this.deps.nutrientsFor(ids[i]!));
      for (let j = i + 1; j < ids.length; j++) {
        const shared = this.deps.nutrientsFor(ids[j]!).filter((n) => a.has(n)).length;
        if (shared >= 2) pairs.push([ids[i]!, ids[j]!]);
      }
    }
    return pairs.slice(0, 60);
  }

  /** Loads (or upgrades) the orb artwork to suit the current on-screen size. */
  private ensureArt(id: string) {
    if (!this.renderer) return;
    const b = this.bodies.get(id);
    const meta = this.meta.get(id);
    if (!b || !meta) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = b.tr * 2 * dpr;
    const size = px > 300 ? 512 : px > 140 ? 256 : 128;
    const have = this.artSize.get(id) ?? 0;
    if (have >= size) return;
    if (!have) {
      const ph = makePlaceholderOrb(128, meta.color);
      if (ph) this.renderer.setArtwork(id, ph);
      this.artSize.set(id, 1);
    }
    const url = this.deps.imageFor(id, size === 512 ? 768 : size === 256 ? 384 : 192);
    if (!url) return;
    this.artSize.set(id, size);
    const gen = this.generation;
    loadImage(url)
      .then((img) => {
        if (gen !== this.generation || !this.renderer || (this.artSize.get(id) ?? 0) > size) return;
        const art = makeOrbCanvas(img, size, meta.color);
        if (art) this.renderer.setArtwork(id, art);
      })
      .catch(() => this.artSize.set(id, 1));
  }

  private start() {
    if (this.running || !this.host) return;
    this.running = true;
    this.last = 0;
    this.raf = requestAnimationFrame(this.tick);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  private onVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(this.raf);
      this.running = false;
    } else if (this.host && !this.running) {
      this.running = true;
      this.last = 0;
      this.raf = requestAnimationFrame(this.tick);
    }
  };

  /** Idle only: every few seconds two similar orbs slowly trade places, so the sky keeps moving. */
  private shuffle() {
    if (this.mode !== 'idle' || this.world.reducedMotion || this.time < this.nextShuffle) return;
    this.nextShuffle = this.time + 7 + Math.random() * 5;
    const pool = this.list.filter((b) => b.kind === 'food' && !b.leaving);
    if (pool.length < 4) return;
    const a = pool[Math.floor(Math.random() * pool.length)]!;
    const candidates = pool.filter((b) => b !== a && Math.abs(b.tr - a.tr) < a.tr * 0.3 && b.labelPad === a.labelPad);
    const b = candidates[Math.floor(Math.random() * candidates.length)];
    if (!b) return;
    [a.tx, b.tx] = [b.tx, a.tx];
    [a.ty, b.ty] = [b.ty, a.ty];
    a.k = b.k = 0.1;
  }

  private trackPerformance(dt: number) {
    if (dt <= 0) return;
    this.fpsFrames++;
    this.fpsTime += dt;
    if (dt > 1 / 38) this.slowSeconds += dt;
    else this.slowSeconds = Math.max(0, this.slowSeconds - dt * 0.5);
    if (this.quality === 'high' && this.slowSeconds > 3) this.quality = 'low';
    if (this.fpsTime >= 1) {
      this.fps = Math.round(this.fpsFrames / this.fpsTime);
      this.fpsFrames = 0;
      this.fpsTime = 0;
      this.onStats?.({ renderer: this.kind, fps: this.fps, orbs: this.list.filter((b) => b.kind === 'food' && !b.leaving).length, quality: this.quality });
    }
  }

  private tick = (now: number) => {
    if (!this.running) return;
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    this.time += dt;
    this.trackPerformance(dt);
    this.shuffle();
    step(this.list, this.world, dt);
    if (this.list.some(isGone)) {
      for (const b of this.list) {
        if (!isGone(b)) continue;
        this.bodies.delete(b.id);
        this.meta.delete(b.id);
      }
      this.list = [...this.bodies.values()];
    }
    if (this.renderer) this.renderer.render(this.frame());
    this.syncDom();
    this.raf = requestAnimationFrame(this.tick);
  };

  private frame(): RenderFrame {
    const orbs: OrbVisual[] = [];
    const hubs: GlowVisual[] = [];
    const pulse = this.thinking ? 0.25 + 0.25 * Math.sin(this.time * 5) : 0;
    const hover = this.world.hoverId;
    for (const b of this.list) {
      const m = this.meta.get(b.id);
      if (!m) continue;
      if (b.kind === 'hub') {
        hubs.push({ x: b.x, y: b.y, r: b.r, color: m.color, alpha: b.alpha });
        continue;
      }
      orbs.push({
        id: b.id,
        x: b.x,
        y: b.y,
        r: b.r * (b.id === hover ? 1.06 : 1),
        alpha: b.alpha,
        glow: Math.min(1.2, b.glow + pulse + (b.id === hover ? 0.35 : 0)),
        color: m.color,
        role: m.role,
        shared: m.shared,
        hovered: b.id === hover,
        selected: b.id === this.selectedId,
      });
    }
    orbs.sort((a, b) => a.r - b.r);

    const links: LinkVisual[] = [];
    const layout = this.layout;
    if (layout) {
      layout.links.forEach((l, i) => {
        const a = this.bodies.get(l.from);
        const b = this.bodies.get(l.to);
        if (!a || !b || a.leaving || b.leaving) return;
        const touches = hover && (l.to === hover || l.from === hover);
        const alpha = (hover ? (touches ? 0.6 : 0.05) : 0.17) * Math.min(a.alpha, b.alpha);
        links.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, color: l.color, alpha, phase: (i * 0.137) % 1 });
      });
      if (this.mode === 'idle') {
        const reach = layout.unit * 3.6;
        this.idlePairs.forEach(([ia, ib], i) => {
          const a = this.bodies.get(ia);
          const b = this.bodies.get(ib);
          if (!a || !b) return;
          const d = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
          if (d > reach) return;
          const alpha = 0.09 * (1 - d / reach) * Math.min(a.alpha, b.alpha);
          links.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, color: '#94a3b8', alpha, phase: (i * 0.211) % 1 });
        });
      }
    }

    const zones: GlowVisual[] = (layout?.zones ?? []).map((z, i) => ({
      x: z.x,
      y: z.y,
      r: z.r * 1.6,
      color: z.color,
      alpha: 0.13 + 0.03 * Math.sin(this.time * 0.8 + i),
    }));

    const ripples: RippleVisual[] = [];
    this.ripples = this.ripples.filter((rp) => this.time - rp.start < RIPPLE_SECONDS);
    for (const rp of this.ripples) {
      const age = this.time - rp.start;
      if (age < 0) continue;
      const t = age / RIPPLE_SECONDS;
      ripples.push({ x: rp.x, y: rp.y, r: 40 + t * Math.max(this.world.width, this.world.height) * 0.45, alpha: 0.45 * (1 - t) ** 2, color: rp.color });
    }

    return {
      width: this.world.width,
      height: this.world.height,
      time: this.world.reducedMotion ? 0 : this.time,
      orbs,
      hubs,
      links,
      zones,
      ripples,
      quality: this.world.reducedMotion ? 'low' : this.quality,
    };
  }

  private syncDom() {
    for (const [id, el] of this.elements) {
      const b = this.bodies.get(id);
      if (!b) continue;
      el.style.transform = `translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0)`;
      const r = Math.round(b.r * (id === this.world.hoverId ? 1.06 : 1));
      if (this.lastR.get(id) !== r) {
        el.style.setProperty('--r', `${r}px`);
        this.lastR.set(id, r);
      }
      el.style.setProperty('--a', b.alpha.toFixed(2));
      // Keep the name pill (and the hover card) inside the viewport when an orb hugs an edge.
      const lx = edgeShift(b.x, Number(el.dataset.lw) / 2 || 0, this.world.width);
      if (this.lastLx.get(id) !== lx) {
        el.style.setProperty('--lx', `${lx}px`);
        this.lastLx.set(id, lx);
      }
      if (id === this.world.hoverId) el.style.setProperty('--cx', `${edgeShift(b.x, 135, this.world.width)}px`);
      // Orbs pushed behind the header, search or panels keep drawing, but their name pill would clash with UI text.
      const labelTop = b.y + b.r + 4;
      const hidden = this.world.exclusions.some(
        (ex) => b.x + 60 > ex.x && b.x - 60 < ex.x + ex.w && labelTop + 28 > ex.y && labelTop < ex.y + ex.h,
      );
      if (this.occluded.get(id) !== hidden) {
        el.toggleAttribute('data-occluded', hidden);
        this.occluded.set(id, hidden);
      }
    }
  }

  /** Current position of an orb (for anchoring tooltips). */
  positionOf(id: string): { x: number; y: number; r: number } | null {
    const b = this.bodies.get(id);
    return b ? { x: b.x, y: b.y, r: b.r } : null;
  }

  /** Stops the loop and releases the GPU renderer. The scene is kept, so a later `mount` resumes it. */
  unmount() {
    this.generation++;
    this.running = false;
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.renderer?.destroy();
    this.renderer = null;
    this.host = null;
    this.kind = 'dom';
    this.artSize.clear();
  }
}
