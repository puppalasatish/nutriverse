import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js';
// Lets Pixi compile shaders without eval(), so the strict CSP (no 'unsafe-eval') can stay on.
import 'pixi.js/unsafe-eval';
import {
  ROLE_RING,
  SHARED_RING,
  curveControl,
  curvePoint,
  makeStars,
  starAt,
  type OrbVisual,
  type RenderFrame,
  type Renderer,
  type Star,
} from './renderer.ts';
import { hexToNumber, makeGlowCanvas, makeShadowCanvas } from './textures.ts';

interface OrbSprites {
  root: Container;
  shadow: Sprite;
  glow: Sprite;
  photo: Sprite;
  ring: Graphics;
  ringKey: string;
}

const RING_UNIT = 100;

/**
 * GPU renderer (PixiJS v8). Tries WebGPU first where available, else WebGL2.
 * The photo, halo and shadow of each orb are sprites; links, hubs and ripples
 * are one Graphics batch per frame.
 */
export class PixiRenderer implements Renderer {
  readonly kind: 'webgpu' | 'webgl';
  private stars: Star[] = [];
  private starSprites: Sprite[] = [];
  private readonly starLayer = new Container();
  private readonly zoneLayer = new Container();
  private readonly linkGfx = new Graphics();
  private readonly orbLayer = new Container({ sortableChildren: true });
  private readonly fxGfx = new Graphics();
  private readonly orbs = new Map<string, OrbSprites>();
  private readonly art = new Map<string, Texture>();
  private zoneSprites: Sprite[] = [];
  private quality: 'high' | 'low' = 'high';

  private constructor(
    private readonly app: Application,
    private readonly glowTex: Texture,
    private readonly shadowTex: Texture,
    private readonly dotTex: Texture,
  ) {
    this.kind = app.renderer.name === 'webgpu' ? 'webgpu' : 'webgl';
    app.stage.addChild(this.starLayer, this.zoneLayer, this.linkGfx, this.orbLayer, this.fxGfx);
  }

  static async create(host: HTMLElement, width: number, height: number, preference: 'webgpu' | 'webgl'): Promise<PixiRenderer> {
    const glow = makeGlowCanvas(256);
    const shadow = makeShadowCanvas(128);
    const dot = makeGlowCanvas(32);
    if (!glow || !shadow || !dot) throw new Error('2D canvas unavailable for textures');
    const app = new Application();
    await app.init({
      width,
      height,
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(2, window.devicePixelRatio || 1),
      preference,
      autoStart: false,
      sharedTicker: false,
      powerPreference: 'high-performance',
    });
    app.ticker?.stop();
    app.canvas.classList.add('universe__canvas');
    app.canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(app.canvas);
    const r = new PixiRenderer(app, Texture.from(glow), Texture.from(shadow), Texture.from(dot));
    r.resize(width, height);
    return r;
  }

  resize(width: number, height: number) {
    this.app.renderer.resize(width, height);
    this.stars = makeStars(width, height, this.quality);
    for (const s of this.starSprites) s.destroy();
    this.starSprites = this.stars.map((s) => {
      const sp = new Sprite(this.dotTex);
      sp.anchor.set(0.5);
      sp.width = sp.height = s.size * 4;
      sp.tint = s.depth > 0.8 ? 0xcffafe : 0xffffff;
      this.starLayer.addChild(sp);
      return sp;
    });
  }

  setArtwork(id: string, art: HTMLCanvasElement) {
    const current = this.art.get(id);
    if (!current) {
      const tex = Texture.from(art);
      // Resolution upgrades must invalidate the sprite's cached geometry.
      tex.dynamic = true;
      this.art.set(id, tex);
      const orb = this.orbs.get(id);
      if (orb) orb.photo.texture = tex;
      return;
    }
    // Repaint the existing texture in place: WebGPU bind groups cached by the batcher keep
    // pointing at this source, so destroying and replacing it would leave them dangling.
    const source = current.source;
    const canvas = source.resource as HTMLCanvasElement;
    if (source.pixelWidth !== art.width || source.pixelHeight !== art.height) source.resize(art.width, art.height, 1);
    canvas.width = art.width;
    canvas.height = art.height;
    canvas.getContext('2d')?.drawImage(art, 0, 0);
    source.update();
  }

  private orbFor(v: OrbVisual): OrbSprites {
    let o = this.orbs.get(v.id);
    if (o) return o;
    const root = new Container();
    const shadow = new Sprite(this.shadowTex);
    shadow.anchor.set(0.5);
    const glow = new Sprite(this.glowTex);
    glow.anchor.set(0.5);
    glow.blendMode = 'add';
    const photo = new Sprite(this.art.get(v.id) ?? Texture.WHITE);
    photo.anchor.set(0.5);
    const ring = new Graphics();
    root.addChild(shadow, glow, photo, ring);
    this.orbLayer.addChild(root);
    o = { root, shadow, glow, photo, ring, ringKey: '' };
    this.orbs.set(v.id, o);
    return o;
  }

