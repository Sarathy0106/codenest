'use strict';
const fs = require('fs');
const path = require('path');
const { requireRoot, paths } = require('../store');

module.exports = function remote(args) {
  const [sub, name, url] = args;
  const root = requireRoot();
  const p    = paths(root);

  const configFile = path.join(p.cn, 'config.json');
  const config = fs.existsSync(configFile)
    ? JSON.parse(fs.readFileSync(configFile, 'utf8'))
    : { remotes: {} };
  config.remotes = config.remotes || {};

  if (sub === 'add') {
    if (!name || !url) {
      console.error('Usage: codenest remote add <name> <url>');
      process.exit(1);
    }
    config.remotes[name] = url;
    fs.writeFileSync(configFile, JSON.stringify(config, null, 2));
    console.log(`Remote "${name}" → ${url}`);

  } else if (!sub || sub === 'list') {
    const entries = Object.entries(config.remotes);
    if (!entries.length) console.log('No remotes configured.');
    else entries.forEach(([n, u]) => console.log(`  ${n}  ${u}`));

  } else {
    console.error('Usage: codenest remote add <name> <url>');
    process.exit(1);
  }
};
