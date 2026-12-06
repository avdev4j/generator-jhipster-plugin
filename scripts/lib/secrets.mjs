// Keeps secrets out of JDL files. `jhipster export-jdl` copies the application's config,
// including jwtSecretKey, into the JDL it writes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { runJhipster, tail } from './generator.mjs';
import { topLevelBlocks } from './jdl.mjs';

/** Config keys whose value is a secret. Matched inside `application { config { … } }` only. */
export const SECRET_KEY = /^(jwtSecretKey|rememberMeKey|[A-Za-z]*(?:Secret|Password|Token)[A-Za-z]*)$/;

/** Returns the secret config keys set in the JDL's application blocks. */
export function findSecrets(jdl) {
  const found = [];
  for (const block of topLevelBlocks(jdl).filter(b => b.keyword === 'application')) {
    for (const m of jdl.slice(block.start, block.end).matchAll(/^\s*([A-Za-z]+)\s+\S/gm)) {
      if (SECRET_KEY.test(m[1])) found.push(m[1]);
    }
  }
  return [...new Set(found)];
}

/** Removes the lines that set a secret config key in the application blocks. */
export function stripSecrets(jdl) {
  const removed = [];
  let out = '';
  let last = 0;
  for (const block of topLevelBlocks(jdl).filter(b => b.keyword === 'application')) {
    const text = jdl.slice(block.start, block.end).replace(/^([ \t]*)([A-Za-z]+)([ \t]+[^\n]*)\n/gm, (line, indent, key) => {
      if (!SECRET_KEY.test(key)) return line;
      removed.push(key);
      return '';
    });
    out += jdl.slice(last, block.start) + text;
    last = block.end;
  }
  out += jdl.slice(last);
  return { jdl: out, removed: [...new Set(removed)] };
}

/**
 * Runs `jhipster export-jdl` to a temporary file inside the project, writes the model without
 * secrets to `target`, and removes the temporary file.
 */
export function exportJdl({ projectDir, generator, target, keepSecrets = false }) {
  const tmp = `.jhipster-agent-export-${crypto.randomBytes(4).toString('hex')}.jdl`;
  try {
    const run = runJhipster(generator, ['export-jdl', tmp, '--force'], { cwd: projectDir });
    const tmpPath = path.join(projectDir, tmp);
    if (run.code !== 0 || !fs.existsSync(tmpPath)) {
      return { ok: false, errorOutput: tail(run.output) };
    }
    const exported = fs.readFileSync(tmpPath, 'utf8');
    const { jdl, removed } = keepSecrets ? { jdl: exported, removed: [] } : stripSecrets(exported);
    fs.writeFileSync(target, jdl);
    return { ok: true, target, removed, kept: keepSecrets ? findSecrets(exported) : [] };
  } finally {
    fs.rmSync(path.join(projectDir, tmp), { force: true });
  }
}
