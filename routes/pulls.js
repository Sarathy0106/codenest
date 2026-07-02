'use strict';
const express          = require('express');
const fs               = require('fs');
const path             = require('path');
const crypto           = require('crypto');
const db               = require('../db/index');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router    = express.Router({ mergeParams: true });
const STORE_DIR = path.join(__dirname, '..', 'codenest-repos');

router.use(express.json());

// ── helpers ──────────────────────────────────────────────────────────────────

function repoDir(name) { return path.join(STORE_DIR, name); }

function getRepo(name, user) {
  const repo = db.prepare('SELECT * FROM repos WHERE name = ?').get(name);
  if (!repo) return { error: 'Repo not found.', status: 404 };
  if (repo.private && (!user || user.id !== repo.owner_id))
    return { error: 'This repository is private.', status: 403 };
  return { repo };
}

function username(id) {
  return db.prepare('SELECT username FROM users WHERE id = ?').get(id)?.username ?? 'unknown';
}

function branchHead(repoName, branch) {
  const f = path.join(repoDir(repoName), 'refs', branch);
  if (!fs.existsSync(f)) return null;
  return fs.readFileSync(f, 'utf8').trim() || null;
}

function listBranches(repoName) {
  const refsPath = path.join(repoDir(repoName), 'refs');
  if (!fs.existsSync(refsPath)) return [];
  return fs.readdirSync(refsPath).filter(f => f[0] !== '.');
}

