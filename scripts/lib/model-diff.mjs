// Compares two versions of a .jhipster/<Entity>.json: which fields, relationships and entity
// options a JDL adds, removes or changes. Used by `apply` to show removals before they happen:
// a stale JDL file silently drops whatever was added to the model since it was written.

const IGNORED_OPTIONS = new Set(['fields', 'relationships', 'applications', 'changelogDate', 'annotations', 'name', 'documentation']);

function parse(text) {
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function byName(list, key) {
  return new Map((Array.isArray(list) ? list : []).map(item => [item?.[key], item]));
}

function compareLists(oldList, newList, key) {
  const before = byName(oldList, key);
  const after = byName(newList, key);
  const added = [...after.keys()].filter(k => !before.has(k));
  const removed = [...before.keys()].filter(k => !after.has(k));
  const changed = [...after.keys()].filter(k => before.has(k) && JSON.stringify(before.get(k)) !== JSON.stringify(after.get(k)));
  return { added, removed, changed };
}

/** The difference between two entity definitions (JSON text). `oldText` undefined means a new entity. */
export function entityDiff(name, oldText, newText) {
  const before = parse(oldText) ?? {};
  const after = parse(newText) ?? {};
  const fields = compareLists(before.fields, after.fields, 'fieldName');
  const relationships = compareLists(before.relationships, after.relationships, 'relationshipName');
  const options = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(k => !IGNORED_OPTIONS.has(k))
    .filter(k => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
  return { entity: name, isNew: oldText === undefined, fields, relationships, options };
}

export function hasRemovals(diff) {
  return diff.fields.removed.length > 0 || diff.relationships.removed.length > 0;
}

/** One line per entity, for people and agents: "Product: + field sku; - relationship tag; ~ option dto". */
export function describeDiff(diff) {
  if (diff.isNew) return `${diff.entity}: new entity`;
  const parts = [
    ...diff.fields.added.map(f => `+ field ${f}`),
    ...diff.fields.removed.map(f => `- field ${f}`),
    ...diff.fields.changed.map(f => `~ field ${f}`),
    ...diff.relationships.added.map(r => `+ relationship ${r}`),
    ...diff.relationships.removed.map(r => `- relationship ${r}`),
    ...diff.relationships.changed.map(r => `~ relationship ${r}`),
    ...diff.options.map(o => `~ option ${o}`),
  ];
  return `${diff.entity}: ${parts.join('; ') || 'changed'}`;
}

/** The removals of a set of diffs, as "Product.sku (field)" strings. */
export function removals(diffs) {
  return diffs.flatMap(d => [
    ...d.fields.removed.map(f => `${d.entity}.${f} (field)`),
    ...d.relationships.removed.map(r => `${d.entity}.${r} (relationship)`),
  ]);
}
