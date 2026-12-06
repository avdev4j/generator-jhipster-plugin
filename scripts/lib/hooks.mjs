// Hook handlers, shared by every agent that runs hooks.
//
// Each handler takes the hook input (parsed JSON from stdin) and returns a neutral result:
//   { context: string }          text for the agent (SessionStart, or a warning after a write)
//   { deny: string }             refuse the tool call, with the reason for the agent
//   { block: string }            after a tool call: report a problem the agent must fix
//   undefined                    nothing to say
// `formatOutput()` turns it into the JSON a given agent expects. Handlers never throw: a broken
// hook must not block the agent.
import fs from 'node:fs';
import path from 'node:path';
import { describeProject, findProjectDir, listEntities } from './project.mjs';
import { findGenerator } from './generator.mjs';
import { validateJdl } from './jdl.mjs';
import { findSecrets } from './secrets.mjs';

const pluginRoot = () =>
  process.env.JHIPSTER_AGENT_HOME ?? process.env.CLAUDE_PLUGIN_ROOT ?? process.env.PLUGIN_ROOT ?? path.resolve(import.meta.dirname, '..', '..');
export const helperCommand = () => `node "${path.join(pluginRoot(), 'scripts', 'jh.mjs')}"`;

/** The working directory of the session, whatever the agent calls it. */
export function inputCwd(input) {
  return input.cwd ?? input.workspace_roots?.[0] ?? process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
}

/** The shell command of a tool call: Bash (Claude Code, Codex), Shell or beforeShellExecution (Cursor). */
export function inputCommand(input) {
  if (typeof input.command === 'string') return input.command;
  const name = input.tool_name ?? '';
  const command = input.tool_input?.command;
  if (typeof command !== 'string') return undefined;
  return name === 'apply_patch' ? undefined : command;
}

/**
 * The files a tool call writes. Claude Code and Cursor give `file_path`; Codex's apply_patch gives
 * the patch text in `command`, with one `*** Add|Update|Delete File: <path>` line per file.
 */
export function inputFiles(input) {
  const ti = input.tool_input ?? {};
  const files = [];
  for (const key of ['file_path', 'path', 'notebook_path']) if (typeof ti[key] === 'string') files.push(ti[key]);
  if (typeof input.file_path === 'string') files.push(input.file_path);
  const patch = input.tool_name === 'apply_patch' ? ti.command ?? ti.input ?? ti.patch : typeof ti.patch === 'string' ? ti.patch : undefined;
  if (typeof patch === 'string') {
    for (const m of patch.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)) files.push(m[1].trim());
    for (const m of patch.matchAll(/^\*\*\* Move to: (.+)$/gm)) files.push(m[1].trim());
  }
  return [...new Set(files)];
}

/** SessionStart: in a JHipster project, tell the agent what it is and which skills to use. */
export function sessionStart(input) {
  const projectDir = findProjectDir(inputCwd(input));
  if (!projectDir) return undefined;
  const p = describeProject(projectDir);
  const c = p.config;
  const stack = [c.applicationType, c.buildTool, c.databaseType && `${c.databaseType}${c.prodDatabaseType ? `/${c.prodDatabaseType}` : ''}`, c.clientFramework, c.authenticationType]
    .filter(Boolean)
    .join(', ');
  const entities = p.entities.length ? p.entities.join(', ') : 'none yet';
  const blueprints = (c.blueprints ?? []).map(b => (typeof b === 'string' ? b : b.name)).filter(Boolean);
  const lines = [
    `This is a JHipster project: ${p.baseName ?? 'unnamed'} (${stack || 'config unknown'}), generated with JHipster ${p.jhipsterVersion ?? 'unknown'}, at ${projectDir}.`,
    `Entities: ${entities}.`,
    ...(blueprints.length
      ? [`Blueprints: ${blueprints.join(', ')}. They change the generated code and may add or change options: check \`jhipster describe\` and expect file names that differ from a plain JHipster app.`]
      : []),
    'JHipster skills are installed. For any change to entities, relationships, enums or options, use them rather than editing generated code by hand:',
    '- the entities skill to add or change entities and relationships (export-jdl, edit, preview, apply only the changed entities);',
    '- the jdl skill to write or check JDL; the upgrade skill to move to a new JHipster version; the setup skill if the jhipster CLI is missing.',
    `The skills' helper command is: ${helperCommand()}`,
    'Never invent a JHipster option: check `jhipster describe --config <name>` or `jhipster <command> --help`. .jhipster/*.json and .yo-rc.json are written by the generator, not by hand.',
    "The project's own CLAUDE.md or AGENTS.md takes precedence over these hints.",
  ];
  return { context: lines.join('\n') };
}

const ENTITY_FILE = /(^|[\\/])\.jhipster[\\/][^\\/]+\.json$/;

/**
 * Whether a .yo-rc.json is the generator's to write. A new one is not: seeding the config of a new
 * application or deployment folder is how JHipster runs without prompts. Nor is the config of a
 * deployment folder (docker-compose, kubernetes), which holds only the deployment answers.
 */
function generatorOwned(file) {
  let config;
  try {
    config = JSON.parse(fs.readFileSync(file, 'utf8'))['generator-jhipster'];
  } catch (error) {
    return error.code !== 'ENOENT';
  }
  return !(config?.deploymentType && !config.baseName && !config.applicationType);
}

