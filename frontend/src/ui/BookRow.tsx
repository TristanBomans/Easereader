import type { ReactNode } from 'react';
import type { Book } from '../lib/api';
import { openSheet } from '../lib/route';
import type { BookGroup } from '../lib/books';
import { Cover } from './Cover';

// The whole row opens the book; the trailing action sits on top of it.
export function BookRow({ book, group, meta, trailing }: { book: Book; group?: BookGroup; meta: ReactNode; trailing?: ReactNode }) {
  return (
    <li className="relative flex items-center gap-3.5 py-3 transition-colors duration-150 has-[>button:active]:bg-hover">
      <Cover src={book.cover} title={book.title} className="w-[54px]" />
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 text-[15px] font-medium leading-snug">{book.title}</h3>
        {book.author && <p className="mt-0.5 truncate text-sm text-fg-2">{book.author}</p>}
        <div className="mt-1 truncate text-[13px] tabular-nums text-fg-3">{meta}</div>
      </div>
      <button
        type="button"
        aria-label={`Open ${book.title}`}
        className="absolute inset-0 rounded-xl"
        onClick={() => openSheet({ type: 'book', group: group ?? { key: `${book.source}:${book.id}`, best: book, editions: [book] } })}
      />
      {trailing && <div className="relative flex shrink-0 items-center">{trailing}</div>}
    </li>
  );
}

export function BookRowSkeleton() {
  return (
    <li className="flex items-center gap-3.5 py-3" aria-hidden="true">
      <span className="aspect-[2/3] w-[54px] animate-pulse rounded-md bg-elevated" />
      <span className="flex-1 space-y-2.5">
        <span className="block h-3.5 w-3/5 animate-pulse rounded bg-elevated" />
        <span className="block h-3 w-2/5 animate-pulse rounded bg-elevated" />
        <span className="block h-3 w-1/3 animate-pulse rounded bg-elevated" />
      </span>
      <span className="size-11 animate-pulse rounded-full bg-elevated" />
    </li>
  );
}
