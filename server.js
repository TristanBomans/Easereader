const express    = require('express');
const path       = require('path');
const fs         = require('fs');
const nodemailer = require('nodemailer');
const multer     = require('multer');
const sharp      = require('sharp');
const { v4: uuidv4 } = require('uuid');
const { JsonList } = require('./lib/store');
const { SendQueue } = require('./lib/sends');
const { tidyEpub } = require('./lib/epub');
const { bookDetails } = require('./lib/details');
const { closeBrowser } = require('./lib/browser');
const { bookFilename, cleanLanguage, cleanTitle, collapse } = require('./lib/text');

const app  = express();
const PORT = Number(process.env.PORT || 3000);

// Order matters: results of the first source come first.
const SOURCES = [
  require('./lib/sources/zlibrary'),
  require('./lib/sources/libgen'),
  require('./lib/sources/gutenberg'),
];

const DATA_DIR    = process.env.CONFIG_DIR || path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const senderStore  = new JsonList(path.join(DATA_DIR, 'senders.json'));
const profileStore = new JsonList(path.join(DATA_DIR, 'profiles.json'));
const sendStore    = new JsonList(path.join(DATA_DIR, 'sends.json'));
const savedStore   = new JsonList(path.join(DATA_DIR, 'saved.json'));

// ── Multer (profile image uploads) ──────────────────────────────────────────
// Files land in memory first; a middleware below compresses them to under 1 MB
// before writing to disk. The upload limit is generous because phone photos
// are often 5-15 MB straight from the camera, and some are much larger.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/^image\//.test(file.mimetype)) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  },
});

// Compress a profile photo to fit under 1 MB. Profile pictures are shown as
// small avatars, so we start at 512px and step quality and dimensions down
// until the result fits. The loop always terminates: at 64px and quality 10
// even the noisiest image is a few KB.
const MAX_AVATAR_BYTES = 1024 * 1024;

async function compressAvatar(buffer) {
  const metadata = await sharp(buffer, { failOn: 'none' }).metadata();
  let size = Math.min(metadata.width || 512, metadata.height || 512, 512);

  while (size >= 64) {
    // Binary search the highest quality that fits at this dimension.
    let lo = 10;
    let hi = 90;
    let best = null;
    while (lo <= hi) {
      const quality = Math.floor((lo + hi) / 2);
      const output = await sharp(buffer, { failOn: 'none' })
        .resize(size, size, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality, mozjpeg: true })
        .toBuffer();
      if (output.length <= MAX_AVATAR_BYTES) {
        best = output;
        lo = quality + 1;
      } else {
        hi = quality - 1;
      }
    }
    if (best) return best;
    size = Math.floor(size / 2);
  }

  // Last resort: 64px at minimum quality. Always under 1 MB.
  return sharp(buffer, { failOn: 'none' })
    .resize(64, 64, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 10, mozjpeg: true })
    .toBuffer();
}

// Sits between multer and the route handler: compresses the in-memory upload
// and writes it to disk, so handlers can keep using req.file.filename as before.
function processAvatar(req, res, next) {
  if (!req.file) return next();
  compressAvatar(req.file.buffer)
    .then((compressed) => {
      const filename = `${uuidv4()}.jpg`;
      fs.writeFileSync(path.join(UPLOADS_DIR, filename), compressed);
      req.file.filename = filename;
      next();
    })
    .catch((err) => next(err));
}

// One-time pass over existing uploads: anything over 1 MB gets compressed in
// place. Runs at startup so old large photos are shrunk without re-uploading.
async function compressExistingAvatars() {
  let entries;
  try {
    entries = await fs.promises.readdir(UPLOADS_DIR, { withFileTypes: true });
  } catch {
    return; // Uploads directory does not exist yet.
  }
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const filePath = path.join(UPLOADS_DIR, entry.name);
    try {
      const stat = await fs.promises.stat(filePath);
      if (stat.size <= MAX_AVATAR_BYTES) continue;
      const buffer = await fs.promises.readFile(filePath);
      const compressed = await compressAvatar(buffer);
      await fs.promises.writeFile(filePath, compressed);
      console.log(`Compressed existing avatar ${entry.name}: ${Math.round(stat.size / 1024)}KB -> ${Math.round(compressed.length / 1024)}KB`);
    } catch (err) {
      console.warn(`Could not compress ${entry.name}: ${err.message}`);
    }
  }
}

// ── Middleware ───────────────────────────────────────────────────────────────
app.use(express.json());
app.use('/uploads', express.static(UPLOADS_DIR));

function handle(route) {
  return (req, res) => Promise.resolve(route(req, res)).catch((err) => {
    console.error(`${req.method} ${req.path} failed: ${err.message}`);
    if (!res.headersSent) res.status(err.statusCode || 500).json({ error: err.message });
  });
}

