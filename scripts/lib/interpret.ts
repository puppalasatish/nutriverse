import type { RawSlide } from './pptx.ts';

/** Structured view of one "Foods Decoded" / "Seeds Decoded" slide. */
export interface DecodedFood {
  slide: number;
  group: string;
  code: string;
  index: number;
  tagline: string;
  name: string;
  localName: string | null;
  serving: string;
  stats: { value: string; label: string }[];
  why: string;
  howTo: string;
  caution: string;
  image: string | null;
}

export interface Tile {
  label: string;
  image: string | null;
}

/** "EAT MORE / LIMIT" boards (health conditions, women's health, everyday wellness). */
export interface WellnessBoard {
  slide: number;
  section: string;
  topic: string;
  eatMore: { title: string; subtitle: string; tip: string; items: Tile[] };
  limit: { title: string; subtitle: string; tip: string; items: Tile[] };
}

/** Simple tile slides: one heading and a row of labelled food photos. */
export interface TileBoard {
  slide: number;
  section: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  tip: string | null;
  tiles: Tile[];
}

const NAV = /^(☰ Index|← .*|\d+|\/ \d+|Veg|Non-veg|\+|THE TAKEAWAY)$/;
const SECTION = /^\d{2} · (.+)$/;
const DECODED_HEADER = /^([A-Z][A-Z &/'-]*?) (\d{2}) · (.+)$/;
const ALL_CAPS = /^(?=.*[A-Z])[A-Z0-9&'’·,+–\- ]+$/;

export function sectionOf(slide: RawSlide): string {
  for (const p of slide.paragraphs) {
    const m = SECTION.exec(p);
    if (m) return m[1]!.trim();
  }
  return '';
}

export function cleanParagraphs(slide: RawSlide): string[] {
  return slide.paragraphs.filter((p) => !NAV.test(p) && !SECTION.test(p));
}

export function parseDecodedFoods(slides: RawSlide[]): DecodedFood[] {
  const foods: DecodedFood[] = [];
  let group = '';
  for (const slide of slides) {
    const p = cleanParagraphs(slide);
    if (/^FOOD GROUP \d+$/.test(p[0] ?? '') || p[0] === 'PART 16') {
      group = p[1] ?? group;
      continue;
    }
    const header = DECODED_HEADER.exec(p[0] ?? '');
    const whyAt = p.indexOf('WHY IT HELPS');
    if (!header || whyAt < 0) continue;

    const howAt = p.findIndex((x) => x.startsWith('HOW TO EAT'));
    const cautionAt = p.indexOf('GO EASY IF');
    const servingLine = p[2] ?? '';
    const parts = servingLine.split(/\s+·\s+/);
    const hasLocal = parts.length > 1 && !/^per\b/i.test(parts[0] ?? '');
    const statLines = p.slice(3, whyAt);
    const stats: DecodedFood['stats'] = [];
    for (let i = 0; i + 1 < statLines.length; i += 2) {
      stats.push({ value: statLines[i]!, label: statLines[i + 1]! });
    }

    foods.push({
      slide: slide.n,
      group,
      code: header[1]!,
      index: Number(header[2]),
      tagline: header[3]!.trim(),
      name: p[1] ?? '',
      localName: hasLocal ? parts[0]!.trim() : null,
      serving: (hasLocal ? parts.slice(1).join(' · ') : servingLine).trim(),
      stats,
      why: p.slice(whyAt + 1, howAt).join(' '),
      howTo: p.slice(howAt + 1, cautionAt).join(' '),
      caution: p.slice(cautionAt + 1).join(' '),
      image: slide.images[0] ?? null,
    });
  }
  return foods;
}

function boardHalf(lines: string[], images: string[]) {
  const [title = '', subtitle = '', tip = '', ...rest] = lines;
  const labels = rest.slice(-images.length);
  return {
    title,
    subtitle,
    tip,
    items: labels.map((label, i) => ({ label, image: images[i] ?? null })),
  };
}

export function parseWellnessBoards(slides: RawSlide[]): WellnessBoard[] {
  const boards: WellnessBoard[] = [];
  for (const slide of slides) {
    const p = cleanParagraphs(slide);
    if (p[0] !== 'EAT MORE') continue;
    // The thyroid board swaps the LIMIT panel for a "TIMING" panel.
    const limitAt = p.findIndex((x) => x === 'LIMIT' || x === 'TIMING');
    if (limitAt < 0) continue;
    const topic = p[p.length - 1] ?? '';
    const imgs = slide.images.slice(1);
    const half = Math.floor(imgs.length / 2);
    boards.push({
      slide: slide.n,
      section: sectionOf(slide),
      topic,
      eatMore: boardHalf(p.slice(1, limitAt), imgs.slice(0, half)),
      limit: boardHalf(p.slice(limitAt + 1, -1), imgs.slice(half)),
    });
  }
  return boards;
}

/**
 * Tile slides keep the photo order aligned with the label order (the first
 * picture is the slide background). Slides with two side-by-side groups are
 * split on their ALL-CAPS eyebrows.
 */
export function parseTileBoards(slides: RawSlide[]): TileBoard[] {
  const boards: TileBoard[] = [];
  for (const slide of slides) {
    if (slide.n < 8 || slide.n > 119) continue;
    const p = cleanParagraphs(slide);
    if (p[0] === 'EAT MORE' || p.includes('WHY IT HELPS') || slide.images.length < 4) continue;
    const section = sectionOf(slide);
    const photos = slide.images.slice(1);
    const eyebrowAt = p.findIndex((x, i) => i < 3 && ALL_CAPS.test(x) && x.length > 2);
    if (eyebrowAt < 0) continue;
    const tip = eyebrowAt > 0 ? p[0]! : null;
    const body = p.slice(eyebrowAt);
    const secondEyebrow = body.findIndex((x, i) => i > 3 && ALL_CAPS.test(x) && x.length > 2);
    const groups = secondEyebrow > 0 ? [body.slice(0, secondEyebrow), body.slice(secondEyebrow)] : [body];
    let cursor = 0;
    const perGroup = Math.floor(photos.length / groups.length);
    for (const g of groups) {
      const [eyebrow = '', title = '', subtitle = '', ...rest] = g;
      const labels = rest.filter((x) => !ALL_CAPS.test(x)).slice(-perGroup);
      const imgs = photos.slice(cursor, cursor + labels.length);
      cursor += perGroup;
      boards.push({
        slide: slide.n,
        section,
        eyebrow,
        title,
        subtitle,
        tip,
        tiles: labels.map((label, i) => ({ label, image: imgs[i] ?? null })),
      });
    }
  }
  return boards;
}
