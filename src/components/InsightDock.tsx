import { useState, type CSSProperties, type ReactNode } from 'react';
import type { Analysis } from '../ai/intentPipeline.ts';
import { imageUrl, type DataIndex } from '../data/dataIndex.ts';
import { foodArtwork } from '../data/foodArtwork.ts';
import type { Concern, Medicine } from '../data/schema.ts';
import { shortBrand } from '../medicines/interactions.ts';
import type { RankResult, RankedFood } from '../ranking/rankFoods.ts';
import { signalQuery } from '../search/lexicon.ts';
import { ZONE_COLORS } from '../visualization/layout.ts';
import { EVIDENCE_LABEL } from '../app/describe.ts';
import { Icon } from './Icon.tsx';
import { MedicineArt } from './MedicineArt.tsx';
import { SourceList } from './Sources.tsx';

interface InsightDockProps {
  index: DataIndex;
  analysis: Analysis;
  result: RankResult;
  selectedId: string | null;
  sheet: boolean;
  onSelectFood: (id: string) => void;
  onQuery: (text: string) => void;
  onOpenPharmacy: (medicineId?: string) => void;
}

function Section({ title, icon, children, tone }: { title: string; icon?: Parameters<typeof Icon>[0]['name']; children: ReactNode; tone?: 'warn' | 'care' }) {
  return (
    <section className={`dock-sec${tone ? ` dock-sec--${tone}` : ''}`}>
      <h3 className="dock-sec__title">
        {icon && <Icon name={icon} size={15} />}
        {title}
      </h3>
      {children}
    </section>
  );
}

