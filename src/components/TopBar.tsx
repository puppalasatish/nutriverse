import { useEffect, useRef, useState } from 'react';
import type { AiSnapshot } from '../ai/aiRuntime.ts';
import type { DialogId } from '../app/appState.ts';
import { aiBadge } from '../app/describe.ts';
import { Icon, type IconName } from './Icon.tsx';

export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="brand-mark">
      <defs>
        <radialGradient id="bm-core" cx="38%" cy="35%" r="70%">
          <stop offset="0" stopColor="#bbf7d0" />
          <stop offset="0.45" stopColor="#4ade80" />
          <stop offset="1" stopColor="#0f766e" />
        </radialGradient>
        <linearGradient id="bm-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="1" stopColor="#fbbf24" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="32" rx="28" ry="11" fill="none" stroke="url(#bm-ring)" strokeWidth="3" transform="rotate(-28 32 32)" opacity="0.9" />
      <circle cx="32" cy="32" r="14" fill="url(#bm-core)" />
      <path d="M32 21c5 2 7.5 6 7 11-4.5 0-8-3-7-11z" fill="#052e16" opacity="0.35" />
      <circle cx="54" cy="19" r="4" fill="#fbbf24" />
      <circle cx="11" cy="45" r="2.6" fill="#22d3ee" />
    </svg>
  );
}

interface TopBarProps {
  ai: AiSnapshot;
  online: boolean;
  onOpen: (dialog: DialogId) => void;
  onHome: () => void;
}

const NAV: { id: DialogId; label: string; icon: IconName }[] = [
  { id: 'pharmacy', label: 'Medicine guide', icon: 'pill' },
  { id: 'diets', label: 'Diets', icon: 'plate' },
  { id: 'signals', label: 'Body signals', icon: 'pulse' },
  { id: 'planner', label: 'Planner', icon: 'calendar' },
];

export function TopBar({ ai, online, onOpen, onHome }: TopBarProps) {
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const badge = aiBadge(ai);

  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== 'Escape') return;
      if (e instanceof MouseEvent && menuRef.current?.contains(e.target as Node)) return;
      setMenu(false);
    };
    document.addEventListener('keydown', close);
    document.addEventListener('mousedown', close);
    return () => {
      document.removeEventListener('keydown', close);
      document.removeEventListener('mousedown', close);
    };
  }, [menu]);

  return (
    <header className="topbar" data-exclude="top">
      <button type="button" className="brand" onClick={onHome} aria-label="NutriVerse home">
        <BrandMark />
        <span className="brand__name">
          Nutri<span>Verse</span>
        </span>
      </button>

      <nav className="topnav" aria-label="Explore">
        {NAV.map((n) => (
          <button key={n.id} type="button" className="topnav__btn" onClick={() => onOpen(n.id)}>
            <Icon name={n.icon} size={17} />
            {n.label}
          </button>
        ))}
      </nav>

      <div className="topbar__end">
        {!online && (
          <span className="pill pill--warn" role="status">
            <Icon name="offline" size={15} /> Offline · still works
          </span>
        )}
        <button
          type="button"
          className={`ai-badge ai-badge--${badge.tone}`}
          onClick={() => onOpen('ai')}
          aria-label={`AI lab: ${badge.text}`}
          title="Open the AI lab"
        >
          <span className="ai-badge__dot" aria-hidden="true" />
          <Icon name={ai.processing === 'hybrid' ? 'cloud' : 'chip'} size={16} />
          <span className="ai-badge__text">{badge.text}</span>
          {badge.progress !== null && (
            <span className="ai-badge__bar" aria-hidden="true">
              <span style={{ width: `${Math.round(badge.progress * 100)}%` }} />
            </span>
          )}
        </button>
        <button type="button" className="icon-btn topbar__about" onClick={() => onOpen('about')} aria-label="Knowledge base and data quality" title="Knowledge base and data quality">
          <Icon name="info" />
        </button>
        <div className="topbar__menu" ref={menuRef}>
          <button type="button" className="icon-btn" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
            <Icon name="menu" />
          </button>
          {menu && (
            <div className="menu-pop" role="menu">
              {[...NAV, { id: 'ai' as const, label: 'AI lab', icon: 'sparkles' as const }, { id: 'about' as const, label: 'About', icon: 'info' as const }].map((n) => (
                <button
                  key={n.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    onOpen(n.id);
                  }}
                >
                  <Icon name={n.icon} size={17} />
                  {n.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
