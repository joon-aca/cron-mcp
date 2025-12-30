# Cron MCP Installation Guide

## Prerequisites

- Node.js 18 or later
- systemd (for service management)
- User with crontab access

## Quick Install

```bash
# Clone repository
git clone https://github.com/yourusername/cron-mcp.git
cd cron-mcp

# Install dependencies
npm install

# Build
npm run build

# Test locally
npm start
```

## Production Deployment

### 1. Create Service User

```bash
sudo useradd -r -s /bin/false cronmcp
```

### 2. Install Application

```bash
sudo mkdir -p /opt/cron-mcp
sudo cp -r dist package.json node_modules /opt/cron-mcp/
sudo chown -R cronmcp:cronmcp /opt/cron-mcp
```

### 3. Create Backup Directory

```bash
sudo mkdir -p /var/backups/cronmcp
sudo chown cronmcp:cronmcp /var/backups/cronmcp
```

### 4. Install systemd Service

```bash
sudo cp systemd/cron-mcp.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable cron-mcp
sudo systemctl start cron-mcp
```

### 5. Verify

```bash
sudo systemctl status cron-mcp
sudo journalctl -u cron-mcp -f
```

## Configuration

Cron MCP reads safety configuration from disk (YAML preferred, JSON also supported).

Paths are tried in order:

1. Explicit path (if you pass one in your own wrapper)
2. `~/.cronmcp/config.yaml`
3. `~/.cronmcp/config.yml`
4. `~/.cronmcp/config.json`
5. `/etc/cronmcp/config.yaml`
6. `/etc/cronmcp/config.yml`
7. `/etc/cronmcp/config.json`

Example `~/.cronmcp/config.yaml`:

```yaml
scope:
  mode: user
  enforceScope: true

command:
  enforceAllowlist: false
  allowedCommandPrefixes: []
  forbiddenSubstrings:
    - "rm -rf /"

schedule:
  minimumIntervalMinutes: 1
  warnIfIntervalBelowMinutes: 5

backup:
  enabled: true
  directory: ~/.cronmcp/backups
```

## MCP Client Configuration

Add to your MCP client configuration (e.g., Claude Desktop):

```json
{
  "mcpServers": {
    "cron-mcp": {
      "command": "node",
      "args": ["/opt/cron-mcp/dist/index.js"]
    }
  }
}
```
