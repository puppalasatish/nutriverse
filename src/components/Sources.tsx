import type { DataIndex } from '../data/dataIndex.ts';
import type { SourceRef } from '../data/schema.ts';
import { Icon } from './Icon.tsx';

/** De-duplicated, human-readable source references (deck slides are grouped). */
export function SourceList({ index, refs, max = 6 }: { index: DataIndex; refs: SourceRef[]; max?: number }) {
  const grouped = new Map<string, number[]>();
  for (const r of refs) {
    const slides = grouped.get(r.sourceId) ?? [];
    if (r.slide && !slides.includes(r.slide)) slides.push(r.slide);
    grouped.set(r.sourceId, slides);
  }
  const items = [...grouped.entries()].slice(0, max);
  if (!items.length) return null;
  return (
    <ul className="sources">
      {items.map(([id, slides]) => {
        const s = index.sources.get(id);
        if (!s) return null;
        const meta = [s.publisher, s.year, slides.length ? `slide${slides.length > 1 ? 's' : ''} ${slides.sort((a, b) => a - b).slice(0, 4).join(', ')}` : null]
          .filter(Boolean)
          .join(' · ');
        return (
          <li key={id} className={`source source--${s.kind}`}>
            <Icon name={s.kind === 'deck' ? 'book' : 'shield'} size={14} />
            <span>
              {s.url ? (
                <a href={s.url} target="_blank" rel="noopener noreferrer">
                  {s.title}
                  <Icon name="external" size={12} />
                </a>
              ) : (
                s.title
              )}
              <small>{meta}</small>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
