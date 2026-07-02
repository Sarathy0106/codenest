'use strict';
const express         = require('express');
const fs              = require('fs');
const path            = require('path');
const db              = require('../db/index');
const { requireAuth } = require('../middleware/auth');

const router    = express.Router();
const STORE_DIR = path.join(__dirname, '..', 'codenest-repos');

router.use(express.json({ limit: '50mb' }));

// POST /api/repos — create an empty repo from the web UI
router.post('/repos', requireAuth, (req, res) => {
  const { name, private: isPrivate = false } = req.body;

  if (!name || !/^[a-zA-Z0-9_.-]+$/.test(name) || name.includes('..'))
    return res.status(400).json({ error: 'Invalid repo name. Use letters, numbers, _ . -' });

  if (db.prepare('SELECT id FROM repos WHERE name = ?').get(name))
    return res.status(409).json({ error: 'A repo with that name already exists.' });

  db.prepare('INSERT INTO repos (name, owner_id, private) VALUES (?, ?, ?)')
    .run(name, req.user.id, isPrivate ? 1 : 0);

  // Create the folder structure so browse routes work immediately
  const repoDir = path.join(STORE_DIR, name);
  fs.mkdirSync(path.join(repoDir, 'commits'), { recursive: true });
  fs.mkdirSync(path.join(repoDir, 'objects'), { recursive: true });
  fs.writeFileSync(path.join(repoDir, 'HEAD'), '');

  console.log(`[create] ${req.user.username} created "${name}" (${isPrivate ? 'private' : 'public'})`);
  res.status(201).json({ ok: true, name });
});

// DELETE /api/repos/:name — delete a repo (owner only)
router.delete('/repos/:name', requireAuth, (req, res) => {
  const { name } = req.params;

  const repo = db.prepare('SELECT * FROM repos WHERE name = ?').get(name);
  if (!repo)                        return res.status(404).json({ error: 'Repo not found.' });
  if (repo.owner_id !== req.user.id) return res.status(403).json({ error: 'Only the owner can delete this repo.' });

  // Remove from DB and disk
  db.prepare('DELETE FROM repos WHERE name = ?').run(name);
  const repoDir = path.join(STORE_DIR, name);
  if (fs.existsSync(repoDir)) fs.rmSync(repoDir, { recursive: true, force: true });

  console.log(`[delete] ${req.user.username} deleted "${name}"`);
  res.json({ ok: true });
});

// POST /api/codenest/:repoName — receive a CLI push (auth required)
router.post('/codenest/:repoName', requireAuth, (req, res) => {
  const { repoName } = req.params;

  if (!/^[a-zA-Z0-9_.-]+$/.test(repoName) || repoName.includes('..'))
    return res.status(400).json({ error: 'Invalid repo name.' });

  const { head, commits, objects, private: isPrivate = false, branch = 'main' } = req.body;
  if (!head || !Array.isArray(commits) || !objects)
    return res.status(400).json({ error: 'Bad push payload.' });

  const existing = db.prepare('SELECT * FROM repos WHERE name = ?').get(repoName);
  if (existing) {
    if (existing.owner_id !== req.user.id)
      return res.status(403).json({ error: `Push rejected: "${repoName}" belongs to another user.` });
  } else {
    db.prepare('INSERT INTO repos (name, owner_id, private) VALUES (?, ?, ?)')
      .run(repoName, req.user.id, isPrivate ? 1 : 0);
  }

  const repoDir   = path.join(STORE_DIR, repoName);
  const commitDir = path.join(repoDir, 'commits');
  const objectDir = path.join(repoDir, 'objects');
  const refsDir   = path.join(repoDir, 'refs');
  fs.mkdirSync(commitDir, { recursive: true });
  fs.mkdirSync(objectDir, { recursive: true });
  fs.mkdirSync(refsDir,   { recursive: true });

  for (const [hash, b64] of Object.entries(objects)) {
    const dest = path.join(objectDir, hash);
    if (!fs.existsSync(dest))
      fs.writeFileSync(dest, Buffer.from(b64, 'base64'));
  }

  for (const commit of commits) {
    const { hash, ...data } = commit;
    fs.writeFileSync(path.join(commitDir, `${hash}.json`), JSON.stringify(data, null, 2));
  }

  // Store per-branch HEAD ref
  fs.writeFileSync(path.join(refsDir, branch), head);
  // Keep legacy HEAD pointing to main for backward compat
  if (branch === 'main') fs.writeFileSync(path.join(repoDir, 'HEAD'), head);

  console.log(`[push] ${req.user.username} → ${repoName}:${branch} — ${commits.length} commit(s)`);
  res.json({ ok: true, head, branch });
});

// PATCH /api/codenest/:repoName/visibility — toggle public/private (owner only)
router.patch('/codenest/:repoName/visibility', requireAuth, (req, res) => {
  const { repoName } = req.params;
  const { private: isPrivate } = req.body;

  const repo = db.prepare('SELECT * FROM repos WHERE name = ?').get(repoName);
  if (!repo)                        return res.status(404).json({ error: 'Repo not found.' });
  if (repo.owner_id !== req.user.id) return res.status(403).json({ error: 'Only the owner can change visibility.' });

  db.prepare('UPDATE repos SET private = ? WHERE name = ?').run(isPrivate ? 1 : 0, repoName);
  res.json({ ok: true, private: !!isPrivate });
});

module.exports = router;
