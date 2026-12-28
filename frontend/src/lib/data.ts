import * as React from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  bookParams, getJson, request, sendJson,
  type Book, type BookDetails, type Device, type EmailAccount, type SavedBook, type SearchResponse, type Send,
} from './api';
import { bookKey } from './books';
import { deviceIdStore } from './store';
import { showError, showToast } from './toast';

export const useSearch = (query: string) =>
  useQuery({
    queryKey: ['search', query],
    queryFn: () => getJson<SearchResponse>(`/api/search?q=${encodeURIComponent(query)}`),
    enabled: query.length > 0,
    retry: false,
  });

export const useDetails = (book: Book) =>
  useQuery({
    queryKey: ['details', book.source, book.id],
    queryFn: () => getJson<BookDetails>(`/api/details?${bookParams(book)}`),
    staleTime: Infinity,
    retry: false,
  });

export const useDevices = () =>
  useQuery({ queryKey: ['devices'], queryFn: () => getJson<Device[]>('/api/profiles') });

export const useAccounts = () =>
  useQuery({ queryKey: ['accounts'], queryFn: () => getJson<EmailAccount[]>('/api/senders') });

export const useSaved = () =>
  useQuery({ queryKey: ['saved'], queryFn: () => getJson<SavedBook[]>('/api/saved'), staleTime: 15_000, refetchOnWindowFocus: true });

export const isActive = (send: Send) => send.status !== 'sent' && send.status !== 'failed';

export const useSends = () =>
  useQuery({
    queryKey: ['sends'],
    queryFn: () => getJson<Send[]>('/api/sends'),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => (query.state.data?.some(isActive) ? 1500 : false),
  });

// The device this phone sends to. With only one there is nothing to choose.
export function useMyDevice(): Device | undefined {
  const { data: devices = [] } = useDevices();
  const id = deviceIdStore.use();
  return devices.find((device) => device.id === id) ?? (devices.length === 1 ? devices[0] : undefined);
}

// The latest send of this book, in any edition, to one device.
export function useLastSend(book: Book, deviceId: string | undefined): Send | undefined {
  const { data: sends } = useSends();
  return React.useMemo(() => {
    const key = bookKey(book);
    return sends?.find((send) => send.profileId === deviceId && bookKey(send.book) === key);
  }, [sends, deviceId, book]);
}

// Sends started here, so only the phone that asked announces the outcome.
const announced = new Set<string>();

function putSend(client: QueryClient, send: Send) {
  announced.add(send.id);
  client.setQueryData<Send[]>(['sends'], (old = []) => [send, ...old.filter((item) => item.id !== send.id)]);
}

export function useSendActions() {
  const client = useQueryClient();
  return React.useMemo(() => {
    const refresh = () => void client.invalidateQueries({ queryKey: ['sends'] });
    const cancel = async (send: Send) => {
      announced.delete(send.id);
      try {
        await sendJson('DELETE', `/api/sends/${send.id}`);
      } catch (error) {
        showError('Could not cancel', error);
      }
      refresh();
    };
    const send = async (book: Book, device: Device) => {
      navigator.vibrate?.(10);
      try {
        const created = await sendJson<Send>('POST', '/api/sends', { book, profileId: device.id });
        putSend(client, created);
        showToast({
          tone: 'neutral', title: `Sending to ${device.name}`, detail: book.title,
          action: { label: 'Undo', run: () => void cancel(created) },
        });
      } catch (error) {
        showError('Could not send', error);
      }
    };
    const retry = async (item: Send) => {
      try {
        putSend(client, await sendJson<Send>('POST', `/api/sends/${item.id}/retry`));
      } catch (error) {
        showError('Could not retry', error);
      }
      refresh();
    };
    const remove = cancel;
    return { send, cancel, retry, remove };
  }, [client]);
}

export function useSendAnnouncements() {
  const { data: sends } = useSends();
  const { retry } = useSendActions();
  React.useEffect(() => {
    for (const send of sends ?? []) {
      if (isActive(send) || !announced.delete(send.id)) continue;
      if (send.status === 'sent') {
        showToast({ tone: 'success', title: `Sent to ${send.profileName}`, detail: send.book.title });
      } else {
        showToast({
          tone: 'error', title: 'Could not send', detail: send.error ?? send.book.title,
          action: { label: 'Retry', run: () => void retry(send) },
        });
      }
    }
  }, [sends, retry]);
}

export function useToggleSaved(book: Book, device: Device | undefined) {
  const client = useQueryClient();
  const { data: saved } = useSaved();
  const key = bookKey(book);
  const existing = saved?.find((item) => item.profileId === device?.id && bookKey(item.book) === key);
  const mutation = useMutation({
    mutationFn: async () => {
      if (existing) await sendJson('DELETE', `/api/saved/${existing.id}`);
      else await sendJson('POST', '/api/saved', { book, profileId: device?.id });
    },
    onError: (error) => showError('Could not update your list', error),
    onSettled: () => client.invalidateQueries({ queryKey: ['saved'] }),
  });
  return { isSaved: Boolean(existing), toggle: () => mutation.mutate(), isPending: mutation.isPending };
}

// Create, edit and delete for devices and email accounts.
export function useSettingsMutation(done: string, onDone: (result: { id?: string }) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ method, path, body }: { method: string; path: string; body?: unknown }) => {
      if (body instanceof FormData) return (await request(path, { method, body })).json() as Promise<{ id?: string }>;
      return sendJson<{ id?: string }>(method, path, body);
    },
    onSuccess: async (result) => {
      await Promise.all(['devices', 'accounts'].map((key) => client.invalidateQueries({ queryKey: [key] })));
      showToast({ tone: 'success', title: done });
      onDone(result);
    },
  });
}
