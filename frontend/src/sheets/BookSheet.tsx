import * as React from 'react';
import { Bookmark, Check, Download, Send as SendIcon, Star } from 'lucide-react';
import { downloadBook, type Book, type Device } from '../lib/api';
import { formatDay, isTooLargeToEmail, sourceCounts, sourceName, type BookGroup } from '../lib/books';
import { isActive, useDetails, useDevices, useLastSend, useMyDevice, useSendActions, useToggleSaved } from '../lib/data';
import { closeSheet, openSheet } from '../lib/route';
import { showError, showToast } from '../lib/toast';
import { cn } from '../lib/utils';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Cover } from '../ui/Cover';
import { Sheet } from '../ui/Sheet';

function SendTo({ book, device, primary }: { book: Book; device: Device; primary: boolean }) {
  const last = useLastSend(book, device.id);
  const { send } = useSendActions();
  const busy = Boolean(last && isActive(last));
  const sent = last?.status === 'sent';
  const verb = busy ? 'Sending to' : sent ? 'Send again to' : 'Send to';
  return (
    <div>
      <Button
        variant={primary && !sent ? 'primary' : 'secondary'}
        size={primary ? 'lg' : 'md'}
        className="w-full"
        loading={busy}
        onClick={() => {
          void send(book, device);
          closeSheet();
        }}
      >
        {!busy && (primary ? <SendIcon className="size-[18px]" /> : <Avatar name={device.name} src={device.imagePath} className="size-6 text-[10px]" />)}
        <span className="truncate">{verb} {device.name}</span>
      </Button>
      {sent && (
        <p className="mt-1.5 flex items-center justify-center gap-1.5 text-[13px] text-success">
          <Check aria-hidden="true" className="size-3.5" />Sent · {formatDay(last.updatedAt)}
        </p>
      )}
    </div>
  );
}

function Description({ text }: { text: string }) {
  const [expanded, setExpanded] = React.useState(false);
  const long = text.length > 260;
  return (
    <div className="mt-5">
      <p className={cn('whitespace-pre-line text-[15px] leading-relaxed text-fg-2', long && !expanded && 'line-clamp-5')}>{text}</p>
      {long && <button type="button" onClick={() => setExpanded(!expanded)} className="-ml-2 h-11 rounded-xl px-2 text-sm font-medium text-accent">{expanded ? 'Show less' : 'Read more'}</button>}
    </div>
  );
}

function Editions({ editions, selected, onSelect }: { editions: Book[]; selected: Book; onSelect: (book: Book) => void }) {
  const [showAll, setShowAll] = React.useState(false);
  return (
    <fieldset className="mt-6 min-w-0">
      <legend className="mb-2 text-[13px] text-fg-2">{editions.length} editions · {sourceCounts(editions).map(([name, count]) => `${name} ${count}`).join(', ')}</legend>
      <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border">
        {(showAll ? editions : editions.slice(0, 4)).map((edition) => (
          <label key={`${edition.source}:${edition.id}`} className="flex min-h-14 cursor-pointer items-center gap-3 px-3.5 py-2 has-checked:bg-elevated has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-accent">
            <input type="radio" name="edition" className="sr-only" checked={edition === selected} onChange={() => onSelect(edition)} />
            <Cover src={edition.cover} title="" className="w-7 rounded-sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{sourceName(edition)}</span>
              <span className="block truncate text-[13px] tabular-nums text-fg-3">{[isTooLargeToEmail(edition) && 'May be too large to send', edition.year, edition.filesize, edition.source !== 'gutenberg' && edition.publisher].filter(Boolean).join(' · ') || 'EPUB'}</span>
            </span>
            {edition === selected && <Check aria-hidden="true" className="size-[18px] shrink-0 text-accent" />}
          </label>
        ))}
        {!showAll && editions.length > 4 && (
          <button type="button" onClick={() => setShowAll(true)} className="h-12 w-full text-sm text-fg-2 -outline-offset-2 hover:text-fg">Show {editions.length - 4} more</button>
        )}
      </div>
    </fieldset>
  );
}

