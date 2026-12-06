import { test } from 'node:test';
import assert from 'node:assert/strict';
import { declaredEntities, stripAppAndDeployment, topLevelBlocks } from '../../scripts/lib/jdl.mjs';

const MODEL = `/** an app { with braces } in a comment */
application {
  config { baseName shop, packageName com.example.shop }
  entities *
}

@ChangelogDate("20240101000000")
entity Product {
  name String required pattern(/^[a-z{}]+$/)
}
// entity Ghost { }
entity Tag
deployment { deploymentType docker-compose, appsFolders [shop] }
relationship ManyToOne { Product{tag(name)} to Tag }
dto * with mapstruct
`;

test('topLevelBlocks finds each block and its keyword, skipping comments', () => {
  const blocks = topLevelBlocks(MODEL);
  assert.deepEqual(
    blocks.map(b => [b.keyword, b.name]),
    [
      ['application', undefined],
      ['entity', 'Product'],
      ['deployment', undefined],
      ['relationship', 'ManyToOne'],
    ],
  );
});

test('declaredEntities lists entities with and without a body, not commented ones', () => {
  assert.deepEqual(declaredEntities(MODEL), ['Product', 'Tag']);
});

test('stripAppAndDeployment keeps entities, relationships and options', () => {
  const { jdl, removed } = stripAppAndDeployment(MODEL);
  assert.deepEqual(removed, ['application', 'deployment']);
  assert.doesNotMatch(jdl, /baseName|deploymentType/);
  assert.match(jdl, /entity Product \{/);
  assert.match(jdl, /@ChangelogDate\("20240101000000"\)/);
  assert.match(jdl, /relationship ManyToOne/);
  assert.match(jdl, /dto \* with mapstruct/);
});

test('stripAppAndDeployment leaves a JDL without those blocks unchanged', () => {
  const only = 'entity A { name String }\n';
  assert.deepEqual(stripAppAndDeployment(only), { jdl: only, removed: [] });
});
