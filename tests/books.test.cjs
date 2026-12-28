const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const JSZip = require('jszip');
const { bookFilename, cleanLanguage, cleanTitle } = require('../lib/text');
const { tidyEpub, tidyOpf } = require('../lib/epub');
const { parseFeed } = require('../lib/sources/gutenberg');
const { JsonList } = require('../lib/store');
const { SendQueue } = require('../lib/sends');

const OPF = `<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata>
<dc:title id="t">the_final_empire</dc:title><dc:creator opf:role="aut">Unknown</dc:creator></metadata>
<manifest><item id="img1" href="c.jpg" media-type="image/jpeg" properties="cover-image"/></manifest></package>`;

test('filenames stay readable, because Kindle shows them as the title', () => {
  assert.equal(bookFilename('The Final Empire'), 'The Final Empire.epub');
  assert.equal(bookFilename('Één zomer: het begin'), 'Één zomer - het begin.epub');
  assert.equal(bookFilename('Война и мир'), 'Война и мир.epub');
  assert.equal(bookFilename('What If?'), 'What If.epub');
  assert.equal(bookFilename('a/b\r\nc'), 'a-b c.epub');
  assert.equal(bookFilename('???'), 'Book.epub');
});

test('titles lose scraping noise', () => {
  assert.equal(cleanTitle('The_Final_Empire'), 'The Final Empire');
  assert.equal(cleanTitle('Dune (z-lib.org).epub'), 'Dune');
});

test('each book gets one tidy language', () => {
  const cases = { 'Dutch;Dutch': 'Dutch', 'Dutch;English': 'Dutch', 'dutch': 'Dutch', ';French': 'French',
    'English [en]': 'English', 'Traditional Chinese': 'Traditional Chinese', 'lgli/some/path.epub': '', '': '' };
  for (const [raw, expected] of Object.entries(cases)) assert.equal(cleanLanguage(raw), expected, raw);
});

test('metadata gets the title, a real author, a language and a cover', () => {
  const opf = tidyOpf(OPF, { title: 'The Final Empire & $& more', author: 'Brandon Sanderson', language: 'Dutch' });
  assert.match(opf, /<dc:title id="t">The Final Empire &amp; \$&amp; more<\/dc:title>/);
  assert.match(opf, /<dc:creator opf:role="aut">Brandon Sanderson<\/dc:creator>/);
  assert.match(opf, /<dc:language>nl<\/dc:language>/);
  assert.match(opf, /<meta name="cover" content="img1"\/>/);
});

test('an author already in the book is kept, in any script', () => {
  const opf = tidyOpf(OPF.replace('Unknown', 'Лев Толстой'), { title: 'X', author: 'Tolstoy Leo' });
  assert.match(opf, />Лев Толстой</);
});

test('a tidied EPUB is valid and keeps its content', async () => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfile full-path="O/c.opf"/></container>');
  zip.file('O/c.opf', OPF);
  zip.file('O/one.xhtml', '<p>text</p>');
  const output = await tidyEpub(await zip.generateAsync({ type: 'nodebuffer' }), { title: 'New' });
  // First entry must be the stored mimetype.
  assert.equal(output.readUInt16LE(8), 0);
  assert.equal(output.subarray(30, 58).toString(), 'mimetypeapplication/epub+zip');
  const result = await JSZip.loadAsync(output);
  assert.equal(await result.file('O/one.xhtml').async('string'), '<p>text</p>');
  await assert.rejects(tidyEpub(Buffer.from('<!doctype html>'), {}), { code: 'NOT_EPUB' });
});

test('the Gutenberg feed yields books only', () => {
  const books = parseFeed(`<entry><id>https://www.gutenberg.org/ebooks/authors/search.opds/?query=x</id><title>Authors</title></entry>
    <entry><id>https://www.gutenberg.org/ebooks/13951.opds</id><title>Les trois mousquetaires (French)</title><content type="text">Alexandre Dumas &amp; co</content></entry>
    <entry><id>https://www.gutenberg.org/ebooks/2760.opds</id><title>Celebrated Crimes (Complete)</title><content type="text">Dumas</content></entry>`);
  assert.deepEqual(books.map((b) => [b.id, b.title, b.author, b.language]), [
    ['13951', 'Les trois mousquetaires', 'Alexandre Dumas & co', 'French'],
    ['2760', 'Celebrated Crimes (Complete)', 'Dumas', 'English'],
  ]);
});