export function BookSheet({ group, open }: { group: BookGroup; open: boolean }) {
  const [book, setBook] = React.useState(group.best);
  const { data: details, isLoading } = useDetails(book);
  const { data: devices = [] } = useDevices();
  const mine = useMyDevice();
  const { isSaved, toggle, isPending } = useToggleSaved(book, mine);
  const [downloading, setDownloading] = React.useState(false);

  const download = async () => {
    setDownloading(true);
    try {
      await downloadBook(book);
      showToast({ tone: 'success', title: 'Downloaded', detail: book.title });
    } catch (error) {
      showError('Could not download', error);
    } finally {
      setDownloading(false);
    }
  };

  const facts = [
    book.language,
    details?.firstPublished ?? book.year,
    details?.pages && `${details.pages} pages`,
    group.editions.length === 1 && book.filesize.replace(' ', '\u00a0'),
  ].filter(Boolean).join(' · ');

  return (
    <Sheet
      open={open}
      onClose={closeSheet}
      title={book.title}
      hideTitle
      footer={
        <div className="space-y-2">
          {mine ? <SendTo book={book} device={mine} primary /> : (
            <Button variant="primary" size="lg" className="w-full" onClick={() => openSheet({ type: 'pick-device', send: book })}><SendIcon className="size-[18px]" />Send to Kindle</Button>
          )}
          <div className="flex gap-2">
            <Button variant="ghost" className="flex-1" aria-pressed={isSaved} disabled={!mine || isPending} onClick={toggle}>
              <Bookmark className={cn('size-[18px]', isSaved && 'fill-current text-accent')} />{isSaved ? 'Saved' : 'Save'}
            </Button>
            <Button variant="ghost" className="flex-1" loading={downloading} onClick={() => void download()}>
              {!downloading && <Download className="size-[18px]" />}Download
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex gap-4">
        <Cover src={book.cover} title={book.title} className="w-24 self-start rounded-lg" />
        <div className="min-w-0 flex-1 self-center">
          <h2 className="line-clamp-4 text-lg font-medium leading-snug tracking-tight">{book.title}</h2>
          {book.author && <p className="mt-1 line-clamp-2 text-sm text-fg-2">{book.author}</p>}
          <p className="mt-2 text-[13px] tabular-nums text-fg-3">{facts}</p>
          <p className="mt-1 text-[13px] text-fg-3">From <span className="text-fg-2">{sourceName(book)}</span></p>
          {details?.rating && (
            <p className="mt-1 flex items-center gap-1 text-[13px] tabular-nums text-fg-2">
              <Star aria-hidden="true" className="size-3.5 fill-current" />{details.rating.toFixed(1)}
              <span className="text-fg-3">({details.ratingCount?.toLocaleString('en-GB')} ratings)</span>
            </p>
          )}
        </div>
      </div>

      {details?.series && <p className="mt-4 text-sm text-fg-2">Part of {details.series}</p>}
      {isLoading ? (
        <div className="mt-5 space-y-2.5" role="status" aria-label="Loading description">
          {['w-full', 'w-11/12', 'w-full', 'w-2/3'].map((width, index) => <span key={index} className={cn('block h-3 animate-pulse rounded bg-elevated', width)} />)}
        </div>
      ) : details?.description ? <Description key={book.id} text={details.description} /> : (
        <p className="mt-5 text-sm text-fg-3">No description available.</p>
      )}

      {group.editions.length > 1 && <Editions editions={group.editions} selected={book} onSelect={setBook} />}

      {mine && devices.length > 1 && (
        <div className="mt-6 space-y-2">
          <p className="text-[13px] text-fg-2">Or send it to</p>
          {devices.filter((device) => device.id !== mine.id).map((device) => <SendTo key={device.id} book={book} device={device} primary={false} />)}
        </div>
      )}
    </Sheet>
  );
}
