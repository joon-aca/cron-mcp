# Cron MCP

A **Model Context Protocol (MCP) server** for safe, conversational management of Unix cron jobs.

Instead of manually editing crontab files, describe your scheduling intentions in natural language and let Cron MCP translate, validate, and apply changes reliably.

## Features

- **List** all scheduled cron jobs with human-readable summaries
- **Create** new jobs from natural-language schedules
- **Update** existing jobs when scripts change
- **Enable/Disable** jobs without removing them
- **Delete** jobs entirely
- **Explain** cron expressions in plain English
- **Translate** natural language to cron expressions

## Installation

```bash
# Clone the repository
git clone https://github.com/joon-aca/cron-mcp.git
cd cron-mcp

# Install dependencies
pnpm install

# Build
pnpm run build

# Run
pnpm start
```

For a step-by-step “recipe” setup, see QUICKSTART.md.

## Quickstart

For a simple recipe (build → connect → dry-run → apply), see QUICKSTART.md.

## Requirements

- Node.js 18+
- Unix-like system with `crontab` command

## Usage with MCP Clients

Add to your MCP client configuration (e.g., Claude Desktop `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "cron-mcp": {
      "command": "node",
      "args": ["/path/to/cron-mcp/dist/index.js"]
    }
  }
}
```

## Wrapper/API Contract

If you’re building an application wrapper around cron-mcp’s MCP tools, see MCP_API.md.

## Project Structure

```
cron-mcp/
├── src/
│   ├── adapter/           # Crontab read/write (OS boundary)
│   │   ├── crontabReader.ts
│   │   ├── crontabWriter.ts
│   │   └── index.ts
│   ├── domain/            # Core business logic
│   │   ├── cronJobModel.ts    # CronJob type definitions
│   │   ├── cronParser.ts      # Parse crontab → CronJob[]
│   │   ├── cronSerializer.ts  # CronJob[] → crontab text
│   │   ├── cronValidator.ts   # Validation logic
│   │   ├── jobMetadata.ts     # Metadata comment handling
│   │   └── index.ts
│   ├── mcp/               # MCP server & tools
│   │   ├── server.ts          # Main MCP server
│   │   └── tools/
│   │       └── index.ts       # Tool registration
│   ├── util/              # Utilities
│   │   ├── shell.ts           # Safe shell execution
│   │   ├── backup.ts          # Crontab backups
│   │   ├── diff.ts            # Diff display
│   │   └── index.ts
│   └── index.ts           # Entry point
├── dist/                  # Compiled output
├── test/                  # Test suite
├── systemd/               # Systemd service file
├── package.json
├── tsconfig.json
└── INSTALL.md
```

## How It Works

### Metadata Storage

Cron MCP stores job metadata in comments above each managed entry:

```cron
# cronmcp:id=a1b2c3d4
# cronmcp:desc=Weekly cleanup tasks
0 2 * * 1 /opt/app/cleanup.sh --prune 30
```

This allows:
- Stable job identification across edits
- Human-readable descriptions
- Safe enable/disable (commenting preserves metadata)
- Clear distinction between managed and foreign jobs

### CronJob Model

```ts
type CronJob = {
  id: string;               // stable, comment-encoded, MCP-safe
  schedule: string;         // cron expression
  command: string;          // raw command, including args
  description?: string;     // human-friendly summary
  enabled: boolean;         // enabled vs commented-out
  source: "managed" | "foreign";
  rawLines: string[];       // lines from the crontab including comments
};
```

### Safety Model

- **No arbitrary file editing** — only controls crontab
- **Expression validation** — schedules must parse before writing
- **Optional command allow-lists** — restrict to approved paths
- **Automatic backups** — stored before every write (`~/.cronmcp/backups/`)
- **Atomic writes** — uses `crontab -` for safe updates

### Configuration

Cron MCP reads safety configuration from disk (YAML preferred; JSON also supported).

Paths are tried in order:

1. `~/.cronmcp/config.yaml`
2. `~/.cronmcp/config.yml`
3. `~/.cronmcp/config.json`
4. `/etc/cronmcp/config.yaml`
5. `/etc/cronmcp/config.yml`
6. `/etc/cronmcp/config.json`

Example `~/.cronmcp/config.yaml`:

```yaml
command:
  enforceAllowlist: true
  allowedCommandPrefixes:
    - /opt/app
backup:
  enabled: true
  directory: ~/.cronmcp/backups
```

## Development

```bash
pnpm run build    # Compile TypeScript
pnpm start        # Run the server
pnpm run dev      # Build + run
pnpm run lint     # ESLint check
pnpm run clean    # Remove dist/
```

## MCP Tools

| Tool | Description |
| ---- | ----------- |
| `cron_list_jobs` | List all cron jobs with schedule summaries |
| `cron_create_or_update_job` | Create new job or update existing |
| `cron_disable_job` | Disable a job (comment out) |
| `cron_enable_job` | Enable a disabled job |
| `cron_delete_job` | Remove a job entirely |
| `cron_explain_schedule` | Convert cron expression to English |
| `cron_nl_to_cron` | Convert natural language to cron |

## License

MIT
