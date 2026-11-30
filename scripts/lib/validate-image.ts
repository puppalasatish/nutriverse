import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

export async function validateImage(file: string, size: number): Promise<void> {
  const image = sharp(await readFile(file), { failOn: 'warning' });
  const meta = await image.metadata();
  if (meta.format !== 'webp' || meta.width !== size || meta.height !== size) {
    throw new Error(`expected ${size}x${size} WebP, got ${meta.width}x${meta.height} ${meta.format}`);
  }
  // Metadata alone can succeed even when the compressed pixel data is damaged.
  await image.stats();
}
