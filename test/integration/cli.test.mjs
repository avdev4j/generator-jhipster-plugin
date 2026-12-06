// End-to-end checks against a real generator-jhipster. Skipped when none is installed.
// CI installs the version in JHIPSTER_VERSION globally and runs these.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { findGenerator, runJhipster } from '../../scripts/lib/generator.mjs';

const JH = path.resolve(import.meta.dirname, '../../scripts/jh.mjs');
const generator = findGenerator(os.tmpdir());
const skip = generator ? false : 'generator-jhipster is not installed';

const APP = `application {
  config { baseName shop, applicationType monolith, packageName com.example.shop, databaseType sql,
    prodDatabaseType postgresql, buildTool maven, clientFramework angular, testFrameworks [] }
  entities *
}
entity Product { name String required, price BigDecimal }
entity Category { label String required }
relationship ManyToOne { Product{category(label)} to Category }
`;

let dir;
const jh = (...args) => spawnSync(process.execPath, [JH, ...args], { cwd: dir, encoding: 'utf8' });
const read = f => fs.readFileSync(path.join(dir, f), 'utf8');
const write = (f, text) => fs.writeFileSync(path.join(dir, f), text);

before(() => {
  if (skip) return;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-it-'));
  write('app.jdl', APP);
  const run = runJhipster(generator, ['jdl', 'app.jdl', '--force', '--skip-git', '--skip-install'], { cwd: dir });
  assert.equal(run.code, 0, run.output.slice(-2000));
});
after(() => dir && fs.rmSync(dir, { recursive: true, force: true }));

test('context reports the project and its entities', { skip }, () => {
  const res = jh('context', '--json');
  assert.equal(res.status, 0, res.stderr);
  const out = JSON.parse(res.stdout);
  assert.equal(out.project.baseName, 'shop');
  assert.deepEqual(out.project.entities, ['Category', 'Product']);
});

test('validate accepts a partial JDL that refers to existing entities', { skip }, () => {
  write('part.jdl', 'entity Tag { name String }\nrelationship ManyToOne { Tag{product(name)} to Product }\n');
  const res = jh('validate', 'part.jdl');
  assert.equal(res.status, 0, res.stdout);
});

test('validate rejects undeclared entities and unknown field types', { skip }, () => {
  write('bad.jdl', 'entity Bad { x Intege }\nrelationship ManyToOne { Bad to Nope }\n');
  const res = jh('validate', 'bad.jdl', '--json');
  assert.equal(res.status, 1);
  const out = JSON.parse(res.stdout);
  assert.equal(out.ok, false);
  assert.match(out.errors.join('\n'), /Nope is not declared|unknown field type 'Intege'/);
});

test('validate rejects reserved entity and field names', { skip }, () => {
  write('reserved.jdl', 'entity Class { name String }\nentity Thing { abstract String }\n');
  const out = JSON.parse(jh('validate', 'reserved.jdl', '--json').stdout);
  assert.equal(out.ok, false);
  assert.match(out.errors.join('\n'), /Class: a Java, TypeScript or JHipster reserved word/);
  assert.match(out.errors.join('\n'), /Thing\.abstract: 'abstract' is a reserved word/);
});

test('export writes the model without secrets, files lists an entity files', { skip }, () => {
  const res = jh('export', 'exported.jdl', '--json');
  assert.equal(res.status, 0, res.stdout);
  const out = JSON.parse(res.stdout);
  // JHipster 9 exports jwtSecretKey; JHipster 10 no longer does.
  assert.ok(out.removed.every(k => k === 'jwtSecretKey'), out.removed.join(', '));
  const jdl = read('exported.jdl');
  assert.match(jdl, /entity Product/);
  assert.doesNotMatch(jdl, /jwtSecretKey/);
  assert.ok(!fs.readdirSync(dir).some(f => f.startsWith('.jhipster-agent-')), 'temporary export removed');
  const files = JSON.parse(jh('files', 'Category', '--json').stdout).files;
  assert.ok(files.includes('.jhipster/Category.json'));
  assert.ok(files.includes('src/main/java/com/example/shop/domain/Category.java'));
});

test('validate warns about an entity no application lists', { skip }, () => {
  write('unlisted.jdl', APP.replace('entities *', 'entities Product, Category') + 'entity Tag { name String }\n');
  const out = JSON.parse(jh('validate', 'unlisted.jdl', '--json').stdout);
  assert.equal(out.ok, true);
  assert.match(out.warnings.join('\n'), /Entity Tag is declared but no application lists it/);
});

test('apply --dry-run lists the changes and writes nothing', { skip }, () => {
  const before = read('.jhipster/Product.json');
  write('model.jdl', APP.replace('price BigDecimal', 'price BigDecimal\n  sku String'));
  const res = jh('apply', 'model.jdl', '--dry-run', '--json');
  assert.equal(res.status, 0, res.stdout);
  const out = JSON.parse(res.stdout);
  assert.deepEqual(out.changedEntities, ['Product']);
  assert.ok(out.changes.modified.includes('src/main/java/com/example/shop/domain/Product.java'));
  assert.ok(!out.changes.modified.some(f => f.includes('domain/Category.java')), 'Category must not be regenerated');
  assert.equal(read('.jhipster/Product.json'), before);
});

