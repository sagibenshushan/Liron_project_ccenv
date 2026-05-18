import fs from 'fs';
import path from 'path';
import os from 'os';

export const CCENV_DIR = process.env.CCENV_HOME || path.join(os.homedir(), '.ccenv');
export const STATE_FILE = path.join(CCENV_DIR, 'state.json');
export const CLAUDE_DIR = process.env.CLAUDE_HOME || path.join(os.homedir(), '.claude');

export function readState() {
  if (!fs.existsSync(STATE_FILE)) return { active: null, appliedFiles: [] };
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return { active: null, appliedFiles: [] };
  }
}

export function writeState(state) {
  fs.mkdirSync(CCENV_DIR, { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

export function clearState() {
  writeState({ active: null, appliedFiles: [] });
}
