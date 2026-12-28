import * as React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../lib/utils';

type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  hideTitle?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
};

const DISMISS_DISTANCE = 90;
const FLICK_DISTANCE = 24;
const FLICK_SPEED = 0.5; // px per ms

// Lets a finger pull the panel down from anywhere, as long as the content is
// scrolled to its top. Otherwise the same gesture scrolls the content.
function useDragToDismiss(onClose: () => void) {
  const close = React.useRef(onClose);
  React.useEffect(() => {
    close.current = onClose;
  });

  return React.useCallback((panel: HTMLDivElement | null) => {
    if (!panel) return;
    let start: { x: number; y: number } | null = null;
    let last = { y: 0, time: 0 };
    let speed = 0;
    let dragging = false;

    const settle = () => {
      panel.style.transition = 'transform 220ms var(--ease-sheet)';
      panel.style.transform = '';
    };
    const onStart = (event: TouchEvent) => {
      if (dragging) settle();
      dragging = false;
      const touch = event.touches[0];
      const scroller = (event.target as Element).closest('[data-sheet-scroll]');
      start = event.touches.length === 1 && !(scroller && scroller.scrollTop > 0) ? { x: touch.clientX, y: touch.clientY } : null;
      last = { y: touch.clientY, time: event.timeStamp };
      speed = 0;
    };
    const onMove = (event: TouchEvent) => {
      if (!start) return;
      const { clientX, clientY } = event.touches[0];
      const distance = clientY - start.y;
      if (!dragging) {
        const sideways = Math.abs(clientX - start.x);
        if (distance === 0 && sideways === 0) return;
        // The first movement decides: once the browser scrolls, it keeps the gesture.
        if (distance <= sideways || !event.cancelable) {
          start = null;
          return;
        }
        dragging = true;
        panel.style.transition = 'none';
      }
      event.preventDefault();
      const elapsed = event.timeStamp - last.time;
      if (elapsed > 0) speed = (clientY - last.y) / elapsed;
      last = { y: clientY, time: event.timeStamp };
      panel.style.transform = `translateY(${Math.max(0, distance)}px)`;
    };
    const onEnd = (event: TouchEvent) => {
      if (!dragging || !start) return;
      const distance = last.y - start.y;
      // A finger that rested before letting go did not flick.
      const flicked = speed > FLICK_SPEED && event.timeStamp - last.time < 80 && distance > FLICK_DISTANCE;
      dragging = false;
      start = null;
      if (distance > DISMISS_DISTANCE || flicked) close.current();
      else settle();
    };
    const onCancel = () => {
      if (dragging) settle();
      dragging = false;
      start = null;
    };

    // React listens passively to touchmove, which cannot stop the page scrolling.
    panel.addEventListener('touchstart', onStart, { passive: true });
    panel.addEventListener('touchmove', onMove, { passive: false });
    panel.addEventListener('touchend', onEnd);
    panel.addEventListener('touchcancel', onCancel);
    return () => {
      panel.removeEventListener('touchstart', onStart);
      panel.removeEventListener('touchmove', onMove);
      panel.removeEventListener('touchend', onEnd);
      panel.removeEventListener('touchcancel', onCancel);
    };
  }, []);
}

// A bottom sheet on phones, a centred dialog on larger screens.
export function Sheet({ open, onClose, title, hideTitle, footer, children }: SheetProps) {
  const panel = useDragToDismiss(onClose);

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/65 data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <div className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
          <Dialog.Content
            ref={panel}
            aria-describedby={undefined}
            onInteractOutside={(event) => {
              if ((event.target as Element).closest('[data-toaster]')) event.preventDefault();
            }}
            // Focus the panel, not its first field: that would pop up the keyboard.
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              (event.currentTarget as HTMLElement).focus();
            }}
            className="pointer-events-auto flex max-h-[92dvh] w-full flex-col rounded-t-3xl border-t border-border-strong bg-surface outline-none data-[state=closed]:animate-sheet-out data-[state=open]:animate-sheet-in sm:max-h-[85dvh] sm:max-w-md sm:rounded-3xl sm:border"
          >
            <div className="shrink-0">
              <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-border-strong sm:hidden" />
              <div className={cn('flex items-center gap-3 pl-5 pr-2', hideTitle ? '-mt-1 sm:mt-1' : 'min-h-13 py-1')}>
                <Dialog.Title className={cn('min-w-0 flex-1 truncate text-[17px] font-medium', hideTitle && 'sr-only')}>{title}</Dialog.Title>
                <Dialog.Close className="ml-auto flex size-11 items-center justify-center rounded-full text-fg-2 hover:bg-hover hover:text-fg" aria-label="Close">
                  <X className="size-5" />
                </Dialog.Close>
              </div>
            </div>
            <div data-sheet-scroll className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain px-5', !footer && 'pb-safe')}>
              <div className="pb-5">{children}</div>
            </div>
            {footer && <div className="shrink-0 border-t border-border pb-safe"><div className="px-5 py-3">{footer}</div></div>}
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
