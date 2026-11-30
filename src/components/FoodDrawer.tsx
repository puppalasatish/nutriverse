import { useState, type CSSProperties } from 'react';
import { concernsForFood, imageUrl, type DataIndex } from '../data/dataIndex.ts';
import { foodArtwork } from '../data/foodArtwork.ts';
import type { FoodImage } from '../data/schema.ts';
import { GROUP_LABELS, ALLERGEN_LABELS } from '../ranking/filters.ts';
import { WEIGHTS, type RankedFood } from '../ranking/rankFoods.ts';
import { EVIDENCE_LABEL } from '../app/describe.ts';
import { Dialog } from './Dialog.tsx';
import { Icon } from './Icon.tsx';
import { SourceList } from './Sources.tsx';

interface FoodDrawerProps {
  index: DataIndex;
  foodId: string;
  ranked: RankedFood | undefined;
  /** Result order, for previous/next. */
  order: string[];
  onClose: () => void;
  onSelect: (id: string) => void;
  onQuery: (text: string) => void;
}

const BREAKDOWN: { key: keyof typeof WEIGHTS; label: string }[] = [
  { key: 'concern', label: 'Goal relevance' },
  { key: 'nutrient', label: 'Key nutrients' },
  { key: 'evidence', label: 'Evidence' },
  { key: 'confidence', label: 'Data confidence' },
  { key: 'cross', label: 'Multi-goal bonus' },
];

const DIET_NAME = { veg: 'Vegetarian', egg: 'Contains egg', 'non-veg': 'Non-vegetarian' } as const;

