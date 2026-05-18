# ccenv — Claude Code Environment Manager

Manage named configuration profiles for [Claude Code](https://docs.anthropic.com/en/docs/claude-code). Switch instantly between a DevOps setup and a Frontend setup — or any other profile you define.

```
$ ccenv apply devops      # ~/.claude/ now has Terraform + Jenkins config
$ ccenv apply frontend    # ~/.claude/ now has React + Figma config, devops gone
$ ccenv status            # shows which profile is active
```

---

## Requirements

- Node.js 18 or later
- macOS or Linux

---

## Install (under 5 minutes)

```bash
# 1. Clone and install
git clone https://github.com/your-org/ccenv.git
cd ccenv
npm install

# 2. Make the CLI globally available
npm link

# 3. Initialise — creates ~/.ccenv/ and copies example profiles
ccenv init

# 4. Add your API tokens
nano ~/.ccenv/secrets.env   # or use any editor

# 5. Apply a profile
ccenv apply devops
```

---

## Commands

| Command | What it does |
|---|---|
| `ccenv init` | Creates `~/.ccenv/`, copies example profiles, creates secrets template |
| `ccenv apply <profile>` | Removes current profile from `~/.claude/`, applies the new one |
| `ccenv switch <profile>` | Same as `apply` — friendlier name for interactive use |
| `ccenv status` | Shows the active profile and every file it manages |
| `ccenv list` | Lists all available profiles |
| `ccenv reset` | Removes all managed files from `~/.claude/`, clears state |

---

## Profiles

Profiles live in `~/.ccenv/profiles/<name>/`. Each profile contains:

```
my-profile/
├── profile.yaml      # declares which skills and instructions to use
├── CLAUDE.md         # instruction file written to ~/.claude/CLAUDE.md
├── mcp.json          # MCP server config (may contain {{PLACEHOLDERS}})
└── skills/
    ├── skill-a/
    │   └── README.md
    └── skill-b/
        └── README.md
```

### profile.yaml format

```yaml
name: devops
description: DevOps engineer setup
instructions: CLAUDE.md      # relative to profile dir
skills:
  - terraform-helper
  - jenkins-pipeline
```

### Bundled example profiles

| Profile | Skills | MCP Servers |
|---|---|---|
| `devops` | terraform-helper, jenkins-pipeline | terraform-registry, jenkins |
| `frontend` | react-conventions, figma-tokens | figma, storybook |

---

## Secrets

API tokens go in `~/.ccenv/secrets.env` (never committed to git):

```env
# ~/.ccenv/secrets.env
FIGMA_API_TOKEN=fig_xxx...
JENKINS_API_TOKEN=11abc...
```

Reference them in `mcp.json` as `{{PLACEHOLDER_NAME}}`:

```json
{
  "mcpServers": {
    "figma": {
      "env": { "FIGMA_API_TOKEN": "{{FIGMA_API_TOKEN}}" }
    }
  }
}
```

ccenv substitutes the real value at apply time. The token never touches the profile directory.

**Recommended:** `chmod 600 ~/.ccenv/secrets.env`

---

## How switching works

`apply` records every path it writes in `~/.ccenv/state.json`. The next `apply` reads that list and deletes exactly those files before writing the new profile. No files from the previous profile can survive — only files ccenv itself placed are ever removed.

---

## Run tests

```bash
npm test
```

---

## Project layout

```
ccenv/
├── src/
│   ├── cli.js        # all commands (init, apply, switch, status, list, reset)
│   ├── apply.js      # core apply/remove logic
│   ├── store.js      # state file read/write
│   └── secrets.js    # placeholder interpolation
├── profiles/
│   ├── devops/
│   └── frontend/
├── tests/
│   ├── apply.test.js
│   ├── store.test.js
│   └── secrets.test.js
├── .github/workflows/ci.yml
├── DESIGN.md
└── README.md
```
