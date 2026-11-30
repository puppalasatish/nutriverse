import { aisle, shoppingAmount, varietySnapshot, type CoverageRows } from '../planner/coverage.ts';
import { tickId, type FoodPlan } from '../planner/plan.ts';
import type { DataIndex } from '../data/dataIndex.ts';

const KEY_NUTRIENTS = ['protein', 'fiber', 'vitamin-a', 'folate', 'vitamin-b12', 'vitamin-c', 'vitamin-d', 'vitamin-e', 'vitamin-k', 'calcium', 'iron', 'magnesium', 'zinc', 'potassium', 'ala', 'epa-dha'];

export function VarietySummary({ index, plan, rows, ticks }: { index: DataIndex; plan: FoodPlan; rows: CoverageRows; ticks: ReadonlySet<string> }) {
  const { foods, tried, groups, plannedLinks, loggedLinks } = varietySnapshot(plan, rows, ticks);
  const ids = [...new Set([...plan.nutrients.map(n => n.id), ...KEY_NUTRIENTS])];
  const labels = (links: Set<string>) => ids.filter(id => links.has(id)).map(id => index.nutrients.get(id)?.shortName ?? id).join(', ');
  return <section className="variety-summary" aria-label="Variety and nutrient check">
    <h3>Variety &amp; nutrient check</h3>
    <p><strong>{tried} of {foods} different foods tried</strong> &middot; {groups} food {groups === 1 ? 'group' : 'groups'} logged. Repeats count once here.</p>
    <p><strong>Key nutrients linked to the plan:</strong> {labels(plannedLinks) || 'None listed'}</p>
    <p><strong>Linked to ticked foods:</strong> {labels(loggedLinks) || 'None logged yet'}</p>
    <small>Catalog links, not intake measurements. A tick does not establish adequacy; a missing link does not imply a deficiency.</small>
  </section>;
}

export function FrequencyList({ rows, ticks, monthLength, onTick, onTarget }: {
  rows: CoverageRows; ticks: ReadonlySet<string>; monthLength: number;
  onTick?: (id: string) => void; onTarget?: (id: string, n: number) => void;
}) {
  return <section className="frequency-list" aria-label="Monthly coverage">
    <h3>Monthly coverage</h3>
    <p className="list-hint">One box per occasion; the number is its calendar date. {onTarget && 'Change Times to plan more or fewer dates. Already ticked dates stay put.'}</p>
    <ul>{rows.map(({ item: { food, checkFirst }, days }) => {
      const done = days.filter(d => ticks.has(tickId(d.date, food.id))).length;
      return <li key={food.id}>
        <div className="frequency-food"><strong>{food.name}{checkFirst.length > 0 && ' *'}</strong>
          <small>{done} of {days.length} covered</small></div>
        <div className="frequency-dates">{days.map(d => {
          const id = tickId(d.date, food.id);
          return <label key={id} title={d.long}>{onTick
            ? <input type="checkbox" className="plan-check" checked={ticks.has(id)} onChange={() => onTick(id)} aria-label={`${food.name}, ${d.long}`} />
            : <span className={`print-box${ticks.has(id) ? ' is-on' : ''}`}>{ticks.has(id) ? '✓' : ''}</span>}
            {d.dayOfMonth}</label>;
        })}</div>
        {onTarget && <label className="frequency-target">Times
          <select aria-label={`${food.name} target`} value={days.length} onChange={e => onTarget(food.id, Number(e.target.value))}>
            {Array.from({ length: monthLength + 1 - done }, (_, i) => <option key={i} value={done + i}>{done + i}</option>)}
          </select>
        </label>}
      </li>;
    })}</ul>
  </section>;
}

export function ShoppingList({ rows, periodLabel, notes }: { rows: CoverageRows; periodLabel: string; notes: string[] }) {
  const groups = new Map<string, CoverageRows>();
  for (const row of rows) {
    if (!row.days.length) continue;
    const group = aisle(row.item.food);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(row);
  }
  return <section className="shopping-list" aria-label="Shopping list">
    <p className="eyebrow">Market list &middot; {periodLabel}</p>
    <h3>What to buy or prepare</h3>
    <p className="list-hint">Full period, for one person. Counts come from planned dates, not ticks. Estimates use the catalog portion or reference weight, not a required intake. Cooked weights are not raw shopping weights. Check your pantry and buy perishables in smaller batches.</p>
    {notes.map(note => <p key={note} className="plan-note">{note}</p>)}
    {!groups.size && <p>No planned occasions. Increase a food target to add it to this list.</p>}
    <div className="shopping-aisles">{[...groups].map(([group, entries]) => <section key={group} className="shopping-aisle" data-group={entries[0]!.item.food.group}>
      <h4>{group}</h4>
      <ul>{entries.map(({ item, days }) => <li key={item.food.id}>
        <span className="grocery-box" aria-hidden="true" />
        <span><strong>{item.food.name}</strong><small>{item.checkFirst.length
          ? `${days.length} planned • confirm suitability and amount before buying. ${item.checkFirst[0]}`
          : shoppingAmount(item.food, days.length)}</small></span>
      </li>)}</ul>
    </section>)}</div>
  </section>;
}