function FoodHeroImage({ image, name }: { image: FoodImage | null; name: string }) {
  const [failed, setFailed] = useState(false);
  if (!image || failed) {
    return (
      <div className="food-hero__img food-hero__img--empty" role="img" aria-label={`${name} photo unavailable`}>
        <Icon name="bowl" size={64} />
        <span>Photo unavailable</span>
      </div>
    );
  }
  return (
    <img
      className="food-hero__img"
      src={imageUrl(image, 768)}
      srcSet={image.sizes.map((s) => `${imageUrl(image, s)} ${s}w`).join(', ')}
      sizes="(max-width: 640px) 90vw, 420px"
      alt={image.alt}
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

export function FoodDrawer({ index, foodId, ranked, order, onClose, onSelect, onQuery }: FoodDrawerProps) {
  const food = index.foods.get(foodId);
  if (!food) return null;
  const pos = order.indexOf(foodId);
  const prev = pos > 0 ? order[pos - 1] : undefined;
  const next = pos >= 0 && pos < order.length - 1 ? order[pos + 1] : undefined;
  const pairings = index.pairingsByFood.get(foodId) ?? [];
  const measurements = food.nutrientEvidence.filter(e => e.origin === 'composition' && e.amount !== null);
  const alsoFor = concernsForFood(index, foodId, 0.6).slice(0, 8);
  const color = food.image?.color ?? '#4ade80';
  const cautions = [...new Set([...(ranked?.caution ? [ranked.caution] : []), ...food.cautionConditions])];

  const hero = (
    <div className="food-hero" style={{ '--c': color } as CSSProperties}>
      {food.image ? <FoodHeroImage key={foodId} image={food.image} name={food.name} /> : (
        <img className="food-hero__img" src={foodArtwork(food, 384)} alt={`${GROUP_LABELS[food.group]} illustration, not a photo of ${food.name}`} />
      )}
      {ranked && (
        <div className="food-hero__score" aria-label={`Match ${Math.round(ranked.display * 100)} percent`}>
          <svg viewBox="0 0 44 44" aria-hidden="true">
            <circle cx="22" cy="22" r="19" className="ring-bg" />
            <circle cx="22" cy="22" r="19" className="ring-fg" style={{ strokeDasharray: `${ranked.display * 119.4} 119.4` }} />
          </svg>
          <span>{Math.round(ranked.display * 100)}</span>
          <small>match</small>
        </div>
      )}
    </div>
  );

  return (
    <Dialog variant="drawer" size="lg" title={food.name} eyebrow={GROUP_LABELS[food.group]} onClose={onClose} hero={hero} className="food-drawer">
      <div className="food-meta">
        <span className={`diet-badge diet-badge--${food.diet}`}>
          <i aria-hidden="true" />
          {DIET_NAME[food.diet]}
        </span>
        {food.localNames.length > 0 && <span className="food-meta__local">{food.localNames.slice(0, 3).join(' · ')}</span>}
        <span className="food-meta__serving">
          <Icon name="scale" size={14} /> {food.serving}
          {food.calories !== null && ` · ~${food.calories} kcal`}
        </span>
      </div>
      <p className="food-tagline">{food.tagline}</p>

      {food.highlights.length > 0 && (
        <div className="stat-row">
          {food.highlights.slice(0, 4).map((h) => (
            <div key={h.label} className="stat">
              <strong>{h.value}</strong>
              <span>{h.label}</span>
            </div>
          ))}
        </div>
      )}

      {ranked && ranked.reasons.length > 0 && (
        <section className="drawer-sec">
          <h3>
            <Icon name="sparkles" size={16} /> Why it’s in your results
          </h3>
          <ul className="reasons">
            {ranked.reasons.map((r) => (
              <li key={`${r.concernId}:${r.text}`}>
                {r.concernId && (
                  <span className="reasons__goal">
                    {index.concerns.get(r.concernId)?.icon} {index.concerns.get(r.concernId)?.name}
                  </span>
                )}
                <p>{r.text}</p>
                <span className={`evidence evidence--${r.evidence}`} title={EVIDENCE_LABEL[r.evidence].hint}>
                  {EVIDENCE_LABEL[r.evidence].label}
                </span>
              </li>
            ))}
          </ul>
          {ranked.shared && (
            <p className="callout callout--shared">
              <Icon name="orbit" size={16} /> This food appears in more than one of your goals, so it sits between the zones.
            </p>
          )}
          <details className="breakdown">
            <summary>
              <Icon name="gauge" size={15} /> How this score was calculated
            </summary>
            <ul>
              {BREAKDOWN.map((b) => (
                <li key={b.key}>
                  <span>{b.label}</span>
                  <span className="meter meter--wide">
                    <i style={{ width: `${Math.round(ranked.breakdown[b.key] * 100)}%` }} />
                  </span>
                  <small>
                    {Math.round(ranked.breakdown[b.key] * 100)}% × {WEIGHTS[b.key]}
                  </small>
                </li>
              ))}
            </ul>
            <p className="dock-note">
              Score {ranked.score.toFixed(2)} — a transparent weighted formula over curated food–goal links. No AI decides the ranking; AI only helps understand your words.
            </p>
          </details>
        </section>
      )}

      <section className="drawer-sec">
        <h3>
          <Icon name="heart" size={16} /> What it brings
        </h3>
        <ul className="ticks">
          {food.benefits.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
        {food.nutrients.length > 0 && (
          <div className="nut-chips">
            {food.nutrients.slice(0, 12).map((id) => {
              const n = index.nutrients.get(id);
              return n ? (
                <button key={id} type="button" className="nut-chip" style={{ '--c': n.color } as CSSProperties} onClick={() => onQuery(`foods rich in ${n.name}`)}>
                  <i />
                  {n.name}
                </button>
              ) : null;
            })}
          </div>
        )}
      </section>

      {food.composition && (
        <details className="drawer-sec composition-values">
          <summary>Food composition · {measurements.length ? `${measurements.length} qualifying measurements` : 'reference record'}</summary>
          <p>
            Reference food: <strong>{food.composition.description}</strong>.
            {food.composition.match === 'close' && ' This is a comparable form or variety, not an exact measurement of your food.'}
            {food.composition.match === 'proxy' && ' This is a proxy food, not a measurement of this species.'}
            {food.composition.note && ` ${food.composition.note}`}
            {' '}Values refer to the stated reference weight, not a recommended serving. Missing values are not zero.
          </p>
          <dl>
            {measurements.map(e => (
              <div key={e.nutrientId}><dt>{index.nutrients.get(e.nutrientId)?.name}</dt><dd>{e.amount} {e.unit} per {e.per}</dd></div>
            ))}
          </dl>
          <SourceList index={index} refs={[{ sourceId: food.composition.sourceId }]} />
        </details>
      )}

      {food.preparationTips.length > 0 && (
        <section className="drawer-sec">
          <h3>
            <Icon name="bowl" size={16} /> How to enjoy it
          </h3>
          <ul className="ticks">
            {food.preparationTips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="drawer-sec drawer-sec--warn">
        <h3>
          <Icon name="alert" size={16} /> Take care if
        </h3>
        <ul className="ticks ticks--warn">
          {cautions.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        {food.allergens.length > 0 && (
          <div className="pill-row">
            {food.allergens.map((a) => (
              <span key={a} className="pill pill--warn">
                Contains {ALLERGEN_LABELS[a].toLowerCase()}
              </span>
            ))}
          </div>
        )}
      </section>

      {(pairings.length > 0 || alsoFor.length > 0) && (
        <section className="drawer-sec">
          <h3>
            <Icon name="orbit" size={16} /> Connections
          </h3>
          {pairings.map((p) => (
            <div key={p.id} className="pairing">
              <div className="pairing__foods">
                {p.foodIds.map((id) => {
                  const f = index.foods.get(id);
                  return f ? (
                    <button key={id} type="button" className="pairing__food" onClick={() => onSelect(id)} disabled={id === foodId} title={f.name}>
                      {f.image && <img src={imageUrl(f.image, 192)} alt="" />}
                      <span>{f.name}</span>
                    </button>
                  ) : null;
                })}
              </div>
              <p>
                <strong>{p.title}.</strong> {p.note}
              </p>
            </div>
          ))}
          {alsoFor.length > 0 && (
            <>
              <p className="dock-sub">Also often suggested for</p>
              <div className="pill-row">
                {alsoFor.map((c) => (
                  <button key={c.id} type="button" className="pill pill--btn" onClick={() => onQuery(c.name)}>
                    <span aria-hidden="true">{c.icon}</span> {c.name}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      <section className="drawer-sec">
        <h3>
          <Icon name="shield" size={16} /> Sources
        </h3>
        <SourceList index={index} refs={[...food.sourceRefs, ...(ranked?.reasons.flatMap((r) => r.sourceRefs) ?? [])]} max={8} />
        <p className="dock-note">Dataset confidence {Math.round(food.datasetConfidence * 100)}%. Education, not diagnosis.</p>
      </section>

      <div className="drawer-actions">
        <button type="button" className="btn btn--ghost" aria-label="Previous food" disabled={!prev} onClick={() => prev && onSelect(prev)}>
          <Icon name="back" size={16} /> <span className="drawer-actions__label">Previous</span>
        </button>
        <button type="button" className="btn drawer-actions__main" onClick={() => onQuery(`what goes well with ${food.name}`)}>
          <Icon name="orbit" size={16} /> Foods like this
        </button>
        <button type="button" className="btn btn--ghost" aria-label="Next food" disabled={!next} onClick={() => next && onSelect(next)}>
          <span className="drawer-actions__label">Next</span> <Icon name="arrow" size={16} />
        </button>
      </div>
    </Dialog>
  );
}
