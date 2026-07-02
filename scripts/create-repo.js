#!/usr/bin/env node
// Usage: node scripts/create-repo.js <repo-name>
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const name = process.argv[2];
if (!name) {
  console.error('Usage: node scripts/create-repo.js <repo-name>');
  process.exit(1);
}

// Reject names that could escape the repos directory
if (!/^[a-zA-Z0-9_.-]+$/.test(name) || name.includes('..')) {
  console.error('Repo name may only contain letters, numbers, hyphens, underscores, and dots.');
  process.exit(1);
}

const reposDir = path.join(__dirname, '..', 'repos');
const repoPath = path.join(reposDir, `${name}.git`);

if (fs.existsSync(repoPath)) {
  console.error(`Repo already exists: ${repoPath}`);
  process.exit(1);
}

// execFileSync with an array — no shell involved, so the repo name is never interpreted
execFileSync('git', ['init', '--bare', repoPath]);

// Allow pushes over HTTP (git-http-backend checks this config flag)
execFileSync('git', ['config', 'http.receivepack', 'true'], { cwd: repoPath });

console.log(`Created bare repo: ${repoPath}`);
console.log(`Clone URL: http://localhost:3000/repos/${name}.git`);
