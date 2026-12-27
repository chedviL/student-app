import { lazy, type ComponentType } from 'react';

const KEY = 'chunk-reload-at';

/** Reload at most once a minute, so a real outage never turns into a reload loop. */
export function mayReload(now: number = Date.now()): boolean {
  try {
    if (now - Number(sessionStorage.getItem(KEY) || 0) < 60_000) return false;
    sessionStorage.setItem(KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

/**
 * A page whose code is downloaded on demand. After a new version goes live, a tab that
 * was left open asks for files that no longer exist; loading the page again fixes it.
 */
export function lazyPage<T extends ComponentType>(load: () => Promise<{ default: T }>, reload = () => window.location.reload()) {
  return lazy(() => load().catch((err) => {
    if (!mayReload()) throw err;
    reload();
    return new Promise<{ default: T }>(() => {}); // keep the loader on screen until the reload
  }));
}
