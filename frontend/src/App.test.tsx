import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { deviceIdStore, languageStore, queryStore, recentSearches } from './lib/store';
import { toastStore } from './lib/toast';

const book = (id: string, title: string, language: string) => ({
  source: 'zlibrary', id, title, author: 'Jane Austen', publisher: '', language, year: '2010', filesize: '1 MB', cover: '', url: '',
});
const devices = ['One', 'Two'].map((name) => ({ id: name, name, destEmail: `${name}@example.com`, senderId: 's', imagePath: null, senderLabel: '' }));
let sends: unknown[];
let posted: { path: string; body: unknown }[];

beforeEach(() => {
  sends = [];
  posted = [];
  window.scrollTo = vi.fn();
  toastStore.set(null); deviceIdStore.set(null); languageStore.set(null); queryStore.set(''); recentSearches.set([]);
  window.history.replaceState(null, '', '#search');
  window.dispatchEvent(new PopStateEvent('popstate'));
  vi.stubGlobal('fetch', vi.fn((path: string, init?: RequestInit) => {
    const reply = (data: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(data), { status }));
    if (init?.method === 'POST') {
      const body = JSON.parse(init.body as string) as { book: unknown; profileId: string };
      posted.push({ path, body });
      const send = { id: 'x', book: body.book, profileId: body.profileId, profileName: body.profileId, status: 'sent', error: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      sends = [send];
      return reply({ ...send, status: 'queued' }, 202);
    }
    if (path === '/api/profiles') return reply(devices);
    if (path === '/api/sends') return reply(sends);
    if (path.includes('q=down')) return reply({ error: 'Z-Library is not reachable right now.' }, 502);
    if (path.startsWith('/api/search')) {
      return reply({
        results: [book('1', 'Emma', 'English'), book('2', 'Emma (Penguin)', 'English'), book('3', 'Overtuiging', 'Dutch')],
        sources: [{ id: 'zlibrary', label: 'Z-Library', count: 3, error: null }, { id: 'gutenberg', label: 'Project Gutenberg', count: 0, error: 'x' }],
      });
    }
    return reply([]);
  }));
  render(<QueryClientProvider client={new QueryClient()}><App /></QueryClientProvider>);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const search = async (text: string) => userEvent.type(screen.getByRole('searchbox'), `${text}{Enter}`);

it('chooses a device once, then sends with one tap and not twice', async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'One' }));
  await search('emma');
  await userEvent.click(await screen.findByRole('button', { name: 'Send Emma to One' }));
  expect(posted).toMatchObject([{ path: '/api/sends', body: { profileId: 'One', book: { id: '1' } } }]);
  expect(await screen.findByText('Sent to One', undefined, { timeout: 4000 })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Emma was sent to One' }));
  expect(await screen.findByRole('button', { name: 'Send again to One' })).toBeInTheDocument();
  expect(posted).toHaveLength(1);
});

it('groups editions, filters by language and names a source that is down', async () => {
  await search('emma');
  expect(await screen.findByText(/2 editions/)).toBeInTheDocument();
  expect(screen.getByText('English · 2 editions · Z-Library')).toBeInTheDocument();
  expect(screen.getByText('Project Gutenberg did not respond.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /Dutch/ }));
  expect(screen.queryByRole('heading', { name: 'Emma' })).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Overtuiging' })).toBeInTheDocument();
});

it('shows an outage as an outage, not as an empty result', async () => {
  await search('down');
  await waitFor(() => expect(screen.getByText('Z-Library is not reachable right now.')).toBeInTheDocument());
  expect(screen.queryByText('No books found')).not.toBeInTheDocument();
});
