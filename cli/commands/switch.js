'use strict';
const path = require('path');
const fs   = require('fs');
const { requireRoot, paths, currentBranch, readConfig, writeConfig, listBranches } = require('../store');

module.exports = function switchBranch(args) {
  const name = args[0];
  if (!name) { console.error('Usage: codenest switch <branch-name>'); process.exit(1); }

  const root     = requireRoot();
  const p        = paths(root);
  const branches = listBranches(p);

  if (!branches.includes(name)) {
    console.error(`Branch "${name}" does not exist. Create it first with: codenest branch ${name}`);
    process.exit(1);
  }

  const cfg = readConfig(p);
  cfg.currentBranch = name;
  writeConfig(p, cfg);

  console.log(`Switched to branch "${name}"`);
};
