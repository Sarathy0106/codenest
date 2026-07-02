'use strict';
const express = require('express');
const bcrypt  = require('bcrypt');
const crypto  = require('crypto');
const db      = require('../db/index');

const router = express.Router();
router.use(express.json());

// POST /auth/register
router.post('/register', async (req, res) => {
  const { username, email, password } = req.body || {};
  if (!username || !email || !password)
    return res.status(400).json({ error: 'username, email, and password are required.' });

  if (!/^[a-zA-Z0-9_-]{3,32}$/.test(username))
    return res.status(400).json({ error: 'Username must be 3-32 chars: letters, numbers, _ or -' });

  try {
    const hash = await bcrypt.hash(password, 10);
    const { lastInsertRowid } = db.prepare(
      'INSERT INTO users (username, email, password) VALUES (?, ?, ?)'
    ).run(username, email.toLowerCase(), hash);

    res.status(201).json({ ok: true, id: lastInsertRowid, username });
  } catch (e) {
    if (e.message.includes('UNIQUE'))
      return res.status(409).json({ error: 'Username or email already taken.' });
    throw e;
  }
});

// POST /auth/login  → returns a token
router.post('/login', async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password)
    return res.status(400).json({ error: 'username and password are required.' });

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user) return res.status(401).json({ error: 'Invalid credentials.' });

  const match = await bcrypt.compare(password, user.password);
  if (!match) return res.status(401).json({ error: 'Invalid credentials.' });

  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO tokens (user_id, token) VALUES (?, ?)').run(user.id, token);

  res.json({ ok: true, token, username: user.username });
});

// POST /auth/logout  — revoke the current token
router.post('/logout', (req, res) => {
  const header = req.headers['authorization'] || '';
  const token  = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (token) db.prepare('DELETE FROM tokens WHERE token = ?').run(token);
  res.json({ ok: true });
});

module.exports = router;
