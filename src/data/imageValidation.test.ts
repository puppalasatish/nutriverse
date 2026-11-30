import { mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { validateImage } from '../../scripts/lib/validate-image.ts';

it('decodes real images and rejects wrong dimensions, formats and corrupt bytes', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'nutriverse-image-'));
  const file = join(directory, 'sample.webp');
  try {
    const pixels = { create: { width: 192, height: 192, channels: 3 as const, background: '#4ade80' } };
    await sharp(pixels).webp().toFile(file);
    await expect(validateImage(file, 192)).resolves.toBeUndefined();
    await expect(validateImage(file, 384)).rejects.toThrow('expected 384x384 WebP');
    await writeFile(file, await sharp(pixels).png().toBuffer());
    await expect(validateImage(file, 192)).rejects.toThrow('png');
    await writeFile(file, 'not an image');
    await expect(validateImage(file, 192)).rejects.toThrow();
  } finally {
    await rm(file, { force: true });
    await rmdir(directory);
  }
});
