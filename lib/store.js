'use strict';

const fs = require('fs');

// A small JSON list on disk. Writes go through a temporary file so a crash
// cannot leave half a document behind.
class JsonList {
  constructor(file) {
    this.file = file;
    if (!fs.existsSync(file)) this.write([]);
  }

  read() { return JSON.parse(fs.readFileSync(this.file, 'utf8')); }

  write(items) {
    const temporary = `${this.file}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(items, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(temporary, this.file);
  }
}

module.exports = { JsonList };
