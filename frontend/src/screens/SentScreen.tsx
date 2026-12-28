import * as React from 'react';
import { RotateCw, Send as SendIcon, X } from 'lucide-react';
import type { Send, SendStatus } from '../lib/api';
import { formatDay } from '../lib/books';
import { isActive, useDevices, useMyDevice, useSendActions, useSends } from '../lib/data';
import { BookRow, BookRowSkeleton } from '../ui/BookRow';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';
import { EmptyState } from '../ui/EmptyState';
import { Spinner } from '../ui/Spinner';

const PROGRESS: Partial<Record<SendStatus, string>> = {
  queued: 'Waiting to start',
  downloading: 'Getting the book',
  emailing: 'Emailing it',
};

function SentRow({ item, showDevice }: { item: Send; showDevice: boolean }) {
  const { cancel, retry, remove } = useSendActions();
  const device = showDevice ? ` · ${item.profileName}` : '';
  const time = new Date(item.createdAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

  if (item.status === 'failed') {
    return (
      <BookRow
        book={item.book}
        meta={<span className="line-clamp-2 whitespace-normal text-danger">{item.error}{device}</span>}
        trailing={
          <>
            <Button variant="ghost" size="icon" aria-label={`Remove ${item.book.title}`} onClick={() => void remove(item)}><X className="size-[18px]" /></Button>
            <Button size="icon" aria-label={`Retry ${item.book.title}`} onClick={() => void retry(item)}><RotateCw className="size-[18px]" /></Button>
          </>
        }
      />
    );
  }
  if (isActive(item)) {
    return (
      <BookRow
        book={item.book}
        meta={<span className="inline-flex items-center gap-2 text-accent"><Spinner className="size-3" />{PROGRESS[item.status]}{device}</span>}
        trailing={item.status !== 'emailing' && (
          <Button variant="ghost" size="icon" aria-label={`Cancel ${item.book.title}`} onClick={() => void cancel(item)}><X className="size-[18px]" /></Button>
        )}
      />
    );
  }
  return <BookRow book={item.book} meta={`${time}${device}`} />;
}

export function SentScreen() {
  const { data: sends = [], isLoading } = useSends();
  const { data: devices = [] } = useDevices();
  const mine = useMyDevice();
  const [everyone, setEveryone] = React.useState(false);
  const showAll = everyone || !mine;
  const visible = showAll ? sends : sends.filter((item) => item.profileId === mine.id);

  const days = new Map<string, Send[]>();
  for (const item of visible) {
    const day = formatDay(item.createdAt);
    days.set(day, [...(days.get(day) ?? []), item]);
  }

  return (
    <>
      {devices.length > 1 && mine && (
        <div role="group" aria-label="Show books of" className="flex gap-2 pb-2 pt-1">
          <Chip selected={!everyone} onClick={() => setEveryone(false)}><span className="max-w-44 truncate">{mine.name}</span></Chip>
          <Chip selected={everyone} onClick={() => setEveryone(true)}>Everyone</Chip>
        </div>
      )}
      {isLoading && <ul className="divide-y divide-border">{[0, 1, 2].map((key) => <BookRowSkeleton key={key} />)}</ul>}
      {!isLoading && !visible.length && <EmptyState icon={SendIcon} title="Nothing sent yet">Books you send to a Kindle are listed here, so you never send one twice.</EmptyState>}
      {Array.from(days, ([day, items]) => (
        <section key={day} className="mt-3">
          <h2 className="text-[13px] text-fg-3">{day}</h2>
          <ul className="divide-y divide-border">{items.map((item) => <SentRow key={item.id} item={item} showDevice={showAll} />)}</ul>
        </section>
      ))}
    </>
  );
}
