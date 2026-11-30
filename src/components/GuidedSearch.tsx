import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import type { DataIndex } from '../data/dataIndex.ts';
import { concernDetail, GENERAL_GOAL, GENERAL_NUTRIENT, nutrientDetail, optionMatches, type PickerOption } from '../planner/guided.ts';
import { GENERAL_GOAL_ID, GENERAL_NUTRIENT_ID, MAX_PLAN_CHOICES } from '../planner/plan.ts';
import { normalize } from '../search/normalize.ts';
import { Icon } from './Icon.tsx';

interface MultiSelectProps {
  label: string;
  hint: string;
  searchLabel: string;
  options: PickerOption[];
  generalOption: PickerOption;
  selected: string[];
  onChange: (selected: string[]) => void;
  onFilterText?: (text: string) => void;
}

export function MultiSelect({ label, hint, searchLabel, options, generalOption, selected, onChange, onFilterText }: MultiSelectProps) {
  const [filter, setFilter] = useState('');
  const statusId = useId();
  const all = useMemo(() => [generalOption, ...options], [generalOption, options]);
  const filtered = all.filter((option) => optionMatches(option, filter));
  const real = selected.filter((id) => id !== generalOption.id);
  const limitReached = real.length >= MAX_PLAN_CHOICES;
  const names = selected.map((id) => all.find((o) => o.id === id)?.label).filter(Boolean);

  const toggle = (id: string) => {
    if (id === generalOption.id) onChange(selected.includes(id) ? [] : [id]);
    else onChange(real.includes(id) ? real.filter((item) => item !== id) : [...real, id]);
  };

  const setText = (text: string) => {
    setFilter(text);
    onFilterText?.(text);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const first = filtered.find((o) => !selected.includes(o.id) && (o.id === generalOption.id || !limitReached));
    if (!first) return;
    toggle(first.id);
    setText('');
  };

  return (
    <details className="guided-picker">
      <summary className="guided-picker__summary">
        <span>
          <strong>{label}</strong>
          <small>{names.length ? names.join(', ') : hint}</small>
        </span>
        <span className="guided-picker__chevron" aria-hidden="true" />
      </summary>
      <div className="guided-picker__menu">
        <label className="guided-picker__search">
          <Icon name="search" size={15} />
          <input
            type="search"
            aria-label={searchLabel}
            aria-describedby={statusId}
            placeholder={`Search ${options.length} options, or type "general"`}
            value={filter}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
          />
        </label>
        <div className="guided-picker__options" role="group" aria-label={label}>
          {filtered.map((option) => {
            const checked = selected.includes(option.id);
            const general = option.id === generalOption.id;
            return (
              <label key={option.id} className={`guided-picker__option${checked ? ' is-selected' : ''}${general ? ' is-general' : ''}`}>
                <input type="checkbox" checked={checked} disabled={!checked && !general && limitReached} onChange={() => toggle(option.id)} />
                <span className="guided-picker__option-copy">
                  <strong>{option.label}</strong>
                  <small>{option.detail}</small>
                </span>
              </label>
            );
          })}
          {filtered.length === 0 && (
            <p className="guided-picker__empty">
              No matches. Try another word, or type <q>general</q> for a balanced plan.
            </p>
          )}
        </div>
        <p className="guided-picker__limit" id={statusId}>
          {limitReached ? `${MAX_PLAN_CHOICES} chosen \u2014 remove one to choose another.` : `Choose up to ${MAX_PLAN_CHOICES}. Press Enter to pick the first match.`}
        </p>
      </div>
    </details>
  );
}

interface GuidedPickersProps {
  index: DataIndex;
  concernIds: string[];
  nutrientIds: string[];
  onConcernsChange: (ids: string[]) => void;
  onNutrientsChange: (ids: string[]) => void;
  /** Raw text typed into either picker search, for the safety screen. */
  onFilterText?: (picker: 'concern' | 'nutrient', text: string) => void;
}

/** Exact, searchable goal and nutrient pickers, each with a "general" choice. */
export function GuidedPickers({ index, concernIds, nutrientIds, onConcernsChange, onNutrientsChange, onFilterText }: GuidedPickersProps) {
  const concerns = useMemo(
    () =>
      index.data.concerns.map((concern) => ({
        id: concern.id,
        label: concern.name,
        detail: concernDetail(concern),
        searchText: normalize([concern.name, concern.kind, concernDetail(concern), ...concern.aliases].join(' ')),
      })),
    [index],
  );
  const nutrients = useMemo(
    () =>
      index.data.nutrients.map((nutrient) => ({
        id: nutrient.id,
        label: nutrient.name,
        detail: nutrientDetail(nutrient),
        searchText: normalize([nutrient.name, nutrient.shortName, nutrient.kind, ...nutrient.aliases].join(' ')),
      })),
    [index],
  );
  const chips = [
    ...concernIds.map((id) => ({ id, kind: 'concern' as const, label: id === GENERAL_GOAL_ID ? GENERAL_GOAL.label : index.concerns.get(id)?.name })),
    ...nutrientIds.map((id) => ({ id, kind: 'nutrient' as const, label: id === GENERAL_NUTRIENT_ID ? GENERAL_NUTRIENT.label : index.nutrients.get(id)?.name })),
  ].filter((c): c is { id: string; kind: 'concern' | 'nutrient'; label: string } => Boolean(c.label));

  return (
    <div className="guided-pickers">
      <div className="guided-search__pickers">
        <MultiSelect
          label="Health issues & wellness goals"
          hint={'Optional \u00b7 up to 3, or no specific issue'}
          searchLabel="Search health issues and wellness goals"
          options={concerns}
          generalOption={GENERAL_GOAL}
          selected={concernIds}
          onChange={onConcernsChange}
          onFilterText={(text) => onFilterText?.('concern', text)}
        />
        <MultiSelect
          label="Nutrients I'm looking for"
          hint={'Optional \u00b7 up to 3, or a balanced mix'}
          searchLabel="Search nutrients"
          options={nutrients}
          generalOption={GENERAL_NUTRIENT}
          selected={nutrientIds}
          onChange={onNutrientsChange}
          onFilterText={(text) => onFilterText?.('nutrient', text)}
        />
      </div>
      {chips.length > 0 && (
        <ul className="guided-chips" aria-label="Your selections">
          {chips.map((chip) => (
            <li key={`${chip.kind}:${chip.id}`}>
              <span className={`guided-chips__chip guided-chips__chip--${chip.kind}`}>
                {chip.label}
                <button
                  type="button"
                  aria-label={`Remove ${chip.label}`}
                  onClick={() =>
                    chip.kind === 'concern'
                      ? onConcernsChange(concernIds.filter((id) => id !== chip.id))
                      : onNutrientsChange(nutrientIds.filter((id) => id !== chip.id))
                  }
                >
                  <Icon name="close" size={12} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}