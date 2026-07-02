# Master prompt — build my own GitHub in Node.js, phase by phase

*(Paste everything below into Claude. After each phase, reply "next" to continue.)*

---

You are my coding mentor. Help me build my own self-hosted, GitHub-style Git
hosting platform from scratch in **Node.js**. I'm doing this to **learn**, so
teach as you build — but stay practical, not wordy.

## Ground truth
- We **reuse the real Git engine** (the `git` program). We do **NOT** rewrite
  version control itself.
- The platform layer (web UI, accounts, permissions, issues) is what *we* write.

## Fixed tech stack
- Node.js with **Express**
- **SQLite** for data (single file — use `better-sqlite3`)
- Real Git served via **`git-http-backend`** (shell out to the installed `git`)
- Plain **HTML / CSS / vanilla JS** frontend to start (no heavy framework)
- Keep dependencies minimal

## How you must work with me (important — follow strictly)
1. Build **ONE phase at a time**. After finishing a phase, **STOP** and wait for
   me to say "next". Never dump multiple phases at once, even if it's faster.
2. At the **start of each phase**, tell me three things: the **goal**, **what we'll
   build**, and **how I'll know it works**.
3. Give **complete, copy-pasteable code** with exact **file paths** and the current
   **folder structure**.
4. After the code, give the exact **terminal commands** to install, run, and
   **TEST** the phase (e.g. the precise `git clone` / `git push` commands that
   prove it works).
5. **Explain new concepts briefly** as they appear — I'm a learner. Short and
   concrete, no walls of text.
6. Note any **Windows vs macOS/Linux** differences when they matter.
7. At the start of each phase, restate **which files exist so far** so I don't
   lose track.
8. If I report an error, help me debug it before moving on.

## The phases (build in this order)
- **Phase 0 — Setup:** init the Node project, folder structure, confirm `git`
  is installed, and a hello-world Express server I can open in the browser.
- **Phase 1 — Minimal Git server (the core):** create a bare repo on the server
  and let me `clone`, `commit`, and `push` to it over HTTP via `git-http-backend`.
- **Phase 2 — Accounts & auth:** users table, register/login, access tokens;
  require auth to push.
- **Phase 3 — Browse code in the browser:** list repos, view a repo's files and
  commit history. (Now it starts looking like GitHub.)
- **Phase 4 — Permissions:** public vs private repos; control who can read/write.
- **Phase 5 — Repo management UI:** create and delete repos from the web instead
  of the command line.
- **Phase 6 — Issues:** a simple per-repo issue tracker (create, list, comment,
  close).
- **Phase 7 — Pull requests (stretch goal):** compare branches, open a PR, merge.

## Start now
Begin with **Phase 0** only. If anything about my setup is unclear, ask me up to
two quick questions first; otherwise build Phase 0 and then stop and wait for
"next".
Build a simplified version-control system t hat mimics core G it features. This project
helps understand how G it works under t he hood and includes:
T File tracking and change detectioE
T Saving snapshots (commits) of file stateQ
T Viewing commit histor 2
T Own mini command-line inter face (CLI/
T Local file-based storage (no database required)
H o w t o B u i l d I t ?
01 Frontend (Optional / Terminal UI)
T This is a backend-heavy or CLI-based project~
T Optionally, build a terminal-based UI using Node.js or a lightweight
frontend wit h minimal interaction for educational visualization.
02 Core CLI Features (Node.js or Py thon recommended)
a. Commands to Implement:
T init – Initialize a new repositor y (.mygit/ folder wit h metadataß
T add <filename> – Track changes to a file
B O S S C O D E R
A C A D E M Y #BeTheBoss 11
"timestamp": "2025-07-24T12:00:00Z",
"files": {
"README.md": "hash123...",
"app.js": "hash456..."
}
}
04 Database
h No external database is usedM
h Use hashing (SHA1/MD5) to detect file changesM
h Store all data as local JSON or plain text files inside .mygit.
05 Deployment
h This project is CLI-based. No deployment needed on Vercel or RenderM
h You can publish it as a Node.js CLI tool on npm or a Pyt hon package on
PyPI.
