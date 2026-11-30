import { useId } from 'react';
import type { MedicineGroup } from '../data/schema.ts';
import { GROUP_COLOR } from '../medicines/groups.ts';

type Shape = 'tablet' | 'capsule' | 'syrup' | 'tin' | 'lozenge' | 'sachet' | 'tube';

function formShape(form: string): Shape {
  const f = form.toLowerCase();
  if (f.includes('capsule') || f.includes('softgel')) return 'capsule';
  if (f.includes('syrup') || f.includes('suspension') || f.includes('liquid') || f.includes('drops')) return 'syrup';
  if (f.includes('balm') || f.includes('rub')) return 'tin';
  if (f.includes('lozenge') || f.includes('pastille')) return 'lozenge';
  if (f.includes('sachet') || f.includes('powder') || f.includes('granule') || f.includes('ors')) return 'sachet';
  if (f.includes('gel') || f.includes('ointment') || f.includes('cream') || f.includes('spray')) return 'tube';
  return 'tablet';
}

/** Large, illustrated medicine form (tablet, capsule, syrup…) tinted by use group. */
export function MedicineArt({ form, group, size = 96 }: { form: string; group: MedicineGroup; size?: number }) {
  const uid = useId().replace(/:/g, '');
  const c = GROUP_COLOR[group];
  const shape = formShape(form);
  const g = (n: string) => `${n}-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" className="med-art" aria-hidden="true">
      <defs>
        <radialGradient id={g('halo')} cx="50%" cy="55%" r="50%">
          <stop offset="0" stopColor={c} stopOpacity="0.45" />
          <stop offset="1" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={g('white')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#cbd5e1" />
        </linearGradient>
        <linearGradient id={g('tint')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c} />
          <stop offset="1" stopColor={c} stopOpacity="0.65" />
        </linearGradient>
        <linearGradient id={g('glass')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7c2d12" />
          <stop offset="0.5" stopColor="#b45309" />
          <stop offset="1" stopColor="#78350f" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="64" r="52" fill={`url(#${g('halo')})`} />
      <ellipse cx="60" cy="104" rx="34" ry="5" fill="#000" opacity="0.35" />
      {shape === 'tablet' && (
        <>
          <ellipse cx="60" cy="70" rx="34" ry="12" fill="#94a3b8" />
          <ellipse cx="60" cy="62" rx="34" ry="13" fill={`url(#${g('white')})`} />
          <path d="M34 60 L86 64" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" />
          <ellipse cx="50" cy="57" rx="10" ry="3" fill="#fff" opacity="0.8" />
          <circle cx="88" cy="40" r="11" fill={`url(#${g('tint')})`} />
          <circle cx="85" cy="37" r="3.5" fill="#fff" opacity="0.55" />
        </>
      )}
      {shape === 'capsule' && (
        <g transform="rotate(-35 60 62)">
          <rect x="22" y="48" width="76" height="28" rx="14" fill={`url(#${g('white')})`} />
          <path d="M60 48h24a14 14 0 0 1 0 28H60z" fill={`url(#${g('tint')})`} />
          <rect x="28" y="52" width="60" height="6" rx="3" fill="#fff" opacity="0.6" />
        </g>
      )}
      {shape === 'syrup' && (
        <>
          <rect x="49" y="16" width="22" height="12" rx="3" fill={`url(#${g('tint')})`} />
          <rect x="52" y="27" width="16" height="8" fill="#78350f" />
          <path d="M40 46c0-7 6-11 12-11h16c6 0 12 4 12 11v50a8 8 0 0 1-8 8H48a8 8 0 0 1-8-8z" fill={`url(#${g('glass')})`} />
          <rect x="44" y="56" width="32" height="30" rx="4" fill="#f8fafc" />
          <rect x="48" y="62" width="24" height="5" rx="2" fill={c} />
          <rect x="48" y="71" width="17" height="3" rx="1.5" fill="#94a3b8" />
          <rect x="48" y="77" width="21" height="3" rx="1.5" fill="#94a3b8" />
          <rect x="44" y="40" width="5" height="56" rx="2.5" fill="#fff" opacity="0.18" />
        </>
      )}
      {shape === 'tin' && (
        <>
          <ellipse cx="60" cy="82" rx="38" ry="14" fill="#a16207" />
          <rect x="22" y="62" width="76" height="20" fill="#ca8a04" />
          <ellipse cx="60" cy="62" rx="38" ry="14" fill={`url(#${g('tint')})`} />
          <ellipse cx="60" cy="62" rx="27" ry="9" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="2" />
          <path d="M50 62h20M60 56v12" stroke="#fff" strokeOpacity="0.8" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="44" cy="57" rx="8" ry="2.5" fill="#fff" opacity="0.6" />
        </>
      )}
      {shape === 'lozenge' && (
        <>
          <path d="M60 26 92 62 60 98 28 62z" fill={`url(#${g('tint')})`} />
          <path d="M60 26 92 62H28z" fill="#fff" opacity="0.18" />
          <path d="M60 38 80 62 60 86 40 62z" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="2" />
          <circle cx="50" cy="48" r="4" fill="#fff" opacity="0.6" />
        </>
      )}
      {shape === 'sachet' && (
        <>
          <path d="M30 26h60l-3 6 3 6v52l-3 6 3 6H30l3-6-3-6V38l3-6z" fill={`url(#${g('white')})`} />
          <rect x="30" y="44" width="60" height="30" fill={`url(#${g('tint')})`} />
          <path d="M44 59h32M60 51v16" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
          <rect x="38" y="82" width="44" height="4" rx="2" fill="#94a3b8" />
        </>
      )}
      {shape === 'tube' && (
        <g transform="rotate(-30 60 62)">
          <path d="M28 46h54l8 6v20l-8 6H28z" fill={`url(#${g('white')})`} />
          <rect x="90" y="52" width="14" height="20" rx="3" fill={`url(#${g('tint')})`} />
          <rect x="22" y="44" width="8" height="36" rx="2" fill="#94a3b8" />
          <rect x="38" y="54" width="36" height="16" rx="3" fill={c} opacity="0.85" />
          <rect x="34" y="48" width="44" height="4" rx="2" fill="#fff" opacity="0.7" />
        </g>
      )}
    </svg>
  );
}
