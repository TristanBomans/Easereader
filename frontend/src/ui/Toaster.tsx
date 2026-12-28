import * as React from 'react';
import { Check, CircleAlert, Send } from 'lucide-react';
import { toastStore } from '../lib/toast';
import { cn } from '../lib/utils';

// Moves to the top while a sheet is open, whose main button is at the bottom.
export function Toaster({ atTop }: { atTop: boolean }) {
  const toast = toastStore.use();

  React.useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      if (toastStore.get()?.id === toast.id) toastStore.set(null);
    }, toast.tone === 'error' ? 8000 : 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const Icon = toast?.tone === 'success' ? Check : toast?.tone === 'error' ? CircleAlert : Send;
  return (
    <div
      role="status"
      aria-live="polite"
      data-toaster
      className={cn(
        'pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-3',
        atTop ? 'top-[calc(0.5rem+env(safe-area-inset-top))]' : 'bottom-[calc(4.25rem+env(safe-area-inset-bottom))] sm:bottom-6'
      )}
    >
      {toast && (
        <div key={toast.id} className="pointer-events-auto flex w-full max-w-sm animate-rise items-center gap-3 rounded-2xl border border-border-strong bg-elevated py-1.5 pl-4 pr-2 shadow-2xl shadow-black/50">
          <Icon aria-hidden="true" className={`size-[18px] shrink-0 ${{ success: 'text-success', error: 'text-danger', neutral: 'text-fg-2' }[toast.tone]}`} />
          <div className="min-w-0 flex-1 py-1.5">
            <p className="truncate text-sm font-medium">{toast.title}</p>
            {toast.detail && <p className={`text-[13px] leading-snug text-fg-2 ${toast.tone === 'error' ? 'line-clamp-3' : 'truncate'}`}>{toast.detail}</p>}
          </div>
          {toast.action && (
            <button
              type="button"
              className="h-11 shrink-0 rounded-xl px-3 text-sm font-medium text-accent hover:bg-hover"
              onClick={() => {
                toastStore.set(null);
                toast.action?.run();
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
