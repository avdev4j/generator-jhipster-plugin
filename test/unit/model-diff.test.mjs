import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeDiff, entityDiff, hasRemovals, removals } from '../../scripts/lib/model-diff.mjs';

const entity = (fields, relationships = [], extra = {}) =>
  JSON.stringify({ name: 'Product', applications: '*', changelogDate: '1', fields, relationships, ...extra });

test('entityDiff lists added, removed and changed fields, relationships and options', () => {
  const before = entity(
    [{ fieldName: 'name', fieldType: 'String' }, { fieldName: 'sku', fieldType: 'String' }],
    [{ relationshipName: 'category', otherEntityName: 'category', relationshipType: 'many-to-one' }],
  );
  const after = entity(
    [{ fieldName: 'name', fieldType: 'String', fieldValidateRules: ['required'] }, { fieldName: 'price', fieldType: 'BigDecimal' }],
    [],
    { dto: 'mapstruct' },
  );
  const diff = entityDiff('Product', before, after);
  assert.deepEqual(diff.fields, { added: ['price'], removed: ['sku'], changed: ['name'] });
  assert.deepEqual(diff.relationships.removed, ['category']);
  assert.deepEqual(diff.options, ['dto']);
  assert.ok(hasRemovals(diff));
  assert.deepEqual(removals([diff]), ['Product.sku (field)', 'Product.category (relationship)']);
  assert.equal(describeDiff(diff), 'Product: + field price; - field sku; ~ field name; - relationship category; ~ option dto');
});

test('entityDiff ignores the applications and changelogDate values, and marks new entities', () => {
  const a = entity([{ fieldName: 'name', fieldType: 'String' }]);
  const b = JSON.stringify({ ...JSON.parse(a), applications: ['shop'], changelogDate: '2' });
  const diff = entityDiff('Product', a, b);
  assert.equal(hasRemovals(diff), false);
  assert.deepEqual(diff.options, []);
  assert.equal(describeDiff(entityDiff('Tag', undefined, a)), 'Tag: new entity');
});
