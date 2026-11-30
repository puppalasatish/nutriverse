import { useMemo, useState, type CSSProperties } from 'react';
import type { DataIndex } from '../data/dataIndex.ts';
import { MEDICINE_GROUPS, type Medicine, type MedicineGroup } from '../data/schema.ts';
import { checkInteractions, shortBrand } from '../medicines/interactions.ts';
import { normalize } from '../search/normalize.ts';
import { Dialog } from './Dialog.tsx';
import { Icon } from './Icon.tsx';
import { GROUP_COLOR, GROUP_LABEL } from '../medicines/groups.ts';
import { MedicineArt } from './MedicineArt.tsx';
import { SourceList } from './Sources.tsx';

interface PharmacyDialogProps {
  index: DataIndex;
  focusId: string | null;
  onClose: () => void;
  onQuery: (text: string) => void;
}

function searchText(m: Medicine) {
  return normalize([m.brand, ...m.otherNames, m.form, ...m.activeIngredients.map((a) => a.name), ...m.usedFor].join(' '));
}

function MedicineDetail({ index, m, onQuery }: { index: DataIndex; m: Medicine; onQuery: (t: string) => void }) {
  return (
    <div className="med-detail">
      <p className="callout callout--info">
        <Icon name="info" size={15} />
        {m.status}
      </p>
      {m.verificationNote && (
        <p className="callout callout--info">
          <Icon name="info" size={15} />
          {m.verificationNote}
        </p>
      )}
      <div className="med-detail__cols">
        <div>
          <h4>
            <Icon name="alert" size={14} /> Cautions
          </h4>
          <ul className="ticks ticks--warn">
            {m.cautions.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
        {m.avoidIf.length > 0 && (
          <div>
            <h4>
              <Icon name="minus" size={14} /> Avoid or ask first if
            </h4>
            <ul className="ticks ticks--warn">
              {m.avoidIf.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {(m.kidsNote || m.pregnancyNote) && (
        <div className="med-detail__notes">
          {m.kidsNote && (
            <p>
              <strong>Children:</strong> {m.kidsNote}
            </p>
          )}
          {m.pregnancyNote && (
            <p>
              <strong>Pregnancy &amp; breastfeeding:</strong> {m.pregnancyNote}
            </p>
          )}
        </div>
      )}
      {m.relatedConcernIds.length > 0 && (
        <div className="pill-row">
          <span className="dock-sub">Food support for</span>
          {m.relatedConcernIds.map((id) => {
            const c = index.concerns.get(id);
            return c ? (
              <button key={id} type="button" className="pill pill--btn" onClick={() => onQuery(c.name)}>
                <span aria-hidden="true">{c.icon}</span> {c.name}
              </button>
            ) : null;
          })}
        </div>
      )}
      <SourceList index={index} refs={m.sourceRefs} max={3} />
    </div>
  );
}

export function PharmacyDialog({ index, focusId, onClose, onQuery }: PharmacyDialogProps) {
  const meds = index.data.medicines;
  const focus = focusId ? index.medicines.get(focusId) : undefined;
  const [group, setGroup] = useState<MedicineGroup | 'all'>(focus?.group ?? 'all');
  const [text, setText] = useState('');
  const [open, setOpen] = useState<string | null>(focusId);
  const [picked, setPicked] = useState<string[]>(focusId ? [focusId] : []);
  const haystack = useMemo(() => new Map(meds.map((m) => [m.id, searchText(m)])), [meds]);
  const counts = useMemo(() => {
    const c = new Map<MedicineGroup, number>();
    for (const m of meds) c.set(m.group, (c.get(m.group) ?? 0) + 1);
    return c;
  }, [meds]);

  const q = normalize(text);
  const shown = meds.filter((m) => (group === 'all' || m.group === group) && (!q || q.split(' ').every((w) => haystack.get(m.id)?.includes(w))));
  const selected = picked.map((id) => index.medicines.get(id)).filter((m): m is Medicine => Boolean(m));
  const issues = checkInteractions(selected);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const goFood = (t: string) => {
    onClose();
    onQuery(t);
  };

  return (
    <Dialog title="Everyday medicine guide" eyebrow="Medicine labels · India" onClose={onClose} size="xl" className="pharmacy">
      <div className="pharmacy__intro">
        <p className="lead">
          Brands people commonly pick up at Indian chemists for colds, fevers, aches, acidity and allergies — what is inside, what it is for, and when to be
          careful. <strong>Read the label, follow the dose, and ask a pharmacist or doctor</strong> if you are pregnant, have a long-term condition, take
          other medicines, or symptoms last more than 3 days.
        </p>
        <div className="pharmacy__legend">
          <span className="tag tag--ok">Listed OTC</span> source listing, not a guarantee of suitability or local legal status
          <span className="tag tag--warn">Prescription required</span> for awareness only; use only with a valid prescription
        </div>
      </div>

      <div className="pharmacy__tools">
        <label className="mini-search">
          <Icon name="search" size={16} />
          <input type="search" placeholder="Search brand, ingredient or use — e.g. Dolo, cetirizine, acidity" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search medicines" data-autofocus />
        </label>
        <div className="group-chips" role="radiogroup" aria-label="Use">
          <button type="button" role="radio" aria-checked={group === 'all'} className={`mini-chip${group === 'all' ? ' is-on' : ''}`} onClick={() => setGroup('all')}>
            All · {meds.length}
          </button>
          {MEDICINE_GROUPS.filter((g) => counts.get(g)).map((g) => (
            <button
              key={g}
              type="button"
              role="radio"
              aria-checked={group === g}
              className={`mini-chip mini-chip--color${group === g ? ' is-on' : ''}`}
              style={{ '--c': GROUP_COLOR[g] } as CSSProperties}
              onClick={() => setGroup(g)}
            >
              <i aria-hidden="true" />
              {GROUP_LABEL[g]} · {counts.get(g)}
            </button>
          ))}
        </div>
      </div>

      <div className="pharmacy__body">
        <div className="med-grid" aria-live="polite">
          {shown.length === 0 && <p className="dock-note">No medicines match “{text}”.</p>}
          {shown.map((m) => {
            const isOpen = open === m.id;
            const isPicked = picked.includes(m.id);
            return (
              <article key={m.id} className={`med-card${isOpen ? ' is-open' : ''}${isPicked ? ' is-picked' : ''}`} style={{ '--c': GROUP_COLOR[m.group] } as CSSProperties}>
                <button type="button" className="med-card__main" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : m.id)}>
                  <span className="med-card__art">
                    <MedicineArt form={m.form} group={m.group} size={92} />
                  </span>
                  <span className="med-card__body">
                    <span className="med-card__group">{GROUP_LABEL[m.group]}</span>
                    <span className="med-card__brand">{shortBrand(m)}</span>
                    <span className="med-card__form">
                      {m.form}
                      {m.otherNames.length > 0 && ` · also ${m.otherNames.slice(0, 2).join(', ')}`}
                    </span>
                    <span className="med-card__ingr">
                      {m.activeIngredients.map((a) => (
                        <span key={a.name}>
                          {a.name}
                          {a.strength && <small> {a.strength}</small>}
                        </span>
                      ))}
                    </span>
                    <span className="med-card__uses">
                      {m.usedFor.slice(0, 3).map((u) => (
                        <span key={u} className="pill pill--tiny">
                          {u}
                        </span>
                      ))}
                    </span>
                    <span className="med-card__badges">
                      <span className={`tag ${m.access === 'otc' ? 'tag--ok' : 'tag--warn'}`}>{m.access === 'otc' ? 'Listed OTC' : 'Prescription required'}</span>
                      {m.drowsy && (
                        <span className="tag tag--sleepy">
                          <Icon name="moon" size={11} /> May cause drowsiness
                        </span>
                      )}
                    </span>
                  </span>
                  <Icon name={isOpen ? 'chevronDown' : 'chevronRight'} size={18} />
                </button>
                <button type="button" className={`med-card__pick${isPicked ? ' is-on' : ''}`} aria-pressed={isPicked} onClick={() => toggle(m.id)}>
                  <Icon name={isPicked ? 'check' : 'plus'} size={14} />
                  {isPicked ? 'In checker' : 'Check combination'}
                </button>
                {isOpen && <MedicineDetail index={index} m={m} onQuery={goFood} />}
              </article>
            );
          })}
        </div>

        <aside className="checker" aria-label="Combination checker">
          <h3>
            <Icon name="flask" size={17} /> Combination checker
          </h3>
          <p className="dock-note">Add two or more medicines to spot the most common mistake — the same ingredient hidden in two brands.</p>
          {selected.length > 0 && (
            <ul className="checker__picked">
              {selected.map((m) => (
                <li key={m.id}>
                  <MedicineArt form={m.form} group={m.group} size={36} />
                  <span>{shortBrand(m)}</span>
                  <button type="button" className="icon-btn icon-btn--sm" onClick={() => toggle(m.id)} aria-label={`Remove ${shortBrand(m)}`}>
                    <Icon name="close" size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {selected.length >= 2 && issues.length === 0 && (
            <p className="callout callout--info">
              <Icon name="info" size={15} />
              No flags in this limited checker. This does not establish that the combination is safe — confirm with a pharmacist.
            </p>
          )}
          {issues.map((i) => (
            <div key={i.id} className={`issue issue--${i.level}`} role={i.level === 'danger' ? 'alert' : undefined}>
              <strong>
                <Icon name={i.level === 'info' ? 'info' : 'alert'} size={15} /> {i.title}
              </strong>
              <p>{i.text}</p>
            </div>
          ))}
          {selected.length > 0 && (
            <button type="button" className="link-btn" onClick={() => setPicked([])}>
              Clear
            </button>
          )}
          <div className="checker__sos">
            <p>
              <strong>Took too much?</strong> Paracetamol overdose can harm the liver even when you feel fine. Get help now.
            </p>
            <a className="btn btn--call btn--sm" href="tel:112">
              <Icon name="phone" size={15} /> Call 112
            </a>
          </div>
        </aside>
      </div>
    </Dialog>
  );
}
