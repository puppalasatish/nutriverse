import {
  ROLE_RING,
  SHARED_RING,
  curveControl,
  curvePoint,
  makeStars,
  starAt,
  type RenderFrame,
  type Renderer,
  type Star,
} from './renderer.ts';
import { makeShadowCanvas, makeTintedGlow } from './textures.ts';

/** Canvas2D fallback for browsers without WebGL/WebGPU. Same scene, fewer effects. */
export class CanvasRenderer implements Renderer {
  readonly kind = 'canvas' as const;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly art = new Map<string, HTMLCanvasElement>();
  private readonly glows = new Map<string, HTMLCanvasElement | null>();
  private readonly shadow: HTMLCanvasElement | null;
  private stars: Star[] = [];
  private width = 0;
  private height = 0;
  private dpr = 1;
  private quality: 'high' | 'low' = 'high';

  private constructor(private readonly canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
    this.shadow = makeShadowCanvas(96);
  }

  static create(host: HTMLElement, width: number, height: number): CanvasRenderer {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    canvas.className = 'universe__canvas';
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);
    const r = new CanvasRenderer(canvas, ctx);
    r.resize(width, height);
    return r;
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.stars = makeStars(width, height, this.quality);
  }

  setArtwork(id: string, art: HTMLCanvasElement) {
    this.art.set(id, art);
  }

  private glow(color: string) {
    if (!this.glows.has(color)) this.glows.set(color, makeTintedGlow(color, 160));
    return this.glows.get(color) ?? null;
  }

  render(frame: RenderFrame) {
    if (frame.quality !== this.quality) {
      this.quality = frame.quality;
      this.stars = makeStars(this.width, this.height, this.quality);
    }
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.fillStyle = '#ffffff';
    for (const s of this.stars) {
      const p = starAt(s, frame.time, frame.width);
      ctx.globalAlpha = p.alpha;
      ctx.fillRect(p.x, p.y, s.size, s.size);
    }

    ctx.globalCompositeOperation = 'lighter';
    for (const z of frame.zones) {
      const g = this.glow(z.color);
      if (!g) continue;
      ctx.globalAlpha = z.alpha;
      ctx.drawImage(g, z.x - z.r, z.y - z.r, z.r * 2, z.r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';

    ctx.lineWidth = 1.25;
    for (const l of frame.links) {
      const { cx, cy } = curveControl(l);
      ctx.globalAlpha = l.alpha;
      ctx.strokeStyle = l.color;
      ctx.beginPath();
      ctx.moveTo(l.ax, l.ay);
      ctx.quadraticCurveTo(cx, cy, l.bx, l.by);
      ctx.stroke();
      if (frame.quality === 'high') {
        const p = curvePoint(l, (frame.time * 0.22 + l.phase) % 1);
        ctx.globalAlpha = Math.min(1, l.alpha * 3);
        ctx.fillStyle = l.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const h of frame.hubs) {
      ctx.globalAlpha = 0.12 * h.alpha;
      ctx.fillStyle = h.color;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r * 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.9 * h.alpha;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const ordered = [...frame.orbs].sort((a, b) => Number(a.hovered || a.selected) - Number(b.hovered || b.selected) || a.r - b.r);
    for (const v of ordered) {
      if (v.alpha < 0.01) continue;
      const g = this.glow(v.color);
      if (g) {
        const size = v.r * (2.6 + v.glow * 1.6);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (0.08 + v.glow * 0.5) * v.alpha;
        ctx.drawImage(g, v.x - size / 2, v.y - size / 2, size, size);
        ctx.globalCompositeOperation = 'source-over';
      }
      if (this.shadow) {
        ctx.globalAlpha = 0.55 * v.alpha;
        ctx.drawImage(this.shadow, v.x - v.r * 1.15, v.y + v.r * 0.42 - v.r * 0.5, v.r * 2.3, v.r);
      }
      ctx.globalAlpha = v.alpha;
      const art = this.art.get(v.id);
      if (art) ctx.drawImage(art, v.x - v.r, v.y - v.r, v.r * 2, v.r * 2);
      const ring = v.hovered || v.selected ? '#ffffff' : v.shared ? SHARED_RING : ROLE_RING[v.role];
      if (ring) {
        ctx.globalAlpha = v.alpha * (v.role === 'secondary' && !v.shared && !v.hovered ? 0.35 : 0.8);
        ctx.strokeStyle = ring;
        ctx.lineWidth = v.shared || v.hovered ? 3 : 2;
        ctx.beginPath();
        ctx.arc(v.x, v.y, v.r + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.lineWidth = 2;
    for (const rp of frame.ripples) {
      ctx.globalAlpha = rp.alpha;
      ctx.strokeStyle = rp.color;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  destroy() {
    this.canvas.remove();
    this.art.clear();
  }
}
