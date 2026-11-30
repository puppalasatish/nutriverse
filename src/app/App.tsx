import { useCallback, useDeferredValue, useEffect, useMemo, useReducer, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { AiRuntime, ENGINE_INFO, ENGINE_ORDER } from '../ai/aiRuntime.ts';
import { analyze } from '../ai/intentPipeline.ts';
import { buildIndex, type DataIndex } from '../data/dataIndex.ts';
import { DatasetError, loadDataset } from '../data/loadDataset.ts';
import { DEFAULT_FILTERS } from '../ranking/filters.ts';
import { rankFoods } from '../ranking/rankFoods.ts';
import { buildLexicon, type Lexicon } from '../search/lexicon.ts';
import { parseQuery } from '../search/parseQuery.ts';
import type { GuidedSelection } from '../search/types.ts';
import type { RendererKind } from '../visualization/renderer.ts';
import type { UniverseStats } from '../visualization/universe.ts';
import { AboutDialog } from '../components/AboutDialog.tsx';
import { AiPanel } from '../components/AiPanel.tsx';
import { FilterBar } from '../components/FilterBar.tsx';
import { FoodDrawer } from '../components/FoodDrawer.tsx';
import { FoodUniverse, type SceneKind } from '../components/FoodUniverse.tsx';
import { DietsDialog, SignalsDialog } from '../components/Guides.tsx';
import { Icon } from '../components/Icon.tsx';
import { InsightDock } from '../components/InsightDock.tsx';
import { PharmacyDialog } from '../components/PharmacyDialog.tsx';
import { Planner, type PlannerPreset } from '../components/Planner.tsx';
import { isGeneralRequest } from '../planner/plan.ts';
import { ResultsHeader } from '../components/ResultsHeader.tsx';
import { SafetyAlert, SafetyBanner } from '../components/SafetyAlert.tsx';
import { SearchPanel } from '../components/SearchPanel.tsx';
import { FilteredOut, LimitCard, NoMatch, ResultList } from '../components/States.tsx';
import { BrandMark, TopBar } from '../components/TopBar.tsx';
import { appReducer, initialState, type DialogId } from './appState.ts';
import { previewFoodIds, resultTitle } from './describe.ts';
import { initialQuery, rendererOverride, syncQueryParam, useMediaQuery, useOnline, useReducedMotion } from './hooks.ts';
import { createStore, useStore, type Store } from './store.ts';

interface Booted {
  index: DataIndex;
  lexicon: Lexicon;
}

const DEFAULT_TITLE = 'NutriVerse — ask your body, watch the foods answer';
const DOCK_MODES = new Set(['concern', 'nutrient', 'food', 'signal']);

/** Morphs the search box between hero and compact layouts where the View Transitions API exists. */
function withViewTransition(update: () => void, animate: boolean) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (animate && typeof doc.startViewTransition === 'function') {
    try {
      doc.startViewTransition(() => flushSync(update));
      return;
    } catch {
      /* fall through */
    }
  }
  update();
}

function RenderHud({ store }: { store: Store<UniverseStats | null> }) {
  const s = useStore(store);
  if (!s) return null;
  return (
    <span className="hud" title="Live renderer statistics">
      <Icon name="gauge" size={12} /> {s.renderer.toUpperCase()} · {s.fps} fps<span className="hud__extra"> · {s.orbs} orbs</span>
    </span>
  );
}

