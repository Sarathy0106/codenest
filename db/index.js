'use strict';
const Database = require('better-sqlite3');
const path     = require('path');

// Single SQLite file for the whole app — created automatically on first run
const db = new Database(path.join(__dirname, '..', 'codenest.db'));

db.pragma('journal_mode = WAL');  // faster concurrent reads
db.pragma('foreign_keys = ON');

module.exports = db;
