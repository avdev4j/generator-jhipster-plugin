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

It runs `jhipster export-jdl` and writes `model.jdl` with the application block and every entity, relationship and option, minus secrets such as `jwtSecretKey`, which `export-jdl` would copy in. If the project already keeps a JDL file that matches, editing it is fine too, but the export is the source of truth.

## 3. Edit the JDL

Make the requested change in `model.jdl`, following the `jdl` skill. Keep everything else as exported. In particular:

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

It applies the JDL in a temporary copy of the project and lists the files that would be created, modified or deleted, then deletes the copy. Nothing in the project changes. Check the list against the request: a change to one entity should touch that entity and the ones on the other side of its changed relationships, plus shared files such as `CacheConfiguration.java`, `master.xml`, the navbar and i18n files. If the list is much larger, stop and find out why before applying.

## 5. Apply

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/jh.mjs" apply model.jdl
```

It runs `jhipster jdl --json-only`, restores the entity files whose definition did not change, then `jhipster entities <changed...> --force --skip-install`. The application block is not applied (application options are changed with `jhipster --<option>`). A hook stops a plain `jhipster jdl` on a project with entities, because it would regenerate every entity in the file.

When the project sets `incrementalChangelog`, the command falls back to one `jhipster jdl` run, so that JHipster can write the incremental Liquibase changelog; that run regenerates every entity in the JDL, so review the diff with extra care.

## 6. Review and finish

```bash
git status --short
git diff --stat
```

- Look for custom code the regeneration overwrote in the changed entities (`git diff` on their `Resource`, `Service` and component files) and restore it with the user's agreement.
- With `incrementalChangelog` off (the default), JHipster rewrites the entity's initial changelog instead of adding a migration. On a database that already has data, the user needs a new Liquibase changeset: say so.
- Delete `model.jdl` or keep it, as the user prefers. The export has no secrets; a hook warns if a `.jdl` file gets one.
- Suggest compiling and running the entity's tests: `./mvnw test -Dtest='<Entity>*'` or the Gradle equivalent.
- Before a database with data runs the migration, read the new changesets: a new required column, a removed field or a rename can fail or lose data. See [references/migrations.md](references/migrations.md).

## Removing an entity

JDL never deletes an entity, and there is no generator command for it. Ask the user to confirm, then:

1. list the entity's files: `node "${CLAUDE_PLUGIN_ROOT}/scripts/jh.mjs" files <Name>` (Java classes, Liquibase changelogs, client folder, i18n files, tests);
2. show the list, and delete those files and `.jhipster/<Name>.json` once the user agrees;
3. remove its references from shared files: `master.xml`, `CacheConfiguration.java`, the navbar, the entity routes and `global.json` i18n entries, and relationships in other entities (re-apply their JDL afterwards);
4. its name stays in `.yo-rc.json`'s `entities` list, which the plugin protects: ask the user to remove it, or to allow the edit with `JHIPSTER_AGENT_ALLOW_CONFIG_EDITS=1`.

Then compile and run the tests.
