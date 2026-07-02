'use strict';
const express          = require('express');
const db               = require('../db/index');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router = express.Router({ mergeParams: true }); // gives us req.params.repoName
router.use(express.json());

// Helper: load repo and enforce visibility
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

// GET /api/repos/:repoName/issues?status=open|closed|all
router.get('/', optionalAuth, (req, res) => {
  const { repoName } = req.params;
  const { repo, error, status } = getRepo(repoName, req.user);
  if (error) return res.status(status).json({ error });

  const filter = req.query.status === 'closed' ? 'closed'
               : req.query.status === 'all'    ? null
               : 'open';

  const rows = filter
    ? db.prepare('SELECT * FROM issues WHERE repo_name = ? AND status = ? ORDER BY id DESC').all(repoName, filter)
    : db.prepare('SELECT * FROM issues WHERE repo_name = ? ORDER BY id DESC').all(repoName);

  res.json(rows.map(r => ({
    ...r,
    author: username(r.author_id),
    commentCount: db.prepare('SELECT COUNT(*) as n FROM issue_comments WHERE issue_id = ?').get(r.id).n,
  })));
});

// POST /api/repos/:repoName/issues — open a new issue
router.post('/', requireAuth, (req, res) => {
  const { repoName } = req.params;
  const { repo, error, status } = getRepo(repoName, req.user);
  if (error) return res.status(status).json({ error });

  const { title, body = '' } = req.body;
  if (!title?.trim()) return res.status(400).json({ error: 'Title is required.' });

  const { lastInsertRowid } = db.prepare(
    'INSERT INTO issues (repo_name, title, body, author_id) VALUES (?, ?, ?, ?)'
  ).run(repoName, title.trim(), body.trim(), req.user.id);

  res.status(201).json({ ok: true, id: lastInsertRowid });
});

// GET /api/repos/:repoName/issues/:id — single issue with comments
router.get('/:id', optionalAuth, (req, res) => {
  const { repoName, id } = req.params;
  const { error, status } = getRepo(repoName, req.user);
  if (error) return res.status(status).json({ error });

  const issue = db.prepare('SELECT * FROM issues WHERE id = ? AND repo_name = ?').get(id, repoName);
  if (!issue) return res.status(404).json({ error: 'Issue not found.' });

  const comments = db.prepare('SELECT * FROM issue_comments WHERE issue_id = ? ORDER BY id ASC').all(id);

  res.json({
    ...issue,
    author:   username(issue.author_id),
    comments: comments.map(c => ({ ...c, author: username(c.author_id) })),
  });
});

// PATCH /api/repos/:repoName/issues/:id — open or close
router.patch('/:id', requireAuth, (req, res) => {
  const { repoName, id } = req.params;
  const { repo, error, status } = getRepo(repoName, req.user);
  if (error) return res.status(status).json({ error });

  const issue = db.prepare('SELECT * FROM issues WHERE id = ? AND repo_name = ?').get(id, repoName);
  if (!issue) return res.status(404).json({ error: 'Issue not found.' });

  // Only the issue author or repo owner can change status
  const isAuthor = issue.author_id === req.user.id;
  const isOwner  = repo.owner_id   === req.user.id;
  if (!isAuthor && !isOwner)
    return res.status(403).json({ error: 'Only the issue author or repo owner can do this.' });

  const newStatus = req.body.status === 'closed' ? 'closed' : 'open';
  db.prepare('UPDATE issues SET status = ? WHERE id = ?').run(newStatus, id);
  res.json({ ok: true, status: newStatus });
});

// POST /api/repos/:repoName/issues/:id/comments — add a comment
router.post('/:id/comments', requireAuth, (req, res) => {
  const { repoName, id } = req.params;
  const { error, status } = getRepo(repoName, req.user);
  if (error) return res.status(status).json({ error });

  const issue = db.prepare('SELECT id FROM issues WHERE id = ? AND repo_name = ?').get(id, repoName);
  if (!issue) return res.status(404).json({ error: 'Issue not found.' });

  const { body } = req.body;
  if (!body?.trim()) return res.status(400).json({ error: 'Comment body is required.' });

  const { lastInsertRowid } = db.prepare(
    'INSERT INTO issue_comments (issue_id, author_id, body) VALUES (?, ?, ?)'
  ).run(id, req.user.id, body.trim());

  res.status(201).json({ ok: true, id: lastInsertRowid });
});

module.exports = router;
