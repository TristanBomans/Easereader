import { Bookmark } from 'lucide-react';
import { formatDay } from '../lib/books';
import { useMyDevice, useSaved } from '../lib/data';
import { openView } from '../lib/route';
import { BookRow, BookRowSkeleton } from '../ui/BookRow';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { SendButton } from '../ui/SendButton';

export function SavedScreen() {
  const device = useMyDevice();
  const { data: saved, isLoading } = useSaved();
  const mine = saved?.filter((item) => item.profileId === device?.id) ?? [];

  if (isLoading) return <ul className="divide-y divide-border">{[0, 1, 2].map((key) => <BookRowSkeleton key={key} />)}</ul>;
  if (!mine.length) {
    return (
      <EmptyState icon={Bookmark} title="Nothing saved yet" action={<Button onClick={() => openView('search')}>Find a book</Button>}>
        Open a book and tap Save to keep it here for later.
      </EmptyState>
    );
  }
  return (
    <ul className="divide-y divide-border">
      {mine.map((item) => (
        <BookRow key={item.id} book={item.book} meta={`Saved · ${formatDay(item.createdAt)}`} trailing={<SendButton book={item.book} />} />
      ))}
    </ul>
  );
}
