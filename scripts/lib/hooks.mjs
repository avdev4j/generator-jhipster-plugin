// Hook handlers. Each takes the hook input (parsed JSON from stdin) and returns the JSON to print,
// or undefined to print nothing. They never throw: a broken hook must not block the agent.
import fs from 'node:fs';
import path from 'node:path';
import { describeProject, findProjectDir, listEntities } from './project.mjs';
import { findGenerator } from './generator.mjs';
import { validateJdl } from './jdl.mjs';

const pluginRoot = () => process.env.CLAUDE_PLUGIN_ROOT ?? path.resolve(import.meta.dirname, '..', '..');
const jh = () => `node "${path.join(pluginRoot(), 'scripts', 'jh.mjs')}"`;

/** SessionStart: in a JHipster project, tell the agent what it is and which skills to use. */
export function sessionStart(input) {
  const projectDir = findProjectDir(input.cwd ?? process.cwd());
  if (!projectDir) return undefined;
  const p = describeProject(projectDir);
  const c = p.config;
  const stack = [c.applicationType, c.buildTool, c.databaseType && `${c.databaseType}${c.prodDatabaseType ? `/${c.prodDatabaseType}` : ''}`, c.clientFramework, c.authenticationType]
    .filter(Boolean)
    .join(', ');
  const entities = p.entities.length ? p.entities.join(', ') : 'none yet';
  const lines = [
    `This is a JHipster project: ${p.baseName ?? 'unnamed'} (${stack || 'config unknown'}), generated with JHipster ${p.jhipsterVersion ?? 'unknown'}, at ${projectDir}.`,
    `Entities: ${entities}.`,
    'The jhipster plugin is installed. For any change to entities, relationships, enums or options, use its skills rather than editing generated code by hand:',
    '- jhipster:entities to add or change entities and relationships (export-jdl, edit, preview, apply only the changed entities);',
    '- jhipster:jdl to write or check JDL; jhipster:upgrade to move to a new JHipster version; jhipster:setup if the jhipster CLI is missing.',
    'Never invent a JHipster option: check `jhipster describe --config <name>` or `jhipster <command> --help`. .jhipster/*.json and .yo-rc.json are written by the generator, not by hand.',
    "The project's own CLAUDE.md or AGENTS.md takes precedence over these hints.",
  ];
  return { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: lines.join('\n') } };
}

const ENTITY_FILE = /(^|[\\/])\.jhipster[\\/][^\\/]+\.json$/;

/** PreToolUse on Edit/Write/MultiEdit: refuse hand edits of the generator's own config files. */
export function guardEdit(input) {
  if (process.env.JHIPSTER_AGENT_ALLOW_CONFIG_EDITS === '1') return undefined;
  const file = input.tool_input?.file_path ?? input.tool_input?.path;
  if (typeof file !== 'string') return undefined;
  const isYoRc = path.basename(file) === '.yo-rc.json';
  if (!isYoRc && !ENTITY_FILE.test(file)) return undefined;
  const reason = isYoRc
    ? '.yo-rc.json is written by the JHipster generator. Change an option with `jhipster --<option> <value> --force` (check the name with `jhipster describe --config <name>`), or with a JDL application block. If a hand edit is really needed, ask the user to set JHIPSTER_AGENT_ALLOW_CONFIG_EDITS=1.'
    : `.jhipster/*.json files are written by the JHipster generator from JDL. Change the model in JDL instead: \`jhipster export-jdl model.jdl\`, edit model.jdl, then \`${jh()} apply model.jdl\` (see the jhipster:entities skill). If a hand edit is really needed, ask the user to set JHIPSTER_AGENT_ALLOW_CONFIG_EDITS=1.`;
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } };
}

const JDL_RUN = /(^|[\s;&|(])(?:npx\s+(?:-y\s+|--yes\s+)?)?(?:jhipster|generator-jhipster)\s+(?:jdl|import-jdl)\b/;

/**
 * PreToolUse on Bash: `jhipster jdl` on a project that already has entities regenerates, with
 * --force, every entity in the file. Send the agent to the selective apply instead.
 */
export function guardBash(input) {
  const command = input.tool_input?.command;
  if (typeof command !== 'string' || !JDL_RUN.test(command)) return undefined;
  if (/--json-only\b/.test(command) || /\bJHIPSTER_AGENT_FULL=1\b/.test(command)) return undefined;
  const projectDir = findProjectDir(input.cwd ?? process.cwd());
  if (!projectDir || listEntities(projectDir).length === 0) return undefined;
  const reason = [
    `This project already has entities (${listEntities(projectDir).join(', ')}). \`jhipster jdl\` would regenerate, with --force, every entity in the JDL, overwriting custom code in all of them.`,
    `Use \`${jh()} apply <file>.jdl\` instead: it updates .jhipster/ and regenerates only the entities that changed. Add --dry-run first to list the files it would touch.`,
    'To regenerate everything on purpose (for example to change application options through an application block), prefix the command with JHIPSTER_AGENT_FULL=1.',
  ].join('\n');
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } };
}

/** PostToolUse on Write/Edit/MultiEdit of a .jdl file: validate it and report errors to the agent. */
export async function validateJdlFile(input) {
  const file = input.tool_input?.file_path;
  if (typeof file !== 'string' || !file.endsWith('.jdl')) return undefined;
  const full = path.resolve(input.cwd ?? process.cwd(), file);
  if (!fs.existsSync(full)) return undefined;
  const projectDir = findProjectDir(path.dirname(full));
  const generator = findGenerator(projectDir ?? path.dirname(full));
  if (!generator) return undefined;
  const result = await validateJdl(fs.readFileSync(full, 'utf8'), { projectDir, generator });
  if (result.ok === false) {
    return {
      decision: 'block',
      reason: `JDL check failed for ${file} (generator-jhipster ${generator.version}):\n${result.errors.join('\n')}${result.warnings.length ? `\nWarnings:\n${result.warnings.join('\n')}` : ''}`,
    };
  }
  if (result.warnings.length) {
    return {
      hookSpecificOutput: {
        hookEventName: 'PostToolUse',
        additionalContext: `JDL check passed for ${file} with warnings:\n${result.warnings.join('\n')}`,
      },
    };
  }
  return undefined;
}
