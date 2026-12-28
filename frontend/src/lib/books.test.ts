import { describe, expect, it } from 'vitest';
import type { Book } from './api';
import { bookKey, formatDay, groupBooks, isTooLargeToEmail, languageCounts, sourceCounts } from './books';

const book = (fields: Partial<Book>): Book => ({
  source: 'zlibrary', id: '1', title: 'Pride and Prejudice', author: 'Jane Austen', publisher: '',
  language: 'English', year: '', filesize: '1 MB', cover: 'https://c', url: '', ...fields,
});

describe('groupBooks', () => {
  it('joins editions that differ only in spelling', () => {
    const groups = groupBooks([
      book({ id: '1' }),
      book({ id: '2', title: 'Pride & Prejudice', author: 'Austen, Jane' }),
      book({ id: '3', title: 'Pride and Prejudice (Penguin Classics)', author: 'Austen Jane' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0].editions).toHaveLength(3);
  });

  it('keeps other languages, volumes, subtitles and authors apart', () => {
    const keys = [
      book({}), book({ language: 'Dutch' }), book({ title: 'Pride and Prejudice (Tome 2)' }),
      book({ title: 'Pride and Prejudice and Zombies' }), book({ author: 'Hilary Burningham' }),
      book({ title: 'Mistborn: The Final Empire' }), book({ title: 'Mistborn: The Well of Ascension' }),
      book({ title: 'Война и мир' }), book({ title: 'Анна Каренина' }),
    ].map(bookKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('prefers an edition that fits in an email and has a cover', () => {
    const [group] = groupBooks([
      book({ id: 'big', filesize: '40 MB' }), book({ id: 'bare', cover: '' }), book({ id: 'good', filesize: '398 KB' }),
    ]);
    expect(group.best.id).toBe('good');
    expect(isTooLargeToEmail(group.editions[2])).toBe(true);
  });
});

it('counts editions per source, the best edition first', () => {
  const [group] = groupBooks([book({ id: '1' }), book({ id: '2', source: 'gutenberg' }), book({ id: '3' })]);
  expect(sourceCounts(group.editions)).toEqual([['Z-Library', 2], ['Gutenberg', 1]]);
});

it('counts languages, most common first', () => {
  const groups = groupBooks([book({ language: 'Dutch' }), book({ title: 'A' }), book({ title: 'B' }), book({ title: 'C', language: '' })]);
  expect(languageCounts(groups)).toEqual([['English', 2], ['Dutch', 1]]);
});

it('formats days relative to today', () => {
  const now = new Date(2026, 11, 28, 9);
  expect(formatDay(new Date(2026, 11, 28, 1).toISOString(), now)).toBe('Today');
  expect(formatDay(new Date(2026, 11, 27, 23).toISOString(), now)).toBe('Yesterday');
  expect(formatDay(new Date(2026, 11, 12).toISOString(), now)).toBe('12 Dec');
  expect(formatDay(new Date(2025, 11, 12).toISOString(), now)).toBe('12 Dec 2025');
});
