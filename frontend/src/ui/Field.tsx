import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../lib/utils';

// 16px text: iOS zooms the page when a smaller field gets focus.
const control = 'h-12 w-full rounded-xl border border-border bg-elevated px-3.5 text-base text-fg placeholder:text-fg-3 hover:border-border-strong';

type LabelProps = { label: string; hint?: string };

export function Field({ label, hint, className, ...props }: React.ComponentProps<'input'> & LabelProps) {
  const id = React.useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] text-fg-2">{label}</label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={cn(control, className)} {...props} />
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-fg-3">{hint}</p>}
    </div>
  );
}

export function SelectField({ label, children, ...props }: React.ComponentProps<'select'> & LabelProps) {
  const id = React.useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] text-fg-2">{label}</label>
      <div className="relative">
        <select id={id} className={cn(control, 'appearance-none pr-10')} {...props}>{children}</select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
      </div>
    </div>
  );
}
