'use strict';
const fs = require('fs');
const path = require('path');
const { requireRoot, paths, readIndex, readHead, readCommit, hashContent } = require('../store');

function collectFiles(dir, root) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel  = path.relative(root, full);
    if (rel.startsWith('.codenest')) continue;
    if (entry.isDirectory()) results.push(...collectFiles(full, root));
    else results.push(rel);
  }
  return results;
}

module.exports = function status() {
  const root  = requireRoot();
  const p     = paths(root);
  const index = readIndex(p);

  // Last committed snapshot
  const headHash = readHead(p);
  const committed = headHash ? (readCommit(p, headHash)?.files ?? {}) : {};

  // Staged = in index but different from last commit
  const staged = [];
  for (const [file, hash] of Object.entries(index)) {
    if (committed[file] !== hash) staged.push(file);
  }

  // Unstaged = on disk but different from index
  const unstaged = [];
  for (const rel of collectFiles(root, root)) {
    const full    = path.join(root, rel);
    const content = fs.readFileSync(full);
    const hash    = hashContent(content);
    if (index[rel] === undefined && committed[rel] === undefined) {
      unstaged.push({ file: rel, state: 'untracked' });
    } else if (index[rel] !== hash) {
      unstaged.push({ file: rel, state: 'modified' });
    }
  }

  if (!staged.length && !unstaged.length) {
    console.log('Nothing to commit, working tree clean.');
    return;
  }

  if (staged.length) {
    console.log('\nChanges staged for commit:');
    staged.forEach(f => console.log(`  \x1b[32m+ ${f}\x1b[0m`));
  }

  if (unstaged.length) {
    console.log('\nChanges not staged / untracked:');
    unstaged.forEach(({ file, state }) =>
      console.log(`  \x1b[31m${state === 'untracked' ? '?' : 'M'} ${file}\x1b[0m`));
  }
  console.log('');
};
