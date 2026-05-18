import fs from 'fs';
import os from 'os';
import path from 'path';

// Use a temp dir so tests never touch the real ~/.ccenv
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccenv-test-'));
process.env.CCENV_HOME = tmpDir;

// Import AFTER setting env so the module picks it up
const { readState, writeState, clearState, STATE_FILE } = await import('../src/store.js');

afterAll(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

describe('readState()', () => {
  test('returns empty state when no file exists', () => {
    if (fs.existsSync(STATE_FILE)) fs.unlinkSync(STATE_FILE);
    expect(readState()).toEqual({ active: null, appliedFiles: [] });
  });

  test('returns empty state when file is corrupt', () => {
    fs.writeFileSync(STATE_FILE, 'not json');
    expect(readState()).toEqual({ active: null, appliedFiles: [] });
  });
});

describe('writeState() + readState()', () => {
  test('round-trips correctly', () => {
    const s = { active: 'devops', appliedFiles: ['/a', '/b'] };
    writeState(s);
    expect(readState()).toEqual(s);
  });
});

describe('clearState()', () => {
  test('resets to empty state', () => {
    writeState({ active: 'frontend', appliedFiles: ['/x'] });
    clearState();
    expect(readState()).toEqual({ active: null, appliedFiles: [] });
  });
});
