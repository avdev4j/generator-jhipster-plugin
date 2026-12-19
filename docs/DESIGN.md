# Design

## Goal

Make a coding agent good at JHipster: create an application from a model, change the model of an existing application without breaking custom code, and upgrade. The agent already has a shell, the file system and git, so the plugin teaches it to use the `jhipster` CLI rather than giving it a second interface to the same thing.

## Choices

| Choice | Why |
| :- | :- |
| **CLI first.** Skills run `jhipster` commands in the agent's shell. | The generator already covers the JDL life cycle (`jdl`, `--json-only`, `entities`, `export-jdl`, `upgrade`) and describes itself (`describe --json`). The agent can chain it with `git diff` and the build, which a server-side tool cannot. |
| **Skills, not tool schemas.** | A skill costs only its description until it is used; its body, then its references, load when needed. Tool schemas cost context in every session, JHipster or not. |
| **Never invent a flag.** Skills point to `jhipster describe --config <name>` and `--help`. | The CLI is the single source of options and defaults for the installed version; copied docs go stale. |
| **A setup skill.** `jh.mjs context` checks Node, finds the generator the project uses, and summarises the project. | Other skills refer to it instead of re-deriving the environment. |
| **A SessionStart hook instead of a router skill.** | In a JHipster project, a few lines tell the agent what the app is and which skill fits. Outside one, it prints nothing. The project's own CLAUDE.md or AGENTS.md keeps precedence. |
| **Deterministic guards.** Hooks deny hand edits of `.jhipster/*.json` and of an existing application `.yo-rc.json` (new files and deployment folder configs are allowed), and a full `jhipster jdl` on a project with entities. | These are the expensive mistakes, and a hook does not depend on the model remembering a rule. Each has an explicit escape for the user. |
| **The user approves deletions.** `remove` only previews without `--yes`, and `apply` stops before removing fields without `--allow-removals`. The shell hook then asks the user to approve either command (Claude Code and Cursor; Codex doesn't support approval prompts from hooks yet, so there the flags and the skills' hard stops are the safeguard). | In a real session an agent chained preview, removal and an unrequested migration in one turn. A flag alone doesn't stop an agent that decides to add it: the approval prompt does. |
| **JDL checked on write.** A PostToolUse hook runs the generator's own JDL importer in-process. | Errors come back in well under a second, before any generation. |
| **Selective apply.** `jh.mjs apply` runs `jdl --json-only`, restores unchanged entity files, then `entities <changed>`; `--dry-run` does it in a throwaway copy. | `jhipster jdl` on a full model regenerates every entity with `--force`. |
| **Portable skills.** `SKILL.md` folders follow the open skills format. | Other agents that read skills can use the same folder; only manifests and hooks are host-specific. |
| **One helper, many hosts.** Hook handlers return a neutral result (`context`, `deny`, `block`) that `formatOutput` writes in each host's schema (`--format claude` or `cursor`); input readers accept each host's fields (Codex's `apply_patch` patch text, Cursor's `beforeShellExecution`). | Adding an agent is a manifest plus, at most, an output format, not new logic. |
| **An installer for agents without a usable plugin system.** `scripts/install.mjs` copies the helper to a stable home and the skills, prefixed `jhipster-`, into each agent's skills folder. | The shared `.agents/skills` folder is read by most agents; the prefix avoids clashes with other skills named `setup` or `jdl`. |

## Threat model

The plugin runs on the user's machine, in an agent session, with the user's rights. What it protects, and what it does not:

