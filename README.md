# antidot

Vibecoded macOS daemon that deletes .DS_Store files in your git repos and ._* resource forks on external drives as they appear.

Watches for and automatically deletes:

- `._*` resource forks under `/Volumes/` (external drives)
- `.DS_Store` and similar files in configured paths (unless gitignored)

Uses native FSEvents via Bun's recursive file watcher for minimal CPU/battery impact.

## Install

```bash
bun install
```

## Usage

```bash
# Run in foreground
bun run index.ts

# Verbose mode
bun run index.ts -v

# Dry run (show what would be deleted)
bun run index.ts -n

# Install as background service (runs on login)
bun run index.ts --install

# Uninstall service
bun run index.ts --uninstall
```

## Configuration

Create `~/.config/antidot/config.json`:

```json
{
  "resourceForks": {
    "enabled": true,
    "paths": ["/Volumes"],
    "exclude": ["/Volumes/TimeMachine"]
  },
  "clutter": {
    "enabled": true,
    "patterns": [".DS_Store", ".AppleDouble", ".LSOverride", "._*"],
    "paths": ["/Users/you/Code", "/Users/you/Projects"],
    "exclude": ["node_modules", ".git"],
    "respectGitignore": true
  },
  "dryRun": false,
  "verbose": false
}
```

### Config Options

| Option | Description |
|--------|-------------|
| `resourceForks.paths` | Directories to watch for `._*` files |
| `resourceForks.exclude` | Paths to skip |
| `clutter.patterns` | File patterns to delete |
| `clutter.paths` | Directories to watch for clutter |
| `clutter.exclude` | Subdirectories to ignore (e.g. node_modules) |
| `clutter.respectGitignore` | Skip files listed in .gitignore |
| `dryRun` | Log deletions without actually deleting |
| `verbose` | Show detailed logs |

## How it works

1. Uses `fs.watch()` with `recursive: true` → maps to FSEvents on macOS
2. FSEvents is the most efficient way to watch files (used by Spotlight)
3. Checks `git check-ignore` for files in git repos before deleting
4. Caches git root lookups and gitignore results for speed
