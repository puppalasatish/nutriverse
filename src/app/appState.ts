import type { Analysis } from '../ai/intentPipeline.ts';
import { DEFAULT_FILTERS, type FoodFilters } from '../ranking/filters.ts';
import type { GuidedSelection } from '../search/types.ts';

export type Phase = 'booting' | 'idle' | 'analyzing' | 'results' | 'safety' | 'error';
export type DialogId = 'ai' | 'pharmacy' | 'diets' | 'signals' | 'planner' | 'about';
export type ViewMode = 'universe' | 'list';

export interface AppState {
  phase: Phase;
  /** The last submitted query. */
  query: string;
  /** Exact catalogue IDs when the query came from the guided selectors. */
  selection: GuidedSelection | null;
  /** Increments on every submit; late answers for older ids are ignored. */
  requestId: number;
  analysis: Analysis | null;
  filters: FoodFilters;
  selectedFoodId: string | null;
  dialog: DialogId | null;
  view: ViewMode;
  error: string | null;
}

export type AppAction =
  | { type: 'booted' }
  | { type: 'boot-failed'; error: string }
  | { type: 'submit'; query: string; selection?: GuidedSelection }
  | { type: 'analyzed'; requestId: number; analysis: Analysis }
  | { type: 'analyze-failed'; requestId: number; error: string }
  | { type: 'reset' }
  | { type: 'set-filters'; filters: FoodFilters }
  | { type: 'select-food'; id: string | null }
  | { type: 'open-dialog'; dialog: DialogId }
  | { type: 'close-dialog' }
  | { type: 'set-view'; view: ViewMode };

export const initialState: AppState = {
  phase: 'booting',
  query: '',
  selection: null,
  requestId: 0,
  analysis: null,
  filters: DEFAULT_FILTERS,
  selectedFoodId: null,
  dialog: null,
  view: 'universe',
  error: null,
};

/** Pure state machine: booting → idle ⇄ analyzing → results | safety, with error as a recoverable side state. */
export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'booted':
      return state.phase === 'booting' ? { ...state, phase: 'idle' } : state;
    case 'boot-failed':
      return { ...state, phase: 'error', error: action.error };
    case 'submit': {
      const query = action.query.trim();
      if (!query || state.phase === 'booting') return state;
      return { ...state, phase: 'analyzing', query, selection: action.selection ?? null, requestId: state.requestId + 1, selectedFoodId: null, error: null };
    }
    case 'analyzed':
      if (action.requestId !== state.requestId || state.phase !== 'analyzing') return state;
      return { ...state, phase: action.analysis.safety.blocksFoods ? 'safety' : 'results', analysis: action.analysis };
    case 'analyze-failed':
      if (action.requestId !== state.requestId) return state;
      return { ...state, phase: 'error', error: action.error };
    case 'reset':
      if (state.phase === 'booting') return state;
      return { ...state, phase: 'idle', query: '', selection: null, analysis: null, selectedFoodId: null, error: null, requestId: state.requestId + 1 };
    case 'set-filters':
      return { ...state, filters: action.filters };
    case 'select-food':
      return { ...state, selectedFoodId: action.id };
    case 'open-dialog':
      return { ...state, dialog: action.dialog };
    case 'close-dialog':
      return { ...state, dialog: null };
    case 'set-view':
      return { ...state, view: action.view };
  }
}
