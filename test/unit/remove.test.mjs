import { test } from 'node:test';
import assert from 'node:assert/strict';
import { removeFromEntitiesList } from '../../scripts/lib/remove.mjs';

test('removeFromEntitiesList keeps the file formatting', () => {
  assert.equal(removeFromEntitiesList('{ "entities": ["A", "Tag", "B"], "x": 1 }', 'Tag'), '{ "entities": ["A", "B"], "x": 1 }');
  assert.equal(removeFromEntitiesList('{\n  "entities": [\n    "A",\n    "Tag"\n  ]\n}', 'Tag'), '{\n  "entities": [\n    "A"\n  ]\n}');
  assert.equal(removeFromEntitiesList('{ "entities": ["Tag"] }', 'Tag'), '{ "entities": [] }');
  assert.equal(removeFromEntitiesList('{ "entities": ["Tags"] }', 'Tag'), '{ "entities": ["Tags"] }');
});
