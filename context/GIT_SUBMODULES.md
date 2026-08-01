# Git Submodules Workflow

## Overview

The `draftly-ai` repository is a **parent repo** that tracks pointers to two independent submodule repos.

| Repo | Path | Remote |
|------|------|--------|
| `draftly-ai` (parent) | `/` | (add when ready) |
| Agent backend | `agent/` | `https://github.com/TheGreatBonnie/draftly-ai-agent-backend.git` |
| Frontend | `frontend/` | `https://github.com/TheGreatBonnie/draftly-ai-agent-frontend.git` |

## Core Concept

The parent repo does **not** store the submodules' file contents. For each submodule it stores:

- A `.gitmodules` file listing the submodule's URL and path.
- A **commit pointer** — the exact commit the parent is pinned to.

Each submodule keeps its own `.git`, history, and remote. Pushing to the parent only updates the pointer, never the submodules' code.

```bash
# Check current pointers
git submodule status
```

A `+` prefix means the submodule isn't checked out yet; a space means it's at the recorded commit; ` M` means the submodule working tree has changes.

## Daily Workflow: Change Inside a Submodule

1. **Commit** inside the submodule:

   ```bash
   git -C agent add .
   git -C agent commit -m "feat: add feature"
   ```

2. **Push** the submodule repo:

   ```bash
   git -C agent push origin master
   # frontend uses: git -C frontend push origin main
   ```

3. **Bump the parent pointer** and commit:

   ```bash
   git add agent
   git commit -m "Update agent submodule to <sha>"
   ```

Repeat for every submodule that changed.

## Adding Content Into a Submodule

For files that belong to a submodule (e.g. `tests/`, `infrastructure/`, `scripts/`, `.github/`):

1. Move the folder into the submodule path:

   ```bash
   mv <folder> agent/
   ```

2. Stage, commit, and push in the submodule:

   ```bash
   git -C agent add <folder>
   git -C agent commit -m "Add <folder>"
   git -C agent push origin master
   ```

3. Bump the parent pointer (see above).

Before committing, scan for secrets:

```bash
grep -rl -iE "(BEGIN.*PRIVATE KEY|api[_-]?key|secret|password)" <folder>
```

## Cloning the Parent Repo Fresh

Submodules are **not** cloned automatically:

```bash
git clone <parent-url>
git submodule update --init --recursive
```

The `--recursive` flag handles nested submodules if any are added later.

## Updating Submodules to Latest

To advance all submodules to the latest commit on their tracked branches:

```bash
git submodule update --remote agent frontend
git add agent frontend
git commit -m "Update submodules to latest"
```

To pull the newest submodule code after others have pushed, run this inside each submodule:

```bash
git -C agent pull origin master
```

## Status Cheat Sheet

| Command | Meaning |
|---------|---------|
| `git submodule status` | Pointers vs. checked-out state |
| `git status` (parent) | `M agent` = pointer moved vs. index |
| `git -C agent status` | Actual working tree of the submodule |

## Troubleshooting

| Issue | Fix |
|-------|-----|
| `git submodule add` fails — directory not empty | Move/delete the existing directory, then add |
| Submodule on `detached HEAD` after clone | `git -C agent checkout master` (or `main`) |
| Phantom ` M .gitignore` with no diff | `git -C agent checkout -- .gitignore` |
| Missing `.env` / `node_modules` after re-clone | These are gitignored — restore manually from backup or reinstall |
| Submodule content missing after `git clone` | Run `git submodule update --init --recursive` |
