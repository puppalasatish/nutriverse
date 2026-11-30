import type { SafetyResult } from '../safety/classifySafety.ts';
import { Icon } from './Icon.tsx';

const TONE: Record<SafetyResult['level'], string> = {
  none: 'info',
  'see-doctor': 'care',
  urgent: 'urgent',
  emergency: 'emergency',
  crisis: 'crisis',
};

const HEADLINE: Record<SafetyResult['level'], string> = {
  none: 'A note before you continue',
  'see-doctor': 'Worth checking with a doctor',
  urgent: 'Please get medical help soon',
  emergency: 'This may be an emergency',
  crisis: 'You don’t have to go through this alone',
};

/** Full-screen, calm safety message — shown instead of foods for urgent, emergency and crisis queries. */
export function SafetyAlert({ safety, onBack }: { safety: SafetyResult; onBack: () => void }) {
  const hit = safety.hits[0];
  return (
    <section className={`safety safety--${TONE[safety.level]}`} role="alert" aria-labelledby="safety-title" data-exclude="center">
      <span className="safety__icon" aria-hidden="true">
        <Icon name={safety.level === 'crisis' ? 'heart' : 'alert'} size={30} />
      </span>
      <h2 id="safety-title" className="safety__title">
        {hit?.title ?? HEADLINE[safety.level]}
      </h2>
      <p className="safety__text">{hit?.message ?? safety.advisory}</p>
      {safety.hits.slice(1, 3).map((h) => (
        <p key={h.ruleId} className="safety__more">
          <strong>{h.title}.</strong> {h.message}
        </p>
      ))}
      {safety.actions.length > 0 && (
        <div className="safety__actions">
          {safety.actions.map((a) => (
            <a key={a.href} className={`btn ${a.kind === 'call' ? 'btn--call' : 'btn--ghost'}`} href={a.href} {...(a.kind === 'link' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
              <Icon name={a.kind === 'call' ? 'phone' : 'external'} size={17} />
              {a.label}
            </a>
          ))}
        </div>
      )}
      <p className="safety__foot">
        Food suggestions are paused for this search. NutriVerse is for everyday wellness education and can’t assess symptoms.
      </p>
      <button type="button" className="link-btn" onClick={onBack}>
        <Icon name="back" size={14} /> Start a new search
      </button>
    </section>
  );
}

/** Slim banner above results for “see a doctor” level matches and AI advisories. */
export function SafetyBanner({ safety }: { safety: SafetyResult }) {
  const hit = safety.hits[0];
  const text = hit ? `${hit.title}. ${hit.message}` : safety.advisory;
  if (!text) return null;
  return (
    <div className={`safety-banner safety-banner--${TONE[safety.level]}`} role="note">
      <Icon name="alert" size={16} />
      <p>{text}</p>
      {safety.actions[0] && (
        <a href={safety.actions[0].href} className="safety-banner__act">
          {safety.actions[0].label}
        </a>
      )}
    </div>
  );
}
