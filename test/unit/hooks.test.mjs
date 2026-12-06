import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { guardBash, guardEdit, sessionStart } from '../../scripts/lib/hooks.mjs';

let project;
let empty;
before(() => {
  project = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-hooks-'));
  fs.writeFileSync(
    path.join(project, '.yo-rc.json'),
    JSON.stringify({ 'generator-jhipster': { baseName: 'shop', applicationType: 'monolith', jhipsterVersion: '9.5.0', buildTool: 'maven' } }),
  );
  fs.mkdirSync(path.join(project, '.jhipster'));
  fs.writeFileSync(path.join(project, '.jhipster', 'Product.json'), '{"name":"Product"}');
  fs.mkdirSync(path.join(project, 'src'));
  empty = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-hooks-empty-'));
});
after(() => {
  fs.rmSync(project, { recursive: true, force: true });
  fs.rmSync(empty, { recursive: true, force: true });
});

const decision = out => out?.hookSpecificOutput?.permissionDecision;

test('sessionStart describes a JHipster project, from a subfolder too', () => {
  const out = sessionStart({ cwd: path.join(project, 'src') });
  const ctx = out.hookSpecificOutput.additionalContext;
  assert.match(ctx, /JHipster project: shop \(monolith, maven\)/);
  assert.match(ctx, /Entities: Product\./);
  assert.match(ctx, /jhipster:entities/);
});

test('sessionStart says nothing outside a JHipster project', () => {
  assert.equal(sessionStart({ cwd: empty }), undefined);
});

test('guardEdit denies .jhipster/*.json and .yo-rc.json, allows the rest', () => {
  assert.equal(decision(guardEdit({ tool_input: { file_path: path.join(project, '.jhipster', 'Product.json') } })), 'deny');
  assert.equal(decision(guardEdit({ tool_input: { file_path: path.join(project, '.yo-rc.json') } })), 'deny');
  assert.equal(guardEdit({ tool_input: { file_path: path.join(project, 'src', 'Product.java') } }), undefined);
  assert.equal(guardEdit({ tool_input: { file_path: path.join(project, 'model.jdl') } }), undefined);
});

test('guardEdit can be turned off by the user', () => {
  process.env.JHIPSTER_AGENT_ALLOW_CONFIG_EDITS = '1';
  try {
    assert.equal(guardEdit({ tool_input: { file_path: path.join(project, '.yo-rc.json') } }), undefined);
  } finally {
    delete process.env.JHIPSTER_AGENT_ALLOW_CONFIG_EDITS;
  }
});

test('guardBash denies a full jhipster jdl run on a project with entities', () => {
  for (const command of ['jhipster jdl model.jdl', 'cd x && jhipster import-jdl model.jdl --force', 'npx -y generator-jhipster jdl m.jdl']) {
    assert.equal(decision(guardBash({ cwd: project, tool_input: { command } })), 'deny', command);
  }
});

test('guardBash allows --json-only, an explicit full run, other commands, and new projects', () => {
  assert.equal(guardBash({ cwd: project, tool_input: { command: 'jhipster jdl model.jdl --json-only' } }), undefined);
  assert.equal(guardBash({ cwd: project, tool_input: { command: 'JHIPSTER_AGENT_FULL=1 jhipster jdl model.jdl' } }), undefined);
  assert.equal(guardBash({ cwd: project, tool_input: { command: 'jhipster export-jdl model.jdl' } }), undefined);
  assert.equal(guardBash({ cwd: empty, tool_input: { command: 'jhipster jdl app.jdl' } }), undefined);
});
