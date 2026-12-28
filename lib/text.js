'use strict';

// Cleaning for titles and names that come from scraped catalogue pages.

function collapse(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function cleanTitle(value) {
  let title = collapse(value).replace(/✅/g, '');
  // "The_Final_Empire" is a filename, "snake_case explained" is not.
  if (!/\s/.test(title)) title = title.replace(/_+/g, ' ');
  title = title
    .replace(/\.epub$/i, '')
    .replace(/\s*[([](?:z-?lib(?:rary)?(?:\.[a-z]+)?|epub|retail)[)\]]/gi, '')
    .replace(/\s+([:;,])/g, '$1');
  return collapse(title);
}

function cleanAuthor(value) {
  // "King, Stephen [Stephen King]" → "King, Stephen"
  return collapse(collapse(value).replace(/✅/g, '').replace(/\s*\[[^\]]*\]\s*$/, ''));
}

// Amazon shows the attachment's filename as the title of an emailed book, so
// this must stay readable: keep spaces, accents and non-Latin scripts, and only
// drop what file systems and mail clients reject.
function bookFilename(title) {
  const name = collapse(cleanTitle(title)
    .replace(/\s*[:|]\s*/g, ' - ')
    .replace(/[/\\]/g, '-')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>"*?]/g, ''))
    .replace(/^\.+/, '');
  const short = Array.from(name).slice(0, 120).join('').replace(/[\s.\-]+$/, '');
  return `${short || 'Book'}.epub`;
}

module.exports = { collapse, cleanTitle, cleanAuthor, bookFilename };
