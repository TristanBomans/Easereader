'use strict';

const { cleanTitle, collapse } = require('../text');

const ID = 'gutenberg';
const LABEL = 'Project Gutenberg';
const BASE = 'https://www.gutenberg.org';
const HEADERS = { 'User-Agent': 'Easereader (self-hosted ebook search)' };

const isDownloadId = (id) => /^\d{1,7}$/.test(id || '');

function decodeXml(value) {
  return value
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_all, code) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, '&');
}

function parseFeed(xml) {
  return Array.from(xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g), ([, entry]) => {
    const id = entry.match(/<id>[^<]*\/ebooks\/(\d+)\.opds<\/id>/)?.[1];
    if (!id) return null; // "Authors" and "Subjects" are links to other feeds.
    const field = (name) => collapse(decodeXml(entry.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1] || ''));
    // Other languages are marked in the title: "Les trois mousquetaires (French)".
    const [, name, language] = field('title').match(/^(.*?)(?:\s+\(([A-Z][a-z]+)\))?$/) || [];
    const known = language && /^(French|German|Dutch|Spanish|Italian|Portuguese|Finnish|Swedish|Danish|Norwegian|Polish|Russian|Hungarian|Greek|Latin|Chinese|Esperanto|Catalan|Czech|Tagalog|Japanese|Welsh|Romanian)$/.test(language);
    return {
      source: ID,
      id,
      title: cleanTitle(known ? name : field('title')),
      author: field('content'),
      publisher: LABEL,
      language: known ? language : 'English',
      year: '', filesize: '', rating: null, quality: null,
      cover: `${BASE}/cache/epub/${id}/pg${id}.cover.medium.jpg`,
      url: `${BASE}/ebooks/${id}`,
    };
  }).filter(Boolean);
}

async function search(query) {
  const response = await fetch(`${BASE}/ebooks/search.opds/?query=${encodeURIComponent(query)}`, {
    headers: HEADERS, signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Project Gutenberg returned HTTP ${response.status}.`);
  return parseFeed(await response.text());
}

async function download(book) {
  const response = await fetch(`${BASE}/ebooks/${book.id}.epub3.images`, {
    headers: HEADERS, signal: AbortSignal.timeout(180000),
  });
  if (!response.ok) throw new Error(`Project Gutenberg has no EPUB for this title (HTTP ${response.status}).`);
  return Buffer.from(await response.arrayBuffer());
}

module.exports = { id: ID, label: LABEL, isDownloadId, search, download, parseFeed };
