import * as React from 'react';
import { Button } from './Button';

// Asks for a second tap in place, and forgets the first one after a moment.
export function DeleteButton({ onDelete, loading, confirmLabel = 'Tap again to delete' }: { onDelete: () => void; loading: boolean; confirmLabel?: string }) {
  const [armed, setArmed] = React.useState(false);
  React.useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [armed]);
  return (
    <Button variant="danger" loading={loading} onClick={() => (armed ? onDelete() : setArmed(true))}>
      <span aria-live="polite">{armed ? confirmLabel : 'Delete'}</span>
    </Button>
  );
}
