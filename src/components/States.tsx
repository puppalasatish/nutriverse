import type { CSSProperties } from 'react';
import { imageUrl, type DataIndex } from '../data/dataIndex.ts';
import { foodArtwork } from '../data/foodArtwork.ts';
import type { RankResult } from '../ranking/rankFoods.ts';
import { filtersActive, type FoodFilters } from '../ranking/filters.ts';
import { CHIP_CONCERNS, EVIDENCE_LABEL, EXAMPLE_QUERIES } from '../app/describe.ts';
import { Icon } from './Icon.tsx';
import { SourceList } from './Sources.tsx';

/** Nothing recognised — offer gentle ways forward instead of an empty sky. */
export function NoMatch({ query, onQuery, aiHint }: { query: string; onQuery: (t: string) => void; aiHint: string | null }) {
  return (
    <section className="state-card" data-exclude="center" aria-live="polite">
      <span className="state-card__icon" aria-hidden="true">
        <Icon name="sparkles" size={28} />
      </span>
      <h2>We couldn’t place “{query}” yet</h2>
      <p>
        Try describing how you feel or what you want more of — like “low energy in the afternoon”, “hair fall”, or “foods rich in zinc”.
        {aiHint && <> {aiHint}</>}
      </p>
      <div className="state-card__chips">
        {CHIP_CONCERNS.map((c) => (
          <button key={c.id} type="button" className="pill pill--btn" onClick={() => onQuery(c.label)}>
            {c.label}
          </button>
        ))}
      </div>
      <p className="dock-sub">Or ask naturally</p>
      <div className="state-card__chips">
        {EXAMPLE_QUERIES.filter((q) => !q.needsAi)
          .slice(0, 4)
          .map((q) => (
          <button key={q.text} type="button" className="link-btn" onClick={() => onQuery(q.text)}>
            “{q.text}”
          </button>
        ))}
      </div>
    </section>
  );
}

/** Filters removed every result. */
export function FilteredOut({ count, filters, onReset }: { count: number; filters: FoodFilters; onReset: () => void }) {
  if (!filtersActive(filters)) return null;
  return (
    <section className="state-card state-card--slim" data-exclude="center" aria-live="polite">
      <span className="state-card__icon" aria-hidden="true">
        <Icon name="filter" size={26} />
      </span>
      <h2>Your filters hid all {count} matches</h2>
      <p>Loosen the diet or food-type filters to see them again.</p>
      <button type="button" className="btn" onClick={onReset}>
        <Icon name="refresh" size={16} /> Reset filters
      </button>
    </section>
  );
}

/** “Sugar”, “maida”, “alcohol”… — explain why to limit and point to better goals. */
export function LimitCard({ index, limitId, onQuery }: { index: DataIndex; limitId: string; onQuery: (t: string) => void }) {
  const limit = index.limits.get(limitId);
  if (!limit) return null;
  const concerns = index.data.concerns.filter((c) => c.avoidOrLimit.some((a) => a.limitId === limitId)).slice(0, 8);
  const signals = index.data.signals.filter((s) => s.limitId === limitId);
  return (
    <section className="state-card state-card--limit" data-exclude="center" aria-live="polite">
      {limit.image ? (
        <img className="state-card__photo" src={imageUrl(limit.image, 384)} alt={limit.image.alt} />
      ) : (
        <span className="state-card__icon state-card__icon--warn" aria-hidden="true">
          <Icon name="minus" size={28} />
        </span>
      )}
      <p className="eyebrow">Worth limiting</p>
      <h2>{limit.name}</h2>
      <p>{limit.why}</p>
      {signals.length > 0 && (
        <div className="state-card__list">
          {signals.map((s) => (
            <div key={s.id}>
              <strong>{s.title}</strong>
              <p>{s.fix}</p>
            </div>
          ))}
        </div>
      )}
      {concerns.length > 0 && (
        <>
          <p className="dock-sub">Cutting back helps with</p>
          <div className="state-card__chips">
            {concerns.map((c) => (
              <button key={c.id} type="button" className="pill pill--btn" onClick={() => onQuery(c.name)}>
                <span aria-hidden="true">{c.icon}</span> {c.name}
              </button>
            ))}
          </div>
        </>
      )}
      <SourceList index={index} refs={limit.sourceRefs} max={3} />
    </section>
  );
}

/** Accessible, scannable alternative to the universe. */
export function ResultList({ result, selectedId, onSelect, index }: { result: RankResult; selectedId: string | null; onSelect: (id: string) => void; index: DataIndex }) {
  return (
    <section className="result-list" aria-label="Foods, best match first">
      <ol>
        {result.foods.map((rf) => (
          <li key={rf.food.id}>
            <button type="button" className={`rl-item rl-item--${rf.tier}${selectedId === rf.food.id ? ' is-on' : ''}`} onClick={() => onSelect(rf.food.id)}>
              <span className="rl-item__rank">{rf.rank + 1}</span>
              <span className="rl-item__img" style={{ '--c': rf.food.image?.color ?? '#4ade80' } as CSSProperties}>
                <img src={foodArtwork(rf.food, 192)} alt="" loading="lazy" decoding="async" />
              </span>
              <span className="rl-item__body">
                <span className="rl-item__name">
                  {rf.food.name}
                  {rf.food.localNames[0] && <small> · {rf.food.localNames[0]}</small>}
                  {rf.shared && <span className="tag tag--shared">both goals</span>}
                </span>
                <span className="rl-item__reason">{rf.reasons[0]?.text ?? rf.food.tagline}</span>
                <span className="rl-item__meta">
                  <span className={`evidence evidence--${rf.evidence}`}>{EVIDENCE_LABEL[rf.evidence].label}</span>
                  {rf.nutrients.slice(0, 3).map((n) => (
                    <span key={n} className="pick__nut">
                      {index.nutrients.get(n)?.name ?? n}
                    </span>
                  ))}
                </span>
              </span>
              <span className="rl-item__score">
                <span className="meter">
                  <i style={{ width: `${Math.round(rf.display * 100)}%` }} />
                </span>
                {Math.round(rf.display * 100)}%
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
