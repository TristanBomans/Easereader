import { createStore } from './store';

export type Toast = {
  id: number;
  tone: 'neutral' | 'success' | 'error';
  title: string;
  detail?: string;
  action?: { label: string; run: () => void };
};

// One message at a time: on a phone a stack would cover the page.
export const toastStore = createStore<Toast | null>(null);
let nextId = 1;

export function showToast(toast: Omit<Toast, 'id'>) {
  toastStore.set({ ...toast, id: nextId++ });
}

export function showError(title: string, error: unknown) {
  showToast({ tone: 'error', title, detail: error instanceof Error ? error.message : undefined });
}
