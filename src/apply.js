import fs from 'fs';
import path from 'path';
import yaml from 'js-yaml';
import { CLAUDE_DIR, CCENV_DIR, readState, writeState } from './store.js';
import { readSecrets, interpolate } from './secrets.js';

function profilesDir() {
  return process.env.CCENV_PROFILES_DIR || path.join(CCENV_DIR, 'profiles');
}

function loadManifest(profileName) {
  const profileDir = path.join(profilesDir(), profileName);
  const manifestPath = path.join(profileDir, 'profile.yaml');

  if (!fs.existsSync(manifestPath)) {
    throw new Error(
      `Profile "${profileName}" not found.\n` +
      `Expected manifest at: ${manifestPath}`
    );
  }

  const manifest = yaml.load(fs.readFileSync(manifestPath, 'utf8'));
  return { manifest, profileDir };
}

/**
 * Remove every file/dir that was recorded in state.appliedFiles.
 * Files are removed in reverse order so children are deleted before parents.
 */
export function removeAppliedFiles(state) {
  const files = state.appliedFiles || [];

  for (const absPath of [...files].reverse()) {
    if (!fs.existsSync(absPath)) continue;

    try {
      const stat = fs.statSync(absPath);
      if (stat.isDirectory()) {
        // Only remove if empty — skills/ dir itself may have been pre-existing
        const contents = fs.readdirSync(absPath);
        if (contents.length === 0) fs.rmdirSync(absPath);
      } else {
        fs.unlinkSync(absPath);
      }
    } catch {
      // Best-effort: if removal fails, continue
    }
  }
}

/**
 * Recursively collect all file paths under a directory.
 */
function walkDir(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkDir(full));
    else results.push(full);
  }
  return results;
}

const TEXT_EXTENSIONS = new Set(['.md', '.json', '.yaml', '.yml', '.txt', '.sh', '.env', '.toml']);

function copyWithSecrets(src, dest, secrets) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });

  const ext = path.extname(src).toLowerCase();
  if (TEXT_EXTENSIONS.has(ext) || ext === '') {
    const raw = fs.readFileSync(src, 'utf8');
    fs.writeFileSync(dest, interpolate(raw, secrets));
  } else {
    fs.copyFileSync(src, dest);
  }
}

/**
 * Apply a named profile to ~/.claude/.
 *
 * Steps:
 *   1. Read state — find out what the previous profile wrote.
 *   2. Remove all files the previous profile wrote (clean slate).
 *   3. Write CLAUDE.md.
 *   4. Copy each declared skill into ~/.claude/skills/<name>/.
 *   5. Write mcp.json (secrets interpolated).
 *   6. Save the new state (list of written paths + active profile name).
 *
 * Returns { written: string[], profileName: string }
 */
export async function applyProfile(profileName) {
  const secrets = readSecrets();
  const state = readState();

  // Step 1+2: clean up whatever the last apply wrote
  removeAppliedFiles(state);

  const { manifest, profileDir } = loadManifest(profileName);
  const written = [];

  fs.mkdirSync(CLAUDE_DIR, { recursive: true });

  // Step 3: CLAUDE.md
  const instructionSrc = path.join(profileDir, manifest.instructions || 'CLAUDE.md');
  if (!fs.existsSync(instructionSrc)) {
    throw new Error(`Instructions file not found: ${instructionSrc}`);
  }
  const claudeMdDest = path.join(CLAUDE_DIR, 'CLAUDE.md');
  copyWithSecrets(instructionSrc, claudeMdDest, secrets);
  written.push(claudeMdDest);

  // Step 4: skills
  const skillNames = manifest.skills || [];
  for (const skillName of skillNames) {
    const skillSrc = path.join(profileDir, 'skills', skillName);
    if (!fs.existsSync(skillSrc)) {
      throw new Error(`Skill "${skillName}" not found at ${skillSrc}`);
    }

    const skillDest = path.join(CLAUDE_DIR, 'skills', skillName);
    written.push(skillDest); // track the directory itself for cleanup

    for (const filePath of walkDir(skillSrc)) {
      const relative = path.relative(skillSrc, filePath);
      const dest = path.join(skillDest, relative);
      copyWithSecrets(filePath, dest, secrets);
      written.push(dest);
    }
  }

  // Step 5: mcp.json
  const mcpSrc = path.join(profileDir, 'mcp.json');
  if (!fs.existsSync(mcpSrc)) {
    throw new Error(`mcp.json not found in profile "${profileName}"`);
  }
  const mcpDest = path.join(CLAUDE_DIR, 'mcp.json');
  copyWithSecrets(mcpSrc, mcpDest, secrets);
  written.push(mcpDest);

  // Step 6: save state
  writeState({ active: profileName, appliedFiles: written });

  return { written, profileName };
}