/** PreToolUse on file writes: refuse hand edits of the generator's own config files. */
export function guardEdit(input) {
  if (process.env.JHIPSTER_AGENT_ALLOW_CONFIG_EDITS === '1') return undefined;
  const files = inputFiles(input);
  const cwd = inputCwd(input);
  const yoRc = files.find(f => path.basename(f) === '.yo-rc.json' && generatorOwned(path.resolve(cwd, f)));
  const entityFile = files.find(f => ENTITY_FILE.test(f));
  if (!yoRc && !entityFile) return undefined;
  const escape = 'If a hand edit is really needed, ask the user to set JHIPSTER_AGENT_ALLOW_CONFIG_EDITS=1.';
  const deny = yoRc
    ? `.yo-rc.json is written by the JHipster generator. Change an option with \`jhipster --<option> <value> --force\` (check the name with \`jhipster describe --config <name>\`), or with a JDL application block. ${escape}`
    : `.jhipster/*.json files are written by the JHipster generator from JDL. Change the model in JDL instead: \`${helperCommand()} export model.jdl\`, edit model.jdl, then \`${helperCommand()} apply model.jdl\` (see the entities skill). ${escape}`;
  return { deny };
}

const JDL_RUN = /(^|[\s;&|(])(?:npx\s+(?:-y\s+|--yes\s+)?)?(?:jhipster|generator-jhipster)\s+(?:jdl|import-jdl)\b/;

/**
 * PreToolUse on shell commands: `jhipster jdl` on a project that already has entities
 * regenerates, with --force, every entity in the file. Send the agent to the selective apply.
 */
export function guardBash(input) {
  const command = inputCommand(input);
  if (typeof command !== 'string' || !JDL_RUN.test(command)) return undefined;
  if (/--json-only\b/.test(command) || /\bJHIPSTER_AGENT_FULL=1\b/.test(command)) return undefined;
  const projectDir = findProjectDir(inputCwd(input));
  if (!projectDir || listEntities(projectDir).length === 0) return undefined;
  const deny = [
    `This project already has entities (${listEntities(projectDir).join(', ')}). \`jhipster jdl\` would regenerate, with --force, every entity in the JDL, overwriting custom code in all of them.`,
    `Use \`${helperCommand()} apply <file>.jdl\` instead: it updates .jhipster/ and regenerates only the entities that changed. Add --dry-run first to list the files it would touch.`,
    'To regenerate everything on purpose (for example to change application options through an application block), prefix the command with JHIPSTER_AGENT_FULL=1.',
  ].join('\n');
  return { deny };
}

/** PostToolUse on file writes: validate written .jdl files and report errors to the agent. */
export async function validateJdlFile(input) {
  const cwd = inputCwd(input);
  const reports = [];
  let failed = false;
  for (const file of inputFiles(input).filter(f => f.endsWith('.jdl'))) {
    const full = path.resolve(cwd, file);
    if (!fs.existsSync(full)) continue;
    const projectDir = findProjectDir(path.dirname(full));
    const generator = findGenerator(projectDir ?? path.dirname(full));
    if (!generator) continue;
    const content = fs.readFileSync(full, 'utf8');
    const result = await validateJdl(content, { projectDir, generator });
    const secrets = findSecrets(content);
    if (secrets.length) {
      result.warnings.push(
        `It contains secrets (${secrets.join(', ')}): remove those lines before sharing or committing it. \`${helperCommand()} export\` writes the model without them.`,
      );
    }
    const warnings = result.warnings.length ? `\nWarnings:\n${result.warnings.join('\n')}` : '';
    if (result.ok === false) {
      failed = true;
      reports.push(`JDL check failed for ${file} (generator-jhipster ${generator.version}):\n${result.errors.join('\n')}${warnings}`);
    } else if (warnings) {
      reports.push(`JDL check passed for ${file} with warnings:\n${result.warnings.join('\n')}`);
    }
  }
  if (!reports.length) return undefined;
  return failed ? { block: reports.join('\n\n') } : { context: reports.join('\n\n') };
}

/**
 * Turns a neutral result into the output an agent expects.
 * - `claude` (default): Claude Code, Codex and other hosts that use Claude Code's hook schema.
 * - `cursor`: Cursor's hook schema (camelCase events, `permission`, `additional_context`).
 */
export function formatOutput(result, { event, format = 'claude' }) {
  if (!result) return undefined;
  if (format === 'cursor') {
    if (result.deny) return { permission: 'deny', agent_message: result.deny, user_message: firstLine(result.deny) };
    const text = result.block ?? result.context;
    return text ? { additional_context: text } : undefined;
  }
  if (result.deny) {
    return { hookSpecificOutput: { hookEventName: event, permissionDecision: 'deny', permissionDecisionReason: result.deny } };
  }
  if (result.block) return { decision: 'block', reason: result.block };
  if (result.context) return { hookSpecificOutput: { hookEventName: event, additionalContext: result.context } };
  return undefined;
}

function firstLine(text) {
  return text.split('\n')[0];
}

export const HOOKS = {
  'session-start': { handler: sessionStart, event: 'SessionStart' },
  'guard-edit': { handler: guardEdit, event: 'PreToolUse' },
  'guard-bash': { handler: guardBash, event: 'PreToolUse' },
  'validate-jdl': { handler: validateJdlFile, event: 'PostToolUse' },
};
