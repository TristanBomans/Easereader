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

// A bottom sheet on phones, a centred dialog on larger screens.
export function Sheet({ open, onClose, title, hideTitle, footer, children }: SheetProps) {
  const panel = React.useRef<HTMLDivElement>(null);
  const startY = React.useRef<number | null>(null);

  const moveTo = (offset: number, animate: boolean) => {
    if (!panel.current) return;
    panel.current.style.transition = animate ? 'transform 220ms var(--ease-sheet)' : 'none';
    panel.current.style.transform = offset ? `translateY(${offset}px)` : '';
  };
  const drag = {
    onPointerDown: (event: React.PointerEvent) => {
      if (event.pointerType === 'mouse' || (event.target as Element).closest('button')) return;
      startY.current = event.clientY;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: React.PointerEvent) => {
      if (startY.current !== null) moveTo(Math.max(0, event.clientY - startY.current), false);
    },
    onPointerUp: (event: React.PointerEvent) => {
      if (startY.current === null) return;
      const distance = event.clientY - startY.current;
      startY.current = null;
      if (distance > DISMISS_DISTANCE) onClose();
      else moveTo(0, true);
    },
    onPointerCancel: () => {
      startY.current = null;
      moveTo(0, true);
    },
  };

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
              panel.current?.focus();
            }}
            className="pointer-events-auto flex max-h-[92dvh] w-full flex-col rounded-t-3xl border-t border-border-strong bg-surface outline-none data-[state=closed]:animate-sheet-out data-[state=open]:animate-sheet-in sm:max-h-[85dvh] sm:max-w-md sm:rounded-3xl sm:border"
          >
            <div {...drag} className={cn('shrink-0 touch-none', hideTitle && 'relative z-10 h-7 sm:h-6')}>
              <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-border-strong sm:hidden" />
              <div className={cn('flex min-h-13 items-center gap-3 py-1 pl-5 pr-2', hideTitle && 'absolute right-0 top-1')}>
                <Dialog.Title className={cn('min-w-0 flex-1 truncate text-[17px] font-medium', hideTitle && 'sr-only')}>{title}</Dialog.Title>
                <Dialog.Close className="ml-auto flex size-11 items-center justify-center rounded-full bg-surface text-fg-2 hover:bg-hover hover:text-fg" aria-label="Close">
                  <X className="size-5" />
                </Dialog.Close>
              </div>
            </div>
            <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain px-5', !footer && 'pb-safe')}>
              <div className="pb-5">{children}</div>
            </div>
            {footer && <div className="shrink-0 border-t border-border pb-safe"><div className="px-5 py-3">{footer}</div></div>}
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