function badRequest(message) {
  return Object.assign(new Error(message), { statusCode: 400 });
}

// ── Books ────────────────────────────────────────────────────────────────────
const BOOK_FIELDS = ['source', 'id', 'title', 'author', 'publisher', 'language', 'year', 'filesize', 'cover', 'url'];

// Keeps only known fields, so nothing else a client sends is stored or fetched.
function parseBook(input) {
  const book = Object.fromEntries(BOOK_FIELDS.map((field) => [field, collapse(input?.[field]).slice(0, 1000)]));
  const source = SOURCES.find((candidate) => candidate.id === book.source);
  if (!source || !source.isDownloadId(book.id)) throw badRequest('Unknown book');
  book.title = cleanTitle(book.title) || 'Untitled';
  book.language = cleanLanguage(book.language);
  // Covers are either absolute URLs or paths on our own /api/cover proxy.
  if (!/^(https?:\/\/|\/api\/cover\?)/.test(book.cover)) book.cover = '';
  return book;
}

async function fetchBook(book) {
  const source = SOURCES.find((candidate) => candidate.id === book.source);
  if (!source) throw new Error('This book came from a source that is no longer available. Search for it again.');
  return tidyEpub(await source.download(book), book);
}

const SEARCH_CACHE_MS = 10 * 60 * 1000;
const searchCache = new Map();

app.get('/api/search', handle(async (req, res) => {
  const query = collapse(req.query.q).slice(0, 200);
  if (!query) return res.json({ results: [], sources: [] });
  const key = query.toLowerCase();
  const cached = searchCache.get(key);
  if (cached && Date.now() - cached.at < SEARCH_CACHE_MS) return res.json(cached.body);

  const outcomes = await Promise.all(SOURCES.map(async (source) => {
    try {
      const books = await source.search(query);
      return { source, results: books.map((book) => ({ ...book, language: cleanLanguage(book.language) })) };
    } catch (err) {
      console.error(`[${source.id}] search failed: ${err.message}`);
      return { source, results: [], error: err.message };
    }
  }));
  const body = {
    results: outcomes.flatMap((outcome) => outcome.results),
    sources: outcomes.map(({ source, results, error }) => ({
      id: source.id, label: source.label, count: results.length, error: error || null,
    })),
  };
  // Never report an outage as "nothing found".
  if (outcomes.every((outcome) => outcome.error)) return res.status(502).json({ error: outcomes[0].error });
  if (outcomes.every((outcome) => !outcome.error)) {
    if (searchCache.size > 100) searchCache.delete(searchCache.keys().next().value);
    searchCache.set(key, { at: Date.now(), body });
  }
  res.json(body);
}));

app.get('/api/details', handle(async (req, res) => {
  const book = parseBook(req.query);
  res.json(await bookDetails(book, SOURCES.find((source) => source.id === book.source)));
}));

// Some sources (LibGen) refuse to serve covers without a Referer header, which
// a browser will not send cross-origin. Proxy them so <img> tags just work.
const coverCache = new Map();

app.get('/api/cover', handle(async (req, res) => {
  const source = SOURCES.find((candidate) => candidate.id === req.query.source);
  if (!source?.coverUrl) return res.status(404).end();
  const book = { id: collapse(req.query.id), cover: collapse(req.query.fid ? `?fid=${req.query.fid}` : '') };
  if (!source.isDownloadId(book.id)) return res.status(400).end();

  const key = `${source.id}:${book.id}:${req.query.fid || ''}`;
  const cached = coverCache.get(key);
  if (cached && Date.now() - cached.at < 24 * 60 * 60 * 1000) {
    res.set('Content-Type', cached.type).set('Cache-Control', 'public, max-age=86400');
    return res.send(cached.body);
  }

  let lastError;
  for (const base of source.DOMAINS || []) {
    const url = source.coverUrl(book, base);
    if (!url) continue;
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Referer: `${base}/`,
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = Buffer.from(await response.arrayBuffer());
      if (body.length < 100) throw new Error('empty cover');
      const type = response.headers.get('content-type') || 'image/jpeg';
      if (coverCache.size > 500) coverCache.delete(coverCache.keys().next().value);
      coverCache.set(key, { at: Date.now(), body, type });
      res.set('Content-Type', type).set('Cache-Control', 'public, max-age=86400');
      return res.send(body);
    } catch (err) {
      console.warn(`[cover] ${url} failed: ${err.message}`);
      lastError = err;
    }
  }
  res.status(502).json({ error: lastError?.message || 'Cover not found' });
}));

app.get('/api/download', handle(async (req, res) => {
  const book = parseBook(req.query);
  const buffer = await fetchBook(book);
  res.attachment(bookFilename(book.title));
  res.type('application/epub+zip');
  res.send(buffer);
}));

