// Applies an entity JDL to an existing project, regenerating only the entities it changes.
//
// `jhipster jdl <file>` regenerates, with --force, every entity in the file. On a full model
// exported with `jhipster export-jdl`, that rewrites the whole application. Instead:
//   1. `jhipster jdl <file> --json-only` updates .jhipster/*.json only;
//   2. entity files whose content did not change are restored byte for byte;
//   3. `jhipster entities <changed...>` regenerates the changed and new entities only.
// With --dry-run, the same runs in a throwaway copy of the project and only the list of
// files that would change is reported.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { ENTITY_DIR, readYoRc, snapshotEntityFiles } from './project.mjs';
import { runJhipster, tail } from './generator.mjs';
import { declaredEntities, stripAppAndDeployment } from './jdl.mjs';

/** Folders never copied to a preview and never hashed: dependencies, VCS and build output. */
export const SKIPPED_DIRS = new Set(['node_modules', '.git', 'target', 'build', '.gradle', '.angular', '.idea', '.vscode']);

export function applyJdl({ projectDir, generator, content, dryRun = false }) {
  if (!dryRun) return applyIn(projectDir, { generator, content });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jhipster-agent-preview-'));
  try {
    copyProject(projectDir, tmp);
    const before = hashTree(tmp);
    const result = applyIn(tmp, { generator, content });
    const after = hashTree(tmp);
    result.changes = diffTrees(before, after);
    result.dryRun = true;
    return result;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function applyIn(dir, { generator, content }) {
  const notes = [];
  const config = readYoRc(dir) ?? {};
  const { jdl, removed } = stripAppAndDeployment(content);
  if (removed.length) {
    notes.push(
      `Ignored the ${[...new Set(removed)].join(' and ')} block(s): this command only changes entities. Application options are changed with \`jhipster --<option>\` or a JDL with an application block run by \`jhipster jdl\`.`,
    );
  }
  const declared = declaredEntities(jdl);
  const before = snapshotEntityFiles(dir);
  const missing = [...before.keys()].filter(n => !declared.includes(n));
  if (missing.length && declared.length) {
    notes.push(
      `Not in this JDL, left as they are: ${missing.join(', ')}. Applying JDL never deletes an entity; to remove one, list its files with \`jh.mjs files <Entity>\` (see the entities skill).`,
    );
  }

  const file = path.join(dir, `.jhipster-agent-${crypto.randomBytes(4).toString('hex')}.jdl`);
  fs.writeFileSync(file, jdl);
  const runs = [];
  try {
    if (config.incrementalChangelog) {
      // Incremental changelogs diff the new model against the entity files on disk, which the
      // two-step apply would already have overwritten: use one run.
      notes.push('incrementalChangelog is on: applied in one `jhipster jdl` run, which regenerates every entity in the JDL.');
      const run = runJhipster(generator, ['jdl', path.basename(file), '--force', '--skip-git', '--skip-install'], { cwd: dir });
      runs.push(run);
      return finish({ ok: run.code === 0, runs, notes, changedEntities: declared });
    }

    const jsonRun = runJhipster(generator, ['jdl', path.basename(file), '--json-only', '--force', '--skip-git'], { cwd: dir });
    runs.push(jsonRun);
    if (jsonRun.code !== 0) {
      restoreEntityFiles(dir, before);
      return finish({ ok: false, runs, notes, changedEntities: [] });
    }

    const changedEntities = [];
    for (const [name, text] of snapshotEntityFiles(dir)) {
      const old = before.get(name);
      if (old === undefined) {
        changedEntities.push(name);
      } else if (sameEntity(old, text)) {
        fs.writeFileSync(path.join(dir, ENTITY_DIR, `${name}.json`), old);
      } else {
        // Keep the original `applications` value; a JDL without an application block writes "*".
        fs.writeFileSync(path.join(dir, ENTITY_DIR, `${name}.json`), keepApplications(old, text));
        changedEntities.push(name);
      }
    }
    if (!changedEntities.length) {
      notes.push('No entity changed: nothing was regenerated.');
      return finish({ ok: true, runs, notes, changedEntities });
    }
    const entitiesRun = runJhipster(generator, ['entities', ...changedEntities, '--force', '--skip-install'], { cwd: dir });
    runs.push(entitiesRun);
    return finish({ ok: entitiesRun.code === 0, runs, notes, changedEntities });
  } finally {
    fs.rmSync(file, { force: true });
  }
}

function finish({ ok, runs, notes, changedEntities }) {
  const failed = runs.find(r => r.code !== 0);
  return {
    ok,
    changedEntities,
    notes,
    commands: runs.map(r => `jhipster ${r.args.join(' ')}`),
    // The --json-only run rewrites every entity file, and unchanged ones are restored: count the
    // entity files that really changed, plus what the regeneration wrote.
    files: [
      ...changedEntities.map(n => ({ action: 'force', file: `.jhipster/${n}.json` })),
      ...runs.filter(r => !r.args.includes('--json-only')).flatMap(r => r.files),
    ].filter((f, i, all) => f.action !== 'identical' && all.findIndex(o => o.file === f.file) === i),
    problems: runs.flatMap(r => r.problems),
    errorOutput: failed ? tail(failed.output) : undefined,
  };
}

function normalize(text) {
  const json = JSON.parse(text);
  delete json.applications;
  return JSON.stringify(json);
}

export function sameEntity(a, b) {
  try {
    return normalize(a) === normalize(b);
  } catch {
    return a === b;
  }
}

const APPLICATIONS = /"applications"\s*:\s*(\[[^\]]*\]|"[^"]*")/;
export function keepApplications(oldText, newText) {
  const old = APPLICATIONS.exec(oldText);
  if (!old || !APPLICATIONS.test(newText)) return newText;
  return newText.replace(APPLICATIONS, old[0]);
}

function restoreEntityFiles(dir, before) {
  const entityDir = path.join(dir, ENTITY_DIR);
  if (fs.existsSync(entityDir)) {
    for (const f of fs.readdirSync(entityDir)) {
      if (f.endsWith('.json') && !before.has(f.slice(0, -5))) fs.rmSync(path.join(entityDir, f));
    }
  }
  for (const [name, text] of before) fs.writeFileSync(path.join(entityDir, `${name}.json`), text);
}

/** Copies a project for a preview: no dependencies or build output, symlinks resolved so writes can't escape. */
export function copyProject(from, to) {
  fs.cpSync(from, to, {
    recursive: true,
    dereference: true,
    filter: src => !SKIPPED_DIRS.has(path.basename(src)),
  });
}

export function hashTree(root) {
  const out = new Map();
  const walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIPPED_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        const rel = path.relative(root, full).split(path.sep).join('/');
        if (rel.startsWith('.jhipster-agent-')) continue;
        out.set(rel, crypto.createHash('sha1').update(fs.readFileSync(full)).digest('hex'));
      }
    }
  };
  walk(root);
  return out;
}

export function diffTrees(before, after) {
  const created = [];
  const modified = [];
  const deleted = [];
  for (const [file, hash] of after) {
    if (!before.has(file)) created.push(file);
    else if (before.get(file) !== hash) modified.push(file);
  }
  for (const file of before.keys()) if (!after.has(file)) deleted.push(file);
  return { created: created.sort(), modified: modified.sort(), deleted: deleted.sort() };
}
