---
name: upgrade
description: Upgrade an existing JHipster application to a newer JHipster version with jhipster upgrade and git, then resolve the merge conflicts. Use when the user asks to upgrade, update or migrate JHipster, or to move a project to the installed generator version.
---

# Upgrade a JHipster application

> The helper `jh.mjs` ships with these skills. If a command below still shows an unexpanded `${…}` placeholder, use the helper command given at session start, or `scripts/jh.mjs` two folders above this file.

`jhipster upgrade` regenerates the application with the old and the new generator on a `jhipster_upgrade` branch, then merges the difference into the current branch. Custom code survives as a normal git merge; conflicts are where the user changed generated code that the new version also changed.

This touches most of the project and can't be undone by the generator. Always do it on a branch, and only after the user has confirmed the exact target version (step 1).

## 1. Know where you start

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/jh.mjs" context
git status --short
git branch --show-current
```

- The project version is `jhipsterVersion` in `.yo-rc.json` (and `generator-jhipster` in `package.json`). The target is the generator that runs the upgrade.
- The working tree must be clean: `jhipster upgrade` refuses local changes. Ask the user to commit or stash them.
- Do not run it on the `jhipster_upgrade` branch.
- From JHipster 7, upgrade to 7.9.4 first; from 7 with blueprints, upgrade is not supported.
- Read the release notes of every major version crossed (https://www.jhipster.tech/releases/) and tell the user about breaking changes that concern their stack: Node and Java versions, removed options, changed defaults.

**Stop here and wait for the user.** Find the exact target version (`npm view generator-jhipster version` for the latest stable, `npm view generator-jhipster versions` for others), then tell the user: the current version, the target version, the breaking changes that concern them, and the steps below. Ask them to confirm that version. Run nothing that changes anything (installing a generator, creating a branch, `jhipster upgrade`) until they answer. "Upgrade to the latest" is not a confirmation of a version you haven't named yet.

## 2. Install the target generator

`jhipster upgrade` upgrades to the version of the `jhipster` that runs it. Install the confirmed target globally:

```bash
npm install -g generator-jhipster@<version>
jhipster --version
```

Check that the installed generator runs on the user's Node (`node --version`; JHipster 9 needs Node 22.18 or later).

## 3. Preview in a separate worktree (optional)

When the user wants to see the size of the upgrade before touching their checkout, run it in a git worktree: a second working folder on its own branch, sharing the same repository.

```bash
git worktree add ../<app>-upgrade-preview -b upgrade-preview
cd ../<app>-upgrade-preview
base=$(git rev-parse HEAD)
jhipster upgrade
git diff --stat "$base"
git diff --name-only --diff-filter=U
```

Report the number of files changed and the conflicts. The user's own folder is untouched while this runs. Then either keep that branch and carry on with steps 5 and 6 there, or throw it away:

```bash
cd -
git worktree remove --force ../<app>-upgrade-preview
git branch -D upgrade-preview
```

The `jhipster_upgrade` branch stays in the repository either way; the next upgrade builds on it, so don't delete it.

## 4. Upgrade on a branch

```bash
git switch -c upgrade-jhipster-<version>
jhipster upgrade
```

Do not pass `--skip-git`: the upgrade is built on git. It ends with `upgraded successfully`, then lists conflicted files if there are any. It deletes `node_modules` and `package-lock.json` so that the next install is clean.

## 5. Resolve conflicts

```bash
git diff --name-only --diff-filter=U
```

For each file:

- generated file the user never changed: take the new version (`git checkout --theirs <file>`);
- file with custom code: keep the custom code and adopt the new generated structure around it; show the user non-obvious choices;
- `package.json` and build files: take the new dependency versions, then re-add the user's own dependencies.

Never resolve by keeping only one side of a file with custom code without telling the user. When all are resolved, `git add` them and commit.

## 6. Verify

Run the install and the tests, and report failures rather than hiding them:

```bash
./npmw install
./mvnw verify          # or ./gradlew test integrationTest
./npmw test
```

Report: from and to versions, conflicts resolved and how, test results, and anything the user still has to decide. The user merges the branch.
