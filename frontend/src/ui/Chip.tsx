import * as React from 'react';
import { cn } from '../lib/utils';

export function Chip({ selected, className, ...props }: React.ComponentProps<'button'> & { selected?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        'relative inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm transition-colors duration-150',
        // The visible chip is compact; the touch area is not.
        "after:absolute after:-inset-y-1 after:inset-x-0 after:content-['']",
        selected ? 'border-fg bg-fg text-bg' : 'border-border text-fg-2 hover:border-border-strong hover:text-fg',
        className
      )}
      {...props}
    />
  );
}
