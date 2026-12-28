'use strict';

const { cleanTitle, cleanAuthor, collapse } = require('../text');

const ID = 'libgen';
const LABEL = 'Library Genesis';

// Tried in order; the last one that worked goes first.
// The server's docker-compose maps these to working IPs via extra_hosts,
// because some ISPs (e.g. Proximus) sinkhole LibGen domains in DNS.
const DOMAINS = ['https://libgen.li', 'https://libgen.vg'];
let preferred = DOMAINS[0];

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
};

const isDownloadId = (id) => /^[A-Fa-f0-9]{32}$/.test(id || '');

function decodeEntities(value) {
  return value
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_all, code) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, '&');
}

function cellText(cell) {
  return collapse(decodeEntities(cell.replace(/<[^>]+>/g, '')));
}

function parseSearchPage(html, base) {
  const table = html.match(/<table[^>]*id="tablelibgen"[^>]*>([\s\S]*?)<\/table>/)?.[1];
  if (!table) throw new Error('no results table in response');

  const rows = Array.from(table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g), ([, row]) => row).slice(1);

  return rows.map((row) => {
    const cells = Array.from(row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g), ([, cell]) => cell);
    if (cells.length < 9) return null;

    // The server-side extension filter is ignored; filter here instead.
    if (cellText(cells[7]).toLowerCase() !== 'epub') return null;

    const md5 = row.match(/ads\.php\?md5=([A-Fa-f0-9]{32})/)?.[1];
    if (!md5) return null;

    // The edition link carries the full title; the bold text is the series name.
    // A trailing <i>N</i> is the edition number, not part of the title.
    const edition = cells[0].match(/href="edition\.php\?id=\d+"[^>]*>([\s\S]*?)<\/a>/);
    const bold = cells[0].match(/<b>([\s\S]*?)<\/b>/);
    const rawTitle = (edition?.[1] || bold?.[1] || '').replace(/<i>[\s\S]*?<\/i>/g, '');
    const title = cleanTitle(cellText(rawTitle)) || 'Untitled';

    // Covers live at /fictioncovers/<fileId rounded down to 1000>/<md5>.jpg and
    // require a Referer header, so the client loads them through /api/cover.
    const fileId = row.match(/\bf (\d+)/)?.[1];
    const cover = fileId ? `/api/cover?source=${ID}&id=${md5}&fid=${fileId}` : '';

    return {
      source: ID,
      id: md5,
      title,
      author: cleanAuthor(cellText(cells[1])),
      publisher: cellText(cells[2]),
      language: cellText(cells[4]),
      year: /^\d{4}$/.test(cellText(cells[3])) ? cellText(cells[3]) : '',
      filesize: cellText(cells[6]),
      rating: null,
      quality: null,
      cover,
      url: `${base}/ads.php?md5=${md5}`,
    };
  }).filter(Boolean);
}

async function searchDomain(query, base) {
  const qs = 'req=' + encodeURIComponent(query)
    + '&columns%5B%5D=t&columns%5B%5D=a'
    + '&objects%5B%5D=f&objects%5B%5D=e'
    + '&topics%5B%5D=l&topics%5B%5D=c&topics%5B%5D=f'
    + '&res=100';
  const response = await fetch(`${base}/index.php?${qs}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return parseSearchPage(await response.text(), base);
}

async function search(query) {
  let lastError;
  for (const base of [...new Set([preferred, ...DOMAINS])]) {
    try {
      const books = await searchDomain(query, base);
      preferred = base;
      return books;
    } catch (err) {
      console.warn(`[libgen] ${base} search failed: ${err.message}`);
      lastError = err;
    }
  }
  throw new Error(`Library Genesis is not reachable right now (${lastError.message}).`);
}

async function downloadFrom(md5, base) {
  // The download key is only on the book page, so fetch that first.
  const pageResponse = await fetch(`${base}/ads.php?md5=${md5}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(15000),
  });
  if (!pageResponse.ok) throw new Error(`book page returned HTTP ${pageResponse.status}`);
  const html = await pageResponse.text();
  const getLink = html.match(/href="(get\.php\?md5=[A-Fa-f0-9]+&key=[A-Z0-9]+)"/)?.[1];
  if (!getLink) throw new Error('no download link on the book page');

  const response = await fetch(`${base}/${getLink}`, {
    headers: { ...HEADERS, Referer: `${base}/ads.php?md5=${md5}` },
    signal: AbortSignal.timeout(180000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  if (/html/i.test(response.headers.get('content-type') || '')) {
    const err = new Error('Library Genesis showed a web page instead of the book.');
    err.code = 'BLOCKED';
    throw err;
  }
  return Buffer.from(await response.arrayBuffer());
}

async function download(book) {
  let lastError;
  for (const base of [...new Set([preferred, ...DOMAINS])]) {
    try {
      return await downloadFrom(book.id, base);
    } catch (err) {
      if (err.code === 'BLOCKED') throw err;
      console.warn(`[libgen] ${base} download failed: ${err.message}`);
      lastError = err;
    }
  }
  throw new Error(`Library Genesis could not deliver this book (${lastError.message}).`);
}

// The cover proxy needs the file ID to build the directory path.
function coverUrl(book, base) {
  const fid = book.cover?.match(/[?&]fid=(\d+)/)?.[1];
  if (!fid || !isDownloadId(book.id)) return null;
  const dir = Math.floor(Number(fid) / 1000) * 1000;
  return `${base}/fictioncovers/${dir}/${book.id}.jpg`;
}

module.exports = { id: ID, label: LABEL, isDownloadId, search, download, parseSearchPage, coverUrl, DOMAINS };