export function App() {
  const [state, dispatch] = useReducer(appReducer, initialState);
  const [boot, setBoot] = useState<Booted | null>(null);
  const [runtime] = useState(() => new AiRuntime());
  const ai = useSyncExternalStore(runtime.subscribe, runtime.getSnapshot, runtime.getSnapshot);
  const [statsStore] = useState(() => createStore<UniverseStats | null>(null));
  const [input, setInput] = useState(initialQuery);
  const [plannerPreset, setPlannerPreset] = useState<PlannerPreset>(null);
  const [renderer, setRenderer] = useState<'auto' | RendererKind>(rendererOverride);
  const [pharmacyFocus, setPharmacyFocus] = useState<string | null>(null);
  const [share, setShare] = useState<'idle' | 'copied'>('idle');
  const reducedMotion = useReducedMotion();
  // Short landscape screens keep a side dock: a bottom sheet would leave the universe a thin strip.
  const wide = useMediaQuery('(min-width: 1100px), (min-width: 860px) and (max-height: 720px)');
  const online = useOnline();

  // Load the dataset once, then let the AI engines warm up in the background.
  useEffect(() => {
    let alive = true;
    loadDataset()
      .then((data) => {
        if (!alive) return;
        const next = { index: buildIndex(data), lexicon: buildLexicon(data) };
        setBoot(next);
        dispatch({ type: 'booted' });
        void runtime.boot(data, next.lexicon).catch((err: unknown) => console.warn('AI runtime failed to start', err));
        const q = initialQuery();
        if (q && isGeneralRequest(q)) {
          setPlannerPreset('general');
          dispatch({ type: 'open-dialog', dialog: 'planner' });
        } else if (q) dispatch({ type: 'submit', query: q });
      })
      .catch((err: unknown) => {
        if (!alive) return;
        console.error(err);
        dispatch({ type: 'boot-failed', error: err instanceof DatasetError ? err.message : 'The food data could not be loaded.' });
      });
    return () => {
      alive = false;
    };
  }, [runtime]);

  // Understand the submitted query. Stale or aborted answers are ignored by the reducer.
  const { phase, query, requestId, selection } = state;
  useEffect(() => {
    if (phase !== 'analyzing' || !boot) return;
    const ctrl = new AbortController();
    analyze(query, {
      lexicon: boot.lexicon,
      engines: runtime.readyEngines(),
      selection: selection ?? undefined,
      signal: ctrl.signal,
      onLatency: (id, ms) => runtime.recordLatency(id, ms),
    })
      .then((analysis) => dispatch({ type: 'analyzed', requestId, analysis }))
      .catch((err: unknown) => {
        if (ctrl.signal.aborted || (err instanceof Error && err.name === 'AbortError')) return;
        console.error(err);
        dispatch({ type: 'analyze-failed', requestId, error: 'Something went wrong while understanding that.' });
      });
    return () => ctrl.abort();
  }, [phase, query, requestId, selection, boot, runtime]);

  const index = boot?.index ?? null;
  const analysis = state.analysis;
  const result = useMemo(() => (index && analysis ? rankFoods(index, analysis.intent, state.filters) : null), [index, analysis, state.filters]);

  useEffect(() => {
    const title = phase === 'results' && index && analysis ? resultTitle(index, analysis.intent) : null;
    document.title = title ? `${title} · NutriVerse` : DEFAULT_TITLE;
  }, [phase, index, analysis]);

  // "/" focuses the search box from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
      const box = document.querySelector<HTMLInputElement>('.searchbox__input');
      if (!box) return;
      e.preventDefault();
      box.focus();
      box.select();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Live, dictionary-only preview while typing: matching foods glow in the idle sky.
  const deferredInput = useDeferredValue(input);
  const recognised = useMemo(
    () => (boot && deferredInput.trim().length >= 2 ? parseQuery(deferredInput, boot.lexicon).matches : []),
    [boot, deferredInput],
  );
  const previewKey = index && phase === 'idle' ? previewFoodIds(index, recognised).join(',') : '';
  const highlightIds = useMemo(() => (previewKey ? previewKey.split(',') : []), [previewKey]);

  const animate = !reducedMotion;
  const submit = useCallback(
    (text: string, guidedSelection?: GuidedSelection) => {
      const q = text.trim().slice(0, 200);
      if (!q) return;
      setInput(q);
      // "no issues", "general"... have nothing to search for: offer a balanced plan instead of an empty result.
      if (!guidedSelection && isGeneralRequest(q)) {
        setPlannerPreset('general');
        dispatch({ type: 'open-dialog', dialog: 'planner' });
        return;
      }
      syncQueryParam(q);
      withViewTransition(() => dispatch({ type: 'submit', query: q, selection: guidedSelection }), animate && phase === 'idle');
    },
    [animate, phase],
  );
  const runQuery = useCallback(
    (text: string) => {
      dispatch({ type: 'close-dialog' });
      submit(text);
    },
    [submit],
  );
  const reset = useCallback(() => {
    setInput('');
    syncQueryParam('');
    withViewTransition(() => dispatch({ type: 'reset' }), animate && phase !== 'idle');
  }, [animate, phase]);
  const openDialog = useCallback((d: DialogId) => {
    if (d === 'pharmacy') setPharmacyFocus(null);
    if (d === 'planner') setPlannerPreset(null);
    dispatch({ type: 'open-dialog', dialog: d });
  }, []);
  const openPharmacy = useCallback((id?: string) => {
    setPharmacyFocus(id ?? null);
    dispatch({ type: 'open-dialog', dialog: 'pharmacy' });
  }, []);
  const selectFood = useCallback((id: string | null) => dispatch({ type: 'select-food', id }), []);
  const onShare = async () => {
    const url = window.location.href;
    try {
      const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
      if (coarse && typeof navigator.share === 'function') {
        await navigator.share({ title: 'NutriVerse', text: query, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShare('copied');
      setTimeout(() => setShare('idle'), 2000);
    } catch {
      /* share sheet dismissed or clipboard blocked */
    }
  };

  // ---- derived layout ----
  const compact = phase !== 'idle' && phase !== 'booting';
  const thinking = phase === 'analyzing';
  const live = (phase === 'results' || phase === 'analyzing') && analysis !== null && result !== null;
  const mode = analysis?.intent.mode ?? 'none';
  const hasFoods = live && result.foods.length > 0;
  const listView = phase === 'results' && hasFoods && state.view === 'list';
  const dock = live && DOCK_MODES.has(mode);
  const filterBar = live && DOCK_MODES.has(mode);
  const banner = phase === 'results' && analysis && (analysis.safety.level === 'see-doctor' || analysis.safety.advisory) ? analysis.safety : null;
  let center: 'none' | 'limit' | 'filtered' | 'list' | 'safety' | 'error' | null = null;
  if (phase === 'safety') center = 'safety';
  else if (phase === 'error') center = 'error';
  else if (phase === 'results' && mode === 'none') center = 'none';
  else if (phase === 'results' && mode === 'limit') center = 'limit';
  else if (phase === 'results' && result && result.foods.length === 0 && result.filteredOut > 0) center = 'filtered';
  else if (listView) center = 'list';

  let scene: SceneKind = 'idle';
  if (phase === 'results') scene = hasFoods && !listView ? 'results' : 'calm';
  else if (phase === 'analyzing') scene = hasFoods ? 'results' : 'idle';
  else if (phase === 'safety' || phase === 'error') scene = 'calm';
  const layoutKey = [phase, state.view, wide, dock, filterBar, center, Boolean(banner), mode].join('|');
  const readyNames = ENGINE_ORDER.filter((id) => ai.engines[id].status === 'ready').map((id) => ENGINE_INFO[id].name);

  if (!index || !boot) {
    return (
      <div className="app app--booting">
        {phase === 'error' ? (
          <div className="boot boot--error" role="alert">
            <BrandMark size={56} />
            <p className="boot__text">{state.error}</p>
            <button type="button" className="btn" onClick={() => window.location.reload()}>
              <Icon name="refresh" size={16} /> Try again
            </button>
          </div>
        ) : (
          <div className="boot" role="status" aria-live="polite">
            <div className="boot__orb" aria-hidden="true" />
            <p className="boot__text">Preparing your food universe…</p>
          </div>
        )}
      </div>
    );
  }

  const selected = state.selectedFoodId;
  const ranked = selected ? result?.foods.find((f) => f.food.id === selected) : undefined;

  return (
    <div className={`app app--${phase}${compact ? ' is-compact' : ''}${dock ? ' has-dock' : ''}${dock && !wide ? ' has-sheet' : ''}${filterBar ? ' has-filters' : ''}`}>
      <FoodUniverse
        index={index}
        scene={scene}
        result={live ? result : null}
        highlightIds={highlightIds}
        selectedId={selected}
        thinking={thinking}
        reducedMotion={reducedMotion}
        layoutKey={layoutKey}
        rendererPreference={renderer}
        onSelect={selectFood}
        onStats={statsStore.set}
      />

      <TopBar ai={ai} online={online} onOpen={openDialog} onHome={reset} />

      <main className="stage" id="main">
        {compact ? (
          <div className="results-top" data-exclude="top">
            <SearchPanel
              index={index}
              lexicon={boot.lexicon}
              value={input}
              onChange={setInput}
              onSubmit={submit}
              onBack={reset}
              compact
              busy={thinking}
              recognised={recognised}
            />
            {(phase === 'analyzing' || phase === 'results') && (
              <ResultsHeader
                index={index}
                query={query}
                analysis={phase === 'results' ? analysis : null}
                result={phase === 'results' ? result : null}
                thinking={thinking}
                engines={readyNames}
              />
            )}
            {banner && <SafetyBanner safety={banner} />}
          </div>
        ) : (
          <SearchPanel
            index={index}
            lexicon={boot.lexicon}
            value={input}
            onChange={setInput}
            onSubmit={submit}
            onBack={reset}
            compact={false}
            busy={false}
            recognised={recognised}
          />
        )}

        {center === 'safety' && analysis && <SafetyAlert safety={analysis.safety} onBack={reset} />}
        {center === 'error' && (
          <section className="state-card" role="alert" data-exclude="center">
            <span className="state-card__icon state-card__icon--warn" aria-hidden="true">
              <Icon name="alert" size={28} />
            </span>
            <h2>{state.error ?? 'Something went wrong'}</h2>
            <p>Your search never left this device. Try again, or rephrase it.</p>
            <button type="button" className="btn" onClick={() => submit(query)}>
              <Icon name="refresh" size={16} /> Try again
            </button>
          </section>
        )}
        {center === 'none' && (
          <NoMatch
            query={query}
            onQuery={runQuery}
            aiHint={readyNames.length <= 1 && ai.engines.embeddings.status !== 'unavailable' ? 'Tip: switch on semantic understanding in the AI lab to understand freer phrasing.' : null}
          />
        )}
        {center === 'limit' && analysis?.intent.limitIds[0] && <LimitCard index={index} limitId={analysis.intent.limitIds[0]} onQuery={runQuery} />}
        {center === 'filtered' && result && <FilteredOut count={result.filteredOut} filters={state.filters} onReset={() => dispatch({ type: 'set-filters', filters: DEFAULT_FILTERS })} />}
        {center === 'list' && result && <ResultList index={index} result={result} selectedId={selected} onSelect={selectFood} />}

        {dock && analysis && result && (
          <InsightDock
            key={`${analysis.query}|${wide}`}
            index={index}
            analysis={analysis}
            result={result}
            selectedId={selected}
            sheet={!wide}
            onSelectFood={selectFood}
            onQuery={runQuery}
            onOpenPharmacy={openPharmacy}
          />
        )}

        {filterBar && (
          <FilterBar
            filters={state.filters}
            onChange={(filters) => dispatch({ type: 'set-filters', filters })}
            view={state.view}
            onView={(view) => dispatch({ type: 'set-view', view })}
            onShare={() => void onShare()}
            shareState={share}
            disabled={thinking}
          />
        )}
      </main>

      <footer className="footer" data-exclude={compact ? undefined : 'bottom'}>
        <span>
          <Icon name="shield" size={13} /> Education, not diagnosis
        </span>
        <button type="button" className="link-btn" onClick={() => openDialog('about')}>
          {index.data.sources.length} sources
        </button>
        <RenderHud store={statsStore} />
      </footer>

      {selected && (
        <FoodDrawer
          index={index}
          foodId={selected}
          ranked={ranked}
          order={result && live ? result.foods.map((f) => f.food.id) : []}
          onClose={() => selectFood(null)}
          onSelect={selectFood}
          onQuery={runQuery}
        />
      )}

      {state.dialog === 'ai' && (
        <AiPanel
          ai={ai}
          runtime={runtime}
          index={index}
          analysis={analysis}
          statsStore={statsStore}
          renderer={renderer}
          onRenderer={setRenderer}
          onQuery={runQuery}
          onClose={() => dispatch({ type: 'close-dialog' })}
        />
      )}
      {state.dialog === 'pharmacy' && <PharmacyDialog index={index} focusId={pharmacyFocus} onClose={() => dispatch({ type: 'close-dialog' })} onQuery={runQuery} />}
      {state.dialog === 'diets' && <DietsDialog index={index} onClose={() => dispatch({ type: 'close-dialog' })} onQuery={runQuery} onFood={selectFood} />}
      {state.dialog === 'signals' && <SignalsDialog index={index} onClose={() => dispatch({ type: 'close-dialog' })} onQuery={runQuery} onFood={selectFood} />}
      {state.dialog === 'planner' && (
        <Planner
          index={index}
          initialFilters={state.filters}
          preset={plannerPreset}
          onClose={() => dispatch({ type: 'close-dialog' })}
          onExplore={(text, guided, prefs) => {
            dispatch({ type: 'close-dialog' });
            dispatch({ type: 'set-filters', filters: { ...state.filters, ...prefs } });
            submit(text, guided);
          }}
        />
      )}
      {state.dialog === 'about' && <AboutDialog index={index} onClose={() => dispatch({ type: 'close-dialog' })} />}
    </div>
  );
}
