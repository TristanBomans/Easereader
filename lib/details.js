'use strict';

const HEADERS = { 'User-Agent': 'Easereader (self-hosted ebook search)' };
const cache = new Map();

async function getJson(url) {
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function plain(value) {
  const text = typeof value === 'string' ? value : value?.value || '';
  return text
    .split(/\n-{3,}|\n\s*\(\[source\]|\n\s*\*{0,2}(?:Contains|Also contained in)/i)[0]
    .replace(/\[([^\]]+)\](?:\([^)]*\)|\[\d+\])/g, '$1')
    .replace(/[*_]{1,2}([^*_\n]+)[*_]{1,2}/g, '$1')
    .replace(/\r/g, '').trim();
}

const words = (value) => new Set(String(value).toLowerCase().normalize('NFKD').match(/\p{L}{2,}/gu) || []);
const overlaps = (a, b) => { const other = words(b); return [...words(a)].some((word) => other.has(word)); };

async function openLibrary({ title, author }) {
  const params = new URLSearchParams({
    title: title.split(/[:(]/)[0].trim(), limit: '1',
    fields: 'key,title,author_name,first_publish_year,number_of_pages_median,ratings_average,ratings_count',
  });
  if (author) params.set('author', author.split(/[;,&]| and /)[0].trim());
  const match = (await getJson(`https://openlibrary.org/search.json?${params}`)).docs?.[0];
  // A loose match would describe a different book, which is worse than nothing.
  if (!match || !overlaps(match.title, title) || (author && !overlaps((match.author_name || []).join(' '), author))) return {};
  const work = await getJson(`https://openlibrary.org${match.key}.json`).catch(() => ({}));
  return {
    description: plain(work.description),
    firstPublished: match.first_publish_year || null,
    pages: match.number_of_pages_median || null,
    rating: match.ratings_count >= 5 ? Math.round(match.ratings_average * 10) / 10 : null,
    ratingCount: match.ratings_count >= 5 ? match.ratings_count : null,
  };
}

// The source's own page describes this exact edition; Open Library adds rating
// and first publication. Either may fail without hiding the other.
async function bookDetails(book, source) {
  const key = `${book.source}:${book.id}`;
  if (cache.has(key)) return cache.get(key);
  const [own, library] = await Promise.all([
    source.description ? source.description(book).catch(() => null) : {},
    openLibrary(book).catch(() => null),
  ]);
  const details = {
    description: own?.description || library?.description || '',
    series: own?.series || '',
    pages: own?.pages || library?.pages || null,
    firstPublished: library?.firstPublished || null,
    rating: library?.rating || null,
    ratingCount: library?.ratingCount || null,
  };
  if (own && library) {
    if (cache.size > 300) cache.delete(cache.keys().next().value);
    cache.set(key, details);
  }
  return details;
}

module.exports = { bookDetails, plain };