test('apply regenerates only the changed entities, then nothing on a second run', { skip }, () => {
  const category = read('.jhipster/Category.json');
  const categoryJava = read('src/main/java/com/example/shop/domain/Category.java');
  write('model.jdl', `${APP.replace('price BigDecimal', 'price BigDecimal\n  sku String')}entity Tag { name String }\n`);
  const first = JSON.parse(jh('apply', 'model.jdl', '--json').stdout);
  assert.equal(first.ok, true, first.errorOutput);
  assert.deepEqual(first.changedEntities.sort(), ['Product', 'Tag']);
  assert.match(read('.jhipster/Product.json'), /"sku"/);
  assert.ok(fs.existsSync(path.join(dir, 'src/main/java/com/example/shop/domain/Tag.java')));
  assert.equal(read('.jhipster/Category.json'), category);
  assert.equal(read('src/main/java/com/example/shop/domain/Category.java'), categoryJava);
  assert.ok(!fs.readdirSync(dir).some(f => f.startsWith('.jhipster-agent-')), 'temporary JDL removed');

  const second = JSON.parse(jh('apply', 'model.jdl', '--json').stdout);
  assert.equal(second.ok, true);
  assert.deepEqual(second.changedEntities, []);
});

test('apply stops a stale JDL that drops a field, and --dry-run lists the removal', { skip }, () => {
  // The project now has Product.sku and Tag (previous test); APP has neither.
  const product = read('.jhipster/Product.json');
  write('stale.jdl', APP);
  const preview = JSON.parse(jh('apply', 'stale.jdl', '--dry-run', '--json').stdout);
  assert.equal(preview.ok, true);
  assert.deepEqual(preview.removed, ['Product.sku (field)']);
  assert.ok(preview.modelSummary.includes('Product: - field sku'), preview.modelSummary.join('\n'));
  assert.match(preview.notes.join('\n'), /--allow-removals/);

  const res = jh('apply', 'stale.jdl');
  assert.equal(res.status, 1);
  assert.match(res.stdout, /STOPPED before removing fields or relationships/);
  assert.match(res.stdout, /Product: - field sku/);
  assert.equal(read('.jhipster/Product.json'), product, 'nothing written');
  assert.ok(!fs.readdirSync(dir).some(f => f.startsWith('.jhipster-agent-')), 'temporary JDL removed');
});

test('remove deletes an entity, edits shared files and lists what is left', { skip }, () => {
  const refused = JSON.parse(jh('remove', 'Category', '--json').stdout);
  assert.equal(refused.ok, false);
  assert.deepEqual(refused.referencedBy, ['Product.category']);

  // Without --yes it only previews, and says to wait for the user.
  const preview = JSON.parse(jh('remove', 'Tag', '--json').stdout);
  assert.equal(preview.ok, true);
  assert.equal(preview.dryRun, true);
  assert.match(preview.needsConfirmation, /wait for their explicit yes/);
  assert.ok(preview.deleted.includes('src/main/java/com/example/shop/domain/Tag.java'));
  assert.ok(fs.existsSync(path.join(dir, 'src/main/java/com/example/shop/domain/Tag.java')), 'preview deletes nothing');
  assert.match(read('.yo-rc.json'), /"Tag"/);

  const out = JSON.parse(jh('remove', 'Tag', '--yes', '--json').stdout);
  assert.equal(out.ok, true);
  for (const f of out.deleted) assert.ok(!fs.existsSync(path.join(dir, f)), f);
  assert.ok(!JSON.parse(read('.yo-rc.json'))['generator-jhipster'].entities.includes('Tag'));
  assert.doesNotMatch(read('src/main/resources/config/liquibase/master.xml'), /_Tag\.xml/);
  assert.doesNotMatch(read('src/main/java/com/example/shop/config/CacheConfiguration.java'), /domain\.Tag\.class/);
  assert.ok(out.remaining.some(l => l.file.endsWith('entity.routes.ts')), JSON.stringify(out.remaining));
  assert.ok(out.remaining.every(l => !l.file.includes('/tag/')));
});

test('the validate-jdl hook blocks an invalid file', { skip }, () => {
  write('broken.jdl', 'entity Broken { name String\n');
  const res = spawnSync(process.execPath, [JH, 'hook', 'validate-jdl'], {
    cwd: dir,
    input: JSON.stringify({ cwd: dir, tool_input: { file_path: 'broken.jdl' } }),
    encoding: 'utf8',
  });
  assert.equal(res.status, 0);
  assert.equal(JSON.parse(res.stdout).decision, 'block');
});
