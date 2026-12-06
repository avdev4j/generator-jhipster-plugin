# JHipster plugin for coding agents

Skills and hooks that teach a coding agent to drive the [JHipster](https://www.jhipster.tech) generator: create an application from JDL, change entities without regenerating the rest of the app, upgrade JHipster, and keep generator-owned files safe.

The plugin uses your own `jhipster` CLI from the agent's shell. It adds no server and no dependency.

> Status: early (0.1.0). Tested with generator-jhipster 9.5.0 on Node 22 and 24.

## What it does

| | |
| :- | :- |
| `/jhipster:setup` | Checks Node and generator-jhipster, and summarises the project in the current folder. |
| `/jhipster:new-app` | Writes an `app.jdl` with you, checks it, and generates the application. |
| `/jhipster:jdl` | Writes and fixes JDL, with a reference of fields, validations, relationships and options. |
| `/jhipster:entities` | Changes the model of an existing app: export, edit, preview, then regenerate only the entities that changed. |
| `/jhipster:upgrade` | Upgrades to a newer JHipster with `jhipster upgrade` and git, and resolves conflicts with you. |

The agent picks these skills on its own from your request; the slash commands are there when you want one explicitly.

Hooks, active in every session:

- **Session start**: in a JHipster project, tells the agent the app's stack, version and entities, and which skill to use. Silent elsewhere.
- **Protected files**: hand edits of `.jhipster/*.json` and `.yo-rc.json` are refused, with the JDL route to take instead. Set `JHIPSTER_AGENT_ALLOW_CONFIG_EDITS=1` to allow them.
- **No accidental full regeneration**: `jhipster jdl` on a project that has entities is refused, because it would overwrite every entity in the file; the agent is pointed to the selective apply. Prefix a command with `JHIPSTER_AGENT_FULL=1` to run it anyway.
- **JDL check on write**: every `.jdl` file the agent writes is checked with the generator's own parser, and errors go straight back to the agent.

## Install

Requirements: Node 22 or later, and generator-jhipster (`npm install -g generator-jhipster`) or a JHipster project with its own `node_modules`.

In Claude Code:

```
/plugin marketplace add avdev4j/generator-jhipster-plugin
/plugin install jhipster@jhipster-plugins
```

To try a local checkout: `claude --plugin-dir /path/to/generator-jhipster-plugin`.

## The helper CLI

Skills and hooks call `scripts/jh.mjs`. You can run it too:

```bash
node scripts/jh.mjs context                       # environment and project summary
node scripts/jh.mjs validate model.jdl            # check JDL in under a second
node scripts/jh.mjs apply model.jdl --dry-run     # list the files a model change would touch
node scripts/jh.mjs apply model.jdl               # apply it, regenerating only changed entities
```

Add `--json` for machine-readable output.

## How it works

See [docs/DESIGN.md](docs/DESIGN.md) for the choices behind the plugin and the generator changes that would let it drop its workarounds. Contributors and coding agents: see [AGENTS.md](AGENTS.md).

## License

[Apache-2.0](LICENSE)
