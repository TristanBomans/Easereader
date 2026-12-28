import type { Book } from './api';

export type BookGroup = { key: string; best: Book; editions: Book[] };

// Short enough for a phone; an unknown source still shows its id.
const SOURCE_NAMES: Record<string, string> = { zlibrary: 'Z-Library', libgen: 'LibGen', gutenberg: 'Gutenberg' };
export const sourceName = (book: Pick<Book, 'source'>) => SOURCE_NAMES[book.source] ?? book.source;

// How many editions each source has, starting with the source of the best one.
export function sourceCounts(editions: Book[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const book of editions) counts.set(sourceName(book), (counts.get(sourceName(book)) ?? 0) + 1);
  return Array.from(counts);
}

const plain = (value: string) =>
  value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/&/g, ' and ');

function titleKey(title: string): string {
  const value = plain(title);
  // Bracketed text is usually series or edition noise, but "(Tome 2)" is a different book.
  const volume = /[([][^)\]]*\b(?:vol(?:ume)?|tome|part|deel|band)\.?\s*(\w+)[^)\]]*[)\]]/.exec(value)?.[1] ?? '';
  const bare = value.replace(/[([][^)\]]*[)\]]/g, ' ');
  const letters = (bare.match(/[\p{L}\p{N}]+/gu) ?? value.match(/[\p{L}\p{N}]+/gu) ?? []).join(' ');
  return volume ? `${letters} #${volume}` : letters;
}

// "Austen Jane", "Austen, Jane" and "Jane Austen" are the same person, and so
// are "J.K. Rowling" and "J. K. Rowling".
function authorKey(author: string): string {
  const first = plain(author).split(/;| and /)[0];
  const words = first.match(/\p{L}+/gu) ?? [];
  const long = words.filter((word) => word.length > 2);
  return (long.length ? long : words).sort().join(' ');
}

export function bookKey(book: Pick<Book, 'title' | 'author' | 'language'>): string {
  return [titleKey(book.title), authorKey(book.author), book.language.toLowerCase()].join('|');
}

export function megabytes(filesize: string): number {
  const match = /([\d.]+)\s*(KB|MB|GB)/i.exec(filesize);
  if (!match) return 0;
  const factor = { KB: 1 / 1024, MB: 1, GB: 1024 }[match[2].toUpperCase()] ?? 1;
  return Number(match[1]) * factor;
}

// Gmail refuses messages over 25 MB, and attachments grow by a third in transit.
export const isTooLargeToEmail = (book: Book) => megabytes(book.filesize) > 18;

function editionScore(book: Book): number {
  return (isTooLargeToEmail(book) ? -10 : 0) + (book.author ? 2 : 0) + (book.cover ? 2 : 0)
    + ((book.quality ?? 0) >= 4 ? 1 : 0);
}

// One entry per book, in the order the source ranked them, best edition first.
export function groupBooks(books: Book[]): BookGroup[] {
  const groups = new Map<string, Book[]>();
  for (const book of books) {
    const key = bookKey(book);
    const group = groups.get(key);
    if (group) group.push(book);
    else groups.set(key, [book]);
  }
  return Array.from(groups, ([key, items]) => {
    const editions = [...items].sort((a, b) => editionScore(b) - editionScore(a));
    return { key, best: editions[0], editions };
  });
}

export function languageCounts(groups: BookGroup[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const { best } of groups) {
    if (best.language) counts.set(best.language, (counts.get(best.language) ?? 0) + 1);
  }
  return Array.from(counts).sort((a, b) => b[1] - a[1]);
}

export function formatDay(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const midnight = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(date)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return date.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}