| | |
| :- | :- |
| **What the guards are for** | An agent that cooperates but makes mistakes: a hand edit of `.jhipster/*.json`, a full `jhipster jdl` that overwrites custom code, a removal chained after a preview without asking. Each guard turns such a mistake into a refusal with the right command to run instead. |
| **What they are not** | A sandbox. An agent that sets out to get around them can: it has a shell, and the guards read commands and files it controls. A hostile agent, or a user who asks the agent to bypass a guard, is out of scope. The agent's own permission system and the user's review of its commands are the boundary there. |
| **Untrusted input** | The project. A cloned repository can contain anything, so the hooks, which run without the user's approval, must not trust it: they don't run code from it, and they don't pass its text to the agent as anything but data. A finding there is a vulnerability, to report privately as `SECURITY.md` describes. |
| **Commands the user approves** | `jh.mjs validate`, `apply` and `export` use the project's own generator, as `jhipster` does. They run as normal agent commands, which the user sees and can refuse. |
| **The user's escapes** | `JHIPSTER_AGENT_ALLOW_CONFIG_EDITS=1` and `JHIPSTER_AGENT_FULL=1` turn a guard off. The shell guard refuses a command that sets the first itself; the second is visible in the command the user approves. |
| **Supply chain** | Installs follow the repository. A change merged to `main` reaches every user who installs from it, so `main` and release tags must be protected ([CI.md](CI.md)), and users who want only reviewed releases pin a tag. |

When a guard misses a form of command, the fix is welcome, but the design aims for checks that fail closed or look at the result (files changed, entities overwritten) rather than an ever longer list of command patterns.

## Components

```
.claude-plugin/plugin.json        manifest (plugin name: jhipster)
.claude-plugin/marketplace.json   lets users add this repository as a marketplace (also read by Codex and Copilot CLI)
.codex-plugin/, .cursor-plugin/, .antigravity-plugin/   the same plugin for those agents
hooks/cursor-hooks.json           the hooks in Cursor's schema
scripts/install.mjs               installer for agents without a usable plugin system
skills/setup                      environment and project check
skills/new-app                    create an application from JDL
skills/jdl                        write and check JDL (+ references: jdl-reference.md, example.jdl, microservices.md/.jdl)
skills/entities                   change the model of an existing application (+ references/migrations.md)
skills/deploy                     Docker Compose, Kubernetes and CI/CD files without prompts
skills/upgrade                    jhipster upgrade with git, conflict resolution
hooks/hooks.json                  SessionStart, PreToolUse (Edit|Write|MultiEdit, Bash), PostToolUse (*.jdl)
scripts/jh.mjs                    helper CLI: context, validate, apply [--dry-run], export, files, hook <name>
```

`jh.mjs` resolves generator-jhipster like the global `jhipster` binary does: the project's `node_modules` first, then the `jhipster` on `PATH` (`JHIPSTER_AGENT_GENERATOR` forces one). It runs it with `node <bin>`, no shell, `CI=true` and stdin closed, so a prompt fails at once instead of hanging.

## Upstream

Each workaround below belongs in generator-jhipster. When it lands there, the plugin calls the generator and drops its own code.

| Workaround in this plugin | Generator change that would replace it |
| :- | :- |
| `apply --dry-run` copies the project to a temp folder | A preview that writes nothing (`--dry-run` still writes in some versions) |
| `apply` diffs `.jhipster/` and runs `entities <changed>` | `jhipster jdl` regenerating only the entities the JDL changes |
| `apply` strips `application`/`deployment` blocks | An option to apply only the entities of a full exported model; and a warning for entities no application lists, which are silently dropped today ([generator-jhipster#36801](https://github.com/jhipster/generator-jhipster/issues/36801)) |
| Output parsed from `create`/`force` lines | A JSON result for a run: files written, entities, warnings |
| `validate` declares existing entities as stubs; checks field types and reserved names | A `jhipster jdl --validate` that knows the project, with field types and reserved names checked by the importer |
| `export` strips `jwtSecretKey` and other secrets from the exported JDL | `jhipster export-jdl` leaving secrets out by default |
| `files <Entity>` and `remove <Entity>` delete an entity's files and shared references | A `jhipster entity <Name> --remove` |
| `apply` lists the fields and relationships a JDL removes, and stops before removing any | A model diff in `jhipster jdl` output, and a confirmation before dropping fields |
| The SessionStart summary | An `AGENTS.md` generated into every application |

## Next

- Skills for `deployment`/`docker-compose`/`kubernetes` and `ci-cd`.
- Measure with the JHipster MCP evaluation suite against the plugin alone, compare with the MCP server baseline, and tune descriptions.
- Verify the Copilot CLI and Cursor hooks in live sessions, and add Antigravity hooks once its hook input format is documented.
- When JHipster Online serves an MCP endpoint, declare it in `.mcp.json` for what only a service can do (shared models, generating into a GitHub repository).
