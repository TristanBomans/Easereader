# Easereader

Search for EPUB books and send them to a Kindle or other reading device by email. Made for phones first, with a true black theme for OLED screens and a light one.

Each book is tidied before it is sent: the title, author, language and cover are written into the EPUB, and the attachment is named after the book. Amazon shows that filename as the title of an emailed book.

## Run with Docker

```bash
docker pull ghcr.io/tristanbomans/easereader:latest
docker run --rm -p 3000:3000 -v easereader-config:/config ghcr.io/tristanbomans/easereader:latest
```

Open <http://localhost:3000>. The volume stores email accounts, devices and their images, the list of sent books and the books saved for later. SMTP passwords are stored in the configuration directory, so keep backups private.

### Upgrading an existing installation

Back up the existing configuration first. Reuse the same volume or bind mount at `/config` when replacing the image; this keeps senders, profiles, their images and stored passwords. The storage format is unchanged and no data conversion is required. A changed Compose project name can result in a different named volume, so check the actual volume being mounted.

Which device a phone sends to, its language filter, recent searches and theme are remembered in that phone's browser.

## Run locally

Install backend dependencies and build the frontend before starting the application:

```bash
npm ci
cd frontend
npm ci
npm run build
cd ..
npm start
```

Open <http://localhost:3000>. Without the frontend build, the backend API is available but `/` does not serve the app. Data defaults to `data/`; set `CONFIG_DIR` to use another directory and `PORT` to change the listening port. On hosts with little memory, set `BROWSER_IDLE_MINUTES` (for example `5`) to close the headless Chromium after that many minutes without searches or downloads; it is relaunched on the next request.

For frontend development, run the backend with `npm start`, then run `npm run dev` in `frontend/`. Vite serves <http://localhost:5173> and proxies `/api` and `/uploads` to the backend.

Run the backend integration tests with `npm test`. In `frontend/`, run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`.

## Setup

Open Settings, add an email account, then add a device with its delivery address. Amazon only accepts books from approved addresses: add the email account to the approved list under Personal Document Settings.

Easereader has no login. Keep it on a private network such as Tailscale.

## Book sources

Each file in `lib/sources/` is one source, listed in `SOURCES` in `server.js`. All sources are searched at once; when one is down the others still answer and the app says which is missing. Z-Library tries its known domains in turn, starting with the last one that worked. Library Genesis (libgen.li) covers recent fiction and non-fiction; its covers need a Referer header, so the server proxies them through `/api/cover`. Project Gutenberg covers books in the public domain.

Sending happens in a queue on the server (`lib/sends.js`), so the app can be closed meanwhile.
