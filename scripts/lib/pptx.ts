import JSZip from 'jszip';

export interface RawSlide {
  /** 1-based position in the deck (presentation order, not file name). */
  n: number;
  paragraphs: string[];
  /** Media file names (e.g. "image168.jpg") in document order. */
  images: string[];
}

const ENTITY: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

export function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code.startsWith('#x')) return String.fromCodePoint(parseInt(code.slice(2), 16));
    if (code.startsWith('#')) return String.fromCodePoint(parseInt(code.slice(1), 10));
    return ENTITY[code] ?? match;
  });
}

function parseRels(xml: string): Map<string, string> {
  const rels = new Map<string, string>();
  for (const m of xml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[0])?.[1];
    const target = /\bTarget="([^"]+)"/.exec(m[0])?.[1];
    if (id && target) rels.set(id, target);
  }
  return rels;
}

export function parseSlideXml(xml: string, rels: Map<string, string>) {
  const paragraphs: string[] = [];
  for (const p of xml.matchAll(/<a:p(?:\s[^>]*)?>([\s\S]*?)<\/a:p>/g)) {
    const body = p[1] ?? '';
    const text = [...body.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)]
      .map((t) => decodeXml(t[1] ?? ''))
      .join('')
      .trim();
    if (text) paragraphs.push(text);
  }
  const images: string[] = [];
  for (const b of xml.matchAll(/<a:blip\b[^>]*r:embed="([^"]+)"/g)) {
    const target = rels.get(b[1] ?? '');
    if (target) images.push(target.split('/').pop() ?? target);
  }
  return { paragraphs, images };
}

export async function readPptx(buffer: Buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const read = async (path: string) => {
    const file = zip.file(path);
    if (!file) throw new Error(`Missing ${path} in pptx`);
    return file.async('string');
  };

  const presentation = await read('ppt/presentation.xml');
  const presRels = parseRels(await read('ppt/_rels/presentation.xml.rels'));
  const slideIds = [...presentation.matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map((m) => m[1]!);

  const slides: RawSlide[] = [];
  for (const [index, rid] of slideIds.entries()) {
    const target = presRels.get(rid);
    if (!target) continue;
    const path = `ppt/${target}`;
    const relPath = path.replace('slides/', 'slides/_rels/') + '.rels';
    const rels = zip.file(relPath) ? parseRels(await read(relPath)) : new Map<string, string>();
    const { paragraphs, images } = parseSlideXml(await read(path), rels);
    slides.push({ n: index + 1, paragraphs, images });
  }

  const media = async (name: string) => {
    const file = zip.file(`ppt/media/${name}`);
    return file ? file.async('nodebuffer') : null;
  };
  return { slides, media };
}
