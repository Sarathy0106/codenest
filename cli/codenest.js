#!/usr/bin/env node
'use strict';

const [,, command, ...args] = process.argv;

const commands = {
  init:   () => require('./commands/init')(),
  add:    () => require('./commands/add')(args),
  commit: () => require('./commands/commit')(args),
  status: () => require('./commands/status')(),
  log:    () => require('./commands/log')(),
  push:   () => require('./commands/push')(args),
  remote: () => require('./commands/remote')(args),
  login:  () => require('./commands/login')(args),
  branch: () => require('./commands/branch')(args),
  switch: () => require('./commands/switch')(args),
};

if (!command || !commands[command]) {
  console.log(`
  codenest <command>

  Commands:
    init              Initialize a new codenest repo
    add <file|.>      Stage a file (or all files with .)
    commit -m "msg"   Save a snapshot with a message
    status            Show staged / unstaged changes
    log               Show commit history
    remote add <n> <url>  Add a remote
    push [remote]         Push commits to remote (default: origin)
    login <user> <pass>   Log in and save token
    branch [name]         List branches or create one
    switch <name>         Switch to a branch
  `);
  process.exit(command ? 1 : 0);
}

commands[command]();
