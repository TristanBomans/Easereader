import * as React from 'react';

export type Store<T> = { get: () => T; set: (value: T) => void; use: () => T };

// A value shared by components, optionally remembered on this phone.
export function createStore<T>(initial: T, storageKey?: string): Store<T> {
  let value = initial;
  if (storageKey) {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored !== null) value = JSON.parse(stored) as T;
    } catch {
      // Storage may be blocked or hold something else; the default still works.
    }
  }
  const listeners = new Set<() => void>();
  const get = () => value;
  const set = (next: T) => {
    value = next;
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Kept for this visit only.
      }
    }
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return { get, set, use: () => React.useSyncExternalStore(subscribe, get) };
}

export const deviceIdStore = createStore<string | null>(null, 'easereader.device');
export const languageStore = createStore<string | null>(null, 'easereader.language');
export const recentSearches = createStore<string[]>([], 'easereader.recentSearches');
export const queryStore = createStore('');

export function runSearch(query: string) {
  const text = query.trim();
  queryStore.set(text);
  if (!text) return;
  const others = recentSearches.get().filter((item) => item.toLowerCase() !== text.toLowerCase());
  recentSearches.set([text, ...others].slice(0, 6));
}