function readCommit(repoName, hash) {
  if (!hash) return null;
  const f = path.join(repoDir(repoName), 'commits', `${hash}.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
}

function readObject(repoName, hash) {
  const f = path.join(repoDir(repoName), 'objects', hash);
  return fs.existsSync(f) ? fs.readFileSync(f) : null;
}

// Simple line-level diff — returns array of {type: '+'|'-'|' ', line: string}
function lineDiff(oldText, newText) {
  const a = oldText.split('\n');
  const b = newText.split('\n');
  const result = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if      (i >= a.length)    { result.push({ type: '+', line: b[j++] }); }
    else if (j >= b.length)    { result.push({ type: '-', line: a[i++] }); }
    else if (a[i] === b[j])    { result.push({ type: ' ', line: a[i] }); i++; j++; }
    else {
      // Look ahead up to 4 lines to find a match (reduces noise)
      let matched = false;
      for (let look = 1; look <= 4 && !matched; look++) {
        if (i + look < a.length && a[i + look] === b[j]) {
          for (let k = 0; k < look; k++) result.push({ type: '-', line: a[i++] });
          matched = true;
        } else if (j + look < b.length && a[i] === b[j + look]) {
          for (let k = 0; k < look; k++) result.push({ type: '+', line: b[j++] });
          matched = true;
        }
      }
      if (!matched) { result.push({ type: '-', line: a[i++] }); result.push({ type: '+', line: b[j++] }); }
    }
  }
  return result;
}

function computeDiff(repoName, fromHash, toHash) {
  const fromCommit = readCommit(repoName, fromHash);
  const toCommit   = readCommit(repoName, toHash);
  const fromFiles  = fromCommit?.files ?? {};
  const toFiles    = toCommit?.files   ?? {};

  const allFiles = new Set([...Object.keys(fromFiles), ...Object.keys(toFiles)]);
  const fileDiffs = [];

  for (const file of allFiles) {
    const fromHash = toFiles[file];    // "to" = base branch (e.g. main)
    const srcHash  = fromFiles[file];  // "from" = feature branch

    if (!fromHash && srcHash) {
      fileDiffs.push({ file, status: 'added', lines: [] });
    } else if (fromHash && !srcHash) {
      fileDiffs.push({ file, status: 'removed', lines: [] });
    } else if (fromHash !== srcHash) {
      const baseContent = readObject(repoName, fromHash);
      const srcContent  = readObject(repoName, srcHash);
      const isText = baseContent && !baseContent.slice(0, 8000).includes(0);
      if (isText) {
        fileDiffs.push({
          file, status: 'modified',
          lines: lineDiff(baseContent.toString('utf8'), srcContent.toString('utf8')),
        });
      } else {
        fileDiffs.push({ file, status: 'modified (binary)', lines: [] });
      }
    }
  }
  return fileDiffs;
}

// ── routes ───────────────────────────────────────────────────────────────────

// GET /api/repos/:repoName/pulls
router.get('/', optionalAuth, (req, res) => {
  const { repoName } = req.params;
  const { error, status } = getRepo(repoName, req.user);
  if (error) return res.status(status).json({ error });

  const filter = req.query.status === 'closed' ? 'closed'
               : req.query.status === 'merged' ? 'merged'
               : req.query.status === 'all'    ? null : 'open';

  const rows = filter
    ? db.prepare('SELECT * FROM pull_requests WHERE repo_name = ? AND status = ? ORDER BY id DESC').all(repoName, filter)
    : db.prepare('SELECT * FROM pull_requests WHERE repo_name = ? ORDER BY id DESC').all(repoName);

  res.json(rows.map(r => ({ ...r, author: username(r.author_id) })));
});

// GET /api/repos/:repoName/pulls/branches — list available branches for the dropdown
router.get('/branches', optionalAuth, (req, res) => {
  const { repoName } = req.params;
  const { error, status } = getRepo(repoName, req.user);
  if (error) return res.status(status).json({ error });
  res.json(listBranches(repoName));
});

// POST /api/repos/:repoName/pulls — open a PR
router.post('/', requireAuth, (req, res) => {
  const { repoName } = req.params;
  const { error, status } = getRepo(repoName, req.user);
  if (error) return res.status(status).json({ error });

  const { title, body = '', from_branch, to_branch = 'main' } = req.body;
  if (!title?.trim())   return res.status(400).json({ error: 'Title is required.' });
  if (!from_branch)     return res.status(400).json({ error: 'from_branch is required.' });
  if (from_branch === to_branch) return res.status(400).json({ error: 'Branches must be different.' });
  if (!branchHead(repoName, from_branch))
    return res.status(400).json({ error: `Branch "${from_branch}" has no commits.` });
  if (!branchHead(repoName, to_branch))
    return res.status(400).json({ error: `Branch "${to_branch}" has no commits.` });

  const { lastInsertRowid } = db.prepare(
    'INSERT INTO pull_requests (repo_name, title, body, author_id, from_branch, to_branch) VALUES (?,?,?,?,?,?)'
  ).run(repoName, title.trim(), body.trim(), req.user.id, from_branch, to_branch);

  res.status(201).json({ ok: true, id: lastInsertRowid });
});

// GET /api/repos/:repoName/pulls/:id — PR detail + diff
router.get('/:id', optionalAuth, (req, res) => {
  const { repoName, id } = req.params;
  const { error, status } = getRepo(repoName, req.user);
  if (error) return res.status(status).json({ error });

  const pr = db.prepare('SELECT * FROM pull_requests WHERE id = ? AND repo_name = ?').get(id, repoName);
  if (!pr) return res.status(404).json({ error: 'PR not found.' });

  const fromHead = branchHead(repoName, pr.from_branch);
  const toHead   = branchHead(repoName, pr.to_branch);
  const diff     = fromHead && toHead ? computeDiff(repoName, fromHead, toHead) : [];

  res.json({
    ...pr,
    author:   username(pr.author_id),
    fromHead: fromHead?.slice(0, 7),
    toHead:   toHead?.slice(0, 7),
    diff,
    canMerge: pr.status === 'open' && !!fromHead && !!toHead,
  });
});

// POST /api/repos/:repoName/pulls/:id/merge
router.post('/:id/merge', requireAuth, (req, res) => {
  const { repoName, id } = req.params;
  const { repo, error, status } = getRepo(repoName, req.user);
  if (error) return res.status(status).json({ error });
  if (repo.owner_id !== req.user.id)
    return res.status(403).json({ error: 'Only the repo owner can merge.' });

  const pr = db.prepare('SELECT * FROM pull_requests WHERE id = ? AND repo_name = ?').get(id, repoName);
  if (!pr)               return res.status(404).json({ error: 'PR not found.' });
  if (pr.status !== 'open') return res.status(400).json({ error: `PR is already ${pr.status}.` });

  const fromHead   = branchHead(repoName, pr.from_branch);
  const toHead     = branchHead(repoName, pr.to_branch);
  if (!fromHead || !toHead) return res.status(400).json({ error: 'Cannot merge — missing branch head.' });

  const fromCommit = readCommit(repoName, fromHead);
  const toCommit   = readCommit(repoName, toHead);

  // Merge = overlay from_branch files on top of to_branch files
  const mergedFiles = { ...(toCommit?.files ?? {}), ...(fromCommit?.files ?? {}) };

  const mergeCommit = {
    message:   `Merge "${pr.from_branch}" into ${pr.to_branch} (PR #${pr.id})`,
    timestamp: new Date().toISOString(),
    parent:    toHead,
    branch:    pr.to_branch,
    files:     mergedFiles,
  };
  const mergeHash = crypto.createHash('sha1').update(JSON.stringify(mergeCommit)).digest('hex');

  // Write the merge commit
  const commitDir = path.join(repoDir(repoName), 'commits');
  fs.mkdirSync(commitDir, { recursive: true });
  fs.writeFileSync(path.join(commitDir, `${mergeHash}.json`), JSON.stringify(mergeCommit, null, 2));

  // Advance to_branch to the merge commit
  const refsDir = path.join(repoDir(repoName), 'refs');
  fs.mkdirSync(refsDir, { recursive: true });
  fs.writeFileSync(path.join(refsDir, pr.to_branch), mergeHash);
  if (pr.to_branch === 'main')
    fs.writeFileSync(path.join(repoDir(repoName), 'HEAD'), mergeHash);

  db.prepare('UPDATE pull_requests SET status = ? WHERE id = ?').run('merged', id);

  console.log(`[merge] PR #${id} "${pr.from_branch}" → "${pr.to_branch}" in ${repoName} by ${req.user.username}`);
  res.json({ ok: true, mergeHash: mergeHash.slice(0, 7) });
});

// POST /api/repos/:repoName/pulls/:id/close
router.post('/:id/close', requireAuth, (req, res) => {
  const { repoName, id } = req.params;
  const { repo, error, status } = getRepo(repoName, req.user);
  if (error) return res.status(status).json({ error });

  const pr = db.prepare('SELECT * FROM pull_requests WHERE id = ? AND repo_name = ?').get(id, repoName);
  if (!pr) return res.status(404).json({ error: 'PR not found.' });

  const isAuthor = pr.author_id === req.user.id;
  const isOwner  = repo.owner_id === req.user.id;
  if (!isAuthor && !isOwner)
    return res.status(403).json({ error: 'Only the PR author or repo owner can close it.' });

  db.prepare('UPDATE pull_requests SET status = ? WHERE id = ?').run('closed', id);
  res.json({ ok: true });
});

module.exports = router;
