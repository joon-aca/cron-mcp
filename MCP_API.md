# cron-mcp MCP Wrapper Contract

This document defines the tool interface contract exposed by **cron-mcp** over the Model Context Protocol (MCP). It’s intended for teams building a calling-app “wrapper” around the server’s tools.

## Transport + Parsing

- cron-mcp runs as an MCP server over **stdio**.
- Each tool invocation returns an MCP tool result shaped like:

```json
{
  "content": [
    {
      "type": "text",
      "text": "{ ...JSON payload... }"
    }
  ]
}
```

- The wrapper should:
  1) read `content[0].text`
  2) `JSON.parse(...)` it
  3) treat the parsed object as the **Tool Envelope** below.

## Tool Envelope (stable)

All tools return a standardized JSON payload inside the MCP `text` content.

```ts
type ToolStatus = "ok" | "applied" | "no-op" | "planned" | "blocked";

type ToolEnvelope<T> =
  | {
      tool: string;
      ok: true;
      status: Exclude<ToolStatus, "blocked">;
      result: T;
    }
  | {
      tool: string;
      ok: false;
      status: "blocked";
      error: { message: string };
      result?: unknown; // often includes structured safety info for mutation tools
    };
```

### Status semantics

- `ok`: successful read-only tool result.
- `applied`: a mutation was executed and written to crontab.
- `planned`: a mutation **would** be applied, but was a **dry-run** (no write).
- `no-op`: request was valid but resulted in no changes.
- `blocked`: request failed validation or safety checks and was not applied.

## Safety + Mutation Result Types

Mutating tools return a `MutationResponse` inside the tool envelope `result`.

```ts
type SafetyIssueSeverity = "error" | "warning";

type SafetyIssueCode =
  | "command_not_allowed"
  | "command_forbidden_pattern"
  | "schedule_invalid"
  | "schedule_too_frequent"
  | "scope_violation"
  | "foreign_job_modification"
  | "job_conflict"
  | "backup_failed"
  | "write_failed";

type SafetyIssue = {
  code: SafetyIssueCode;
  severity: SafetyIssueSeverity;
  message: string;
  details?: Record<string, unknown>;
};

type SafetyReport = {
  issues: SafetyIssue[];
  canProceed: boolean;
};

type DiffChangeType = "add" | "remove" | "change";

type DiffChange = {
  type: DiffChangeType;
  before?: string;
  after?: string;
};

type CronDiff = {
  isNoop: boolean;
  before: string;
  after: string;
  changes: DiffChange[];
  unified?: string;
};

type MutationStatus = "applied" | "blocked" | "no-op" | "planned";

type MutationResponse = {
  status: MutationStatus;
  dryRun?: boolean;
  job?: CronJob;   // single-job operations
  jobs?: CronJob[];
  diff?: CronDiff;
  safety: SafetyReport;
  backupPath?: string;
};
```

### CronJob shape (common fields)

The wrapper should treat these fields as stable:

```ts
type CronJob = {
  id: string;
  schedule: string;
  command: string;
  description?: string;
  enabled: boolean;
  source: "managed" | "foreign";
  rawLines: string[];
};
```

## Job Targeting (jobId vs command)

Some mutation tools accept a selector of **exactly one**:

- `jobId`: stable managed-job ID
- `command`: command string match

Rules:
- The tool input must include **exactly one** of `jobId` or `command`.
- When using `command`, it must resolve to **exactly one** job; otherwise the tool returns `blocked`.

## Operating On Root (or other users)

All crontab-interacting tools accept an optional `user` parameter. Example: `"user": "root"`.

Important:
- Reading/writing `root` requires the cron-mcp process to have permission (run as root, or run with passwordless sudo / appropriate privileges).
- MCP tools cannot do interactive sudo password prompting.

## Foreign Job Modification (dangerous)

By default, cron-mcp refuses to modify jobs that were not created/managed by cron-mcp (`source: "foreign"`).

For advanced use (including many root-crontab workflows), mutating tools accept `allowForeignJobs: true` to explicitly opt in.
This is high risk and should only be enabled in trusted environments.

## Tools

The server registers exactly these 7 tools.

### 1) cron_list_jobs

**Purpose:** list jobs, optionally filtered.

Input:
```ts
{
  user?: string;
  enabled?: boolean;
  source?: "managed" | "foreign";
}
```

Output (on success):
```ts
ToolEnvelope<{ jobs: Array<{
  id: string;
  schedule: string;
  humanSchedule: string;
  command: string;
  description: string | null;
  enabled: boolean;
  source: "managed" | "foreign";
}> }>
```

