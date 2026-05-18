# ccenv — Design Writeup

## 1. State: how does `apply` decide what to write, remove, and leave alone?

`apply` reads `~/.ccenv/state.json` at startup. That file contains two things: the name of the currently active profile and the exact list of absolute paths that the last `apply` wrote. On the next `apply`, we delete every path on that list (in reverse order, so child files go before their parent directories), then write the new profile from scratch. We never touch files that are not on the list.

**Concrete example — switching from devops to frontend:**

Before apply, state is:
```json
{ "active": "devops", "appliedFiles": ["~/.claude/CLAUDE.md", "~/.claude/skills/terraform-helper/README.md", "~/.claude/mcp.json"] }
```

`ccenv apply frontend` runs:
1. Reads that list. Deletes `mcp.json`, then `README.md`, then the `terraform-helper/` dir (now empty), then `CLAUDE.md`.
2. Reads `profiles/frontend/profile.yaml` to discover what to write.
3. Copies `frontend/CLAUDE.md` → `~/.claude/CLAUDE.md`.
4. Copies `frontend/skills/react-conventions/` → `~/.claude/skills/react-conventions/`.
5. Reads `frontend/mcp.json`, replaces `{{FIGMA_API_TOKEN}}` with the value from `~/.ccenv/secrets.env`, writes to `~/.claude/mcp.json`.
6. Saves new state: `{ "active": "frontend", "appliedFiles": [...] }`.

Nothing is left from devops. Nothing that was already in `~/.claude/` before ccenv was first run is touched, because it was never on any list.

---

## 2. Switching cleanly — strategy and what could go wrong

**Strategy:** track-and-delete. Every path written by `apply` is recorded in state. The next `apply` deletes exactly those paths before writing the new profile. We delete in reverse order (deepest paths first) so a directory only gets removed after its contents are gone.

**What could go wrong:**

- **Crash mid-apply.** If the process dies after writing some files but before saving state, those files become orphans. A future `apply` won't know about them. Mitigation: atomic state write (write to a `.tmp` file, then rename) would help, but is not implemented yet — see "one thing I'd do differently."
- **Manual edits inside `~/.claude/`**. If a user creates a file inside a ccenv-managed skill directory after `apply`, our cleanup won't touch it (the manually-created file was never on the list), but the parent directory will also not be removed because `rmdir` only removes empty dirs. The stale file stays. We consider this acceptable — it is the user's own edit.
- **Two ccenv instances running simultaneously.** State is not locked. Unlikely in practice for a local CLI tool.

---

## 3. Secrets — where tokens live and why

API tokens live in `~/.ccenv/secrets.env`, a plain `KEY=value` file that sits outside the project directory and is explicitly excluded from version control via `.gitignore`.

Profile files (committed to git) contain only placeholders: `"{{FIGMA_API_TOKEN}}"`. At apply time, ccenv reads the secrets file, finds matching keys, and substitutes the real values into the in-memory string before writing it to `~/.claude/mcp.json`. The token never touches the profiles directory.

**Why this is safer than putting tokens in the profile:**

A profile directory is the natural thing to share, push to GitHub, or copy to a colleague. If tokens lived there, a single `git push` would expose them. The secrets file lives under `~/.ccenv/`, owned by the current user, readable only by them (we recommend `chmod 600`). It is also the only file that needs to stay off Git — one simple rule rather than a list of exceptions.

We chose a plain `KEY=value` file over a `.env` loader library because it has zero dependencies and is trivially auditable. The trade-off is no support for multi-line values or comments inside values — acceptable for API tokens.

---

## 4. One thing I'd do differently with more time

**Atomic state writes.** Right now, `writeState()` calls `fs.writeFileSync()` directly. If the machine loses power between deleting the old files and writing the new state, ccenv has no record of what was written and cannot clean up. The fix is a two-phase write:

1. Write the new state to `state.json.tmp`.
2. On success, `fs.renameSync('state.json.tmp', 'state.json')` — atomic on POSIX.

I chose not to do this in the first pass because it adds error-recovery logic (what if the `.tmp` file exists at startup?) that I wanted to reason through carefully. In a tool that runs unattended or on flaky hardware it would be the first thing I'd add.

I picked plain file copying over symlinks because it makes state trivially inspectable (`cat ~/.claude/mcp.json` always shows you exactly what Claude Code reads) and avoids symlink-specific edge cases across filesystems. With more time I'd evaluate whether symlinks would simplify the profile-inheritance stretch goal.
