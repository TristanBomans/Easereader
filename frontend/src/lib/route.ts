import * as React from 'react';
import type { Book } from './api';
import type { BookGroup } from './books';

export type View = 'search' | 'saved' | 'sent' | 'settings';
export type Sheet =
  | { type: 'book'; group: BookGroup }
  | { type: 'pick-device'; send?: Book }
  | { type: 'device'; id?: string }
  | { type: 'account'; id?: string };
type Route = { view: View; sheet?: Sheet };

const VIEWS: View[] = ['search', 'saved', 'sent', 'settings'];

// The route lives in browser history, so the phone's back gesture closes a
// sheet or returns to the previous tab instead of leaving the app.
function readRoute(): Route {
  const state = window.history.state as Route | null;
  const view = VIEWS.find((item) => `#${item}` === window.location.hash) ?? 'search';
  return { view, sheet: state?.view === view ? state.sheet : undefined };
}

let route = readRoute();
const listeners = new Set<() => void>();

function update() {
  route = readRoute();
  listeners.forEach((listener) => listener());
}
window.addEventListener('popstate', update);

function go(next: Route, replace: boolean) {
  window.history[replace ? 'replaceState' : 'pushState'](next, '', `#${next.view}`);
  update();
}

export function openView(view: View) {
  if (view === route.view && !route.sheet) window.scrollTo({ top: 0, behavior: 'smooth' });
  else {
    go({ view }, Boolean(route.sheet));
    window.scrollTo(0, 0);
  }
}

// A sheet opened from a sheet takes its place: back never walks a stack.
export function openSheet(sheet: Sheet) {
  go({ view: route.view, sheet }, Boolean(route.sheet));
}

export function closeSheet() {
  if (route.sheet) window.history.back();
}

export function useRoute(): Route {
  return React.useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => route
  );
}
