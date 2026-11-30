import type { Analysis } from '../ai/intentPipeline.ts';
import type { DataIndex } from '../data/dataIndex.ts';
import type { RankResult } from '../ranking/rankFoods.ts';
import { ZONE_COLORS } from '../visualization/layout.ts';
import { MODE_LABEL, VIA_LABEL, entityName, resultSummary, resultTitle } from '../app/describe.ts';
import { Icon } from './Icon.tsx';

interface ResultsHeaderProps {
  index: DataIndex;
  query: string;
  analysis: Analysis | null;
  result: RankResult | null;
  thinking: boolean;
  /** Names of the AI engines consulted while thinking. */
  engines: string[];
}

export function ResultsHeader({ index, query, analysis, result, thinking, engines }: ResultsHeaderProps) {
  if (thinking && !analysis) {
    return (
      <div className="results-head is-thinking" aria-live="polite">
        <p className="eyebrow">Understanding</p>
        <h2 className="results-head__title results-head__title--muted">“{query}”</h2>
        <p className="thinking">
          <span className="thinking__dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          {engines.length > 1 ? `Asking ${engines.join(', ')}` : 'Reading your words'}
        </p>
      </div>
    );
  }
  if (!analysis) return null;
  const { intent } = analysis;
  const multi = intent.mode === 'concern' && intent.concernIds.length > 1;
  const sharedCount = result?.foods.filter((f) => f.shared).length ?? 0;
  const shown = analysis.matches.slice(0, 5);

  return (
    <div className={`results-head${thinking ? ' is-refreshing' : ''}`} aria-live="polite">
      <p className="eyebrow">
        {MODE_LABEL[intent.mode]}
        {result && intent.mode !== 'none' && intent.mode !== 'limit' && <span> · {resultSummary(result)}</span>}
      </p>
      <h2 className="results-head__title">{resultTitle(index, intent)}</h2>
      {analysis.corrected && (
        <p className="results-head__fix">
          <Icon name="sparkles" size={14} /> Showing results for “{analysis.corrected}”
        </p>
      )}
      {shown.length > 0 && (
        <div className="understood" aria-label="How your words were understood">
          <span className="understood__label">Understood as</span>
          {shown.map((m) => (
            <span key={`${m.kind}:${m.id}`} className={`understood__chip via-${m.via}`} title={`Matched “${m.phrase}” via ${VIA_LABEL[m.via]}`}>
              {m.kind === 'concern' && <span aria-hidden="true">{index.concerns.get(m.id)?.icon}</span>}
              {entityName(index, m.kind, m.id)}
              <small>
                {VIA_LABEL[m.via]} · {Math.round(m.score * 100)}%
              </small>
            </span>
          ))}
        </div>
      )}
      {multi && (
        <div className="zone-legend" aria-label="Legend">
          {intent.concernIds.slice(0, 3).map((id, i) => (
            <span key={id} className="zone-legend__item">
              <i style={{ background: ZONE_COLORS[i % ZONE_COLORS.length] }} />
              {index.concerns.get(id)?.name ?? id}
            </span>
          ))}
          {sharedCount > 0 && (
            <span className="zone-legend__item zone-legend__item--shared">
              <i /> {sharedCount} in both goals
            </span>
          )}
        </div>
      )}
    </div>
  );
}
