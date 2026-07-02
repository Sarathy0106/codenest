'use strict';
const express             = require('express');
const fs                  = require('fs');
const path                = require('path');
const db                  = require('../db/index');
const { optionalAuth }    = require('../middleware/auth');

const router    = express.Router();
const STORE_DIR = path.join(__dirname, '..', 'codenest-repos');

router.use(optionalAuth);   // attach req.user if token present, never block

function repoDir(name)  { return path.join(STORE_DIR, name); }
function readHead(name) {
  const f = path.join(repoDir(name), 'HEAD');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : null;
}
function readCommit(name, hash) {
  const f = path.join(repoDir(name), 'commits', `${hash}.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
}

// Returns the DB row for a repo, or null. Enforces visibility.
// Returns false if access is denied (caller should send 403).
function canAccess(name, user) {
  const repo = db.prepare('SELECT * FROM repos WHERE name = ?').get(name);
  if (!repo) return null;                        // not in DB yet (legacy)
  if (!repo.private) return repo;                // public — anyone can read
  if (user && user.id === repo.owner_id) return repo;  // owner can always read
  return false;                                  // private, not the owner
}

// GET /api/repos — list repos visible to the current user
router.get('/repos', (req, res) => {
  if (!fs.existsSync(STORE_DIR)) return res.json([]);

  const repos = fs.readdirSync(STORE_DIR, { withFileTypes: true })
    .filter(e => e.isDirectory())
    .flatMap(e => {
      const name   = e.name;
      const access = canAccess(name, req.user);
      if (access === false) return [];          // skip private repos we can't see

      const head   = readHead(name);
      const latest = head ? readCommit(name, head) : null;
      const dbRow  = db.prepare('SELECT * FROM repos WHERE name = ?').get(name);

      return [{
        name,
        private:   dbRow?.private === 1,
        owner:     dbRow ? db.prepare('SELECT username FROM users WHERE id=?').get(dbRow.owner_id)?.username : null,
        head:      head ? head.slice(0, 7) : null,
        message:   latest?.message   || null,
        timestamp: latest?.timestamp || null,
        files:     latest ? Object.keys(latest.files).length : 0,
      }];
    });

  res.json(repos);
});

// GET /api/repos/:name
router.get('/repos/:name', (req, res) => {
  const { name } = req.params;
  const access = canAccess(name, req.user);
  if (access === false) return res.status(403).json({ error: 'This repository is private.' });
  if (!fs.existsSync(repoDir(name))) return res.status(404).json({ error: 'Repo not found.' });

  const head   = readHead(name);
  const commit = head ? readCommit(name, head) : null;
  const dbRow  = db.prepare('SELECT * FROM repos WHERE name = ?').get(name);

  res.json({
    name,
    private:  dbRow?.private === 1,
    owner:    dbRow ? db.prepare('SELECT username FROM users WHERE id=?').get(dbRow.owner_id)?.username : null,
    head:     head ? head.slice(0, 7) : null,
    files:    commit ? Object.entries(commit.files).map(([file, hash]) => ({ file, hash })) : [],
    latest:   commit ? { message: commit.message, timestamp: commit.timestamp } : null,
  });
});

// GET /api/repos/:name/commits
router.get('/repos/:name/commits', (req, res) => {
  const { name } = req.params;
  const access = canAccess(name, req.user);
  if (access === false) return res.status(403).json({ error: 'This repository is private.' });
  if (!fs.existsSync(repoDir(name))) return res.status(404).json({ error: 'Repo not found.' });

  const history = [];
  let hash = readHead(name);
  while (hash) {
    const c = readCommit(name, hash);
    if (!c) break;
    history.push({ hash: hash.slice(0, 7), fullHash: hash, message: c.message, timestamp: c.timestamp });
    hash = c.parent;
  }
  res.json(history);
});

// GET /api/repos/:name/blob/:hash
router.get('/repos/:name/blob/:hash', (req, res) => {
  const { name, hash } = req.params;
  const access = canAccess(name, req.user);
  if (access === false) return res.status(403).json({ error: 'This repository is private.' });

  const objPath = path.join(repoDir(name), 'objects', hash);
  if (!fs.existsSync(objPath)) return res.status(404).json({ error: 'Object not found.' });

  const buf    = fs.readFileSync(objPath);
  const isText = !buf.slice(0, 8000).includes(0);
  if (isText) res.type('text/plain').send(buf.toString('utf8'));
  else        res.type('application/octet-stream').send(buf);
});

module.exports = router;
