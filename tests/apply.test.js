import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

// ── Isolated temp directories ────────────────────────────────────────────────
const tmpDir     = fs.mkdtempSync(path.join(os.tmpdir(), 'ccenv-apply-'));
const claudeDir  = path.join(tmpDir, '.claude');
const ccenvDir   = path.join(tmpDir, '.ccenv');
const profilesDir = path.join(tmpDir, 'profiles');

process.env.CCENV_HOME         = ccenvDir;
process.env.CLAUDE_HOME        = claudeDir;
process.env.CCENV_PROFILES_DIR = profilesDir;

// ── Modules (imported after env is set) ──────────────────────────────────────
const { applyProfile, removeAppliedFiles } = await import('../src/apply.js');
const { readState } = await import('../src/store.js');

// ── Helpers ──────────────────────────────────────────────────────────────────

function makeProfile(name, { skills = [], mcpContent = '{"mcpServers":{}}', extraSecrets = {} } = {}) {
  const dir = path.join(profilesDir, name);
  fs.mkdirSync(dir, { recursive: true });

  fs.writeFileSync(
    path.join(dir, 'profile.yaml'),
    `name: ${name}\ninstructions: CLAUDE.md\nskills:\n${skills.map(s => `  - ${s}`).join('\n') || '  []'}\n`
  );
  fs.writeFileSync(path.join(dir, 'CLAUDE.md'), `# ${name} instructions`);
  fs.writeFileSync(path.join(dir, 'mcp.json'), mcpContent);

  for (const skill of skills) {
    const skillDir = path.join(dir, 'skills', skill);
    fs.mkdirSync(skillDir, { recursive: true });
    fs.writeFileSync(path.join(skillDir, 'README.md'), `# ${skill}`);
  }
}

// Seed a secrets file so {{}} placeholders resolve
function makeSecrets(entries = {}) {
  fs.mkdirSync(ccenvDir, { recursive: true });
  const lines = Object.entries(entries).map(([k, v]) => `${k}=${v}`).join('\n');
  fs.writeFileSync(path.join(ccenvDir, 'secrets.env'), lines + '\n');
}

afterAll(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

// ── Tests ────────────────────────────────────────────────────────────────────

describe('applyProfile()', () => {
  beforeEach(() => {
    // Fresh claude dir and ccenv state for every test
    fs.rmSync(claudeDir,  { recursive: true, force: true });
    fs.rmSync(ccenvDir,   { recursive: true, force: true });
    fs.rmSync(profilesDir, { recursive: true, force: true });
  });

  test('writes CLAUDE.md to ~/.claude/', async () => {
    makeSecrets();
    makeProfile('devops');

    await applyProfile('devops');

    const content = fs.readFileSync(path.join(claudeDir, 'CLAUDE.md'), 'utf8');
    expect(content).toContain('devops instructions');
  });

  test('writes mcp.json to ~/.claude/', async () => {
    makeSecrets();
    makeProfile('devops');

    await applyProfile('devops');

    expect(fs.existsSync(path.join(claudeDir, 'mcp.json'))).toBe(true);
  });

  test('copies skill files into ~/.claude/skills/<name>/', async () => {
    makeSecrets();
    makeProfile('devops', { skills: ['terraform-helper'] });

    await applyProfile('devops');

    expect(
      fs.existsSync(path.join(claudeDir, 'skills', 'terraform-helper', 'README.md'))
    ).toBe(true);
  });

  test('interpolates secrets into mcp.json', async () => {
    makeSecrets({ MY_TOKEN: 'secret-value' });
    makeProfile('devops', { mcpContent: '{"token":"{{MY_TOKEN}}"}' });

    await applyProfile('devops');

    const mcp = fs.readFileSync(path.join(claudeDir, 'mcp.json'), 'utf8');
    expect(mcp).toContain('secret-value');
    expect(mcp).not.toContain('{{MY_TOKEN}}');
  });

  test('saves active profile name in state', async () => {
    makeSecrets();
    makeProfile('devops');

    await applyProfile('devops');

    expect(readState().active).toBe('devops');
  });

  test('records all written paths in state', async () => {
    makeSecrets();
    makeProfile('devops', { skills: ['terraform-helper'] });

    await applyProfile('devops');

    const { appliedFiles } = readState();
    expect(appliedFiles.length).toBeGreaterThan(0);
    expect(appliedFiles.some(f => f.endsWith('CLAUDE.md'))).toBe(true);
    expect(appliedFiles.some(f => f.endsWith('mcp.json'))).toBe(true);
  });

  test('throws when profile does not exist', async () => {
    makeSecrets();
    await expect(applyProfile('nonexistent')).rejects.toThrow(/not found/);
  });

  test('throws when secret placeholder is missing', async () => {
    makeSecrets(); // no JENKINS_API_TOKEN
    makeProfile('devops', { mcpContent: '{"token":"{{JENKINS_API_TOKEN}}"}' });

    await expect(applyProfile('devops')).rejects.toThrow(/JENKINS_API_TOKEN/);
  });
});

describe('switch: clean removal of previous profile', () => {
  beforeEach(() => {
    fs.rmSync(claudeDir,   { recursive: true, force: true });
    fs.rmSync(ccenvDir,    { recursive: true, force: true });
    fs.rmSync(profilesDir, { recursive: true, force: true });
  });

  test('files from devops are gone after switching to frontend', async () => {
    makeSecrets();
    makeProfile('devops',   { skills: ['terraform-helper'] });
    makeProfile('frontend', { skills: ['react-conventions'] });

    await applyProfile('devops');
    expect(fs.existsSync(path.join(claudeDir, 'skills', 'terraform-helper'))).toBe(true);

    await applyProfile('frontend');
    expect(fs.existsSync(path.join(claudeDir, 'skills', 'terraform-helper'))).toBe(false);
    expect(fs.existsSync(path.join(claudeDir, 'skills', 'react-conventions'))).toBe(true);
  });

  test('CLAUDE.md is overwritten with the new profile content', async () => {
    makeSecrets();
    makeProfile('devops',   { skills: [] });
    makeProfile('frontend', { skills: [] });

    await applyProfile('devops');
    await applyProfile('frontend');

    const content = fs.readFileSync(path.join(claudeDir, 'CLAUDE.md'), 'utf8');
    expect(content).toContain('frontend');
    expect(content).not.toContain('devops');
  });

  test('state reflects the new active profile after switch', async () => {
    makeSecrets();
    makeProfile('devops',   { skills: [] });
    makeProfile('frontend', { skills: [] });

    await applyProfile('devops');
    await applyProfile('frontend');

    expect(readState().active).toBe('frontend');
  });
});

describe('removeAppliedFiles()', () => {
  test('removes files listed in state', () => {
    const f = path.join(tmpDir, 'test-removal.txt');
    fs.writeFileSync(f, 'hello');

    removeAppliedFiles({ appliedFiles: [f] });

    expect(fs.existsSync(f)).toBe(false);
  });

  test('does not throw if a listed file is already gone', () => {
    expect(() =>
      removeAppliedFiles({ appliedFiles: ['/tmp/this-does-not-exist-ccenv'] })
    ).not.toThrow();
  });
});
