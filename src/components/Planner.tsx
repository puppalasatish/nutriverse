import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { DataIndex } from '../data/dataIndex.ts';
import { foodArtwork } from '../data/foodArtwork.ts';
import { ALLERGENS, type Allergen } from '../data/schema.ts';
import { EVIDENCE_LABEL } from '../app/describe.ts';
import { anchorOptions, currentAnchor, periodLabel, shiftAnchor, todayIso, WEEK_DAYS } from '../planner/calendar.ts';
import {
  DEFAULT_CHOICE,
  GENERAL_GOAL_ID,
  buildPlan,
  countTicks,
  realConcernIds,
  realNutrientIds,
  tickId,
  type FoodPlan,
  type PlanDay,
  type PlanItem,
  type PlanPeriod,
  type PlannerChoice,
} from '../planner/plan.ts';
import { buildGuidedQuery } from '../planner/guided.ts';
import { clearPlannerData, loadChoice, loadDates, loadTheme, loadTicks, saveChoice, saveDates, saveTheme, saveTicks } from '../planner/storage.ts';
import { coverageRows, resizeDates, withPlannedDates, type CoverageRows } from '../planner/coverage.ts';
import { FrequencyList, ShoppingList, VarietySummary } from './PlannerLists.tsx';
import { ALLERGEN_LABELS, DIET_LABELS, type DietFilter, type FoodFilters } from '../ranking/filters.ts';
import { classifySafety, type SafetyResult } from '../safety/classifySafety.ts';
import { LEVEL_RANK } from '../safety/redFlags.ts';
import type { GuidedSelection } from '../search/types.ts';
import { Dialog } from './Dialog.tsx';
import { GuidedPickers } from './GuidedSearch.tsx';
import { Icon } from './Icon.tsx';
import { SafetyAlert, SafetyBanner } from './SafetyAlert.tsx';

const DIETS: DietFilter[] = ['all', 'veg', 'egg', 'non-veg'];
const PERIOD_LABEL: Record<PlanPeriod, string> = { week: 'Weekly', month: 'Monthly' };
const PERIOD_NOUN: Record<PlanPeriod, string> = { week: 'week', month: 'month' };
const HELP_LABEL: Record<string, string> = { emergency: 'Emergency', urgent: 'Urgent', 'see-doctor': 'See a doctor' };
const NO_CLEARANCE = 'No note here does not mean a food suits every condition. Check portions and choices with your doctor or dietitian.';

export type PlannerPreset = 'general' | null;

interface PlannerProps {
  index: DataIndex;
  /** The results filters, used when the planner has no saved preferences yet. */
  initialFilters: FoodFilters;
  preset: PlannerPreset;
  onClose: () => void;
  onExplore: (query: string, selection: GuidedSelection, filters: Pick<FoodFilters, 'diet' | 'excludeAllergens'>) => void;
}

function initialChoice(preset: PlannerPreset, filters: FoodFilters): PlannerChoice {
  const saved = loadChoice();
  const prefs = saved.diet !== 'all' || saved.excludeAllergens.length ? saved : { ...saved, diet: filters.diet, excludeAllergens: filters.excludeAllergens };
  return preset === 'general' ? { ...prefs, concernIds: [GENERAL_GOAL_ID], nutrientIds: [] } : prefs;
}

const worst = (a: SafetyResult, b: SafetyResult) => (LEVEL_RANK[b.level] > LEVEL_RANK[a.level] ? b : a);
const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

