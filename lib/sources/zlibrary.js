'use strict';

const { withPage, closeBrowser, USER_AGENT } = require('../browser');
const { cleanTitle, cleanAuthor } = require('../text');

const ID = 'zlibrary';
const LABEL = 'Z-Library';

// Tried in order; the last one that worked goes first.
const DOMAINS = ['https://zlib.bz', 'https://articles.sk', 'https://1lib.sk', 'https://z-library.website'];
let preferred = DOMAINS[0];

function domainsFrom(first) {
  return [...new Set([first, preferred, ...DOMAINS])].filter((domain) => DOMAINS.includes(domain));
}

const isDownloadId = (id) => /^\/dl\/[A-Za-z0-9_-]+$/.test(id || '');
const isOwnUrl = (url) => {
  try { return DOMAINS.includes(new URL(url).origin); } catch { return false; }
};

async function searchDomain(query, base) {
  return withPage(async (page) => {
    const url = `${base}/s/${encodeURIComponent(query)}/?extensions%5B0%5D=EPUB`;
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    // The first visit can answer 503 and then load the real page by itself, so
    // judge by content: a results page always has one of these elements.
    await page.waitForSelector('#searchResultBox, .notFound, z-bookcard', { timeout: 15000 })
      .catch(() => { throw new Error(`no results page, HTTP ${response?.status() ?? 'unknown'}`); });
    await page.waitForFunction(() => document.readyState !== 'loading', { timeout: 10000 });
    const books = await page.evaluate((origin) => Array.from(document.querySelectorAll('z-bookcard'))
      .filter((card) => !card.closest('[hidden]'))
      .filter((card) => (card.getAttribute('extension') || '').toLowerCase() === 'epub')
      .map((card) => {
        const text = (slot) => card.querySelector(`[slot="${slot}"]`)?.textContent || '';
        const attr = (name) => card.getAttribute(name) || '';
        return {
          title: text('title'), author: text('author'),
          publisher: attr('publisher'), language: attr('language'), year: attr('year'),
          filesize: attr('filesize'), rating: attr('rating'), quality: attr('quality'),
          cover: card.querySelector('img')?.getAttribute('data-src') || '',
          id: attr('download'), url: new URL(attr('href') || '/', origin).href,
        };
      }), base);
    return books;
  });
}

function positive(value) {
  const number = Number.parseFloat(value);
  return number > 0 ? number : null;
}

function normalise(book) {
  const title = cleanTitle(book.title) || 'Untitled';
  const author = cleanAuthor(book.author);
  // Sloppy uploads repeat the title as the author.
  const letters = (value) => value.toLowerCase().replace(/&/g, 'and').replace(/[^\p{L}\p{N}]/gu, '');
  const language = book.language.replace(/\s*\[[a-z]{2,3}\]\s*/i, '').trim();
  return {
    source: ID,
    id: book.id,
    title,
    author: letters(author) === letters(title) ? '' : author,
    publisher: book.publisher.trim(),
    // Longer values and paths are scraping noise.
    language: language.length <= 25 && !/[\\/]/.test(language) ? language : '',
    year: /^[12]\d{3}$/.test(book.year) ? book.year : '',
    filesize: book.filesize,
    rating: positive(book.rating),
    quality: positive(book.quality),
    cover: /^https?:/.test(book.cover) ? book.cover : '',
    url: book.url,
  };
}

async function search(query) {
  let lastError;
  for (const base of domainsFrom(preferred)) {
    try {
      const books = await searchDomain(query, base);
      preferred = base;
      return books.filter((book) => isDownloadId(book.id)).map(normalise);
    } catch (err) {
      console.warn(`[zlibrary] ${base} search failed: ${err.message}`);
      lastError = err;
    }
  }
  throw new Error(`Z-Library is not reachable right now (${lastError.message}).`);
}

async function sessionCookies(base) {
  const { hostname } = new URL(base);
  return withPage(async (page) => {
    const client = await page.createCDPSession();
    const { cookies } = await client.send('Network.getAllCookies');
    await client.detach();
    return cookies
      .filter((cookie) => {
        const domain = (cookie.domain || '').replace(/^\./, '');
        return domain && (hostname === domain || hostname.endsWith(`.${domain}`));
      })
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join('; ');
  });
}

async function downloadFrom(id, base) {
  const response = await fetch(`${base}${id}`, {
    headers: {
      Cookie: await sessionCookies(base), 'User-Agent': USER_AGENT, Referer: `${base}/`,
      Accept: '*/*', 'Accept-Language': 'en-US,en;q=0.9',
    },
    signal: AbortSignal.timeout(180000),
  });
  if (!response.ok) {
    if (response.status === 503) await closeBrowser('download returned HTTP 503');
    throw new Error(`HTTP ${response.status}`);
  }
  if (/html/i.test(response.headers.get('content-type') || '')) {
    const err = new Error('Z-Library showed a web page instead of the book. Its daily download limit is probably reached; try again later.');
    err.code = 'BLOCKED';
    throw err;
  }
  return Buffer.from(await response.arrayBuffer());
}

async function download(book) {
  const origin = isOwnUrl(book.url) ? new URL(book.url).origin : preferred;
  let lastError;
  for (const base of domainsFrom(origin)) {
    try {
      return await downloadFrom(book.id, base);
    } catch (err) {
      // A limit is the source's decision, not an outage: do not shop around.
      if (err.code === 'BLOCKED') throw err;
      console.warn(`[zlibrary] ${base} download failed: ${err.message}`);
      lastError = err;
    }
  }
  throw new Error(`Z-Library could not deliver this book (${lastError.message}).`);
}

async function description(book) {
  if (!isOwnUrl(book.url)) return {};
  return withPage(async (page) => {
    await page.goto(book.url, { waitUntil: 'domcontentloaded', timeout: 15000 });
    return page.evaluate(() => ({
      description: document.querySelector('#bookDescriptionBox')?.innerText?.trim() || '',
      pages: Number.parseInt(document.querySelector('.property_pages .property_value')?.textContent || '', 10) || null,
      series: document.querySelector('.property_series .property_value')?.textContent?.trim() || '',
    }));
  });
}

module.exports = { id: ID, label: LABEL, isDownloadId, search, download, description, normalise };
