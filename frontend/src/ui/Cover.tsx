import * as React from 'react';
import { cn } from '../lib/utils';

// Falls back to a small typographic cover, so a missing image still reads as a book.
export function Cover({ src, title, className }: { src: string; title: string; className?: string }) {
  const [failed, setFailed] = React.useState<string | null>(null);
  return (
    <span className={cn('block aspect-[2/3] shrink-0 overflow-hidden rounded-md bg-elevated ring-1 ring-border', className)}>
      {src && failed !== src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="size-full object-cover"
          onError={() => setFailed(src)}
        />
      ) : (
        <span aria-hidden="true" className="flex size-full items-center border-l-[3px] border-border-strong px-1 text-[9px] leading-tight text-fg-3">
          <span className="line-clamp-4 break-words">{title}</span>
        </span>
      )}
    </span>
  );
}