export function Planner({ index, initialFilters, preset, onClose, onExplore }: PlannerProps) {
  const [choice, setChoice] = useState<PlannerChoice>(() => initialChoice(preset, initialFilters));
  const [typed, setTyped] = useState({ concern: '', nutrient: '' });
  const [anchors, setAnchors] = useState<Record<PlanPeriod, string>>(() => ({ week: currentAnchor('week'), month: currentAnchor('month') }));
  const anchor = anchors[choice.period];
  const plan = useMemo(() => buildPlan(index, choice, anchor), [index, choice, anchor]);
  const safety = useMemo(() => worst(classifySafety(typed.concern), classifySafety(typed.nutrient)), [typed]);
  const query = buildGuidedQuery(index, choice.concernIds, choice.nutrientIds);
  const [cleared, setCleared] = useState(0);
  const [theme, setTheme] = useState(loadTheme);
  const [monthlyView, setMonthlyView] = useState<'calendar' | 'coverage'>('calendar');
  // Result of the latest write; a failed save keeps the checklist working for this visit.
  const [saveFailed, setSaveFailed] = useState(false);
  // Only choices the user makes are saved; opening the planner or clearing it stores nothing.
  const update = (patch: Partial<PlannerChoice>) => {
    const next = { ...choice, ...patch };
    setChoice(next);
    setSaveFailed(!saveChoice(next));
  };
  const clearSaved = (): boolean => {
    if (!clearPlannerData()) return false;
    setChoice(DEFAULT_CHOICE);
    setTheme('light');
    setMonthlyView('calendar');
    setCleared((n) => n + 1);
    setSaveFailed(false);
    return true;
  };

  return (
    <Dialog title="Food checklist planner" eyebrow="Planner" onClose={onClose} size="xl" className={`planner planner--${theme}`}>
      <p className="lead">
        Pick goals and nutrients &mdash; or nothing at all for a balanced plan. Your checklist is built from NutriVerse&rsquo;s curated, ranked foods,
        respects your diet and allergen choices, and can be ticked off and printed.
      </p>

      <div className="planner__layout">
        <section className="planner__setup" aria-labelledby="planner-setup-title">
          <h3 id="planner-setup-title" className="visually-hidden">
            Plan settings
          </h3>
          <div className="planner__step">
            <h4>
              <span aria-hidden="true">1</span> Focus
            </h4>
            <GuidedPickers
              index={index}
              concernIds={choice.concernIds}
              nutrientIds={choice.nutrientIds}
              onConcernsChange={(concernIds) => update({ concernIds })}
              onNutrientsChange={(nutrientIds) => update({ nutrientIds })}
              onFilterText={(picker, text) => setTyped((t) => ({ ...t, [picker]: text }))}
            />
            <p className="planner__hint">Leave both empty, or choose &ldquo;No specific issue&rdquo;, for a general balanced checklist.</p>
          </div>

          <div className="planner__step">
            <h4>
              <span aria-hidden="true">2</span> Eating preferences
            </h4>
            <div className="segmented planner__segmented" role="radiogroup" aria-label="Diet">
              {DIETS.map((d) => (
                <button key={d} type="button" role="radio" aria-checked={choice.diet === d} className={choice.diet === d ? 'is-on' : ''} onClick={() => update({ diet: d })}>
                  {d === 'veg' && <i className="diet-dot diet-dot--veg" aria-hidden="true" />}
                  {d === 'non-veg' && <i className="diet-dot diet-dot--nonveg" aria-hidden="true" />}
                  {DIET_LABELS[d]}
                </button>
              ))}
            </div>
            <p className="planner__label" id="planner-allergens">
              Leave out foods labelled with
            </p>
            <div className="planner__chips" role="group" aria-labelledby="planner-allergens">
              {ALLERGENS.map((a: Allergen) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={choice.excludeAllergens.includes(a)}
                  className={`mini-chip mini-chip--warn${choice.excludeAllergens.includes(a) ? ' is-on' : ''}`}
                  onClick={() => update({ excludeAllergens: toggle(choice.excludeAllergens, a) })}
                >
                  {choice.excludeAllergens.includes(a) && <Icon name="close" size={12} />}
                  {ALLERGEN_LABELS[a]}
                </button>
              ))}
            </div>
            <p className="planner__hint">Uses curated allergen labels. Always read ingredient labels for packaged or mixed foods.</p>
          </div>

          <div className="planner__step">
            <h4>
              <span aria-hidden="true">3</span> Checklist period
            </h4>
            <div className="segmented planner__segmented" role="radiogroup" aria-label="Checklist length">
              {(['week', 'month'] as const).map((p) => (
                <button key={p} type="button" role="radio" aria-checked={choice.period === p} className={choice.period === p ? 'is-on' : ''} onClick={() => update({ period: p })}>
                  {PERIOD_LABEL[p]}
                </button>
              ))}
            </div>
            <PeriodPicker period={choice.period} anchor={anchor} onChange={(a) => setAnchors((prev) => ({ ...prev, [choice.period]: a }))} />
          </div>
          <section className="planner__step">
            <h4><span aria-hidden="true">4</span> Screen &amp; PDF style</h4>
            <div className="segmented planner__segmented" role="group" aria-label="Planner theme">
              {(['light', 'dark'] as const).map(t => <button key={t} type="button" className={theme === t ? 'is-on' : ''} aria-pressed={theme === t}
                onClick={() => { setTheme(t); setSaveFailed(!saveTheme(t)); }}>{t === 'light' ? 'Light' : 'Dark'}</button>)}
            </div>
            <p className="planner__hint">Light uses less ink. For a PDF, enable Background graphics and turn off Headers and footers in the browser print dialog.</p>
          </section>
          <SavedData onClear={clearSaved} />
        </section>

        <section className="planner__result" aria-labelledby="planner-result-title">
          {saveFailed && (
            <p className="plan-note plan-note--warn" role="alert">
              <Icon name="alert" size={14} /> Couldn&rsquo;t save planner changes on this device. Your checklist still works while it is open, but choices and ticks may be
              missing next time. Print it to keep a copy.
            </p>
          )}
          {safety.blocksFoods ? (
            <SafetyAlert safety={safety} onBack={onClose} />
          ) : (
            <PlanView
              key={`${plan.key}|${plan.period}|${plan.anchor}|${cleared}`}
              index={index}
              plan={plan}
              choice={choice}
              theme={theme}
              monthlyView={monthlyView}
              onView={setMonthlyView}
              safety={safety}
              canExplore={plan.mode !== 'general' && Boolean(query)}
              onExplore={() =>
                onExplore(
                  query,
                  {
                    concernIds: realConcernIds(choice.concernIds),
                    nutrientIds: realNutrientIds(choice.nutrientIds),
                    typedText: [typed.concern, typed.nutrient].map((t) => t.trim()).filter(Boolean).join(', '),
                  },
                  { diet: choice.diet, excludeAllergens: choice.excludeAllergens },
                )
              }
              onReset={(patch) => update(patch)}
              onSaved={(ok) => setSaveFailed(!ok)}
            />
          )}
        </section>
      </div>
    </Dialog>
  );
}