  render(frame: RenderFrame) {
    if (frame.quality !== this.quality) {
      this.quality = frame.quality;
      this.resize(frame.width, frame.height);
    }
    this.stars.forEach((s, i) => {
      const p = starAt(s, frame.time, frame.width);
      const sp = this.starSprites[i]!;
      sp.position.set(p.x, p.y);
      sp.alpha = p.alpha;
    });

    while (this.zoneSprites.length < frame.zones.length) {
      const sp = new Sprite(this.glowTex);
      sp.anchor.set(0.5);
      sp.blendMode = 'add';
      this.zoneLayer.addChild(sp);
      this.zoneSprites.push(sp);
    }
    this.zoneSprites.forEach((sp, i) => {
      const z = frame.zones[i];
      sp.visible = Boolean(z);
      if (!z) return;
      sp.position.set(z.x, z.y);
      sp.width = sp.height = z.r * 2;
      sp.tint = hexToNumber(z.color);
      sp.alpha = z.alpha;
    });

    const g = this.linkGfx.clear();
    for (const l of frame.links) {
      const { cx, cy } = curveControl(l);
      g.moveTo(l.ax, l.ay).quadraticCurveTo(cx, cy, l.bx, l.by).stroke({ width: 1.25, color: l.color, alpha: l.alpha });
    }

    const fx = this.fxGfx.clear();
    if (frame.quality === 'high') {
      for (const l of frame.links) {
        const p = curvePoint(l, (frame.time * 0.22 + l.phase) % 1);
        fx.circle(p.x, p.y, 1.8).fill({ color: l.color, alpha: Math.min(1, l.alpha * 3) });
      }
    }
    for (const h of frame.hubs) {
      fx.circle(h.x, h.y, h.r * 2.6).fill({ color: h.color, alpha: 0.12 * h.alpha });
      fx.circle(h.x, h.y, h.r).fill({ color: h.color, alpha: 0.9 * h.alpha });
      fx.circle(h.x, h.y, h.r * 0.45).fill({ color: 0xffffff, alpha: 0.85 * h.alpha });
    }
    for (const rp of frame.ripples) {
      fx.circle(rp.x, rp.y, rp.r).stroke({ width: 2, color: rp.color, alpha: rp.alpha });
    }

    const seen = new Set<string>();
    for (const v of frame.orbs) {
      seen.add(v.id);
      const o = this.orbFor(v);
      o.root.position.set(v.x, v.y);
      o.root.alpha = v.alpha;
      o.root.zIndex = v.hovered || v.selected ? 100 : Math.round(v.r);
      o.photo.width = o.photo.height = v.r * 2;
      const glowSize = v.r * (2.6 + v.glow * 1.6);
      o.glow.width = o.glow.height = glowSize;
      o.glow.tint = hexToNumber(v.color);
      o.glow.alpha = 0.08 + v.glow * 0.5;
      o.shadow.position.set(0, v.r * 0.42);
      o.shadow.width = v.r * 2.3;
      o.shadow.height = v.r * 1.0;
      o.shadow.alpha = 0.55;
      const ringColor = v.hovered || v.selected ? '#ffffff' : v.shared ? SHARED_RING : ROLE_RING[v.role];
      const key = ringColor ? `${ringColor}|${v.shared}|${v.hovered || v.selected}` : '';
      if (key !== o.ringKey) {
        o.ring.clear();
        if (ringColor) {
          o.ring.circle(0, 0, RING_UNIT + 5).stroke({ width: v.shared || v.hovered ? 3 : 2, color: ringColor, alpha: v.role === 'secondary' && !v.shared ? 0.35 : 0.8 });
          if (v.shared) o.ring.circle(0, 0, RING_UNIT + 11).stroke({ width: 1.5, color: SHARED_RING, alpha: 0.35 });
        }
        o.ringKey = key;
      }
      o.ring.scale.set(v.r / RING_UNIT);
    }
    for (const [id, o] of this.orbs) {
      if (seen.has(id)) continue;
      o.root.destroy({ children: true });
      this.orbs.delete(id);
    }
    this.app.render();
  }

  destroy() {
    this.app.destroy({ removeView: true }, { children: true });
    for (const t of this.art.values()) t.destroy(true);
    this.art.clear();
    this.glowTex.destroy(true);
    this.shadowTex.destroy(true);
    this.dotTex.destroy(true);
  }
}
