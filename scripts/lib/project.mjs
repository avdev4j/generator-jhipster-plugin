// Reads the state of a JHipster project from disk. No process is spawned here, so
// these helpers are cheap enough for a SessionStart hook.
import fs from 'node:fs';
import path from 'node:path';

export const YO_RC = '.yo-rc.json';
export const ENTITY_DIR = '.jhipster';

/** Walks up from `start` and returns the first directory holding a .yo-rc.json, or undefined. */
export function findProjectDir(start = process.cwd()) {
  let dir = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(dir, YO_RC))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

/** Returns the `generator-jhipster` section of .yo-rc.json, or undefined when absent or unreadable. */
export function readYoRc(projectDir) {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(projectDir, YO_RC), 'utf8'));
    return raw['generator-jhipster'] ?? undefined;
  } catch {
    return undefined;
  }
}

/** Lists the entity names that have a .jhipster/<Name>.json file. */
export function listEntities(projectDir) {
  const dir = path.join(projectDir, ENTITY_DIR);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter(f => f.endsWith('.json'))
    .map(f => f.slice(0, -'.json'.length))
    .sort();
}

/** Reads every .jhipster/*.json file as raw text, keyed by entity name. */
export function snapshotEntityFiles(projectDir) {
  const out = new Map();
  for (const name of listEntities(projectDir)) {
    out.set(name, fs.readFileSync(path.join(projectDir, ENTITY_DIR, `${name}.json`), 'utf8'));
  }
  return out;
}

/** A compact, agent-friendly summary of a project. */
export function describeProject(projectDir) {
  const config = readYoRc(projectDir) ?? {};
  const entities = listEntities(projectDir);
  const pick = keys => Object.fromEntries(keys.filter(k => config[k] !== undefined).map(k => [k, config[k]]));
  return {
    projectDir,
    baseName: config.baseName,
    jhipsterVersion: config.jhipsterVersion,
    config: pick([
      'applicationType',
      'packageName',
      'authenticationType',
      'databaseType',
      'prodDatabaseType',
      'buildTool',
      'clientFramework',
      'serviceDiscoveryType',
      'cacheProvider',
      'searchEngine',
      'messageBroker',
      'enableTranslation',
      'nativeLanguage',
      'languages',
      'testFrameworks',
      'blueprints',
      'incrementalChangelog',
    ]),
    entities,
  };
}