function TopPicks({ index, foods, selectedId, onSelect, title = 'Top picks' }: { index: DataIndex; foods: RankedFood[]; selectedId: string | null; onSelect: (id: string) => void; title?: string }) {
  if (!foods.length) return null;
  return (
    <Section title={title} icon="sparkles">
      <ol className="picks">
        {foods.slice(0, 6).map((rf) => (
          <li key={rf.food.id}>
            <button type="button" className={`pick${selectedId === rf.food.id ? ' is-on' : ''}`} onClick={() => onSelect(rf.food.id)}>
              <span className="pick__img" style={{ '--c': rf.food.image?.color ?? '#4ade80' } as CSSProperties}>
                <img src={foodArtwork(rf.food, 192)} alt="" loading="lazy" decoding="async" />
              </span>
              <span className="pick__body">
                <span className="pick__name">
                  {rf.food.name}
                  {rf.shared && <span className="tag tag--shared">both goals</span>}
                </span>
                <span className="pick__reason">{rf.reasons[0]?.text ?? rf.food.tagline}</span>
                <span className="pick__meta">
                  <span className="meter" aria-label={`Match ${Math.round(rf.display * 100)}%`}>
                    <i style={{ width: `${Math.round(rf.display * 100)}%` }} />
                  </span>
                  {EVIDENCE_LABEL[rf.evidence].label}
                  {rf.nutrients.slice(0, 2).map((n) => (
                    <span key={n} className="pick__nut">
                      {index.nutrients.get(n)?.shortName ?? n}
                    </span>
                  ))}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function NutrientChips({ index, ids, onQuery }: { index: DataIndex; ids: string[]; onQuery: (t: string) => void }) {
  if (!ids.length) return null;
  return (
    <div className="nut-chips">
      {ids.map((id) => {
        const n = index.nutrients.get(id);
        if (!n) return null;
        return (
          <button key={id} type="button" className="nut-chip" style={{ '--c': n.color } as CSSProperties} onClick={() => onQuery(`foods rich in ${n.name}`)} title={n.functions[0]}>
            <i />
            {n.name}
          </button>
        );
      })}
    </div>
  );
}

function MedicineStrip({ meds, onOpen }: { meds: Medicine[]; onOpen: (id?: string) => void }) {
  if (!meds.length) return null;
  return (
    <Section title="Medicine label reference" icon="pill">
      <p className="dock-note">
        Education, not a recommendation to take a medicine. Some products require a prescription. Check the exact pack and ask a pharmacist or doctor.
      </p>
      <div className="med-strip">
        {meds.slice(0, 6).map((m) => (
          <button key={m.id} type="button" className="med-mini" onClick={() => onOpen(m.id)}>
            <MedicineArt form={m.form} group={m.group} size={56} />
            <span className="med-mini__name">{shortBrand(m)}</span>
            <span className="med-mini__use">{m.activeIngredients.map((a) => a.name).join(' + ')}</span>
            {m.access === 'prescription' && <span className="tag tag--warn">Prescription required</span>}
          </button>
        ))}
      </div>
      <button type="button" className="link-btn" onClick={() => onOpen()}>
        Open the medicine guide <Icon name="chevronRight" size={14} />
      </button>
    </Section>
  );
}

function ConcernPanel({ index, concern, foods, selectedId, onSelectFood, onQuery, onOpenPharmacy }: {
  index: DataIndex;
  concern: Concern;
  foods: RankedFood[];
  selectedId: string | null;
  onSelectFood: (id: string) => void;
  onQuery: (t: string) => void;
  onOpenPharmacy: (id?: string) => void;
}) {
  const meds = concern.medicineIds.map((id) => index.medicines.get(id)).filter((m): m is Medicine => Boolean(m));
  const notes = concern.guidance.filter((g) => g.kind === 'note');
  const care = concern.guidance.filter((g) => g.kind === 'seek-care');
  return (
    <>
      <header className="dock-hero">
        <span className="dock-hero__icon" aria-hidden="true">
          {concern.icon}
        </span>
        <div>
          <h2 className="dock-hero__title">{concern.name}</h2>
          <p className="dock-hero__text">{concern.description}</p>
        </div>
      </header>
      {concern.notice && (
        <p className="callout callout--info">
          <Icon name="info" size={16} />
          {concern.notice}
        </p>
      )}
      <TopPicks index={index} foods={foods} selectedId={selectedId} onSelect={onSelectFood} />
      {concern.keyNutrients.length > 0 && (
        <Section title="Nutrients that matter here" icon="flask">
          <NutrientChips index={index} ids={concern.keyNutrients} onQuery={onQuery} />
        </Section>
      )}
      {concern.avoidOrLimit.length > 0 && (
        <Section title="Go easy on" icon="minus" tone="warn">
          <ul className="limit-list">
            {concern.avoidOrLimit.map((a) => {
              const l = index.limits.get(a.limitId);
              if (!l) return null;
              return (
                <li key={a.limitId}>
                  <span className="limit-list__img">{l.image ? <img src={imageUrl(l.image, 192)} alt="" loading="lazy" /> : <Icon name="minus" size={16} />}</span>
                  <span>
                    <strong>{l.name}</strong>
                    <small>{a.note ?? l.why}</small>
                  </span>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
      {concern.lifestyleTips.length > 0 && (
        <Section title="Everyday habits" icon="leaf">
          <ul className="ticks">
            {concern.lifestyleTips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </Section>
      )}
      {notes.length > 0 && (
        <Section title="What public-health guidance says" icon="book">
          <ul className="guidance">
            {notes.map((g) => (
              <li key={g.text}>
                {g.text}
                <small>{index.sources.get(g.sourceId)?.publisher}</small>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <MedicineStrip meds={meds} onOpen={onOpenPharmacy} />
      {(concern.escalationRules.length > 0 || care.length > 0 || concern.labTests.length > 0) && (
        <Section title="When to see a doctor" icon="alert" tone="care">
          <ul className="care-list">
            {concern.escalationRules.map((r) => (
              <li key={r.text} className={`care-list__item care-list__item--${r.level}`}>
                <span className="care-list__level">{r.level === 'see-doctor' ? 'See a doctor' : r.level === 'urgent' ? 'Urgent' : 'Emergency'}</span>
                {r.text}
              </li>
            ))}
            {care.map((g) => (
              <li key={g.text} className="care-list__item">
                {g.text}
              </li>
            ))}
          </ul>
          {concern.labTests.length > 0 && (
            <>
              <p className="dock-sub">Tests you could ask your doctor about</p>
              <div className="pill-row">
                {concern.labTests.map((t) => (
                  <span key={t} className="pill">
                    {t}
                  </span>
                ))}
              </div>
            </>
          )}
        </Section>
      )}
      {concern.related.length > 0 && (
        <Section title="People also explore" icon="orbit">
          <div className="pill-row">
            {concern.related.map((id) => {
              const c = index.concerns.get(id);
              return c ? (
                <button key={id} type="button" className="pill pill--btn" onClick={() => onQuery(c.name)}>
                  <span aria-hidden="true">{c.icon}</span> {c.name}
                </button>
              ) : null;
            })}
          </div>
        </Section>
      )}
      <Section title="Sources" icon="shield">
        <SourceList index={index} refs={[...concern.sourceRefs, ...concern.guidance.map((g) => ({ sourceId: g.sourceId }))]} />
      </Section>
    </>
  );
}

function NutrientPanel({ index, ids, foods, selectedId, onSelectFood, onQuery }: {
  index: DataIndex;
  ids: string[];
  foods: RankedFood[];
  selectedId: string | null;
  onSelectFood: (id: string) => void;
  onQuery: (t: string) => void;
}) {
  const nutrients = ids.map((id) => index.nutrients.get(id)).filter((n) => n !== undefined);
  const signals = index.data.signals.filter((s) => s.nutrientId && ids.includes(s.nutrientId));
  const concerns = index.data.concerns.filter((c) => c.keyNutrients.some((k) => ids.includes(k))).slice(0, 8);
  return (
    <>
      {nutrients.map((n) => (
        <header key={n.id} className="dock-hero">
          <span className="dock-hero__dot" style={{ '--c': n.color } as CSSProperties} aria-hidden="true">
            {n.shortName}
          </span>
          <div>
            <h2 className="dock-hero__title">{n.name}</h2>
            <p className="dock-hero__text">{n.functions.slice(0, 2).join(' · ')}</p>
            {n.qualifier && <p className="dock-note">{n.qualifier}</p>}
            {n.threshold && <p className="dock-note">Composition criterion: {n.threshold}</p>}
            {n.dailyNeed && (
              <p className="dock-hero__need">
                <Icon name="gauge" size={14} /> Daily need: {n.dailyNeed}
              </p>
            )}
          </div>
        </header>
      ))}
      <TopPicks index={index} foods={foods} selectedId={selectedId} onSelect={onSelectFood} title="Matching food sources" />
      {nutrients[0] && nutrients[0].functions.length > 2 && (
        <Section title="What it does" icon="flask">
          <ul className="ticks">
            {nutrients.flatMap((n) => n.functions).map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </Section>
      )}
      {signals.length > 0 && (
        <Section title="Signs people associate with too little or too much" icon="pulse">
          <div className="pill-row">
            {signals.map((s) => (
              <button key={s.id} type="button" className={`pill pill--btn pill--${s.kind}`} onClick={() => onQuery(signalQuery(s))}>
                {s.title}
              </button>
            ))}
          </div>
        </Section>
      )}
      {concerns.length > 0 && (
        <Section title="Goals where it matters" icon="heart">
          <div className="pill-row">
            {concerns.map((c) => (
              <button key={c.id} type="button" className="pill pill--btn" onClick={() => onQuery(c.name)}>
                <span aria-hidden="true">{c.icon}</span> {c.name}
              </button>
            ))}
          </div>
        </Section>
      )}
      <Section title="Sources" icon="shield">
        <SourceList index={index} refs={nutrients.flatMap((n) => n.sourceRefs)} />
      </Section>
    </>
  );
}

function FoodPanel({ index, foodId, foods, selectedId, onSelectFood, onQuery }: {
  index: DataIndex;
  foodId: string;
  foods: RankedFood[];
  selectedId: string | null;
  onSelectFood: (id: string) => void;
  onQuery: (t: string) => void;
}) {
  const food = index.foods.get(foodId);
  if (!food) return null;
  const pairings = index.pairingsByFood.get(foodId) ?? [];
  return (
    <>
      <header className="dock-hero dock-hero--food">
        <img className="dock-hero__photo" src={foodArtwork(food, 384)} alt={food.image?.alt ?? 'Food group illustration'} />
        <div>
          <h2 className="dock-hero__title">{food.name}</h2>
          <p className="dock-hero__text">{food.tagline}</p>
          <button type="button" className="link-btn" onClick={() => onSelectFood(food.id)}>
            Full details <Icon name="chevronRight" size={14} />
          </button>
        </div>
      </header>
      {pairings.length > 0 && (
        <Section title="Classic pairings" icon="plate">
          <ul className="guidance">
            {pairings.map((p) => (
              <li key={p.id}>
                <strong>{p.title}</strong> — {p.note}
              </li>
            ))}
          </ul>
        </Section>
      )}
      <TopPicks index={index} foods={foods.filter((f) => f.food.id !== foodId)} selectedId={selectedId} onSelect={onSelectFood} title="Good neighbours" />
      <Section title={`${food.name} brings`} icon="flask">
        <NutrientChips index={index} ids={food.nutrients.slice(0, 10)} onQuery={onQuery} />
      </Section>
    </>
  );
}

function SignalPanel({ index, signalId, foods, selectedId, onSelectFood, onQuery }: {
  index: DataIndex;
  signalId: string;
  foods: RankedFood[];
  selectedId: string | null;
  onSelectFood: (id: string) => void;
  onQuery: (t: string) => void;
}) {
  const s = index.signals.get(signalId);
  if (!s) return null;
  const n = s.nutrientId ? index.nutrients.get(s.nutrientId) : undefined;
  const l = s.limitId ? index.limits.get(s.limitId) : undefined;
  return (
    <>
      <header className="dock-hero">
        <span className={`dock-hero__icon dock-hero__icon--${s.kind}`} aria-hidden="true">
          <Icon name="pulse" size={26} />
        </span>
        <div>
          <p className="eyebrow">{s.kind === 'low' ? 'Often linked to too little' : 'Often linked to too much'}</p>
          <h2 className="dock-hero__title">{s.title}</h2>
          <p className="dock-hero__text">{s.fix}</p>
        </div>
      </header>
      <p className="callout callout--info">
        <Icon name="info" size={16} />
        These signs have many possible causes. A simple blood test is the only way to know — ask a doctor if they persist.
      </p>
      <Section title="Signs people notice" icon="pulse">
        <ul className="ticks">
          {s.signs.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </Section>
      <TopPicks index={index} foods={foods} selectedId={selectedId} onSelect={onSelectFood} title="Foods often suggested" />
      {n && (
        <Section title="The nutrient involved" icon="flask">
          <NutrientChips index={index} ids={[n.id]} onQuery={onQuery} />
        </Section>
      )}
      {l && (
        <Section title="Worth cutting back" icon="minus" tone="warn">
          <p className="dock-note">
            <strong>{l.name}</strong> — {l.why}
          </p>
        </Section>
      )}
      <Section title="Sources" icon="shield">
        <SourceList index={index} refs={s.sourceRefs} />
      </Section>
    </>
  );
}

export function InsightDock({ index, analysis, result, selectedId, sheet, onSelectFood, onQuery, onOpenPharmacy }: InsightDockProps) {
  const { intent } = analysis;
  const concerns = intent.concernIds.map((id) => index.concerns.get(id)).filter((c): c is Concern => Boolean(c));
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState(false);
  const active = concerns[Math.min(tab, concerns.length - 1)];
  const foodsFor = (concernId: string) =>
    result.foods.filter((f) => (f.perConcern[concernId] ?? 0) > 0).sort((a, b) => (b.perConcern[concernId] ?? 0) - (a.perConcern[concernId] ?? 0));

  let body: ReactNode = null;
  if (intent.mode === 'concern' && active) {
    body = (
      <ConcernPanel
        key={active.id}
        index={index}
        concern={active}
        foods={concerns.length > 1 ? foodsFor(active.id) : result.foods}
        selectedId={selectedId}
        onSelectFood={onSelectFood}
        onQuery={onQuery}
        onOpenPharmacy={onOpenPharmacy}
      />
    );
  } else if (intent.mode === 'nutrient') {
    body = <NutrientPanel index={index} ids={intent.nutrientIds} foods={result.foods} selectedId={selectedId} onSelectFood={onSelectFood} onQuery={onQuery} />;
  } else if (intent.mode === 'food' && intent.foodIds[0]) {
    body = <FoodPanel index={index} foodId={intent.foodIds[0]} foods={result.foods} selectedId={selectedId} onSelectFood={onSelectFood} onQuery={onQuery} />;
  } else if (intent.mode === 'signal' && intent.signalIds[0]) {
    body = <SignalPanel index={index} signalId={intent.signalIds[0]} foods={result.foods} selectedId={selectedId} onSelectFood={onSelectFood} onQuery={onQuery} />;
  }
  if (!body) return null;

  return (
    <aside
      className={`dock${sheet ? ' dock--sheet' : ''}${sheet && open ? ' is-open' : ''}`}
      data-exclude={sheet ? 'bottom' : 'right'}
      aria-label="Guidance for your search"
    >
      {sheet && (
        <button type="button" className="dock__handle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <i aria-hidden="true" />
          <span>{open ? 'Show the food universe' : 'Guidance, top picks & sources'}</span>
          <Icon name="chevronDown" size={16} />
        </button>
      )}
      {concerns.length > 1 && (
        <div className="dock__tabs" role="tablist" aria-label="Your goals">
          {concerns.map((c, i) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={c.id === active?.id}
              className={c.id === active?.id ? 'is-on' : ''}
              style={{ '--c': ZONE_COLORS[i % ZONE_COLORS.length] } as CSSProperties}
              onClick={() => {
                setTab(i);
                setOpen(true);
              }}
            >
              <span aria-hidden="true">{c.icon}</span>
              {c.name}
            </button>
          ))}
        </div>
      )}
      <div className="dock__scroll">{body}</div>
    </aside>
  );
}
