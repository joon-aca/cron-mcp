# Quickstart (cron-mcp)

A minimal recipe to build and run cron-mcp and call it from an MCP client.

## Prereqs

- Node.js 18+
- macOS or Linux with `crontab`

## 1) Install + build

```bash
git clone https://github.com/joon-aca/cron-mcp.git
cd cron-mcp
pnpm install
pnpm run build
```

## 2) Run from an MCP client

### Example: Claude Desktop-style MCP config

Point the MCP client at the compiled server entry:

```json
{
  "mcpServers": {
    "cron-mcp": {
      "command": "node",
      "args": ["/absolute/path/to/cron-mcp/dist/index.js"]
    }
  }
}
```

Restart the client.

By default, cron-mcp operates on the **current user’s crontab**.

## 3) Smoke test (read-only)

Call these tools first:

- `cron_list_jobs` (no args)
- `cron_nl_to_cron` with `{ "text": "every weekday at 9am" }`
- `cron_explain_schedule` with `{ "schedule": "0 9 * * 1-5" }`

All tools return an MCP `content[0].text` JSON envelope. If you’re writing a wrapper, see MCP_API.md.

## 4) Dry-run a mutation (recommended)

Create/update a job without writing:

Tool: `cron_create_or_update_job`

```json
{
  "command": "/opt/app/run.sh",
  "schedule": "every weekday at 9am",
  "description": "Demo job",
  "dryRun": true,
  "forceUpdate": false
}
```

Expected:
- Tool envelope: `ok: true`
- Status: `planned`
- Result contains a diff + safety report

## 5) Apply the mutation

Re-run the same call with:

```json
{ "dryRun": false }
```

Expected:
- Status: `applied` (or `no-op` if already applied)

## Configuration (optional)

cron-mcp loads safety configuration from disk (YAML preferred; JSON also supported). Typical path:

- `~/.cronmcp/config.yaml`

Example:

```yaml
command:
  enforceAllowlist: true
  allowedCommandPrefixes:
    - /opt/app
backup:
  enabled: true
  directory: ~/.cronmcp/backups
```

You can force a specific config file via env var:

- `CRON_MCP_CONFIG=/absolute/path/to/config.yaml`

## Danger Zone: root crontab

cron-mcp can also target another user’s crontab via the `user` parameter (example: `"user": "root"`).

This is intentionally treated as a **danger zone** because:
- it expands the blast radius of mistakes
- it often requires elevated privileges
- it may involve modifying existing “foreign” jobs not created by cron-mcp

Important constraints:
- The cron-mcp process must have permission to run `crontab -u root -l` and `crontab -u root -`.
- MCP tools cannot do interactive sudo password prompts (no TTY).

### Tier 1: read-only root access

If you only want to inspect root’s crontab state, you can call read-only tools with `user: "root"`.

Example:

Tool: `cron_list_jobs`

```json
{
  "user": "root"
}
```

If this fails with permissions, you must run cron-mcp with elevated privileges (see below).

### Tier 2: full read/write root access (fully warned)

To actually create/enable/disable/delete root jobs, cron-mcp must be launched with permission to write root’s crontab.

### Option A: Run cron-mcp as root (fully warned)

In your MCP client config, launch via non-interactive sudo:

```json
{
  "mcpServers": {
    "cron-root": {
      "command": "sudo",
      "args": ["-n", "node", "/Users/joon/dev/github/cron-mcp/dist/index.js"]
    }
  }
}
```

This requires `sudo -n` to succeed (NOPASSWD sudoers rule). If it can’t, it will fail instead of prompting.

### Editing existing root jobs (foreign jobs)

Root’s crontab will often contain jobs not created by cron-mcp (`source: "foreign"`). By default cron-mcp refuses to modify foreign jobs.

To explicitly opt in (dangerous), pass:

- `"allowForeignJobs": true`

Example:

```json
{
  "user": "root",
  "allowForeignJobs": true,
  "command": "/usr/local/bin/some-root-job",
  "dryRun": true
}
```

Recommendation:
- Always start with `"dryRun": true` and inspect the returned diff/safety report.
- Only set `allowForeignJobs: true` in trusted environments and only when you need to modify pre-existing root jobs.

## fiochat demo (if you have the wrapper)

1) Build cron-mcp (above)
2) Update the demo’s MCP server args to point at `/absolute/path/to/cron-mcp/dist/index.js`
3) Run:

```bash
cd /path/to/fiochat
cargo run --features mcp-integrations --example cron_mcp_demo
```