function SavedData({ onClear }: { onClear: () => boolean }) {
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState<'cleared' | 'failed' | null>(null);
  return (
    <div className="planner__saved" role="group" aria-labelledby="planner-saved-title">
      <p className="planner__label" id="planner-saved-title">
        <Icon name="lock" size={14} /> Saved on this device only
      </p>
      <p className="planner__hint">
        Your choices, monthly targets, theme and ticks are kept in this browser&rsquo;s local storage. Nothing is sent anywhere.
      </p>
      {confirm ? (
        <p className="planner__confirm">
          Clear all saved planner choices, targets, theme and ticks?
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setResult(onClear() ? 'cleared' : 'failed');
              setConfirm(false);
            }}
          >
            Yes, clear
          </button>
          <button type="button" className="link-btn" onClick={() => setConfirm(false)}>
            Keep
          </button>
        </p>
      ) : (
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            setConfirm(true);
            setResult(null);
          }}
        >
          Clear saved planner data
        </button>
      )}
      <p className="planner__hint" role="status">
        {result === 'cleared' ? 'Saved planner data cleared.' : ''}
      </p>
      {result === 'failed' && (
        <p className="plan-note plan-note--warn" role="alert">
          Couldn&rsquo;t clear saved planner data: this browser blocked access to its storage. Nothing was removed. Try again, or clear this site&rsquo;s data in
          your browser settings.
        </p>
      )}
    </div>
  );
}

