#!/usr/bin/env node
import { program } from 'commander';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';
import os from 'os';

import { CCENV_DIR, CLAUDE_DIR, readState, clearState } from './store.js';
import { applyProfile, removeAppliedFiles } from './apply.js';
import { SECRETS_FILE } from './secrets.js';

const PROFILES_DIR = process.env.CCENV_PROFILES_DIR || path.join(CCENV_DIR, 'profiles');

function relHome(p) {
  return p.replace(os.homedir(), '~');
}

// ─── init ────────────────────────────────────────────────────────────────────

program
  .command('init')
  .description('Set up ccenv working directory and copy example profiles')
  .action(() => {
    console.log(chalk.bold('\n🔧 Initialising ccenv...\n'));

    // Create ~/.ccenv/profiles/
    fs.mkdirSync(PROFILES_DIR, { recursive: true });

    // Copy bundled example profiles from the package directory
    const bundled = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'profiles');
    if (fs.existsSync(bundled)) {
      copyDirSync(bundled, PROFILES_DIR);
      console.log(chalk.green('  ✓') + '  Example profiles copied to ' + chalk.cyan(relHome(PROFILES_DIR)));
    }

    // Create secrets file if it doesn't exist
    if (!fs.existsSync(SECRETS_FILE)) {
      fs.mkdirSync(path.dirname(SECRETS_FILE), { recursive: true });
      fs.writeFileSync(
        SECRETS_FILE,
        [
          '# ccenv secrets — DO NOT commit this file!',
          '# Add one KEY=value per line.',
          '# Reference values in mcp.json as {{KEY}}.',
          '',
          'FIGMA_API_TOKEN=your-figma-token-here',
          'JENKINS_API_TOKEN=your-jenkins-token-here',
          '',
        ].join('\n')
      );
      console.log(chalk.green('  ✓') + '  Secrets template created at ' + chalk.cyan(relHome(SECRETS_FILE)));
      console.log(chalk.yellow('  ⚠') + '  Edit it and add your real tokens before running apply.');
    } else {
      console.log(chalk.green('  ✓') + '  Secrets file already exists — skipping.');
    }

    fs.mkdirSync(CLAUDE_DIR, { recursive: true });
    console.log(chalk.green('  ✓') + '  ~/.claude/ directory ready.');

    console.log(chalk.bold('\nAll set! Next steps:'));
    console.log('  1. Edit ' + chalk.cyan(relHome(SECRETS_FILE)));
    console.log('  2. Run   ' + chalk.cyan('ccenv apply devops') + '  or  ' + chalk.cyan('ccenv apply frontend'));
    console.log('  3. Run   ' + chalk.cyan('ccenv status') + ' to see what is active.\n');
  });

// ─── apply ───────────────────────────────────────────────────────────────────

program
  .command('apply <profile>')
  .description('Apply a profile to ~/.claude/ — removes the current one first')
  .action(async (profileName) => {
    const state = readState();

    if (state.active && state.active !== profileName) {
      console.log(chalk.bold(`\n⚡ Switching: ${chalk.cyan(state.active)} → ${chalk.cyan(profileName)}\n`));
    } else {
      console.log(chalk.bold(`\n⚡ Applying profile: ${chalk.cyan(profileName)}\n`));
    }

    try {
      const { written } = await applyProfile(profileName);
      console.log(chalk.green('  ✓') + `  Wrote ${written.length} paths:\n`);
      written.forEach(f => console.log('      ' + chalk.dim(relHome(f))));
      console.log(chalk.bold.green(`\n✅ "${profileName}" is now active.\n`));
    } catch (err) {
      console.error(chalk.red('\n✗ Error: ') + err.message + '\n');
      process.exit(1);
    }
  });

// ─── switch ──────────────────────────────────────────────────────────────────

program
  .command('switch <profile>')
  .description('Switch to a different profile (same as apply)')
  .action(async (profileName) => {
    const state = readState();

    if (state.active === profileName) {
      console.log(chalk.yellow(`\nAlready on "${profileName}". Nothing to do.\n`));
      return;
    }

    console.log(chalk.bold(`\n🔄 Switching to profile: ${chalk.cyan(profileName)}\n`));

    try {
      const { written } = await applyProfile(profileName);
      console.log(chalk.green('  ✓') + `  Wrote ${written.length} paths.\n`);
      console.log(chalk.bold.green(`✅ Switched to "${profileName}".\n`));
    } catch (err) {
      console.error(chalk.red('\n✗ Error: ') + err.message + '\n');
      process.exit(1);
    }
  });

// ─── status ──────────────────────────────────────────────────────────────────

program
  .command('status')
  .description('Show which profile is active and what files it manages')
  .action(() => {
    const state = readState();
    console.log('');

    if (!state.active) {
      console.log(chalk.yellow('  No profile is currently active.'));
      console.log('  Run ' + chalk.cyan('ccenv apply <profile>') + ' to get started.\n');
      return;
    }

    console.log(chalk.bold('  Active profile : ') + chalk.cyan(state.active));
    console.log(chalk.bold('  Managed files  :'));
    (state.appliedFiles || []).forEach(f =>
      console.log('    ' + chalk.dim(relHome(f)))
    );
    console.log('');
  });

// ─── list ────────────────────────────────────────────────────────────────────

program
  .command('list')
  .description('List all available profiles')
  .action(() => {
    if (!fs.existsSync(PROFILES_DIR)) {
      console.log(chalk.yellow('\n  No profiles found. Run ccenv init first.\n'));
      return;
    }

    const profiles = fs
      .readdirSync(PROFILES_DIR, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name);

    if (profiles.length === 0) {
      console.log(chalk.yellow('\n  No profiles found in ' + PROFILES_DIR + '\n'));
      return;
    }

    const state = readState();
    console.log(chalk.bold('\n  Available profiles:\n'));
    for (const p of profiles) {
      const active = p === state.active ? chalk.green(' ◀ active') : '';
      console.log('    ' + chalk.cyan(p) + active);
    }
    console.log('');
  });

// ─── reset ───────────────────────────────────────────────────────────────────

program
  .command('reset')
  .description('Remove active profile files from ~/.claude/ and clear state')
  .action(() => {
    const state = readState();
    if (!state.active) {
      console.log(chalk.yellow('\n  Nothing to reset — no active profile.\n'));
      return;
    }
    removeAppliedFiles(state);
    clearState();
    console.log(chalk.green('\n  ✓  Reset complete. ~/.claude/ is clean.\n'));
  });

// ─── helpers ─────────────────────────────────────────────────────────────────

function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirSync(s, d);
    else fs.copyFileSync(s, d);
  }
}

// ─── run ─────────────────────────────────────────────────────────────────────

program
  .name('ccenv')
  .description('Claude Code environment profile manager')
  .version('1.0.0');

program.parse();
