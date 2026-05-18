import fs from 'fs';
import path from 'path';
import { CCENV_DIR } from './store.js';

export const SECRETS_FILE = path.join(CCENV_DIR, 'secrets.env');

/**
 * Parse KEY=VALUE secrets file.
 * Lines starting with # are comments. Blank lines ignored.
 */
export function readSecrets() {
  if (!fs.existsSync(SECRETS_FILE)) return {};

  const secrets = {};
  const lines = fs.readFileSync(SECRETS_FILE, 'utf8').split('\n');

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    secrets[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }

  return secrets;
}

/**
 * Replace {{PLACEHOLDER}} in text with values from secrets map.
 * Throws a clear error if a placeholder has no matching secret.
 */
export function interpolate(text, secrets) {
  return text.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, key) => {
    if (!(key in secrets)) {
      throw new Error(
        `Secret "{{${key}}}" is referenced in the profile but not found in ${SECRETS_FILE}.\n` +
        `Add a line:  ${key}=your-value-here`
      );
    }
    return secrets[key];
  });
}