function PeriodPicker({ period, anchor, onChange }: { period: PlanPeriod; anchor: string; onChange: (anchor: string) => void }) {
  const id = useId();
  const noun = PERIOD_NOUN[period];
  const current = currentAnchor(period);
  return (
    <div className="planner__period">
      <label className="planner__label" htmlFor={id}>
        {period === 'week' ? 'Week (Monday to Sunday)' : 'Month'}
      </label>
      <div className="planner__period-row">
        <button type="button" className="icon-btn" aria-label={`Previous ${noun}`} onClick={() => onChange(shiftAnchor(period, anchor, -1))}>
          <Icon name="chevronRight" size={16} style={{ transform: 'scaleX(-1)' }} />
        </button>
        <select id={id} className="planner__select" value={anchor} onChange={(e) => onChange(e.target.value)}>
          {anchorOptions(period, anchor).map((a) => (
            <option key={a} value={a}>
              {periodLabel(period, a)}
              {a === current ? ` (this ${noun})` : ''}
            </option>
          ))}
        </select>
        <button type="button" className="icon-btn" aria-label={`Next ${noun}`} onClick={() => onChange(shiftAnchor(period, anchor, 1))}>
          <Icon name="chevronRight" size={16} />
        </button>
      </div>
      {anchor !== current && (
        <button type="button" className="link-btn" onClick={() => onChange(current)}>
          Back to this {noun}
        </button>
      )}
    </div>
  );
}

interface PlanViewProps {
  index: DataIndex;
  plan: FoodPlan;
  choice: PlannerChoice;
  theme: 'light' | 'dark';
  monthlyView: 'calendar' | 'coverage';
  onView: (view: 'calendar' | 'coverage') => void;
  safety: SafetyResult;
  canExplore: boolean;
  onExplore: () => void;
  onReset: (patch: Partial<PlannerChoice>) => void;
  /** Reports whether the latest tick change was saved on this device. */
  onSaved: (ok: boolean) => void;
}