test('LibGen results keep only EPUBs and build cover proxy URLs', () => {
  const { parseSearchPage, isDownloadId, coverUrl } = require('../lib/sources/libgen');
  const row = (md5, fid, ext, title, author, lang, year, size) => `
    <tr><td><b>Series Name</b><br><a href="edition.php?id=123">${title} <i>1</i></a>
    <span class="badge badge-secondary">f ${fid}</span></td>
    <td>${author}</td><td>Publisher</td><td><nobr>${year}</nobr></td><td>${lang}</td>
    <td>0</td><td><nobr><a href="/file.php?id=1">${size}</a></nobr></td><td>${ext}</td>
    <td><a href="/ads.php?md5=${md5}"><span>1</span></a></td></tr>`;
  const html = `<table id="tablelibgen">
    <tr><th>Title</th></tr>
    ${row('a'.repeat(32), '10090165', 'epub', 'To Match Mr. Darcy &amp; More', 'Nora Jane Crawford', 'English', '2026', '630 kB')}
    ${row('b'.repeat(32), '7118356', 'mobi', 'Not an EPUB', 'Someone', 'English', '2024', '1 MB')}
    ${row('c'.repeat(32), '6961785', 'epub', 'Sisterhood of Dune', 'Brian Herbert', 'English', '', '695 kB')}
  </table>`;
  const books = parseSearchPage(html, 'https://libgen.li');
  assert.equal(books.length, 2, 'non-EPUB rows are dropped');
  assert.equal(books[0].title, 'To Match Mr. Darcy & More', 'edition number is stripped');
  assert.equal(books[0].author, 'Nora Jane Crawford');
  assert.equal(books[0].year, '2026');
  assert.equal(books[0].cover, `/api/cover?source=libgen&id=${'a'.repeat(32)}&fid=10090165`);
  assert.equal(books[1].year, '', 'missing year stays empty');
  assert.equal(isDownloadId('a'.repeat(32)), true);
  assert.equal(isDownloadId('not-a-md5'), false);
  // The cover proxy builds the real URL from the file ID and md5.
  const url = coverUrl({ id: 'a'.repeat(32), cover: '?fid=10090165' }, 'https://libgen.li');
  assert.equal(url, `https://libgen.li/fictioncovers/10090000/${'a'.repeat(32)}.jpg`);
});


function queue(deliver, seed = []) {
  const store = new JsonList(path.join(mkdtempSync(path.join(os.tmpdir(), 'easereader-')), 'sends.json'));
  store.write(seed);
  return new SendQueue({ store, deliver });
}
const profile = { id: 'p', name: 'Kindle' };
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

test('sends run in order, fail visibly and can be retried', async () => {
  const seen = [];
  let broken = true;
  const sends = queue(async (send, start) => {
    seen.push(send.book.id);
    if (send.book.id === 'a' && broken) throw new Error('offline');
    start();
  });
  const first = sends.add({ source: 's', id: 'a' }, profile);
  sends.add({ source: 's', id: 'b' }, profile);
  assert.equal(sends.add({ source: 's', id: 'b' }, profile).id, sends.list()[0].id, 'a double tap sends once');
  await settle();
  assert.deepEqual(sends.list().map((s) => s.status), ['sent', 'failed']);
  assert.equal(sends.list()[1].error, 'offline');
  broken = false;
  sends.retry(first.id);
  await settle();
  assert.deepEqual(seen, ['a', 'b', 'a']);
  assert.equal(sends.list()[1].status, 'sent');
});

test('cancelling while downloading stops the email', async () => {
  let emailed = false;
  const sends = queue(async (_send, start) => {
    await new Promise((resolve) => setTimeout(resolve, 10));
    if (start()) emailed = true;
  });
  const send = sends.add({ source: 's', id: 'a' }, profile);
  assert.equal(sends.cancel(send.id), true);
  await settle();
  assert.equal(emailed, false);
  assert.deepEqual(sends.list(), []);
});

test('a send interrupted by a restart is not repeated on its own', () => {
  const sends = queue(async () => assert.fail('must not send'), [{ id: '1', status: 'emailing', book: {}, profileId: 'p' }]);
  assert.equal(sends.list()[0].status, 'failed');
});
