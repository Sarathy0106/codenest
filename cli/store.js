'use strict';
const fs     = require('fs');
const path   = require('path');
const crypto = require('crypto');

function findRoot(start = process.cwd()) {
  let dir = start;
  while (true) {
    if (fs.existsSync(path.join(dir, '.codenest'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

function requireRoot() {
  const root = findRoot();
  if (!root) { console.error('Not a codenest repository. Run "codenest init" first.'); process.exit(1); }
  return root;
}

function paths(root) {
  const cn = path.join(root, '.codenest');
  return {
    cn,
    objects: path.join(cn, 'objects'),
    commits: path.join(cn, 'commits'),
    refs:    path.join(cn, 'refs'),
    index:   path.join(cn, 'index.json'),
    config:  path.join(cn, 'config.json'),
    head:    path.join(cn, 'HEAD'),        // kept for backward compat
  };
}

// --- Branch helpers ---

function currentBranch(p) {
  if (!fs.existsSync(p.config)) return 'main';
  const cfg = JSON.parse(fs.readFileSync(p.config, 'utf8'));
  return cfg.currentBranch || 'main';
}

function readBranchHead(p, branch) {
  const refFile = path.join(p.refs, branch);
  if (fs.existsSync(refFile)) {
    const h = fs.readFileSync(refFile, 'utf8').trim();
    return h || null;
  }
  // Backward compat: fall back to old HEAD file for main
  if (branch === 'main' && fs.existsSync(p.head)) {
    const h = fs.readFileSync(p.head, 'utf8').trim();
    return h || null;
  }
  return null;
}

function writeBranchHead(p, branch, hash) {
  fs.mkdirSync(p.refs, { recursive: true });
  fs.writeFileSync(path.join(p.refs, branch), hash);
}

function listBranches(p) {
  if (!fs.existsSync(p.refs)) return ['main'];
  return fs.readdirSync(p.refs).filter(f => f[0] !== '.');
}

// readHead now reads from the current branch
function readHead(p) {
  return readBranchHead(p, currentBranch(p));
}

// --- Config helpers ---

function readConfig(p) {
  if (!fs.existsSync(p.config)) return {};
  return JSON.parse(fs.readFileSync(p.config, 'utf8'));
}

function writeConfig(p, cfg) {
  fs.writeFileSync(p.config, JSON.stringify(cfg, null, 2));
}

// --- Index, objects, commits ---

function readIndex(p) {
  if (!fs.existsSync(p.index)) return {};
  return JSON.parse(fs.readFileSync(p.index, 'utf8'));
}

function writeIndex(p, index) {
  fs.writeFileSync(p.index, JSON.stringify(index, null, 2));
}

function hashContent(content) {
  return crypto.createHash('sha1').update(content).digest('hex');
}

function saveObject(p, hash, content) {
  const dest = path.join(p.objects, hash);
  if (!fs.existsSync(dest)) fs.writeFileSync(dest, content);
}

function readCommit(p, hash) {
  const f = path.join(p.commits, `${hash}.json`);
  if (!fs.existsSync(f)) return null;
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

module.exports = {
  findRoot, requireRoot, paths,
  currentBranch, readBranchHead, writeBranchHead, listBranches,
  readHead, readConfig, writeConfig,
  readIndex, writeIndex, hashContent, saveObject, readCommit,
};
