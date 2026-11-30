import { useSyncExternalStore } from 'react';

function subscribeMedia(query: string) {
  return (cb: () => void) => {
    if (typeof window.matchMedia !== 'function') return () => {};
    const mql = window.matchMedia(query);
    mql.addEventListener('change', cb);
    return () => mql.removeEventListener('change', cb);
  };
}

const mediaCache = new Map<string, (cb: () => void) => () => void>();

export function useMediaQuery(query: string): boolean {
  let sub = mediaCache.get(query);
  if (!sub) {
    sub = subscribeMedia(query);
    mediaCache.set(query, sub);
  }
  return useSyncExternalStore(
    sub,
    () => (typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false),
    () => false,
  );
}

export const useReducedMotion = () => useMediaQuery('(prefers-reduced-motion: reduce)');

const subscribeOnline = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};

export const useOnline = () =>
  useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );

/** Reads `?q=` once at start-up (shared links). */
export function initialQuery(): string {
  try {
    return new URLSearchParams(window.location.search).get('q')?.slice(0, 200) ?? '';
  } catch {
    return '';
  }
}

/** Keeps `?q=` in sync with the last search without adding history entries. */
export function syncQueryParam(query: string) {
  try {
    const url = new URL(window.location.href);
    if (query) url.searchParams.set('q', query);
    else url.searchParams.delete('q');
    window.history.replaceState(null, '', url);
  } catch {
    /* sandboxed iframes */
  }
}

export function rendererOverride(): 'auto' | 'webgpu' | 'webgl' | 'canvas' | 'dom' {
  try {
    const v = new URLSearchParams(window.location.search).get('renderer');
    return v === 'webgpu' || v === 'webgl' || v === 'canvas' || v === 'dom' ? v : 'auto';
  } catch {
    return 'auto';
  }
}
