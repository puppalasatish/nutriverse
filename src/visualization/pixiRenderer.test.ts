import { expect, it, vi } from 'vitest';
import { PixiRenderer } from './pixiRenderer.ts';
import type { RenderFrame } from './renderer.ts';

const { stages } = vi.hoisted(() => ({ stages: [] as import('pixi.js').Container[] }));

vi.mock('pixi.js', async () => {
  const pixi = await vi.importActual<typeof import('pixi.js')>('pixi.js');
  return {
    ...pixi,
    Application: class {
      stage = new pixi.Container();
      canvas = document.createElement('canvas');
      renderer = { name: 'webgl', resize: vi.fn() };
      constructor() { stages.push(this.stage); }
      init = vi.fn();
      render = vi.fn();
      destroy() { this.stage.destroy({ children: true }); }
    },
  };
});

vi.mock('./textures.ts', async () => {
  const textures = await vi.importActual<typeof import('./textures.ts')>('./textures.ts');
  const canvas = (size: number) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c;
  };
  return { ...textures, makeGlowCanvas: canvas, makeShadowCanvas: canvas };
});

it('keeps photos filling their orbs when placeholder artwork upgrades in resolution', async () => {
  const host = document.createElement('div');
  const renderer = await PixiRenderer.create(host, 256, 256, 'webgl');
  const frame: RenderFrame = {
    width: 256, height: 256, time: 0, quality: 'low',
    orbs: [{
      id: 'food', x: 128, y: 128, r: 80, alpha: 1, glow: 0, color: '#22aa88',
      shared: false, selected: false, hovered: false, role: 'primary',
    }],
    links: [], zones: [], hubs: [], ripples: [],
  };
  try {
    for (const size of [128, 256, 512]) {
      const art = document.createElement('canvas');
      art.width = art.height = size;
      renderer.setArtwork('food', art);
      renderer.render(frame);
      const photo = stages[0]!.children[3]!.children[0]!.children[2]!;
      expect(photo.getLocalBounds().width).toBe(size);
      expect(photo.getBounds().width).toBeCloseTo(160);
    }
  } finally {
    renderer.destroy();
    host.remove();
    stages.length = 0;
  }
});
