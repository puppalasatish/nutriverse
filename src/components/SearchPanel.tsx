import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { imageUrl, type DataIndex } from '../data/dataIndex.ts';
import { suggest, type Lexicon } from '../search/lexicon.ts';
import type { EntityMatch } from '../search/types.ts';
import { CHIP_CONCERNS, EXAMPLE_QUERIES, KIND_LABEL, entityName } from '../app/describe.ts';
import { Icon } from './Icon.tsx';

interface SpeechResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type SpeechCtor = new () => SpeechRecognitionLike;

const speechCtor = (): SpeechCtor | null => {
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

interface SearchPanelProps {
  index: DataIndex;
  lexicon: Lexicon | null;
  value: string;
  onChange: (value: string) => void;
  onSubmit: (text: string) => void;
  onBack: () => void;
  compact: boolean;
  busy: boolean;
  /** Live, dictionary-only reading of what is being typed. */
  recognised: EntityMatch[];
}

export function SearchPanel({ index, lexicon, value, onChange, onSubmit, onBack, compact, busy, recognised }: SearchPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const deferred = useDeferredValue(value);
  const suggestions = useMemo(() => (lexicon ? suggest(lexicon, deferred, 6) : []), [lexicon, deferred]);
  const showList = open && suggestions.length > 0 && value.trim().length >= 2;
  const [Speech] = useState(speechCtor);

  useEffect(() => () => recRef.current?.stop(), []);

  const chips = useMemo(
    () =>
      CHIP_CONCERNS.filter((c) => index.concerns.has(c.id)).map((c) => {
        const rel = (index.relsByConcern.get(c.id) ?? []).find((r) => index.foods.get(r.foodId)?.image);
        const food = rel ? index.foods.get(rel.foodId) : undefined;
        return { ...c, name: index.concerns.get(c.id)!.name, photo: food?.image ? imageUrl(food.image, 192) : null, photoAlt: food?.name ?? '' };
      }),
    [index],
  );

  const submit = (text: string) => {
    const t = text.trim();
    if (!t) {
      inputRef.current?.focus();
      return;
    }
    setOpen(false);
    setActive(-1);
    onSubmit(t);
  };

  const onFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    const pick = showList && active >= 0 ? suggestions[active] : undefined;
    if (pick) {
      onChange(pick.label);
      submit(pick.label);
    } else submit(value);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && suggestions.length) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp' && suggestions.length) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a <= 0 ? suggestions.length - 1 : a - 1));
    } else if (e.key === 'Escape') {
      if (showList) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      } else if (value) {
        e.preventDefault();
        onChange('');
      }
    }
  };

  const toggleVoice = () => {
    if (!Speech) return;
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = new Speech();
    rec.lang = 'en-IN';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const last = e.results[e.results.length - 1];
      const text = last?.[0]?.transcript ?? '';
      onChange(text);
      if (last?.isFinal) submit(text);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  const typed = value.trim().length >= 2;

  return (
    <section className={`search ${compact ? 'search--compact' : 'search--hero'}`} data-exclude={compact ? undefined : 'center'}>
      {!compact && (
        <div className="hero">
          <p className="hero__eyebrow">
            <Icon name="sparkles" size={15} /> AI that runs in your browser · {index.data.foods.length} foods · {index.data.concerns.length} health &amp; planning topics
          </p>
          <h1 className="hero__title">
            What does your body <em>need</em> today?
          </h1>
          <p className="hero__sub">Describe an everyday concern and explore foods that may support you.</p>
        </div>
      )}

      <form role="search" className={`searchbox${busy ? ' is-busy' : ''}`} onSubmit={onFormSubmit} aria-label="Ask NutriVerse">
        {compact && (
          <button type="button" className="searchbox__back" onClick={onBack} aria-label="Back to the start">
            <Icon name="back" size={19} />
          </button>
        )}
        <Icon name="search" size={compact ? 19 : 22} className="searchbox__icon" />
        <input
          ref={inputRef}
          className="searchbox__input"
          type="text"
          role="combobox"
          aria-label="Describe how you feel or what you need"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
          placeholder="Try: poor sleep, headache, low energy, constipation..."
          value={value}
          maxLength={200}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={onKeyDown}
        />
        {value && (
          <button
            type="button"
            className="searchbox__clear"
            aria-label="Clear"
            onClick={() => {
              onChange('');
              inputRef.current?.focus();
            }}
          >
            <Icon name="close" size={16} />
          </button>
        )}
        {Speech && (
          <button
            type="button"
            className={`searchbox__mic${listening ? ' is-on' : ''}`}
            onClick={toggleVoice}
            aria-pressed={listening}
            aria-label={listening ? 'Stop listening' : 'Speak your question'}
            title="Voice input uses your browser's speech service"
          >
            <Icon name="mic" size={18} />
          </button>
        )}
        <button type="submit" className="searchbox__go" aria-label="Search">
          {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="arrow" size={20} />}
        </button>

        <ul id={listId} role="listbox" className="suggest" hidden={!showList} aria-label="Suggestions">
          {showList &&
            suggestions.map((s, i) => (
              <li
                key={`${s.kind}:${s.id}`}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className={`suggest__item${i === active ? ' is-active' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onChange(s.label);
                  submit(s.label);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <span className={`kind-tag kind-tag--${s.kind}`}>{KIND_LABEL[s.kind]}</span>
                <span className="suggest__label">{s.label}</span>
                {s.hint && <span className="suggest__hint">“{s.hint}”</span>}
              </li>
            ))}
        </ul>
      </form>

      {!compact && (
        <div className="recognised" aria-live="polite">
          {typed && recognised.length > 0 && (
            <>
              <span className="recognised__label">Recognised</span>
              {recognised.slice(0, 4).map((m) => (
                <span key={`${m.kind}:${m.id}`} className={`recognised__chip kind-${m.kind}`}>
                  {m.kind === 'concern' && <span aria-hidden="true">{index.concerns.get(m.id)?.icon} </span>}
                  {entityName(index, m.kind, m.id)}
                </span>
              ))}
              <span className="recognised__hint">press Enter</span>
            </>
          )}
          {typed && recognised.length === 0 && (
            <span className="recognised__hint">
              <Icon name="sparkles" size={14} /> No exact words matched — press Enter and the AI will interpret it
            </span>
          )}
        </div>
      )}


      {!compact && (
        <div className="chips" role="group" aria-label="Popular goals">
          {chips.map((c) => (
            <button key={c.id} type="button" className="chip" onClick={() => submit(c.name)}>
              {c.photo ? <img src={c.photo} alt="" className="chip__photo" /> : <span className="chip__photo" />}
              {c.label}
            </button>
          ))}
        </div>
      )}

      {!compact && (
        <p className="hero__try">
          <span>Ask naturally:</span>
          {EXAMPLE_QUERIES.slice(0, 4).map((q) => (
            <button key={q.text} type="button" className="link-btn" onClick={() => submit(q.text)} title={`Shows ${q.shows}`}>
              “{q.text}”
            </button>
          ))}
        </p>
      )}
    </section>
  );
}
