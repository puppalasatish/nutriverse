import { useEffect, useRef, useState } from 'react';
import { ALLERGENS, type Allergen, type FoodGroup } from '../data/schema.ts';
import { ALLERGEN_LABELS, DEFAULT_FILTERS, DIET_LABELS, GROUP_LABELS, filtersActive, type DietFilter, type FoodFilters } from '../ranking/filters.ts';
import type { ViewMode } from '../app/appState.ts';
import { Icon } from './Icon.tsx';

const DIETS: DietFilter[] = ['all', 'veg', 'egg', 'non-veg'];
const GROUPS: FoodGroup[] = ['fruit', 'vegetable', 'nuts-seeds', 'pulses-grains', 'dairy', 'non-veg', 'kitchen', 'drinks'];

interface FilterBarProps {
  filters: FoodFilters;
  onChange: (f: FoodFilters) => void;
  view: ViewMode;
  onView: (v: ViewMode) => void;
  onShare: () => void;
  shareState: 'idle' | 'copied';
  disabled?: boolean;
}

/** Short labels for narrow bars; the full label stays the accessible name. */
const DIET_SHORT: Record<DietFilter, string> = { all: 'All', veg: 'Veg', egg: 'Egg', 'non-veg': 'Non-veg' };

const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

export function FilterBar({ filters, onChange, view, onView, onShare, shareState, disabled }: FilterBarProps) {
  const [more, setMore] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const extra = filters.groups.length + filters.excludeAllergens.length;

  useEffect(() => {
    if (!more) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== 'Escape') return;
      if (e instanceof MouseEvent && (popRef.current?.contains(e.target as Node) || btnRef.current?.contains(e.target as Node))) return;
      setMore(false);
    };
    document.addEventListener('keydown', close);
    document.addEventListener('mousedown', close);
    return () => {
      document.removeEventListener('keydown', close);
      document.removeEventListener('mousedown', close);
    };
  }, [more]);

  const other: ViewMode = view === 'universe' ? 'list' : 'universe';

  return (
    <div className="filterbar-wrap">
      {/* The popover lives outside the bar so the bar can scroll without clipping it. */}
      {more && (
        <div className="popover" role="dialog" aria-label="More filters" ref={popRef}>
          <p className="popover__title">Food groups</p>
          <div className="popover__chips">
            {GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={filters.groups.includes(g)}
                className={`mini-chip${filters.groups.includes(g) ? ' is-on' : ''}`}
                onClick={() => onChange({ ...filters, groups: toggle(filters.groups, g) })}
              >
                {GROUP_LABELS[g]}
              </button>
            ))}
          </div>
          <p className="popover__title">Hide foods with</p>
          <div className="popover__chips">
            {ALLERGENS.map((a: Allergen) => (
              <button
                key={a}
                type="button"
                aria-pressed={filters.excludeAllergens.includes(a)}
                className={`mini-chip mini-chip--warn${filters.excludeAllergens.includes(a) ? ' is-on' : ''}`}
                onClick={() => onChange({ ...filters, excludeAllergens: toggle(filters.excludeAllergens, a) })}
              >
                {ALLERGEN_LABELS[a]}
              </button>
            ))}
          </div>
          {filtersActive(filters) && (
            <button type="button" className="link-btn" onClick={() => onChange(DEFAULT_FILTERS)}>
              Reset all filters
            </button>
          )}
        </div>
      )}

      <div className="filterbar" data-exclude="bottom" role="toolbar" aria-label="Filters and view">
        <div className="segmented" role="radiogroup" aria-label="Diet">
          {DIETS.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={filters.diet === d}
              aria-label={DIET_LABELS[d]}
              title={DIET_LABELS[d]}
              className={filters.diet === d ? 'is-on' : ''}
              onClick={() => onChange({ ...filters, diet: d })}
              disabled={disabled}
            >
              {d === 'veg' && <i className="diet-dot diet-dot--veg" aria-hidden="true" />}
              {d === 'non-veg' && <i className="diet-dot diet-dot--nonveg" aria-hidden="true" />}
              <span className="label-long">{DIET_LABELS[d]}</span>
              <span className="label-short" aria-hidden="true">
                {DIET_SHORT[d]}
              </span>
            </button>
          ))}
        </div>

        <button
          ref={btnRef}
          type="button"
          className={`tool-btn${extra ? ' is-on' : ''}`}
          aria-expanded={more}
          title="Food type & allergens"
          onClick={() => setMore((m) => !m)}
          disabled={disabled}
        >
          <Icon name="filter" size={16} />
          <span className="sr-only-xs">Food type</span>
          {extra > 0 && <span className="tool-btn__count">{extra}</span>}
        </button>

        <span className="filterbar__sep" aria-hidden="true" />

        <div className="segmented segmented--icons view-radios" role="radiogroup" aria-label="View">
          <button type="button" role="radio" aria-checked={view === 'universe'} className={view === 'universe' ? 'is-on' : ''} onClick={() => onView('universe')} title="Universe view">
            <Icon name="orbit" size={17} />
            <span className="sr-only-sm">Universe</span>
          </button>
          <button type="button" role="radio" aria-checked={view === 'list'} className={view === 'list' ? 'is-on' : ''} onClick={() => onView('list')} title="List view">
            <Icon name="list" size={17} />
            <span className="sr-only-sm">List</span>
          </button>
        </div>
        <button type="button" className="tool-btn view-toggle" onClick={() => onView(other)} aria-label={`Switch to ${other} view`} title={`Switch to ${other} view`}>
          <Icon name={other === 'list' ? 'list' : 'orbit'} size={17} />
        </button>
        <button type="button" className="tool-btn" onClick={onShare} aria-label="Copy a link to these results">
          <Icon name={shareState === 'copied' ? 'check' : 'share'} size={16} />
          <span className="sr-only-sm">{shareState === 'copied' ? 'Link copied' : 'Share'}</span>
        </button>
      </div>
    </div>
  );
}