---
name: setup
description: Check that Node.js and the JHipster generator are installed and report the JHipster project in this folder. Use first when the jhipster command is missing, fails to start, or before any other JHipster skill in a new environment.
allowed-tools: Read, Glob, Bash(node --version), Bash(jhipster --version), Bash(jhipster info*)
---

# JHipster setup

> The helper `jh.mjs` ships with these skills. If a command below still shows an unexpanded `${…}` placeholder, use the helper command given at session start, or `scripts/jh.mjs` two folders above this file.

Run the plugin's context check. It reads files only and starts no generator:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/jh.mjs" context
```

It prints the Node version, the `generator-jhipster` it found (the project's own `node_modules` first, then the `jhipster` on `PATH`), and, inside a project, the app's name, stack, version and entities. Use `--json` for a machine-readable answer.

## Fix what is missing

| Finding | Fix |
| :- | :- |
| Node older than 22 | Ask the user to install Node 22 or 24 (JHipster 9 needs `^22.18.0` or `>=24.11.0`). Do not install Node yourself. |
| `generator-jhipster: NOT FOUND` | `npm install -g generator-jhipster` installs the latest stable. Confirm with the user first when the project pins another version: install that exact version instead (`npm install -g generator-jhipster@<version>`). |
| Project version differs from the generator | Not an error. Generating with a newer generator silently upgrades the files it touches. Tell the user, and use the `upgrade` skill to move versions on purpose. |
| Not inside a project | Fine for creating an app: use the `new-app` skill. |

Then run `jhipster --version` to confirm the CLI starts.

## Rules that hold for every JHipster skill

- **Never invent an option.** The CLI describes itself: `jhipster describe` lists the generators, `jhipster describe <generator>` its options and `.yo-rc.json` keys, `jhipster describe --config <name>` which generator declares a key and its allowed values, `jhipster <command> --help` the flags. Check there before using any flag or config value.
- **Never run jhipster interactively.** The agent's shell has no terminal: pass every answer as a flag or in JDL, and use `--force` for generator runs.
- **Never edit `.jhipster/*.json` or `.yo-rc.json` by hand.** The generator owns them; change the JDL or pass options instead. A hook enforces this.
- **Keep git as the safety net.** Before a generator run on an existing project, check `git status`; if there are uncommitted changes, tell the user and suggest committing first so the generator's changes can be reviewed and reverted.
