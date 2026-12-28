import * as React from 'react';
import { cn, deterministicColor, getInitials } from '../lib/utils';

export function Avatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  const [failed, setFailed] = React.useState<string | null>(null);
  const showImage = src && failed !== src;
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-medium text-white', className)}
      style={showImage ? undefined : { backgroundColor: deterministicColor(name) }}
    >
      {showImage ? <img src={src} alt="" className="size-full object-cover" onError={() => setFailed(src)} /> : getInitials(name)}
    </span>
  );
}
