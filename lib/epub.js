'use strict';

const JSZip = require('jszip');
const { cleanTitle, cleanAuthor } = require('./text');

const LANGUAGE_CODES = {
  english: 'en', dutch: 'nl', french: 'fr', german: 'de', spanish: 'es', italian: 'it',
  portuguese: 'pt', russian: 'ru', ukrainian: 'uk', polish: 'pl', swedish: 'sv',
  danish: 'da', norwegian: 'no', finnish: 'fi', czech: 'cs', turkish: 'tr', greek: 'el',
  hungarian: 'hu', romanian: 'ro', japanese: 'ja', chinese: 'zh', korean: 'ko', arabic: 'ar',
};

function escapeXml(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function isZip(buffer) {
  return buffer.length > 4 && buffer.readUInt32LE(0) === 0x04034b50;
}

function elementText(xml, name) {
  const match = xml.match(new RegExp(`<dc:${name}\\b[^>]*>([\\s\\S]*?)</dc:${name}>`, 'i'));
  return match ? match[1].replace(/<[^>]+>/g, '').trim() : '';
}

function isPlaceholder(value) {
  return !/\p{L}/u.test(value) || /^(unknown|unknown author|onbekend|author|n\/a|none)$/i.test(value) || /_/.test(value);
}

// Replaces the first <dc:name>, keeping its attributes (EPUB 3 refines them by
// id), or adds one at the end of the metadata block.
function setElement(opf, name, value) {
  const escaped = escapeXml(value);
  const paired = new RegExp(`(<dc:${name}\\b[^>]*?)(?:/>|>[\\s\\S]*?</dc:${name}>)`, 'i');
  if (paired.test(opf)) return opf.replace(paired, (_all, open) => `${open}>${escaped}</dc:${name}>`);
  return opf.replace(/<\/((?:\w+:)?metadata)>/i, (close) => `<dc:${name}>${escaped}</dc:${name}>${close}`);
}

// Kindle only picks up a cover declared the EPUB 2 way.
function declareCover(opf) {
  if (/<meta\b[^>]*name=["']cover["']/i.test(opf)) return opf;
  const items = opf.match(/<(?:\w+:)?item\b[^>]*>/gi) || [];
  const cover = items.find((item) => /properties=["'][^"']*\bcover-image\b/i.test(item))
    || items.find((item) => /media-type=["']image\//i.test(item) && /\b(?:id|href)=["'][^"']*cover/i.test(item));
  const id = cover?.match(/\bid=["']([^"']+)["']/i)?.[1];
  if (!id) return opf;
  return opf.replace(/<\/((?:\w+:)?metadata)>/i, (close) => `<meta name="cover" content="${id}"/>${close}`);
}

function tidyOpf(opf, book) {
  const title = cleanTitle(book.title);
  if (title) opf = setElement(opf, 'title', title);
  const author = cleanAuthor(book.author);
  if (author && isPlaceholder(elementText(opf, 'creator'))) opf = setElement(opf, 'creator', author);
  if (!elementText(opf, 'language')) {
    opf = setElement(opf, 'language', LANGUAGE_CODES[String(book.language || '').toLowerCase()] || 'en');
  }
  return declareCover(opf);
}

// Rewrites the package metadata so a reader shows a proper title and author.
// A book we cannot parse is returned untouched: it may still open fine.
async function tidyEpub(buffer, book) {
  if (!isZip(buffer)) {
    const err = new Error('The source did not return a valid EPUB file.');
    err.code = 'NOT_EPUB';
    throw err;
  }
  try {
    const source = await JSZip.loadAsync(buffer);
    const container = await source.file('META-INF/container.xml')?.async('string');
    const opfPath = container?.match(/full-path=["']([^"']+)["']/i)?.[1];
    const opfFile = opfPath && source.file(opfPath);
    if (!opfFile) return buffer;
    const opf = await opfFile.async('string');
    const tidied = tidyOpf(opf, book);
    if (tidied === opf) return buffer;

    // The EPUB container format requires an uncompressed mimetype entry first.
    const output = new JSZip();
    output.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
    for (const [name, entry] of Object.entries(source.files)) {
      if (entry.dir || name === 'mimetype') continue;
      const data = name === opfPath ? tidied : await entry.async('nodebuffer');
      output.file(name, data, { compression: 'DEFLATE', createFolders: false, date: entry.date });
    }
    return await output.generateAsync({ type: 'nodebuffer' });
  } catch (err) {
    console.warn(`Could not tidy EPUB metadata: ${err.message}`);
    return buffer;
  }
}

module.exports = { tidyEpub, tidyOpf };
