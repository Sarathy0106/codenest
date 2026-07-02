'use strict';
const fs   = require('fs');
const path = require('path');
const http = require('http');
const os   = require('os');
const { requireRoot, paths, readHead, readCommit, currentBranch } = require('../store');

function loadToken() {
  const authFile = path.join(os.homedir(), '.codenest', 'auth.json');
  if (!fs.existsSync(authFile)) return null;
  try { return JSON.parse(fs.readFileSync(authFile, 'utf8')).token; } catch { return null; }
}

module.exports = function push(args) {
  const isPrivate  = args.includes('--private');
  const cleanArgs  = args.filter(a => a !== '--private');
  const remoteName = cleanArgs[0] || 'origin';

  const root = requireRoot();
  const p    = paths(root);

  // Read remote URL from .codenest/config.json
  const configFile = path.join(p.cn, 'config.json');
  if (!fs.existsSync(configFile)) {
    console.error('No remotes configured.\nRun: codenest remote add origin <url>');
    process.exit(1);
  }
  const config    = JSON.parse(fs.readFileSync(configFile, 'utf8'));
  const remoteUrl = config.remotes?.[remoteName];
  if (!remoteUrl) {
    console.error(`No remote named "${remoteName}".\nRun: codenest remote add ${remoteName} <url>`);
    process.exit(1);
  }

  const headHash = readHead(p);
  if (!headHash) {
    console.log('Nothing to push — make a commit first.');
    return;
  }

  // Walk the commit chain from HEAD
  const commits = [];
  let hash = headHash;
  while (hash) {
    const c = readCommit(p, hash);
    if (!c) break;
    commits.push({ hash, ...c });
    hash = c.parent;
  }

  // Collect every object (file snapshot) those commits reference
  const objectHashes = new Set(
    commits.flatMap(c => Object.values(c.files))
  );
  const objects = {};
  for (const h of objectHashes) {
    const objPath = path.join(p.objects, h);
    if (fs.existsSync(objPath))
      objects[h] = fs.readFileSync(objPath).toString('base64'); // safe for binary
  }

  const branch  = currentBranch(p);
  const payload = JSON.stringify({ head: headHash, commits, objects, private: isPrivate, branch });

  // POST to the CodeNest server
  const u = new URL(remoteUrl);
  const token = loadToken();
  if (!token) {
    console.error('Not logged in. Run: codenest login <username> <password>');
    process.exit(1);
  }

  const options = {
    hostname: u.hostname,
    port:     u.port || 80,
    path:     u.pathname,
    method:   'POST',
    headers: {
      'Content-Type':   'application/json',
      'Content-Length': Buffer.byteLength(payload),
      'Authorization':  `Bearer ${token}`,
    },
  };

  const req = http.request(options, res => {
    let body = '';
    res.on('data', d => body += d);
    res.on('end', () => {
      if (res.statusCode === 200) {
        const vis = isPrivate ? ' [private]' : ' [public]';
        console.log(`Pushed ${commits.length} commit(s) to ${remoteName} (branch: ${branch})${vis}`);
      } else {
        console.error(`Push failed [${res.statusCode}]: ${body.trim()}`);
        process.exit(1);
      }
    });
  });

  req.on('error', err => {
    console.error('Push error:', err.message);
    process.exit(1);
  });

  req.write(payload);
  req.end();
};
