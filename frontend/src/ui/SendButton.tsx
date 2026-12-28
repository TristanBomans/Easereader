import { Check, Send as SendIcon } from 'lucide-react';
import type { Book } from '../lib/api';
import type { BookGroup } from '../lib/books';
import { isActive, useLastSend, useMyDevice, useSendActions } from '../lib/data';
import { openSheet } from '../lib/route';
import { cn } from '../lib/utils';
import { Spinner } from './Spinner';

// One tap sends to this phone's own device. A book that was already sent opens
// instead, so a second tap never delivers it twice.
export function SendButton({ book, group }: { book: Book; group?: BookGroup }) {
  const device = useMyDevice();
  const last = useLastSend(book, device?.id);
  const { send } = useSendActions();
  const busy = last && isActive(last);
  const sent = last?.status === 'sent';

  const label = !device ? `Send ${book.title}`
    : busy ? `Sending ${book.title}`
    : sent ? `${book.title} was sent to ${device.name}`
    : `Send ${book.title} to ${device.name}`;

  return (
    <button
      type="button"
      aria-label={label}
      disabled={busy}
      onClick={() => {
        if (!device) openSheet({ type: 'pick-device', send: book });
        else if (sent) openSheet({ type: 'book', group: group ?? { key: book.id, best: book, editions: [book] } });
        else void send(book, device);
      }}
      className={cn(
        'flex size-11 items-center justify-center rounded-full border transition-[background-color,transform] duration-150 active:scale-95',
        sent ? 'border-transparent text-success' : 'border-border bg-elevated text-fg hover:border-border-strong'
      )}
    >
      {busy ? <Spinner /> : sent ? <Check className="size-5" /> : <SendIcon className="size-[18px] -translate-x-px translate-y-px" />}
    </button>
  );
}
