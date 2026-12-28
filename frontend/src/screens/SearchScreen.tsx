import * as React from 'react';
import { CloudOff, History, Search, SearchX, X } from 'lucide-react';
import type { Book } from '../lib/api';
import { groupBooks, languageCounts, sourceCounts, type BookGroup } from '../lib/books';
import { useDevices, useMyDevice, useSaved, useSearch, useSends } from '../lib/data';
import { openSheet, openView } from '../lib/route';
import { deviceIdStore, languageStore, queryStore, recentSearches, runSearch } from '../lib/store';
import { Avatar } from '../ui/Avatar';
import { BookRow, BookRowSkeleton } from '../ui/BookRow';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';
import { Cover } from '../ui/Cover';
import { EmptyState } from '../ui/EmptyState';
import { SendButton } from '../ui/SendButton';

function SearchBar() {
  const query = queryStore.use();
  const [text, setText] = React.useState(query);
  const input = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => setText(query), [query]);

  return (
    <form
      role="search"
      className="relative"
      onSubmit={(event) => {
        event.preventDefault();
        runSearch(text);
        input.current?.blur(); // Puts the keyboard away so the results are visible.
      }}
    >
      <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-fg-3" />
      <input
        ref={input}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder="Title, author or ISBN"
        aria-label="Search by title, author or ISBN"
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="h-12 w-full rounded-2xl border border-border bg-surface pl-11 pr-12 text-base placeholder:text-fg-3 hover:border-border-strong focus:border-accent focus:bg-elevated focus:outline-none"
      />
      {text && (
        <button
          type="button"
          aria-label="Clear search"
          className="absolute right-0.5 top-0.5 flex size-11 items-center justify-center rounded-full text-fg-2"
          onClick={() => {
            setText('');
            runSearch('');
            input.current?.focus();
          }}
        >
          <X className="size-[18px]" />
        </button>
      )}
    </form>
  );
}

function ResultRow({ group }: { group: BookGroup }) {
  const { best, editions } = group;
  // The first source is the one a tap on the arrow sends from.
  const [[source], ...others] = sourceCounts(editions);
  const meta = [best.language, editions.length > 1 ? `${editions.length} editions` : best.year, others.length ? `${source} +${others.length}` : source].filter(Boolean).join(' · ');
  return <BookRow book={best} group={group} meta={meta} trailing={<SendButton book={best} group={group} />} />;
}

function Results({ query }: { query: string }) {
  const { data, error, isLoading, isFetching, refetch } = useSearch(query);
  const preferred = languageStore.use();
  const groups = React.useMemo(() => groupBooks(data?.results ?? []), [data]);
  const languages = React.useMemo(() => languageCounts(groups), [groups]);

  if (isLoading) {
    return (
      <div role="status">
        <span className="sr-only">Searching</span>
        <ul className="mt-3 divide-y divide-border">{Array.from({ length: 7 }, (_, index) => <BookRowSkeleton key={index} />)}</ul>
      </div>
    );
  }
  if (error) {
    return (
      <EmptyState icon={CloudOff} title="Search is not working" action={<Button loading={isFetching} onClick={() => void refetch()}>Try again</Button>}>
        {error.message}
      </EmptyState>
    );
  }

  const offline = data?.sources.filter((source) => source.error) ?? [];
  const language = languages.some(([name]) => name === preferred) ? preferred : null;
  const visible = language ? groups.filter((group) => group.best.language === language) : groups;
  const notice = offline.length > 0 && (
    <div className="mt-3 flex items-center gap-3 rounded-2xl border border-border bg-surface py-1 pl-4 pr-1">
      <CloudOff aria-hidden="true" className="size-4 shrink-0 text-danger" />
      <p className="flex-1 py-2 text-sm text-fg-2">{offline.map((source) => source.label).join(' and ')} did not respond.</p>
      <Button variant="ghost" loading={isFetching} onClick={() => void refetch()}>Retry</Button>
    </div>
  );

  if (groups.length === 0) {
    return (
      <>
        {notice}
        <EmptyState icon={SearchX} title="No books found">Check the spelling, or search for just the title or the author.</EmptyState>
      </>
    );
  }
  return (
    <>
      {notice}
      {languages.length > 1 && (
        <div role="group" aria-label="Language" className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 py-1">
          <Chip selected={!language} onClick={() => languageStore.set(null)}>All</Chip>
          {languages.map(([name, count]) => (
            <Chip key={name} selected={language === name} onClick={() => languageStore.set(name)}>
              {name}<span className="tabular-nums opacity-60">{count}</span>
            </Chip>
          ))}
        </div>
      )}
      <ul className="mt-1 divide-y divide-border">{visible.map((group) => <ResultRow key={group.key} group={group} />)}</ul>
    </>
  );
}

