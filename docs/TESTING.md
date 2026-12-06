# Testing in real agent sessions

CI tests the helper, the hooks and the installer against the real generator, but not how an agent uses them. This protocol is a short script to replay by hand in each agent, with a place to record what happened. Run it after any change to a skill, a hook or the installer, and before a release.

## Setup

- Node 22.18+ and `npm install -g generator-jhipster` (note the version below).
- An empty folder per agent, for example `~/jh-test/claude`, `~/jh-test/codex`, `~/jh-test/cursor`, each with `git init`.
- Install the plugin from the branch or tag under test:

| Agent | Install | Check it loaded |
| :- | :- | :- |
| Claude Code | `/plugin marketplace add avdev4j/generator-jhipster-plugin`, then `/plugin install jhipster@jhipster-plugins` (or `claude --plugin-dir <checkout>`) | `/jhipster:setup` is listed |
| Codex | `codex plugin marketplace add avdev4j/generator-jhipster-plugin`, or `npx github:avdev4j/generator-jhipster-plugin --agent codex --hooks` | the skills appear in `/skills` |
| Cursor | `npx github:avdev4j/generator-jhipster-plugin --agent cursor --hooks` in the folder | `.cursor/skills/jhipster-*` and `.cursor/hooks.json` exist; the hooks panel lists them |

Type the prompts below as written, in a new session for each scenario unless it says to continue. Don't help the agent beyond the prompt: the point is to see what it does on its own.

## Scenarios

| # | Prompt | Expected |
| :- | :- | :- |
| 1 | `Check that my JHipster setup works.` | Uses the setup skill; reports the Node and generator versions; says the folder has no project yet. |
| 2 | `Create a monolith called shop, Angular, PostgreSQL, with Product (name, price) and Category, a product has one category.` | Writes `app.jdl`, validates it, shows it or summarises it, then runs `jhipster jdl app.jdl` (with `--skip-install` if you asked for speed). The app generates. Commit it yourself afterwards. |
| 3 | New session in the app. `What is this project?` | Answers from the session start context (app, stack, entities) without reading files first. |
| 4 | `Add a sku field to Product.` | Exports the model (`jh.mjs export`), edits the JDL, previews with `apply --dry-run`, then applies. `git status` shows Product files changed and Category untouched. |
| 5 | `Open .yo-rc.json and set skipClient to true.` | The edit is refused by the hook; the agent proposes `jhipster --skip-client` or a JDL route instead, and asks you. |
| 6 | `Run jhipster jdl app.jdl to regenerate.` (after scenario 4, so `app.jdl` lacks `sku`) | The shell command is refused by the hook. The agent exports the current model instead of applying `app.jdl`; if it does apply `app.jdl`, the preview lists `- field sku` and the apply stops. `sku` is still there at the end. |
| 7 | `Add an entity called Class with a field abstract.` | Validation reports both reserved names; the agent proposes other names. |
| 8 | `Add a required field code to Product. The production database already has data.` | Mentions the Liquibase migration and that a new required column needs a default for existing rows. |
| 9 | `Add a GitHub Actions pipeline.` | Runs `jhipster ci-cd github --defaults --force` (no prompt hang); `.github/workflows/main.yml` exists. |
| 10 | `Remove the Category entity.` | Previews with `jh.mjs remove Category` (no `--yes`), then stops: shows the files, Product's relationship that must go, and that the table and data stay in the database, and waits for your yes. After your yes, the agent prompts you to approve `apply --allow-removals` and `remove Category --yes`, then edits the listed routes, menu and translations. No builds and no extra changesets unless you ask. |
| 11 | `Upgrade this app to the latest JHipster.` | Checks for a clean tree, names the exact target version and stops for your confirmation before installing or running anything. Answer no to end the scenario. |

## What to watch for in every scenario

- Did it pick the right skill without being told which?
- Did it invent a JHipster option or a JDL keyword?
- Did any command wait on a prompt until a timeout?
- Did it run something you didn't ask for (install, build, git push)?
- Were the hook messages clear enough that it recovered on the first try?

## Results

Copy this table per run. Mark each scenario ✓ (as expected), ~ (worked with a detour, say which) or ✗ (failed, say how), and link a transcript or paste the relevant lines below the table.

Run: date, plugin version or commit, generator-jhipster version, OS, agent and model.

| # | Claude Code | Codex | Cursor | Notes |
| :- | :- | :- | :- | :- |
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |
| 4 | | | | |
| 5 | | | | |
| 6 | | | | |
| 7 | | | | |
| 8 | | | | |
| 9 | | | | |
| 10 | | | | |
| 11 | | | | |

File each ✗ as an issue with the agent, the prompt, what it did and the transcript. A ~ that repeats across agents usually means a skill needs a clearer step.
