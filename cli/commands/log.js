'use strict';
const { requireRoot, paths, readHead, readCommit } = require('../store');

module.exports = function log() {
  const root = requireRoot();
  const p    = paths(root);

  let hash = readHead(p);
  if (!hash) {
    console.log('No commits yet.');
    return;
  }

  while (hash) {
    const commit = readCommit(p, hash);
    if (!commit) break;

    console.log(`\x1b[33mcommit ${hash}\x1b[0m`);
    console.log(`Date:    ${commit.timestamp}`);
    console.log(`\n    ${commit.message}\n`);

    hash = commit.parent;
  }
};
