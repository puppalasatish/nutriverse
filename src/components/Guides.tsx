import { useState, type CSSProperties } from 'react';
import { imageUrl, type DataIndex } from '../data/dataIndex.ts';
import type { DietPlan } from '../data/schema.ts';
import { signalQuery } from '../search/lexicon.ts';
import { Dialog } from './Dialog.tsx';
import { Icon } from './Icon.tsx';
import { SourceList } from './Sources.tsx';

const STANCE: Record<DietPlan['stance'], { label: string; color: string }> = {
  recommended: { label: 'Recommended for most', color: '#4ade80' },
  situational: { label: 'Situational', color: '#22d3ee' },
  supervised: { label: 'Needs supervision', color: '#fbbf24' },
  avoid: { label: 'Generally avoid', color: '#fb7185' },
};

function FoodStrip({ index, ids, onFood, max = 8 }: { index: DataIndex; ids: string[]; onFood: (id: string) => void; max?: number }) {
  const foods = ids.map((id) => index.foods.get(id)).filter((f) => f?.image).slice(0, max);
  if (!foods.length) return null;
  return (
    <div className="food-strip">
      {foods.map((f) => (
        <button key={f!.id} type="button" className="food-strip__item" onClick={() => onFood(f!.id)} style={{ '--c': f!.image!.color } as CSSProperties}>
          <img src={imageUrl(f!.image!, 192)} alt="" loading="lazy" decoding="async" />
          <span>{f!.name}</span>
        </button>
      ))}
    </div>
  );
}

export function DietsDialog({ index, onClose, onQuery, onFood }: { index: DataIndex; onClose: () => void; onQuery: (t: string) => void; onFood: (id: string) => void }) {
  const diets = index.data.diets;
  const [activeId, setActiveId] = useState(diets[0]?.id ?? '');
  const d = index.diets.get(activeId) ?? diets[0];
  const go = (fn: () => void) => {
    onClose();
    fn();
  };
  return (
    <Dialog title="Popular diets, honestly compared" eyebrow="Diets" onClose={onClose} size="xl" className="guide">
      <p className="lead">The eating patterns people ask about most — what the evidence supports, who they suit, and who should skip them.</p>
      <div className="guide__layout">
        <div className="guide__list" role="tablist" aria-label="Diets" aria-orientation="vertical">
          {diets.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={x.id === d?.id}
              className={`guide__tab${x.id === d?.id ? ' is-on' : ''}`}
              style={{ '--c': STANCE[x.stance].color } as CSSProperties}
              onClick={() => setActiveId(x.id)}
            >
              <i aria-hidden="true" />
              <span>
                {x.name}
                <small>{x.eyebrow}</small>
              </span>
            </button>
          ))}
        </div>
        {d && (
          <article className="guide__detail" role="tabpanel" key={d.id} style={{ '--c': STANCE[d.stance].color } as CSSProperties}>
            <span className="stance">{STANCE[d.stance].label}</span>
            <h3 className="guide__title">{d.name}</h3>
            <p className="guide__summary">{d.summary}</p>
            <p className="guide__rule">
              <Icon name="book" size={15} /> <strong>The rule:</strong> {d.rule}
            </p>
            <FoodStrip index={index} ids={d.foodIds} onFood={(id) => go(() => onFood(id))} />
            <div className="guide__cols">
              <div className="guide__box guide__box--ok">
                <h4>
                  <Icon name="check" size={15} /> {d.goodForLabel}
                </h4>
                <ul className="ticks">
                  {d.goodFor.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
              <div className="guide__box guide__box--warn">
                <h4>
                  <Icon name="alert" size={15} /> {d.avoidLabel}
                </h4>
                <ul className="ticks ticks--warn">
                  {d.avoidIf.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            </div>
            <p className="guide__verdict">
              <strong>Verdict:</strong> {d.verdict}
            </p>
            <p className="dock-note">
              <strong>Best for:</strong> {d.bestFor}
            </p>
            {(d.concernIds.length > 0 || d.limitIds.length > 0) && (
              <div className="pill-row">
                {d.concernIds.map((id) => {
                  const c = index.concerns.get(id);
                  return c ? (
                    <button key={id} type="button" className="pill pill--btn" onClick={() => go(() => onQuery(c.name))}>
                      <span aria-hidden="true">{c.icon}</span> {c.name}
                    </button>
                  ) : null;
                })}
                {d.limitIds.map((id) => {
                  const l = index.limits.get(id);
                  return l ? (
                    <span key={id} className="pill pill--warn">
                      Limit: {l.name}
                    </span>
                  ) : null;
                })}
              </div>
            )}
            <SourceList index={index} refs={d.sourceRefs} max={4} />
          </article>
        )}
      </div>
    </Dialog>
  );
}

export function SignalsDialog({ index, onClose, onQuery, onFood }: { index: DataIndex; onClose: () => void; onQuery: (t: string) => void; onFood: (id: string) => void }) {
  const [kind, setKind] = useState<'all' | 'low' | 'excess'>('all');
  const signals = index.data.signals.filter((s) => kind === 'all' || s.kind === kind);
  const go = (fn: () => void) => {
    onClose();
    fn();
  };
  return (
    <Dialog title="What your body may be telling you" eyebrow="Body signals" onClose={onClose} size="xl" className="guide">
      <p className="lead">
        Everyday signs people often link to too little — or too much — of something. <strong>Many conditions cause the same signs</strong>, so treat these
        as conversation starters with a doctor, and a blood test as the only real answer.
      </p>
      <div className="segmented" role="radiogroup" aria-label="Kind">
        {(
          [
            ['all', 'All'],
            ['low', 'Too little'],
            ['excess', 'Too much'],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'is-on' : ''} onClick={() => setKind(k)}>
            {label}
          </button>
        ))}
      </div>
      <div className="signal-grid">
        {signals.map((s) => {
          const n = s.nutrientId ? index.nutrients.get(s.nutrientId) : undefined;
          const l = s.limitId ? index.limits.get(s.limitId) : undefined;
          const color = n?.color ?? (s.kind === 'excess' ? '#fb7185' : '#22d3ee');
          return (
            <article key={s.id} className={`signal signal--${s.kind}`} style={{ '--c': color } as CSSProperties}>
              <header>
                <span className="signal__badge">{n?.shortName ?? (l ? '!' : '•')}</span>
                <div>
                  <p className="eyebrow">{s.kind === 'low' ? `Low ${n?.name ?? ''}`.trim() : `Too much ${l?.name ?? n?.name ?? ''}`.trim()}</p>
                  <h3>{s.title}</h3>
                </div>
              </header>
              <ul className="ticks">
                {s.signs.slice(0, 5).map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              <p className="signal__fix">
                <Icon name="leaf" size={14} /> {s.fix}
              </p>
              <FoodStrip index={index} ids={s.foodIds} onFood={(id) => go(() => onFood(id))} max={5} />
              <button type="button" className="btn btn--sm" onClick={() => go(() => onQuery(signalQuery(s)))}>
                <Icon name="orbit" size={15} /> Show foods in the universe
              </button>
            </article>
          );
        })}
      </div>
    </Dialog>
  );
}