### 2) cron_create_or_update_job

**Purpose:** create a new managed job, or update an existing job with the same `command`.

Input:
```ts
{
  user?: string;
  command: string;
  schedule: string;      // cron expression OR natural language
  description?: string;
  forceUpdate?: boolean; // default false
  dryRun?: boolean;      // default false
  allowForeignJobs?: boolean; // default false (DANGEROUS)
}
```

Notes:
- If `schedule` is not cron-like, cron-mcp attempts NL→cron conversion.
- If a job with the same command already exists and `forceUpdate` is not set, the operation is `blocked` with a `job_conflict` safety issue.

Output:
- `status` is one of: `applied` | `planned` | `no-op` | `blocked`.
- On `applied`/`planned`, `result.job` contains the created/updated job.

### 3) cron_disable_job

**Purpose:** disable a job (comment it out) without removing it.

Input:
```ts
{
  user?: string;
  jobId?: string;
  command?: string;
  dryRun?: boolean; // default false
  allowForeignJobs?: boolean; // default false (DANGEROUS)
}
```

Output: `ToolEnvelope<MutationResponse>`

### 4) cron_enable_job

**Purpose:** enable a previously-disabled job.

Input:
```ts
{
  user?: string;
  jobId?: string;
  command?: string;
  dryRun?: boolean; // default false
  allowForeignJobs?: boolean; // default false (DANGEROUS)
}
```

Output: `ToolEnvelope<MutationResponse>`

### 5) cron_delete_job

**Purpose:** delete a job entirely.

Input:
```ts
{
  user?: string;
  jobId?: string;
  command?: string;
  dryRun?: boolean; // default false
  allowForeignJobs?: boolean; // default false (DANGEROUS)
}
```

Output: `ToolEnvelope<MutationResponse>`

### 6) cron_explain_schedule

**Purpose:** explain a cron expression and optionally return upcoming run times.

Input:
```ts
{
  schedule: string;
  showNextOccurrences?: number; // 0..10, default 3
}
```

Output:
- On valid schedule: `ok: true, status: "ok"`.
- On invalid schedule: `ok: false, status: "blocked"`.

Result shape:
```ts
{
  schedule: string;
  explanation: string;
  nextOccurrences?: string[]; // ISO timestamps
  valid: boolean;
  error?: string;
}
```

### 7) cron_nl_to_cron

**Purpose:** convert a natural language schedule to a cron expression (no crontab changes).

Input:
```ts
{
  text: string;
}
```

Output:
- On success: `ok: true, status: "ok"`.
- On failure: `ok: false, status: "blocked"`.

Result shape:
```ts
{
  input: string;
  cron: string;
  explanation: string;
  valid: boolean;
  error?: string;
}
```

## Example Flows

### Create job (dry-run)

Tool call:
```json
{
  "tool": "cron_create_or_update_job",
  "args": {
    "command": "/opt/app/run.sh",
    "schedule": "every weekday at 9am",
    "dryRun": true,
    "forceUpdate": false
  }
}
```

Tool result payload (wrapper parses `content[0].text`):
```json
{
  "tool": "cron_create_or_update_job",
  "ok": true,
  "status": "planned",
  "result": {
    "status": "planned",
    "dryRun": true,
    "diff": { "isNoop": false, "before": "...", "after": "...", "changes": [] },
    "safety": { "issues": [], "canProceed": true },
    "job": { "id": "...", "schedule": "0 9 * * 1-5", "command": "/opt/app/run.sh", "enabled": true, "source": "managed", "rawLines": [] }
  }
}
```

### Disable job by command

```json
{
  "tool": "cron_disable_job",
  "args": { "command": "/opt/app/run.sh", "dryRun": false }
}
```

### Handle blocked responses

- If `ok: false`, the wrapper should:
  - display `error.message`
  - if `result` is present and looks like `MutationResponse`, surface `result.safety.issues` (codes + severity) to users.

## Configuration Notes (for wrappers)

cron-mcp loads its safety configuration from disk. Wrappers can force a specific config file path by setting either:

- `CRON_MCP_CONFIG=/absolute/path/to/config.yaml`
- `CRONMCP_CONFIG=/absolute/path/to/config.yaml`

(Explicit path takes precedence over default search paths.)

Default search order (when no env var is set):
- `~/.cronmcp/config.yaml`
- `~/.cronmcp/config.yml`
- `~/.cronmcp/config.json`
- `/etc/cronmcp/config.yaml`
- `/etc/cronmcp/config.yml`
- `/etc/cronmcp/config.json`
