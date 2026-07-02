'use strict';
const fs   = require('fs');
const path = require('path');
const { requireRoot, paths, currentBranch, readHead, writeBranchHead, listBranches } = require('../store');

module.exports = function branch(args) {
  const root = requireRoot();
  const p    = paths(root);
  const cur  = currentBranch(p);

  // No args → list branches
  if (!args.length) {
    const branches = listBranches(p);
    branches.forEach(b => console.log(`${b === cur ? '* ' : '  '}${b}`));
    return;
  }

  const name = args[0];
  if (!/^[a-zA-Z0-9_.-]+$/.test(name)) {
    console.error('Branch name may only contain letters, numbers, _ . -');
    process.exit(1);
  }

  const refFile = path.join(p.refs, name);
  if (fs.existsSync(refFile)) {
    console.error(`Branch "${name}" already exists.`);
    process.exit(1);
  }

  // New branch starts at current HEAD (same commit)
  const head = readHead(p) || '';
  writeBranchHead(p, name, head);
  console.log(`Created branch "${name}" from ${cur} (${head.slice(0, 7) || 'no commits yet'})`);
};
