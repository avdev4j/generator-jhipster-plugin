import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { addHooks, adaptSkillText, install, parseArgs, removeOurHooks } from '../../scripts/install.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jh-install-'));

test('parseArgs defaults to the shared .agents folder in the current project', () => {
  const opts = parseArgs([]);
  assert.deepEqual(opts.agents, ['agents']);
  assert.equal(opts.global, false);
  assert.equal(parseArgs(['--agent', 'all']).agents.length > 5, true);
  assert.throws(() => parseArgs(['--agent', 'nope']), /unknown agent/);
});

test('adaptSkillText prefixes names and writes the helper path', () => {
  const text = '---\nname: entities\ndescription: x\n---\nUse the `jdl` skill, then `node "${CLAUDE_PLUGIN_ROOT}/scripts/jh.mjs" apply`.\n';
  const out = adaptSkillText(text, { home: '/h/.jhipster-agent-plugin', skillNames: ['entities', 'jdl', 'new-app'] });
  assert.match(out, /^name: jhipster-entities$/m);
  assert.match(out, /the `jhipster-jdl` skill/);
  assert.match(out, /node "\/h\/\.jhipster-agent-plugin\/scripts\/jh\.mjs" apply/);
  assert.doesNotMatch(out, /CLAUDE_PLUGIN_ROOT/);
});

test('addHooks and removeOurHooks round-trip and keep the user hooks', () => {
  const mine = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'echo mine' }] }] } };
  const withOurs = addHooks(mine, { helper: 'node "/h/scripts/jh.mjs"', format: 'claude' });
  assert.ok(withOurs.hooks.SessionStart && withOurs.hooks.PreToolUse.length === 2);
  assert.deepEqual(removeOurHooks(withOurs), mine);

  const cursor = addHooks({}, { helper: 'node "/h/scripts/jh.mjs"', format: 'cursor' });
  assert.equal(cursor.version, 1);
  assert.match(cursor.hooks.beforeShellExecution[0].command, /guard-bash --format cursor$/);
  assert.deepEqual(removeOurHooks(cursor), { version: 1, hooks: {} });
});

test('install, reinstall and uninstall in a project, leaving foreign skills alone', () => {
  const homeDir = tmp();
  const project = tmp();
  const foreign = path.join(project, '.agents', 'skills', 'jhipster-jdl');
  fs.mkdirSync(foreign, { recursive: true });
  fs.writeFileSync(path.join(foreign, 'SKILL.md'), 'someone else');

  const opts = { ...parseArgs(['--agent', 'agents,codex,cursor', '--hooks']), project };
  const actions = install(opts, { homeDir });
  assert.ok(actions.some(a => a.startsWith(`skip ${foreign}`)));
  assert.equal(fs.readFileSync(path.join(foreign, 'SKILL.md'), 'utf8'), 'someone else');
  const skill = fs.readFileSync(path.join(project, '.agents', 'skills', 'jhipster-entities', 'SKILL.md'), 'utf8');
  assert.match(skill, /\.jhipster-agent-plugin\/scripts\/jh\.mjs/);
  assert.ok(fs.existsSync(path.join(homeDir, '.jhipster-agent-plugin', 'scripts', 'jh.mjs')));
  assert.ok(fs.existsSync(path.join(project, '.cursor', 'skills', 'jhipster-setup', 'SKILL.md')));

  install(opts, { homeDir });
  const codexHooks = JSON.parse(fs.readFileSync(path.join(project, '.codex', 'hooks.json'), 'utf8'));
  assert.equal(codexHooks.hooks.PreToolUse.length, 2, 'a second install does not duplicate hooks');

  install({ ...opts, uninstall: true }, { homeDir });
  assert.deepEqual(fs.readdirSync(path.join(project, '.agents', 'skills')), ['jhipster-jdl']);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(project, '.codex', 'hooks.json'), 'utf8')), { hooks: {} });
  assert.ok(!fs.existsSync(path.join(homeDir, '.jhipster-agent-plugin')));
  fs.rmSync(homeDir, { recursive: true, force: true });
  fs.rmSync(project, { recursive: true, force: true });
});

test('--global writes under the user home', () => {
  const homeDir = tmp();
  install({ ...parseArgs(['--agent', 'opencode', '--global']), project: '/nonexistent' }, { homeDir });
  assert.ok(fs.existsSync(path.join(homeDir, '.config', 'opencode', 'skills', 'jhipster-jdl', 'SKILL.md')));
  fs.rmSync(homeDir, { recursive: true, force: true });
});

test('--dry-run writes nothing', () => {
  const homeDir = tmp();
  const project = tmp();
  const actions = install({ ...parseArgs(['--hooks', '--agent', 'codex', '--dry-run']), project }, { homeDir });
  assert.ok(actions.length > 0);
  assert.deepEqual(fs.readdirSync(project), []);
  assert.deepEqual(fs.readdirSync(homeDir), []);
});
