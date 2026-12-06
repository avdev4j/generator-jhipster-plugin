---
name: new-app
description: Create a new JHipster application (Spring Boot backend with Angular, React or Vue, or a microservice or gateway) from a JDL file. Use when the user asks to start, scaffold or generate a new JHipster app or several microservices.
argument-hint: "[what the app should do]"
---

# Create a JHipster application

> The helper `jh.mjs` ships with these skills. If a command below still shows an unexpanded `${…}` placeholder, use the helper command given at session start, or `scripts/jh.mjs` two folders above this file.

A new application is generated from one JDL file holding an `application` block and, optionally, the entities. Writing the JDL first lets the user review the whole design before anything is generated.

## 1. Check the environment

Run the `setup` skill's check if it has not run in this session:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/jh.mjs" context
```

The target folder must be empty or new. If it already holds a `.yo-rc.json`, this is an existing project: use the `entities` skill instead.

## 2. Ask only what changes the stack

Infer what you can from the request and use JHipster's defaults for the rest. Ask the user, in one message, only about choices that are hard to change later and that the request does not settle:

- application type: `monolith` (default), `microservice`, or `gateway`;
- frontend: `angular` (default), `react`, `vue`, or `no`;
- database: `sql` with `postgresql`, `mysql`, `mariadb`, `mssql` or `oracle`; or `mongodb`, `cassandra`, `couchbase`, `neo4j`;
- authentication: `jwt` (default), `oauth2`, or `session`;
- build tool: `maven` (default) or `gradle`.

Check any other option with `jhipster describe --config <name>` before using it. Never guess a value.

## 3. Write `app.jdl` in the target folder

Use the `jdl` skill for the syntax. A minimal monolith:

```jdl
application {
  config {
    baseName shop
    applicationType monolith
    packageName com.example.shop
    authenticationType jwt
    databaseType sql
    prodDatabaseType postgresql
    buildTool maven
    clientFramework angular
  }
  entities *
}

entity Product {
  name String required
  price BigDecimal required min(0)
}
```

`baseName` is letters and digits only. Several `application` blocks in one file generate several apps (microservices plus a gateway), each in a folder named after its `baseName`. A `deployment` block adds Docker Compose or Kubernetes files.

Validate it, and fix every error before going on:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/jh.mjs" validate app.jdl
```

Show the user the JDL (or a summary of it for a big model) and get a go-ahead before generating: generation writes hundreds of files.

## 4. Generate

From the target folder:

```bash
jhipster jdl app.jdl --force --skip-install
```

- `--skip-install` keeps generation to seconds; run `./npmw install` (or `npm install`) afterwards if the user wants to build now.
- Add `--skip-git` only if the user does not want a git repository; by default JHipster runs `git init` and commits the generated code, which gives a clean baseline for later changes.
- Keep `app.jdl` in the project: it is the readable model of the app.

On failure, read the first `ERROR!` line, fix the JDL, validate again, and re-run in an empty folder.

## 5. Report

Tell the user what was generated (stack, entities, folder), and the commands to try it:

- backend and frontend in dev mode: `./mvnw` (or `./gradlew`), then `./npmw start` for the frontend live reload;
- tests: `./mvnw verify` (or `./gradlew test integrationTest`), `./npmw test`.

Do not start long-running servers yourself unless asked.
