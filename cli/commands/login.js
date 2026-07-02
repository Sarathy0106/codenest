'use strict';
const http = require('http');
const fs   = require('fs');
const path = require('path');
const os   = require('os');

// Token is saved globally at ~/.codenest/auth.json
const AUTH_FILE = path.join(os.homedir(), '.codenest', 'auth.json');

function saveAuth(data) {
  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });
  fs.writeFileSync(AUTH_FILE, JSON.stringify(data, null, 2), { mode: 0o600 });
}

module.exports = function login(args) {
  // Usage: codenest login <username> <password> [server]
  const [username, password, server = 'http://localhost:3000'] = args;
  if (!username || !password) {
    console.error('Usage: codenest login <username> <password> [server-url]');
    process.exit(1);
  }

  const payload = JSON.stringify({ username, password });
  const u = new URL(`${server}/auth/login`);

  const options = {
    hostname: u.hostname,
    port:     u.port || 80,
    path:     u.pathname,
    method:   'POST',
    headers: {
      'Content-Type':   'application/json',
      'Content-Length': Buffer.byteLength(payload),
    },
  };

  const req = http.request(options, res => {
    let body = '';
    res.on('data', d => body += d);
    res.on('end', () => {
      if (res.statusCode === 200) {
        const data = JSON.parse(body);
        saveAuth({ token: data.token, username: data.username, server });
        console.log(`Logged in as ${data.username}. Token saved to ${AUTH_FILE}`);
      } else {
        console.error(`Login failed: ${JSON.parse(body).error || body}`);
        process.exit(1);
      }
    });
  });

  req.on('error', err => { console.error('Error:', err.message); process.exit(1); });
  req.write(payload);
  req.end();
};
