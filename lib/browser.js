'use strict';

const puppeteer = require('puppeteer');

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// Chromium holds 300–400 MB while open. On small hosts set BROWSER_IDLE_MINUTES
// to close it after that long without use; 0 (default) keeps it open, which
// also keeps the source's session cookies between a search and its download.
const IDLE_MS = Math.max(0, Number(process.env.BROWSER_IDLE_MINUTES) || 0) * 60 * 1000;

let launching = null;
let idleTimer = null;

function scheduleIdleClose() {
  if (!IDLE_MS) return;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(async () => {
    const browser = await launching?.catch(() => null);
    if (!browser) return;
    const pages = await browser.pages().catch(() => []);
    if (pages.length > 1) return scheduleIdleClose();
    await closeBrowser(`idle for ${IDLE_MS / 60000} min`);
  }, IDLE_MS);
  idleTimer.unref();
}

// Concurrent callers share one launch.
async function getBrowser() {
  const current = await launching?.catch(() => null);
  if (!current?.connected) {
    console.log('Launching browser…');
    const attempt = puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-blink-features=AutomationControlled'],
    });
    launching = attempt;
    attempt.catch(() => { if (launching === attempt) launching = null; });
  }
  scheduleIdleClose();
  return launching;
}

async function closeBrowser(reason) {
  const closing = launching;
  launching = null;
  const browser = await closing?.catch(() => null);
  if (!browser) return;
  console.log(`Closing browser: ${reason}`);
  await browser.close().catch((err) => console.warn('Browser close failed:', err.message));
}

async function withPage(run) {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setUserAgent(USER_AGENT);
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'en-US,en;q=0.9' });
    return await run(page);
  } finally {
    await page.close().catch(() => {});
  }
}

module.exports = { withPage, closeBrowser, USER_AGENT };