// ── Sending to a device ──────────────────────────────────────────────────────
function buildTransport(sender) {
  return nodemailer.createTransport({
    host:   sender.host,
    port:   parseInt(sender.port, 10) || 587,
    secure: !!sender.secure,
    auth:   { user: sender.user, pass: sender.password },
  });
}

function explainMailError(err) {
  if (err.code === 'EAUTH') return 'The email account refused the password. Update it in Settings.';
  if (err.responseCode === 552 || /size|too large/i.test(err.response || '')) return 'This book is too large for the email account. Try a smaller edition.';
  return `The email could not be sent: ${err.message}`;
}

async function deliver(send, startEmailing) {
  const profile = profileStore.read().find((item) => item.id === send.profileId);
  if (!profile) throw new Error('This device no longer exists.');
  const sender = senderStore.read().find((item) => item.id === profile.senderId);
  if (!sender) throw new Error('The email account of this device no longer exists.');

  const content = await fetchBook(send.book);
  if (!startEmailing()) return; // Cancelled while downloading.
  await buildTransport(sender).sendMail({
    from:        `"Easereader" <${sender.user}>`,
    to:          profile.destEmail,
    subject:     send.book.title,
    text:        `${send.book.title}${send.book.author ? ` by ${send.book.author}` : ''} is attached.`,
    attachments: [{ filename: bookFilename(send.book.title), content, contentType: 'application/epub+zip' }],
  }).catch((err) => { throw new Error(explainMailError(err)); });
}

const sendQueue = new SendQueue({ store: sendStore, deliver });

app.get('/api/sends', (_req, res) => res.json(sendQueue.list()));

app.post('/api/sends', handle((req, res) => {
  const book = parseBook(req.body.book);
  const profile = profileStore.read().find((item) => item.id === req.body.profileId);
  if (!profile) return res.status(404).json({ error: 'Device not found' });
  res.status(202).json(sendQueue.add(book, profile));
}));

app.post('/api/sends/:id/retry', (req, res) => {
  const send = sendQueue.retry(req.params.id);
  if (!send) return res.status(409).json({ error: 'This send cannot be retried' });
  res.status(202).json(send);
});

app.delete('/api/sends/:id', (req, res) => {
  if (!sendQueue.cancel(req.params.id)) return res.status(409).json({ error: 'Too late, the book is already on its way' });
  res.json({ ok: true });
});

// ── Saved for later ──────────────────────────────────────────────────────────
app.get('/api/saved', (_req, res) => res.json(savedStore.read()));

app.post('/api/saved', handle((req, res) => {
  const book = parseBook(req.body.book);
  const { profileId } = req.body;
  if (!profileStore.read().some((item) => item.id === profileId)) return res.status(404).json({ error: 'Device not found' });
  const saved = savedStore.read();
  const existing = saved.find((item) => item.profileId === profileId && item.book.source === book.source && item.book.id === book.id);
  if (existing) return res.json(existing);
  const item = { id: uuidv4(), profileId, book, createdAt: new Date().toISOString() };
  savedStore.write([item, ...saved]);
  res.status(201).json(item);
}));

app.delete('/api/saved/:id', (req, res) => {
  savedStore.write(savedStore.read().filter((item) => item.id !== req.params.id));
  res.json({ ok: true });
});

// ── Senders ──────────────────────────────────────────────────────────────────
const SENSITIVE = ['password'];

function stripSensitive(sender) {
  const s = { ...sender };
  SENSITIVE.forEach(k => { if (k in s) s[k] = '••••••'; });
  return s;
}

app.get('/api/senders', (req, res) => {
  res.json(senderStore.read().map(stripSensitive));
});

app.post('/api/senders', (req, res) => {
  const { host, port, secure, user, password } = req.body;
  if (!user) return res.status(400).json({ error: 'user is required' });
  if (!host || !password) return res.status(400).json({ error: 'host and password required for SMTP' });

  const senders = senderStore.read();
  const sender = {
    id: uuidv4(),
    type: 'smtp',
    user,
    host,
    port: port || 587,
    secure: !!secure,
    password,
  };
  senders.push(sender);
  senderStore.write(senders);
  res.json(stripSensitive(sender));
});

