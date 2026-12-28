'use strict';

const { randomUUID } = require('crypto');

const ACTIVE = new Set(['queued', 'downloading', 'emailing']);
const HISTORY_LIMIT = 500;

// Sends run one at a time on the server, so closing the app does not stop them.
class SendQueue {
  constructor({ store, deliver }) {
    this.store = store;
    this.deliver = deliver;
    this.running = false;
    // A restart may have hit after the mail left; repeating it could deliver
    // the book twice, so leave that choice to the reader.
    this.store.write(this.store.read().map((send) => (ACTIVE.has(send.status)
      ? { ...send, status: 'failed', error: 'Easereader restarted before this was finished.' }
      : send)));
  }

  list() { return this.store.read(); }

  patch(id, changes) {
    const sends = this.store.read();
    const index = sends.findIndex((send) => send.id === id);
    if (index === -1) return null;
    sends[index] = { ...sends[index], ...changes, updatedAt: new Date().toISOString() };
    this.store.write(sends);
    return sends[index];
  }

  add(book, profile) {
    const sends = this.store.read();
    const duplicate = sends.find((send) => ACTIVE.has(send.status) && send.profileId === profile.id
      && send.book.source === book.source && send.book.id === book.id);
    if (duplicate) return duplicate;
    const now = new Date().toISOString();
    const send = {
      id: randomUUID(), book, profileId: profile.id, profileName: profile.name,
      status: 'queued', error: null, createdAt: now, updatedAt: now,
    };
    this.store.write([send, ...sends].slice(0, HISTORY_LIMIT));
    void this.run();
    return send;
  }

  retry(id) {
    const send = this.list().find((item) => item.id === id);
    if (!send || send.status !== 'failed') return null;
    const queued = this.patch(id, { status: 'queued', error: null });
    void this.run();
    return queued;
  }

  // Possible until the mail is being handed over. Returns false when too late.
  cancel(id) {
    const send = this.list().find((item) => item.id === id);
    if (!send || send.status === 'emailing') return false;
    this.store.write(this.list().filter((item) => item.id !== id));
    return true;
  }

  async run() {
    if (this.running) return;
    this.running = true;
    try {
      for (;;) {
        const next = this.list().filter((send) => send.status === 'queued').at(-1);
        if (!next) break;
        await this.process(next);
      }
    } finally {
      this.running = false;
    }
  }

  async process(send) {
    this.patch(send.id, { status: 'downloading' });
    try {
      await this.deliver(send, () => this.patch(send.id, { status: 'emailing' }) !== null);
      this.patch(send.id, { status: 'sent', error: null });
    } catch (err) {
      console.error(`Send failed: ${err.message}`);
      this.patch(send.id, { status: 'failed', error: err.message });
    }
  }
}

module.exports = { SendQueue };
