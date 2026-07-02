const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const router = express.Router();
const REPOS_DIR = path.join(__dirname, '..', 'repos');

router.all('/:repoName.git/*path', (req, res) => {
  const repoName = req.params.repoName;
  const repoPath = path.join(REPOS_DIR, `${repoName}.git`);

  if (!fs.existsSync(repoPath)) {
    return res.status(404).send('Repository not found\n');
  }

  // Build PATH_INFO explicitly from route params — more reliable than req.path in Express 5
  const subPath = req.params.path || '';
  const pathInfo = `/${repoName}.git/${subPath}`;
  const queryString = req.url.includes('?') ? req.url.split('?').slice(1).join('?') : '';

  const env = {
    ...process.env,
    GIT_PROJECT_ROOT: REPOS_DIR,
    GIT_HTTP_EXPORT_ALL: '1',
    GIT_HTTP_RECEIVE_PACK: '1',
    PATH_INFO: pathInfo,
    QUERY_STRING: queryString,
    REQUEST_METHOD: req.method,
    CONTENT_TYPE: req.headers['content-type'] || '',
    CONTENT_LENGTH: req.headers['content-length'] || '0',
    REMOTE_ADDR: req.ip || '127.0.0.1',
    SERVER_PROTOCOL: 'HTTP/1.1',
    SERVER_NAME: 'localhost',
    SERVER_PORT: String(req.socket.localPort || 3000),
    REMOTE_USER: '',
  };

  console.log(`[git] ${req.method} ${pathInfo}`);

  const git = spawn('git', ['http-backend'], { env });

  req.pipe(git.stdin);
  git.stdin.on('error', () => {});

  // Parse CGI response: text headers, blank line (\r\n\r\n or \n\n), then binary body
  let buf = Buffer.alloc(0);
  let headersDone = false;

  git.stdout.on('data', chunk => {
    if (headersDone) {
      res.write(chunk);
      return;
    }

    buf = Buffer.concat([buf, chunk]);

    // Find the blank line that ends the CGI headers
    let sepIdx = buf.indexOf('\r\n\r\n');
    let sepLen = 4;
    if (sepIdx < 0) {
      sepIdx = buf.indexOf('\n\n');
      sepLen = 2;
    }
    if (sepIdx < 0) return; // still waiting for full headers

    headersDone = true;
    const rawHeaders = buf.slice(0, sepIdx).toString('utf8');
    const body = buf.slice(sepIdx + sepLen);

    for (const line of rawHeaders.split(/\r?\n/)) {
      const colon = line.indexOf(': ');
      if (colon < 0) continue;
      const key = line.slice(0, colon).trim();
      const val = line.slice(colon + 2).trim();
      if (key.toLowerCase() === 'status') {
        res.status(parseInt(val, 10));
      } else {
        res.setHeader(key, val);
      }
    }

    if (body.length) res.write(body);
  });

  git.stdout.on('end', () => res.end());

  git.stderr.on('data', d => console.error('[git-http-backend]', d.toString().trim()));

  git.on('error', err => {
    console.error('Failed to spawn git http-backend:', err.message);
    if (!res.headersSent) res.status(500).send('Git backend error\n');
  });
});

module.exports = router;