app.put('/api/senders/:id', (req, res) => {
  const senders = senderStore.read();
  const idx = senders.findIndex(s => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Sender not found' });

  const update = { ...req.body };
  delete update.type;
  // Keep the stored secret when an edit form leaves it blank or sends the mask.
  SENSITIVE.forEach(k => { if (update[k] === '' || update[k] === '••••••') delete update[k]; });
  const next = { ...senders[idx], ...update, id: senders[idx].id, type: 'smtp' };
  if (!next.user || !next.host || !next.password) {
    return res.status(400).json({ error: 'user, host and password are required' });
  }
  senders[idx] = next;
  senderStore.write(senders);
  res.json(stripSensitive(senders[idx]));
});

app.delete('/api/senders/:id', (req, res) => {
  let senders = senderStore.read();
  const exists = senders.some(s => s.id === req.params.id);
  if (!exists) return res.status(404).json({ error: 'Sender not found' });
  senders = senders.filter(s => s.id !== req.params.id);
  senderStore.write(senders);
  // Remove any profile that uses this sender
  const profiles = profileStore.read().filter(p => p.senderId !== req.params.id);
  profileStore.write(profiles);
  res.json({ ok: true });
});

app.post('/api/senders/:id/test', async (req, res) => {
  const { destEmail } = req.body;
  if (!destEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destEmail)) {
    return res.status(400).json({ error: 'A valid destination email is required' });
  }
  const senders = senderStore.read();
  const sender  = senders.find(s => s.id === req.params.id);
  if (!sender) return res.status(404).json({ error: 'Sender not found' });

  try {
    const transport = buildTransport(sender);
    await transport.sendMail({
      from:    `"Easereader" <${sender.user}>`,
      to:      destEmail,
      subject: `Test from ${sender.user}`,
      text:    `This is a test email from the Easereader app.\nSender: ${sender.user} (SMTP)`,
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('Sender test error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── Profiles ─────────────────────────────────────────────────────────────────

app.get('/api/profiles', (req, res) => {
  const profiles = profileStore.read();
  const senders  = senderStore.read();
  res.json(profiles.map(p => ({
    ...p,
    senderLabel: senders.find(s => s.id === p.senderId)?.user || '(deleted)',
  })));
});

app.post('/api/profiles', upload.single('image'), processAvatar, (req, res) => {
  const { name, destEmail, senderId } = req.body;
  if (!name || !destEmail || !senderId) return res.status(400).json({ error: 'name, destEmail and senderId are required' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destEmail)) return res.status(400).json({ error: 'Invalid destEmail' });

  const senders = senderStore.read();
  if (!senders.find(s => s.id === senderId)) return res.status(400).json({ error: 'Unknown senderId' });

  const profiles = profileStore.read();
  const profile = {
    id: uuidv4(),
    name,
    destEmail,
    senderId,
    imagePath: req.file ? `/uploads/${req.file.filename}` : null,
  };
  profiles.push(profile);
  profileStore.write(profiles);
  const senderLabel = senders.find(s => s.id === senderId)?.user || '';
  res.json({ ...profile, senderLabel });
});

app.put('/api/profiles/:id', upload.single('image'), processAvatar, (req, res) => {
  const profiles = profileStore.read();
  const idx = profiles.findIndex(p => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Profile not found' });

  const { name, destEmail, senderId } = req.body;
  if (destEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destEmail)) return res.status(400).json({ error: 'Invalid destEmail' });

  if (senderId && !senderStore.read().some(s => s.id === senderId)) return res.status(400).json({ error: 'Unknown senderId' });

  // If new image uploaded, delete old one
  if (req.file && profiles[idx].imagePath) {
    const oldFile = path.join(UPLOADS_DIR, path.basename(profiles[idx].imagePath));
    fs.unlink(oldFile, () => {});
  }

  profiles[idx] = {
    ...profiles[idx],
    ...(name      ? { name }      : {}),
    ...(destEmail ? { destEmail } : {}),
    ...(senderId  ? { senderId }  : {}),
    ...(req.file  ? { imagePath: `/uploads/${req.file.filename}` } : {}),
  };
  profileStore.write(profiles);
  const senders = senderStore.read();
  res.json({ ...profiles[idx], senderLabel: senders.find(s => s.id === profiles[idx].senderId)?.user || '' });
});

app.delete('/api/profiles/:id', (req, res) => {
  let profiles = profileStore.read();
  const target = profiles.find(p => p.id === req.params.id);
  if (!target) return res.status(404).json({ error: 'Profile not found' });
  // Delete image file if present
  if (target.imagePath) {
    const file = path.join(UPLOADS_DIR, path.basename(target.imagePath));
    fs.unlink(file, () => {});
  }
  profiles = profiles.filter(p => p.id !== req.params.id);
  profileStore.write(profiles);
  res.json({ ok: true });
});

// Unknown API routes must not fall through to the single-page app.
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

// Serve production frontend build if present.
const frontendDist = path.join(__dirname, 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (_req, res) => res.sendFile(path.join(frontendDist, 'index.html')));
}

// Upload and JSON parsing errors.
app.use((err, _req, res, _next) => {
  res.status(err.statusCode || 400).json({ error: err.message });
});

const server = app.listen(PORT, () => {
  console.log(`Easereader API running at http://localhost:${PORT}`);
  compressExistingAvatars().catch((err) => console.warn('Avatar migration failed:', err.message));
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    server.close();
    await closeBrowser(signal);
    process.exit(0);
  });
}
