import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffTrees, keepApplications, sameEntity } from '../../scripts/lib/apply.mjs';
import { parseFileActions } from '../../scripts/lib/generator.mjs';

const entity = apps => `{
  "annotations": { "changelogDate": "20231222165018" },
  "applications": ${apps},
  "fields": [{ "fieldName": "label", "fieldType": "String" }],
  "name": "Category"
}
`;

test('sameEntity ignores the applications value', () => {
  assert.equal(sameEntity(entity('["shop"]'), entity('["*"]')), true);
  assert.equal(sameEntity(entity('["shop"]'), entity('["shop"]').replace('label', 'title')), false);
});

test('keepApplications restores the original applications value', () => {
  const kept = keepApplications(entity('["shop"]'), entity('["*"]').replace('label', 'title'));
  assert.match(kept, /"applications": \["shop"\]/);
  assert.match(kept, /title/);
});

test('diffTrees reports created, modified and deleted files', () => {
  const before = new Map([['a', '1'], ['b', '2'], ['c', '3']]);
  const after = new Map([['a', '1'], ['b', '9'], ['d', '4']]);
  assert.deepEqual(diffTrees(before, after), { created: ['d'], modified: ['b'], deleted: ['c'] });
});

test('parseFileActions reads the generator file lines', () => {
  const out = '    force .jhipster/Product.json\n   create src/Tag.java\nINFO! something\n identical README.md\n';
  assert.deepEqual(parseFileActions(out), [
    { action: 'force', file: '.jhipster/Product.json' },
    { action: 'create', file: 'src/Tag.java' },
    { action: 'identical', file: 'README.md' },
  ]);
});
