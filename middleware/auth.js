'use strict';
const db = require('../db/index');

// Reads the Authorization header: "Bearer <token>"
// Attaches req.user if valid, otherwise sends 401.
function requireAuth(req, res, next) {
  const header = req.headers['authorization'] || '';
  const token  = header.startsWith('Bearer ') ? header.slice(7).trim() : null;

  if (!token) return res.status(401).json({ error: 'No token provided. Login first.' });

  const row = db.prepare(`
    SELECT u.id, u.username, u.email
    FROM tokens t JOIN users u ON u.id = t.user_id
    WHERE t.token = ?
  `).get(token);

  if (!row) return res.status(401).json({ error: 'Invalid or expired token.' });

  req.user = row;
  next();
}

// Like requireAuth but never blocks — just attaches req.user if token is valid.
// Use this on routes that are public by default but need to know who's asking.
function optionalAuth(req, res, next) {
  const header = req.headers['authorization'] || '';
  const token  = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (token) {
    const row = db.prepare(`
      SELECT u.id, u.username, u.email
      FROM tokens t JOIN users u ON u.id = t.user_id
      WHERE t.token = ?
    `).get(token);
    if (row) req.user = row;
  }
  next();
}

module.exports = { requireAuth, optionalAuth };
