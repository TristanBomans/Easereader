export type Book = {
  source: string;
  id: string;
  title: string;
  author: string;
  publisher: string;
  language: string;
  year: string;
  filesize: string;
  cover: string;
  url: string;
  rating?: number | null;
  quality?: number | null;
};

export type SourceStatus = { id: string; label: string; count: number; error: string | null };
export type SearchResponse = { results: Book[]; sources: SourceStatus[] };

export type BookDetails = {
  description: string;
  series: string;
  pages: number | null;
  firstPublished: number | null;
  rating: number | null;
  ratingCount: number | null;
};

export type SendStatus = 'queued' | 'downloading' | 'emailing' | 'sent' | 'failed';
export type Send = {
  id: string;
  book: Book;
  profileId: string;
  profileName: string;
  status: SendStatus;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SavedBook = { id: string; profileId: string; book: Book; createdAt: string };

export type Device = {
  id: string;
  name: string;
  destEmail: string;
  senderId: string;
  imagePath: string | null;
  senderLabel: string;
};

export type EmailAccount = { id: string; user: string; host: string; port: number; secure: boolean };

async function readError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: unknown };
    if (typeof data.error === 'string') return data.error;
  } catch {
    // Not JSON: a proxy or the network answered instead of the app.
  }
  return `Something went wrong (HTTP ${response.status}).`;
}

export async function request(path: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new Error('Easereader is not reachable. Check your connection.');
  }
  if (!response.ok) throw new Error(await readError(response));
  return response;
}

export async function getJson<T>(path: string): Promise<T> {
  return (await request(path)).json() as Promise<T>;
}

export async function sendJson<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return response.json() as Promise<T>;
}

export function bookParams(book: Book): string {
  const { source, id, title, author, language, url } = book;
  return new URLSearchParams({ source, id, title, author, language, url }).toString();
}

export async function downloadBook(book: Book): Promise<void> {
  const response = await request(`/api/download?${bookParams(book)}`);
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(response.headers.get('content-disposition') ?? '')?.[1];
  const plain = /filename="([^"]+)"/i.exec(response.headers.get('content-disposition') ?? '')?.[1];
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = encoded ? decodeURIComponent(encoded) : (plain ?? 'Book.epub');
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Safari reads the blob after the click handler returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
