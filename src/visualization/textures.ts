/**
 * Builds the orb artwork once per food on an offscreen canvas: the deck photo
 * clipped to a circle, an inner vignette for depth, a soft specular highlight
 * and a thin rim. Renderers turn these canvases into GPU textures.
 */

const images = new Map<string, Promise<HTMLImageElement>>();

export function loadImage(url: string): Promise<HTMLImageElement> {
  let p = images.get(url);
  if (!p) {
    p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => {
        images.delete(url);
        reject(new Error(`Could not load ${url}`));
      };
      img.src = url;
    });
    images.set(url, p);
  }
  return p;
}

function canvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  return ctx ? [c, ctx] : null;
}

const hexToRgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
};

export const hexToNumber = (hex: string) => parseInt(hex.slice(1), 16);

/** Mixes a colour toward white (amount > 0) or black (amount < 0). */
export function shade(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const t = amount < 0 ? 0 : 255;
  const p = Math.abs(amount);
  const mix = (c: number) => Math.round(c + (t - c) * p);
  return `#${[mix(r), mix(g), mix(b)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** Circle-clipped photo with vignette, highlight and rim. */
export function makeOrbCanvas(img: CanvasImageSource & { width: number; height: number }, size: number, color: string): HTMLCanvasElement | null {
  const made = canvas(size);
  if (!made) return null;
  const [c, ctx] = made;
  const r = size / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(r, r, r - 1, 0, Math.PI * 2);
  ctx.clip();
  // Cover-fit, nudged slightly down: the deck photos centre the food in a bowl.
  const scale = Math.max(size / img.width, size / img.height) * 1.08;
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, (size - w) / 2, (size - h) / 2 + size * 0.02, w, h);

  const vignette = ctx.createRadialGradient(r, r, r * 0.55, r, r, r);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(2,4,10,0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, size, size);

  const [cr, cg, cb] = hexToRgb(color);
  const tint = ctx.createRadialGradient(r, size * 1.05, r * 0.2, r, size, r * 1.2);
  tint.addColorStop(0, `rgba(${cr},${cg},${cb},0.22)`);
  tint.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, size, size);

  const spec = ctx.createRadialGradient(r * 0.62, r * 0.42, 0, r * 0.62, r * 0.42, r * 0.9);
  spec.addColorStop(0, 'rgba(255,255,255,0.20)');
  spec.addColorStop(0.45, 'rgba(255,255,255,0.05)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spec;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  ctx.beginPath();
  ctx.arc(r, r, r - Math.max(1, size / 192), 0, Math.PI * 2);
  ctx.lineWidth = Math.max(1.5, size / 128);
  const rim = ctx.createLinearGradient(0, 0, size, size);
  rim.addColorStop(0, 'rgba(255,255,255,0.55)');
  rim.addColorStop(0.5, `rgba(${cr},${cg},${cb},0.35)`);
  rim.addColorStop(1, 'rgba(255,255,255,0.08)');
  ctx.strokeStyle = rim;
  ctx.stroke();
  return c;
}

/** Shown while a photo streams in: a softly lit sphere in the food's own colour. */
export function makePlaceholderOrb(size: number, color: string): HTMLCanvasElement | null {
  const made = canvas(size);
  if (!made) return null;
  const [c, ctx] = made;
  const r = size / 2;
  const g = ctx.createRadialGradient(r * 0.7, r * 0.6, r * 0.1, r, r, r);
  g.addColorStop(0, shade(color, 0.35));
  g.addColorStop(0.6, shade(color, -0.35));
  g.addColorStop(1, shade(color, -0.75));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(r, r, r - 1, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

/** White radial falloff; tinted per food at draw time. */
export function makeGlowCanvas(size = 256): HTMLCanvasElement | null {
  const made = canvas(size);
  if (!made) return null;
  const [c, ctx] = made;
  const r = size / 2;
  const g = ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

/** Soft contact shadow under each orb. */
export function makeShadowCanvas(size = 128): HTMLCanvasElement | null {
  const made = canvas(size);
  if (!made) return null;
  const [c, ctx] = made;
  const r = size / 2;
  const g = ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, 'rgba(0,0,0,0.6)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.25)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

/** A glow canvas pre-tinted with a colour (Canvas2D cannot tint at draw time). */
export function makeTintedGlow(color: string, size = 192): HTMLCanvasElement | null {
  const made = canvas(size);
  if (!made) return null;
  const [c, ctx] = made;
  const [r, g, b] = hexToRgb(color);
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, `rgba(${r},${g},${b},0.85)`);
  grad.addColorStop(0.35, `rgba(${r},${g},${b},0.32)`);
  grad.addColorStop(0.7, `rgba(${r},${g},${b},0.07)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return c;
}
