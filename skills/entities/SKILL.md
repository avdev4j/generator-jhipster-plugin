---
name: entities
description: Add, change or remove entities, fields, enums and relationships in an existing JHipster application, through JDL, regenerating only the entities that change. Use for any data model change in a project that has a .yo-rc.json.
argument-hint: "[the model change]"
---

# Change the entities of a JHipster application

> The helper `jh.mjs` ships with these skills. If a command below still shows an unexpanded `${…}` placeholder, use the helper command given at session start, or `scripts/jh.mjs` two folders above this file.

The model lives in `.jhipster/*.json`, written by the generator from JDL. A change goes: export the model to JDL, edit the JDL, check it, preview, apply. The apply step regenerates only the entities whose definition changed, so custom code in the others is not touched.

## 1. Start from a clean tree

```bash
git status --short
```

If there are uncommitted changes, tell the user and suggest committing first: the generator overwrites files with `--force`, and git is how they review and revert its changes.

## 2. Export the current model

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/jh.mjs" export model.jdl
```

It writes the whole model (application block, entities, relationships, options) without secrets such as `jwtSecretKey`. Always start from this export, even when the user hands you a JDL file: such a file is often older than the model, and applying it would drop what was added since. Bring the user's change into `model.jdl` instead.

## 3. Edit the JDL

Make the requested change in `model.jdl` with your file edit tool, following the `jdl` skill (avoid `sed -i`: its options differ between Linux and macOS). Keep everything else as exported. In particular:

- keep the `@ChangelogDate` annotations: they name the existing Liquibase changelogs;
- add a new entity to the application's `entities` list, or the list must be `*`;
- to rename an entity, field or relationship, tell the user first: JHipster sees a removal plus an addition, and the database migration and custom code need manual work.

A hook checks the file after each edit. You can run the check yourself:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/jh.mjs" validate model.jdl
```

## 4. Preview

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/jh.mjs" apply model.jdl --dry-run
```

It applies the JDL in a temporary copy and lists the files that would be created, modified or deleted; nothing in the project changes. It starts with `model changes`, one line per entity: `+` added, `-` removed, `~` changed fields, relationships and options. Any `-` line the user did not ask for means the JDL is out of date: go back to step 2. Then check the file list against the request: a change to one entity should touch that entity and the ones on the other side of its changed relationships, plus shared files such as `CacheConfiguration.java`, `master.xml`, the navbar and i18n files. If the list is much larger, stop and find out why before applying.

## 5. Apply

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/jh.mjs" apply model.jdl
```

It regenerates only the changed entities (`jhipster jdl --json-only`, then `jhipster entities <changed...>`). If the JDL removes a field or relationship, it stops before writing anything and lists them. **Hard stop:** show the user those removals and their data impact, end your turn and wait. Add `--allow-removals` only after their explicit yes to that list. The application block is not applied (application options are changed with `jhipster --<option>`). A hook stops a plain `jhipster jdl` on a project with entities, because it would regenerate every entity in the file.

When the project sets `incrementalChangelog`, the command applies in one `jhipster jdl` run, so that JHipster can write the incremental Liquibase changelog; that run regenerates every entity in the JDL, so review the diff with extra care.

## 6. Review and finish

```bash
git status --short
git diff --stat
```

- Look for custom code the regeneration overwrote in the changed entities (`git diff` on their `Resource`, `Service` and component files) and restore it with the user's agreement.
- Database: with `incrementalChangelog` off (the default), JHipster rewrites the initial changelog, so a database with data needs a hand-written changeset. For a project with real data, suggest turning `incrementalChangelog` on. With it on, read the new changesets: a new required column, a removed field or a rename can fail or lose data. See [references/migrations.md](references/migrations.md).
- Delete `model.jdl` or keep it, as the user prefers. The export has no secrets; a hook warns if a `.jdl` file gets one.
- Suggest compiling and running the entity's tests (`./mvnw test -Dtest='<Entity>*'`); run them only if the user asks.

## Removing an entity

JDL never deletes an entity; the helper does the mechanical part, in two calls with the user in between.

1. Preview. Without `--yes` the command changes nothing:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/jh.mjs" remove <Name>
   ```

   If other entities have relationships to it, it says so and stops: removing those relationships is part of the removal, so it goes into the same question to the user.
2. **Hard stop.** Show the user the files it would delete, the shared files it would edit, any relationships that must go, and the data impact (the table and its data stay in existing databases). End your turn and wait for an explicit yes. A request to remove the entity is not a yes to this list.
3. After that yes only: remove the relationships if any (export, edit, apply with `--allow-removals`), then `jh.mjs remove <Name> --yes`. The agent may ask the user to approve each of these commands.
4. Edit the places it lists as still mentioning the entity (routes, menu, `global.json` translations in every language) with your file edit tool, removing the whole route, menu entry or translation.

Then stop and report. Don't run builds or tests, and don't write a Liquibase changeset to drop the table, unless the user asks: offer them instead (see [references/migrations.md](references/migrations.md)).