/** One checklist; re-mounted per plan so its saved ticks load with it. */
function PlanView({ index, plan: basePlan, choice, theme, monthlyView, onView, safety, canExplore, onExplore, onReset, onSaved }: PlanViewProps) {
  const [dates, setDates] = useState(() => basePlan.period === 'month' ? loadDates(basePlan.key, basePlan.anchor) : {});
  const plan = useMemo(() => withPlannedDates(basePlan, dates), [basePlan, dates]);
  const rows = useMemo(() => coverageRows(plan), [plan]);
  const [ticks, setTicks] = useState<Set<string>>(() => loadTicks(plan.key, plan.period, plan.anchor));
  const [confirmClear, setConfirmClear] = useState(false);
  const progress = countTicks(plan, ticks);
  const names = useMemo(() => new Map(plan.items.map((i) => [i.food.id, i.food.name])), [plan.items]);

  const setAndSave = (next: Set<string>) => {
    setTicks(next);
    onSaved(saveTicks(plan.key, plan.period, plan.anchor, next));
  };
  const toggleTick = (id: string) => {
    const next = new Set(ticks);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setAndSave(next);
  };
  const changeTarget = (id: string, count: number) => {
    const next = { ...dates, [id]: resizeDates(plan.days, id, count, ticks) };
    setDates(next);
    onSaved(saveDates(plan.key, plan.anchor, next));
  };

  const status = plan.items.length
    ? `${PERIOD_LABEL[plan.period]} checklist \u00b7 ${plan.periodLabel} \u00b7 ${plan.items.length} ${plan.items.length === 1 ? 'food' : 'foods'}`
    : 'No foods match these choices';

  return (
    <>
      <header className="plan-head">
        <div>
          <p className="eyebrow">{plan.focusLabel}</p>
          <h3 id="planner-result-title" className="plan-head__title">
            {plan.title}
          </h3>
          <p className="plan-head__meta" role="status">
            {status}
            {choice.diet !== 'all' && ` \u00b7 ${DIET_LABELS[choice.diet]}`}
            {choice.excludeAllergens.length > 0 && ` \u00b7 without ${choice.excludeAllergens.map((a) => ALLERGEN_LABELS[a]).join(', ')}`}
          </p>
        </div>
        {plan.items.length > 0 && (
          <div className="plan-head__actions">
            <button type="button" className="btn btn--sm" onClick={() => window.print()}>
              <Icon name="printer" size={16} /> Print checklist
            </button>
            {canExplore && (
              <button type="button" className="btn btn--sm btn--ghost" onClick={onExplore}>
                <Icon name="orbit" size={16} /> Explore in universe
              </button>
            )}
          </div>
        )}
      </header>

      {safety.level !== 'none' && <SafetyBanner safety={safety} />}

      {plan.items.length === 0 ? (
        <EmptyPlan plan={plan} choice={choice} onReset={onReset} />
      ) : (
        <>
          <div className="plan-progress">
            <span>
              <strong>{progress.done}</strong> of {progress.total} planned occasions ticked
            </span>
            <span className="plan-progress__bar" aria-hidden="true">
              <span style={{ width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%` }} />
            </span>
            {confirmClear ? (
              <span className="plan-progress__confirm">
                Clear all ticks?
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    setAndSave(new Set());
                    setConfirmClear(false);
                  }}
                >
                  Yes, clear
                </button>
                <button type="button" className="link-btn" onClick={() => setConfirmClear(false)}>
                  Keep
                </button>
              </span>
            ) : (
              <button type="button" className="link-btn" disabled={ticks.size === 0} onClick={() => setConfirmClear(true)}>
                Clear ticks
              </button>
            )}
          </div>
          <p className="planner__hint">
            Ticks are saved in this browser for {plan.periodLabel} only; another {PERIOD_NOUN[plan.period]} starts empty. Clear them here or all saved planner data in the settings.
          </p>

          {plan.items.length < (plan.period === 'week' ? 5 : 7) && (
            <p className="plan-note" role="note">
              Only {plan.items.length} curated {plan.items.length === 1 ? 'food matches' : 'foods match'} these choices. The checklist stays short rather than adding unrelated foods.
            </p>
          )}

          <PlanSafety index={index} plan={plan} />

          {plan.period === 'month' && <div className="segmented planner-views" role="group" aria-label="Monthly layout">
            {(['calendar', 'coverage'] as const).map(v => <button key={v} type="button" aria-pressed={v === monthlyView} className={v === monthlyView ? 'is-on' : ''}
              onClick={() => onView(v)}>{v === 'calendar' ? 'Day-by-day calendar' : 'Coverage by food'}</button>)}
          </div>}
          {plan.period === 'week' ? (
            <>
            <p className="planner__hint">Tinted cells with a dot are suggested occasions, not daily requirements. Other boxes are optional journal entries and do not increase the shopping list.</p>
            <WeekTable plan={plan} rows={rows} ticks={ticks} onToggle={toggleTick} />
            </>
          ) : monthlyView === 'coverage' ? (
            <FrequencyList rows={rows} monthLength={plan.days.length} ticks={ticks} onTick={toggleTick} onTarget={changeTarget} />
          ) : (
            <MonthCalendar plan={plan} names={names} ticks={ticks} onToggle={toggleTick} />
          )}
          <VarietySummary index={index} plan={plan} rows={rows} ticks={ticks} />
          <ShoppingList rows={rows} periodLabel={plan.periodLabel} notes={plan.notices} />
          <h4 className="plan-subtitle">Why these foods</h4>
          <ol className="plan-foods">
            {plan.items.map((item) => (
              <PlanFood key={item.food.id} index={index} item={item} />
            ))}
          </ol>
          <p className="plan-note">{NO_CLEARANCE}</p>
          {typeof document !== 'undefined' && createPortal(<PrintSheet index={index} plan={plan} choice={choice} ticks={ticks} rows={rows} theme={theme} monthlyView={monthlyView} />, document.body)}
        </>
      )}
      <p className="planner__foot">
        <Icon name="shield" size={13} /> Food education, not diagnosis or a medical diet. Sudden or severe symptoms need professional care.
      </p>
    </>
  );
}

function EmptyPlan({ plan, choice, onReset }: { plan: FoodPlan; choice: PlannerChoice; onReset: (patch: Partial<PlannerChoice>) => void }) {
  const filtered = plan.filteredOut > 0;
  return (
    <div className="state-card state-card--slim plan-empty" role="status">
      <span className="state-card__icon" aria-hidden="true">
        <Icon name="filter" size={26} />
      </span>
      <h4>{filtered ? `Your diet or allergen choices hid all ${plan.filteredOut} matching foods` : 'No curated foods for this combination yet'}</h4>
      <p>{filtered ? 'Loosen a preference to build the checklist.' : 'Try fewer goals or nutrients, or choose a balanced plan.'}</p>
      <div className="state-card__chips">
        {choice.diet !== 'all' && (
          <button type="button" className="btn btn--sm" onClick={() => onReset({ diet: 'all' })}>
            Show all diets
          </button>
        )}
        {choice.excludeAllergens.length > 0 && (
          <button type="button" className="btn btn--sm" onClick={() => onReset({ excludeAllergens: [] })}>
            Clear allergen choices
          </button>
        )}
        {!filtered && (
          <button type="button" className="btn btn--sm" onClick={() => onReset({ concernIds: [], nutrientIds: [] })}>
            Use a balanced plan
          </button>
        )}
      </div>
    </div>
  );
}

function PlanSafety({ index, plan }: { index: DataIndex; plan: FoodPlan }) {
  if (!plan.notices.length && !plan.whenToGetHelp.length && !plan.limits.length) return null;
  return (
    <aside className="plan-safety" aria-label="Safety notes for your goals">
      <h4>
        <Icon name="shield" size={15} /> Before you start
      </h4>
      {plan.notices.map((n) => (
        <p key={n}>{n}</p>
      ))}
      {plan.whenToGetHelp.length > 0 && (
        <ul className="plan-safety__help">
          {plan.whenToGetHelp.map((h) => (
            <li key={h.text} className={`plan-safety__help--${h.level}`}>
              <strong>{HELP_LABEL[h.level] ?? 'Note'}:</strong> {h.text}
            </li>
          ))}
        </ul>
      )}
      {plan.limits.length > 0 && (
        <p className="plan-safety__limits">
          <strong>Limit:</strong> {plan.limits.map((l) => l.name).join(', ')}
        </p>
      )}
      {plan.sourceIds.length > 0 && (
        <p className="plan-safety__sources">Based on: {plan.sourceIds.map((id) => index.sources.get(id)?.title).filter(Boolean).join('; ')}</p>
      )}
    </aside>
  );
}

function FoodThumb({ item }: { item: PlanItem }) {
  const { food } = item;
  return <img className="plan-thumb" src={foodArtwork(food, 96)} alt="" loading="lazy" decoding="async" />;
}

function PlanFood({ index, item }: { index: DataIndex; item: PlanItem }) {
  const nutrients = item.nutrientIds.map((id) => index.nutrients.get(id)).filter((n) => n !== undefined);
  return (
    <li className="plan-food">
      <FoodThumb item={item} />
      <div className="plan-food__body">
        <p className="plan-food__name">
          <strong>{item.food.name}</strong> <small>{item.food.serving}</small>
        </p>
        <p className="plan-food__reason">{item.reason}</p>
        <p className="plan-food__tags">
          <span className="pill pill--tiny">{EVIDENCE_LABEL[item.evidence].label}</span>
          {nutrients.map((n) => (
            <span key={n.id} className="pill pill--tiny" style={{ '--c': n.color } as CSSProperties}>
              {n.shortName}
            </span>
          ))}
        </p>
        {item.checkFirst.map((c) => (
          <p key={c} className="plan-food__check">
            <Icon name="alert" size={14} /> <strong>Check first:</strong> {c}
          </p>
        ))}
        {item.cautions.length > 0 && (
          <details className="plan-food__more">
            <summary>Other cautions ({item.cautions.length})</summary>
            <ul>
              {item.cautions.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </li>
  );
}

function WeekTable({ plan, rows, ticks, onToggle }: { plan: FoodPlan; rows: CoverageRows; ticks: ReadonlySet<string>; onToggle: (id: string) => void }) {
  const today = todayIso();
  const plannedHint = useId();
  return (
    <div className="plan-table-wrap" role="region" aria-label="Weekly checklist" tabIndex={0}>
      <span id={plannedHint} hidden>
        Suggested occasion
      </span>
      <table className="plan-table">
        <caption className="visually-hidden">Tick each day you include a food</caption>
        <thead>
          <tr>
            <th scope="col">Food</th>
            {plan.days.map((d) => (
              <th key={d.date} scope="col" className={d.date === today ? 'is-today' : undefined} aria-current={d.date === today ? 'date' : undefined}>
                <abbr title={d.long}>{d.label}</abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ item, days }) => (
            <tr key={item.food.id} className={item.checkFirst.length ? 'has-check' : undefined}>
              <th scope="row">
                <span className="plan-table__food">
                  <FoodThumb item={item} />
                  <span>
                    {item.food.name}
                    <small>{days.length} planned</small>
                    {item.checkFirst.length > 0 && (
                      <span className="plan-table__flag" title={item.checkFirst[0]}>
                        <Icon name="alert" size={12} /> check first
                      </span>
                    )}
                  </span>
                </span>
              </th>
              {plan.days.map((d) => {
                const id = tickId(d.date, item.food.id);
                const planned = d.foodIds.includes(item.food.id);
                return (
                  <td key={d.date} className={planned ? 'planned-slot' : undefined} title={planned ? 'Suggested occasion' : undefined}>
                    {planned && <span className="slot-dot" aria-hidden="true" />}
                    <input
                      type="checkbox"
                      className="plan-check"
                      checked={ticks.has(id)}
                      onChange={() => onToggle(id)}
                      aria-label={`${item.food.name}, ${d.long}`}
                      aria-describedby={planned ? plannedHint : undefined}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MonthCalendar({ plan, names, ticks, onToggle }: { plan: FoodPlan; names: Map<string, string>; ticks: ReadonlySet<string>; onToggle: (id: string) => void }) {
  const flagged = new Set(plan.items.filter((i) => i.checkFirst.length).map((i) => i.food.id));
  const today = todayIso();
  return (
    <div className="plan-month">
      <p className="planner__hint">
        {plan.days.length} days in {plan.periodLabel}. These are optional food ideas, not a prescribed menu. Change the number of occasions under Coverage by food.
      </p>
      <div className="plan-cal" role="region" aria-label={`${plan.periodLabel} calendar`}>
        <div className="plan-cal__head" aria-hidden="true">
          {WEEK_DAYS.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <ol className="plan-cal__grid">
          {plan.days.map((d, i) => (
            <li
              key={d.date}
              className={`plan-day${d.date === today ? ' is-today' : ''}`}
              style={i === 0 ? { gridColumnStart: d.weekday + 1 } : undefined}
              aria-current={d.date === today ? 'date' : undefined}
            >
              <span className="plan-day__name">
                <abbr title={d.long}>{d.label}</abbr>
              </span>
              {d.foodIds.map((foodId) => {
                const id = tickId(d.date, foodId);
                const name = names.get(foodId) ?? foodId;
                return (
                  <label key={foodId} className="plan-day__item">
                    <input type="checkbox" className="plan-check" checked={ticks.has(id)} onChange={() => onToggle(id)} aria-label={`${name}, ${d.long}`} />
                    <span>
                      {name}
                      {flagged.has(foodId) && (
                        <>
                          <Icon name="alert" size={11} className="plan-day__flag" />
                          <span className="visually-hidden"> (check first)</span>
                        </>
                      )}
                    </span>
                  </label>
                );
              })}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/** Calendar rows for print: each week padded with empty cells before the 1st and after the last day. */
function calendarRows(days: PlanDay[]): (PlanDay | null)[][] {
  const rows = new Map<number, (PlanDay | null)[]>();
  for (const d of days) {
    const row = rows.get(d.week) ?? Array<PlanDay | null>(7).fill(null);
    row[d.weekday] = d;
    rows.set(d.week, row);
  }
  return [...rows.values()];
}

function Box({ on }: { on: boolean }) {
  return <span className={`print-box${on ? ' is-on' : ''}`}>{on ? '\u2713' : ''}</span>;
}

function PrintSheet({ index, plan, choice, ticks, rows, theme, monthlyView }: {
  index: DataIndex; plan: FoodPlan; choice: PlannerChoice; ticks: ReadonlySet<string>; rows: CoverageRows;
  theme: PlanViewProps['theme']; monthlyView: PlanViewProps['monthlyView'];
}) {
  const names = new Map(plan.items.map((i) => [i.food.id, i.food.name]));
  const flagged = new Set(plan.items.filter((i) => i.checkFirst.length).map((i) => i.food.id));
  // Printing swaps the page for this sheet only while a checklist exists; an empty plan prints the screen as usual.
  useEffect(() => {
    document.body.classList.add('is-planner-open');
    return () => document.body.classList.remove('is-planner-open');
  }, []);
  return (
    <div className={`print-sheet print-sheet--${plan.period} print-sheet--${theme} ${plan.period === 'month' && monthlyView === 'calendar' ? 'print-calendar' : ''}`} hidden>
      <section className="print-schedule">
      <header className="print-sheet__head">
        <p>NutriVerse &middot; {PERIOD_LABEL[plan.period]} food checklist &middot; {plan.periodLabel}</p>
        <h1>{plan.title}</h1>
        <p>
          Focus: {plan.focusLabel} &middot; Diet: {DIET_LABELS[choice.diet]}
          {choice.excludeAllergens.length > 0 && <> &middot; Leaving out: {choice.excludeAllergens.map((a) => ALLERGEN_LABELS[a]).join(', ')}</>}
        </p>
        <p>
          {rows.reduce((n,r) => n + r.days.length, 0)} planned occasions &middot; {plan.days.length} days &middot; {plan.period === 'week' ? 'A dot marks a suggested date; other boxes are optional.' : 'Tick each occasion once.'} * = check the food note before use.
        </p>
      </header>

      {plan.period === 'week' ? (
        <table className="print-table">
          <thead>
            <tr>
              <th>Food (serving)</th>
              {plan.days.map((d) => (
                <th key={d.date}>{d.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ item, days }) => (
              <tr key={item.food.id}>
                <th>
                  {item.food.name}
                  {flagged.has(item.food.id) && ' *'}
                  <small>{days.length} planned &middot; {item.food.serving}</small>
                </th>
                {plan.days.map((d) => (
                  <td key={d.date} className={d.foodIds.includes(item.food.id) ? 'planned-slot' : undefined}>
                    {d.foodIds.includes(item.food.id) && <span className="slot-dot" aria-hidden="true" />}
                    <Box on={ticks.has(tickId(d.date, item.food.id))} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : monthlyView === 'coverage' ? <FrequencyList rows={rows} ticks={ticks} monthLength={plan.days.length} /> : (
        <table className="print-table print-table--month">
          <caption className="visually-hidden">{plan.periodLabel}</caption>
          <thead>
            <tr>
              {WEEK_DAYS.map((d) => (
                <th key={d}>{d}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {calendarRows(plan.days).map((row) => (
              <tr key={row.find(Boolean)!.date}>
                {row.map((d, i) =>
                  d ? (
                    <td key={d.date}>
                      <span className="print-day">{d.dayOfMonth}</span>
                      {d.foodIds.map((foodId) => (
                        <span key={foodId} className="print-item">
                          <Box on={ticks.has(tickId(d.date, foodId))} /> {names.get(foodId)}
                          {flagged.has(foodId) && ' *'}
                        </span>
                      ))}
                    </td>
                  ) : (
                    <td key={`blank-${i}`} className="is-blank" />
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      </section>
      <section className="print-sheet__foods">
        <VarietySummary index={index} plan={plan} rows={rows} ticks={ticks} />
        <h2>Foods and why</h2>
        <ul>
          {plan.items.map((item) => (
            <li key={item.food.id}>
              <strong>{item.food.name}</strong> ({item.food.serving}) &mdash; {item.reason}
              {item.checkFirst.map((c) => (
                <span key={c} className="print-sheet__check">
                  * Check first: {c}
                </span>
              ))}
            </li>
          ))}
        </ul>
      </section>

      {(plan.notices.length > 0 || plan.whenToGetHelp.length > 0 || plan.limits.length > 0) && (
        <section className="print-sheet__safety">
          <h2>Safety notes</h2>
          {plan.notices.map((n) => (
            <p key={n}>{n}</p>
          ))}
          {plan.whenToGetHelp.map((h) => (
            <p key={h.text}>
              <strong>{HELP_LABEL[h.level] ?? 'Note'}:</strong> {h.text}
            </p>
          ))}
          {plan.limits.length > 0 && (
            <p>
              <strong>Limit:</strong> {plan.limits.map((l) => l.name).join(', ')}
            </p>
          )}
        </section>
      )}

      <ShoppingList rows={rows} periodLabel={plan.periodLabel} notes={plan.notices} />
      <footer className="print-sheet__foot">
        <p>{NO_CLEARANCE}</p>
        <p>Food education, not diagnosis or a medical diet. Sudden or severe symptoms need professional care. In an emergency in India call 112.</p>
        {plan.sourceIds.length > 0 && <p>Sources: {plan.sourceIds.map((id) => index.sources.get(id)?.title).filter(Boolean).join('; ')}</p>}
      </footer>
    </div>
  );
}
