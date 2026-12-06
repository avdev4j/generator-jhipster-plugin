# Demo: the plugin on a real generated app

[`demo/run-demo.sh`](../demo/run-demo.sh) replays the plugin's helper CLI and hooks on a real JHipster application, from an empty folder to a model change. The output of a real run is recorded in [`demo/trace.txt`](../demo/trace.txt).

## What this is, and what it is not

This is a **scripted replay, not a live agent session**. No model is involved. The script plays the part of the agent: it writes the JDL files, and feeds each hook the JSON input an agent would send (`tool_name`, `tool_input.file_path`, `cwd`), then prints what the hook answers. Everything else is real: the generator is the installed `generator-jhipster`, the application is generated on disk, and the helper (`scripts/jh.mjs`) and the hook handlers are the code the plugin ships.

What it therefore shows is that the plugin's tools behave as the skills describe. It does not show how an agent decides to call them; the skills' wording is tested in a real session (see [AGENTS.md](../AGENTS.md)).

## Run it

Requirements: Node 22+, git, and `generator-jhipster` on the `PATH` (`npm install -g generator-jhipster`). The recorded trace comes from 9.5.0 on Node 22.

```bash
demo/run-demo.sh                  # generates in a new temp folder and prints the trace
DEMO_DIR=/tmp/shop demo/run-demo.sh   # keep the generated app in a folder you choose
demo/run-demo.sh > demo/trace.txt # refresh the recorded trace
```

It takes about 30 seconds and needs no network. Paths, timestamps and random ids are replaced by placeholders (`<demo>`, `<plugin>`, `<timestamp>`) so two runs give the same trace. If you change the plugin's output, refresh the trace in the same commit.

## The scenario

The model files are in [`demo/`](../demo): `app.jdl` (application plus `Category` and `Product`), `add-review.jdl` (the same model plus a `Review` entity) and `broken.jdl` (one invalid field type).

| Step | What the script does | What it shows |
| :- | :- | :- |
| 0 | `session-start` hook and `context` in an empty folder. | The hook stays silent outside a JHipster project; `context` reports the generator found and that there is no project. |
| 1 | Writes `app.jdl`, runs the `validate-jdl` hook and `validate`. | The JDL is checked with the generator's own parser, in-process, before anything is generated. |
| 2 | Same with `broken.jdl` (`price Money`). | The hook returns a `block` with the exact error and the list of valid types, so the agent can fix the file; `validate` exits 1. |
| 3 | `jhipster jdl app.jdl --force --skip-git --skip-install`, then commits the result in git. | A real Spring Boot application is generated (164 files under `src/`). The commit is the baseline for the diffs below. |
| 4 | `session-start` hook and `context` inside the project. | The agent is told the stack, the version, the entities, which skills to use and the helper's path. |
| 5 | `guard-bash` on `jhipster jdl app.jdl --force`, `guard-edit` on `.jhipster/Product.json`. | Both are denied, each with the route to take instead (selective apply, JDL edit). |
| 6 | Writes `model.jdl` (adds `Review` and a relationship to `Product`), validates it, then `apply --dry-run`. | The preview lists the 11 files it would create and the 2 it would modify, and writes nothing to the project: the script counts 0 changed files. |
| 7 | `apply model.jdl`, then a `git diff` against the baseline. | Only `Review` is generated. `Category.java` and `Product.java` are byte-for-byte unchanged, the script checks it. The only existing files modified are `.yo-rc.json` and Liquibase's `master.xml`. |
| 8 | `files Review`. | Lists every file the generator wrote for the entity, so the agent can review them. |
| 9 | `session-start` hook again. | The entity list is now `Category, Product, Review`. |

Behind step 7 is the point of the `entities` skill. `jhipster jdl model.jdl` would have regenerated all three entities with `--force`, overwriting any custom code in `Product` and `Category`. `apply` instead updates `.jhipster/` with `--json-only` and then runs `jhipster entities Review`. The trace shows both commands (`ran: ...`).

## Limits

- The generated application is not built or started: the script passes `--skip-install` and has no frontend (`clientFramework no`) to stay fast and offline. Building is the host's job, outside the plugin.
- Only the Claude Code hook output format is shown. `--format cursor` is covered by the unit and integration tests.
- The scenario does not cover `export`, `upgrade` or the other agents' installers. `docs/INSTALL.md` and the tests do.