function Shelf({ title, books, onMore }: { title: string; books: Book[]; onMore: () => void }) {
  return (
    <section className="mt-7">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-medium">{title}</h2>
        <button type="button" onClick={onMore} className="-mr-2 h-11 rounded-xl px-2 text-sm text-fg-2 hover:text-fg">See all</button>
      </div>
      <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 pt-0.5">
        {books.slice(0, 12).map((book) => (
          <button
            key={`${book.source}:${book.id}`}
            type="button"
            aria-label={`Open ${book.title}`}
            className="w-[92px] shrink-0 text-left"
            onClick={() => openSheet({ type: 'book', group: { key: book.id, best: book, editions: [book] } })}
          >
            <Cover src={book.cover} title={book.title} className="w-full rounded-lg" />
            <span className="mt-2 line-clamp-2 text-[13px] leading-snug text-fg-2">{book.title}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function ChooseDevice() {
  const { data: devices } = useDevices();
  const mine = useMyDevice();
  if (!devices || mine) return null;
  return (
    <section className="mt-5 rounded-2xl border border-border bg-surface p-4">
      <h2 className="font-medium">{devices.length ? 'Which one is yours?' : 'Add your Kindle'}</h2>
      <p className="mt-0.5 text-sm text-fg-2">
        {devices.length ? 'Your books will go there with one tap.' : 'Books you pick will be emailed straight to it.'}
      </p>
      {devices.length ? (
        <div className="mt-3 space-y-2">
          {devices.map((device) => (
            <Button key={device.id} className="h-14 w-full justify-start px-3" onClick={() => deviceIdStore.set(device.id)}>
              <Avatar name={device.name} src={device.imagePath} className="size-8 text-xs" />
              <span className="truncate">{device.name}</span>
            </Button>
          ))}
        </div>
      ) : (
        <Button variant="primary" className="mt-3 w-full" onClick={() => openSheet({ type: 'device' })}>Add a device</Button>
      )}
    </section>
  );
}

function Home() {
  const recent = recentSearches.use();
  const device = useMyDevice();
  const { data: saved = [] } = useSaved();
  const { data: sends = [] } = useSends();
  const mySaved = saved.filter((item) => item.profileId === device?.id).map((item) => item.book);
  const mySent = sends.filter((item) => item.profileId === device?.id && item.status === 'sent').map((item) => item.book);
  const isEmpty = !recent.length && !mySaved.length && !mySent.length;

  return (
    <>
      <ChooseDevice />
      {recent.length > 0 && (
        <section className="mt-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-medium">Recent searches</h2>
            <button type="button" onClick={() => recentSearches.set([])} className="-mr-2 h-11 rounded-xl px-2 text-sm text-fg-2 hover:text-fg">Clear</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {recent.map((item) => (
              <Chip key={item} className="max-w-full" onClick={() => runSearch(item)}>
                <History aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="truncate">{item}</span>
              </Chip>
            ))}
          </div>
        </section>
      )}
      {mySaved.length > 0 && <Shelf title="Saved for later" books={mySaved} onMore={() => openView('saved')} />}
      {mySent.length > 0 && <Shelf title="Recently sent" books={mySent} onMore={() => openView('sent')} />}
      {isEmpty && device && (
        <EmptyState icon={Search} title="Find your next book">Search for it, then tap the arrow to send it to {device.name}.</EmptyState>
      )}
    </>
  );
}

export function SearchScreen() {
  const query = queryStore.use();
  return (
    <>
      <div className="sticky top-14 z-20 -mx-4 bg-bg px-4 pb-2 pt-1 sm:pt-4"><SearchBar /></div>
      {query ? <Results key={query} query={query} /> : <Home />}
    </>
  );
}
