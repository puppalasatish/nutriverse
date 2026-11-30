import type { OrbRole } from './layout.ts';

export type RendererKind = 'webgpu' | 'webgl' | 'canvas' | 'dom';

export interface OrbVisual {
  id: string;
  x: number;
  y: number;
  r: number;
  alpha: number;
  glow: number;
  color: string;
  role: OrbRole;
  shared: boolean;
  hovered: boolean;
  selected: boolean;
}

export interface LinkVisual {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  color: string;
  alpha: number;
  phase: number;
}

export interface GlowVisual {
  x: number;
  y: number;
  r: number;
  color: string;
  alpha: number;
}

export interface RippleVisual {
  x: number;
  y: number;
  r: number;
  alpha: number;
  color: string;
}

export interface RenderFrame {
  width: number;
  height: number;
  time: number;
  orbs: OrbVisual[];
  hubs: GlowVisual[];
  links: LinkVisual[];
  zones: GlowVisual[];
  ripples: RippleVisual[];
  quality: 'high' | 'low';
}

export interface Renderer {
  readonly kind: Exclude<RendererKind, 'dom'>;
  resize(width: number, height: number): void;
  setArtwork(id: string, art: HTMLCanvasElement): void;
  render(frame: RenderFrame): void;
  destroy(): void;
}

export interface Star {
  x: number;
  y: number;
  size: number;
  base: number;
  speed: number;
  phase: number;
  depth: number;
}

/** A sparse, slowly drifting starfield — depth without distraction. */
export function makeStars(width: number, height: number, quality: 'high' | 'low'): Star[] {
  const count = Math.min(quality === 'high' ? 220 : 90, Math.round((width * height) / (quality === 'high' ? 8000 : 16000)));
  let seed = 1337;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: count }, () => {
    const depth = rand();
    return {
      x: rand() * width,
      y: rand() * height,
      size: 0.4 + depth * 1.3,
      base: 0.15 + depth * 0.5,
      speed: 0.4 + rand() * 1.6,
      phase: rand() * Math.PI * 2,
      depth,
    };
  });
}

export function starAt(s: Star, time: number, width: number) {
  const x = (((s.x - time * (2 + s.depth * 6)) % width) + width) % width;
  const alpha = s.base * (0.65 + 0.35 * Math.sin(time * s.speed + s.phase));
  return { x, y: s.y, alpha };
}

/** Point on the gently curved link between two orbs (quadratic Bézier). */
export function curvePoint(l: LinkVisual, t: number) {
  const { cx, cy } = curveControl(l);
  const u = 1 - t;
  return { x: u * u * l.ax + 2 * u * t * cx + t * t * l.bx, y: u * u * l.ay + 2 * u * t * cy + t * t * l.by };
}

export function curveControl(l: LinkVisual) {
  const mx = (l.ax + l.bx) / 2;
  const my = (l.ay + l.by) / 2;
  const dx = l.bx - l.ax;
  const dy = l.by - l.ay;
  return { cx: mx - dy * 0.12, cy: my + dx * 0.12 };
}

export const ROLE_RING: Partial<Record<OrbRole, string>> = { primary: '#f8fafc', secondary: '#cbd5e1' };
export const SHARED_RING = '#fbbf24';
