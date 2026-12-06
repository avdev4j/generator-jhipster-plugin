#!/usr/bin/env node
// Static checks for the plugin, run in CI: JSON files parse, skills have valid frontmatter and
// stay small, relative Markdown links resolve, and the versions in the manifests agree.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const errors = [];
const fail = msg => errors.push(msg);
const rel = p => path.relative(root, p);

const SKILL_MAX_BYTES = 6 * 1024;
const DESCRIPTION_MAX = 300;

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`${rel(file)}: invalid JSON (${error.message})`);
    return undefined;
  }
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const files = walk(root);

// 1. JSON
for (const f of files.filter(f => f.endsWith('.json'))) readJson(f);

// 2. Versions agree
const plugin = readJson(path.join(root, '.claude-plugin/plugin.json'));
const pkg = readJson(path.join(root, 'package.json'));
const marketplace = readJson(path.join(root, '.claude-plugin/marketplace.json'));
if (plugin && pkg && plugin.version !== pkg.version) {
  fail(`version mismatch: plugin.json ${plugin.version}, package.json ${pkg.version}`);
}
// Every agent's manifest carries the same name and version.
for (const manifest of ['.codex-plugin/plugin.json', '.cursor-plugin/plugin.json', '.antigravity-plugin/plugin.json']) {
  const file = path.join(root, manifest);
  if (!fs.existsSync(file)) continue;
  const other = readJson(file);
  if (!other || !plugin) continue;
  if (other.version !== plugin.version) fail(`version mismatch: ${manifest} ${other.version}, plugin.json ${plugin.version}`);
  if (other.name !== plugin.name) fail(`name mismatch: ${manifest} ${other.name}, plugin.json ${plugin.name}`);
  for (const key of ['skills', 'hooks']) {
    if (typeof other[key] === 'string' && !fs.existsSync(path.join(root, other[key]))) fail(`${manifest}: ${key} path ${other[key]} does not exist`);
  }
}
if (plugin && marketplace) {
  const entry = marketplace.plugins?.find(p => p.name === plugin.name);
  if (!entry) fail(`marketplace.json lists no plugin named ${plugin.name}`);
  else if (entry.version && entry.version !== plugin.version) fail(`version mismatch: marketplace.json ${entry.version}, plugin.json ${plugin.version}`);
}

// 3. Skills
const skillsDir = path.join(root, 'skills');
for (const name of fs.readdirSync(skillsDir)) {
  const file = path.join(skillsDir, name, 'SKILL.md');
  if (!fs.existsSync(file)) {
    fail(`skills/${name}: no SKILL.md`);
    continue;
  }
  const text = fs.readFileSync(file, 'utf8');
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  if (!m) {
    fail(`${rel(file)}: missing frontmatter`);
    continue;
  }
  const fm = Object.fromEntries(
    m[1]
      .split(/\r?\n/)
      .map(l => /^([\w-]+):\s*(.*)$/.exec(l))
      .filter(Boolean)
      .map(([, k, v]) => [k, v.replace(/^"(.*)"$/, '$1')]),
  );
  if (fm.name !== name) fail(`${rel(file)}: name "${fm.name}" must equal its folder "${name}"`);
  if (!/^[a-z0-9-]+$/.test(fm.name ?? '')) fail(`${rel(file)}: name must be kebab-case`);
  if (!fm.description) fail(`${rel(file)}: description is required`);
  else if (fm.description.length > DESCRIPTION_MAX) fail(`${rel(file)}: description is ${fm.description.length} characters, keep it under ${DESCRIPTION_MAX}`);
  const size = Buffer.byteLength(text);
  if (size > SKILL_MAX_BYTES) fail(`${rel(file)}: ${size} bytes, keep SKILL.md under ${SKILL_MAX_BYTES}; move details to references/`);
}

// 4. Relative links in Markdown
for (const f of files.filter(f => f.endsWith('.md'))) {
  const text = fs.readFileSync(f, 'utf8').replace(/```[\s\S]*?```/g, '');
  for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    const clean = decodeURIComponent(target.split('#')[0]);
    if (!fs.existsSync(path.resolve(path.dirname(f), clean))) fail(`${rel(f)}: broken link ${target}`);
  }
}

// 5. Hook commands point at existing scripts
for (const hooksFile of ['hooks/hooks.json', 'hooks/cursor-hooks.json']) {
  const hooks = readJson(path.join(root, hooksFile));
  for (const groups of Object.values(hooks?.hooks ?? {})) {
    for (const g of groups) {
      for (const h of g.hooks ?? [g]) {
        const m = /(?:\$\{CLAUDE_PLUGIN_ROOT\}\/|\.\/)(scripts\/[^"\s]+)/.exec(h.command);
        if (!m) fail(`${hooksFile}: cannot find the script in "${h.command}"`);
        else if (!fs.existsSync(path.join(root, m[1]))) fail(`${hooksFile}: ${m[1]} does not exist`);
      }
    }
  }
}

if (errors.length) {
  console.error(errors.map(e => `✗ ${e}`).join('\n'));
  process.exit(1);
}
console.log('✓ plugin checks passed');
