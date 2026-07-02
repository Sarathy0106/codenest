'use strict';
const fs     = require('fs');
const crypto = require('crypto');
const { requireRoot, paths, readIndex, writeIndex,
        readHead, writeBranchHead, currentBranch } = require('../store');

module.exports = function commit(args) {
  const mFlag = args.indexOf('-m');
  if (mFlag < 0 || !args[mFlag + 1]) {
    console.error('Usage: codenest commit -m "your message"');
    process.exit(1);
  }
  const message = args[mFlag + 1];

  const root   = requireRoot();
  const p      = paths(root);
  const index  = readIndex(p);
  const branch = currentBranch(p);

  if (!Object.keys(index).length) {
    console.log('Nothing staged. Use "codenest add" first.');
    return;
  }

  const parent    = readHead(p);
  const timestamp = new Date().toISOString();
  const commitObj = { message, timestamp, parent, branch, files: { ...index } };
  const hash      = crypto.createHash('sha1').update(JSON.stringify(commitObj)).digest('hex');

  fs.writeFileSync(require('path').join(p.commits, `${hash}.json`),
                   JSON.stringify(commitObj, null, 2));

  writeBranchHead(p, branch, hash);
  writeIndex(p, {});

  console.log(`[${branch}] ${hash.slice(0, 7)} ${message}`);
};
