'use strict';
const fs = require('fs');
const { findRoot, paths, writeConfig } = require('../store');

module.exports = function init() {
  const cwd = process.cwd();
  if (findRoot(cwd)) { console.log('Already a codenest repository.'); return; }

  const p = paths(cwd);
  fs.mkdirSync(p.objects, { recursive: true });
  fs.mkdirSync(p.commits, { recursive: true });
  fs.mkdirSync(p.refs,    { recursive: true });
  fs.writeFileSync(p.index, '{}');
  // Initialise the main branch ref (empty = no commits yet)
  fs.writeFileSync(require('path').join(p.refs, 'main'), '');
  writeConfig(p, { currentBranch: 'main', remotes: {} });

  console.log(`Initialized empty codenest repository in ${p.cn}`);
  console.log('On branch main');
};
