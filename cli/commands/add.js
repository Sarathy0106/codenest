'use strict';
const fs = require('fs');
const path = require('path');
const { requireRoot, paths, readIndex, writeIndex, hashContent, saveObject } = require('../store');

// Recursively collect files, skipping .codenest itself
function collectFiles(dir, root) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel  = path.relative(root, full);
    if (rel.startsWith('.codenest')) continue;   // never track our own metadata
    if (entry.isDirectory()) results.push(...collectFiles(full, root));
    else results.push(rel);
  }
  return results;
}

module.exports = function add(args) {
  if (!args.length) {
    console.error('Usage: codenest add <file|.>');
    process.exit(1);
  }

  const root = requireRoot();
  const p    = paths(root);
  const index = readIndex(p);

  const targets = args[0] === '.'
    ? collectFiles(root, root)
    : args.map(a => path.relative(root, path.resolve(a)));

  for (const rel of targets) {
    const full = path.join(root, rel);
    if (!fs.existsSync(full)) {
      console.warn(`  skipping (not found): ${rel}`);
      continue;
    }
    const content = fs.readFileSync(full);
    const hash    = hashContent(content);
    saveObject(p, hash, content);
    index[rel] = hash;
    console.log(`  staged: ${rel}`);
  }

  writeIndex(p, index);
};
