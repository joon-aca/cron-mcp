Perfect. Now that we have a **clean, canonical project summary**, the next step is to turn this into a **development plan** — a practical, ordered roadmap that you can hand directly to engineers or start implementing yourself.

Below is a **concrete, detailed, step-by-step development plan** broken into phases, with explicit implementation steps, module boundaries, file structures, and recommended libraries. This isn’t fluffy “high-level guidance”; it’s an opinionated build plan.

---

# 🚀 **Cron MCP — Structured Development Roadmap**

## **PHASE 1 — Repository Bootstrap & Project Skeleton**

### **1. Initialize Repository**

* Create a new repo `cron-mcp` (default branch `master` per your instruction).
* Use Node.js for the MCP server (best integration ecosystem, strong cron parsing libs).
* Project structure:

```
cron-mcp/
  src/
    adapter/
      crontabReader.ts
      crontabWriter.ts
    domain/
      cronParser.ts
      cronSerializer.ts
      cronJobModel.ts
      cronValidator.ts
      jobMetadata.ts
    mcp/
      server.ts
      tools/
        listJobs.ts
        createOrUpdate.ts
        disable.ts
        enable.ts
        delete.ts
        explainSchedule.ts
        nlToCron.ts
    util/
      shell.ts
      diff.ts
      backup.ts
  test/
  package.json
  README.md
  systemd/
    cron-mcp.service
```

### **2. Choose Libraries**

These are strong picks:

| Purpose                 | Library                               |
| ----------------------- | ------------------------------------- |
| Cron parsing/validation | `cron-parser`                         |
| Natural-language → cron | `later.js`, plus fallback LLM support |
| Safe shell execution    | `execa`                               |
| MCP server framework    | `@modelcontextprotocol/sdk`           |

### **3. Implement a shell wrapper utility**

`src/util/shell.ts`:

* `run(cmd: string, args: string[])`
* Capture stdout/stderr
* Always sanitize environment
* Enforce localhost-only behavior

This becomes the boundary between MCP and the OS.

---

# 🧱 **PHASE 2 — Cron Adapter Layer**

This is the layer that interacts with actual `crontab(1)`.

### **4. Implement `crontabReader.ts`**

Responsibilities:

* Execute `crontab -l`
* Return raw crontab text
* If no crontab exists, return empty string

Detailed steps:

1. Call shell wrapper: `run("crontab", ["-l"])`.
2. If exit code ≠ 0 and stderr includes “no crontab for”, treat as empty.
3. Split text into lines, preserve whitespace.

### **5. Implement `crontabWriter.ts`**

Responsibilities:

* Accept final serialized crontab text
* Write via `crontab -`
* Create backup before writing

Steps:

1. Write backup to `/var/backups/cronmcp-<timestamp>.bak`.
2. Pipe new contents into `crontab -`.

### **6. Adapter must *never* try to interpret cron**

It moves **raw text in/out**, not semantics.

---

# 🧩 **PHASE 3 — Domain Model Layer**

This is the “heart” of the project.

### **7. Implement `cronJobModel.ts`**

Define the canonical `CronJob` type exactly as in the spec.

### **8. Implement `jobMetadata.ts`**

Parse metadata blocks:

```
# cronmcp:id=xxxx
# cronmcp:desc=...
<schedule> <command>
```

Capabilities:

* Extract metadata from comment lines
* Write metadata back out
* Detect unknown (foreign) entries
* Maintain stable IDs (e.g., UUIDv4 or ULIDs)

### **9. Implement `cronParser.ts`**

Input:

* Raw crontab lines array

Output:

* Array of `CronJob` entries

Algorithm:

1. Walk line-by-line.
2. When encountering metadata comments, accumulate them.
3. When encountering a cron entry, bind it with the accumulated metadata.
4. On blank/comment lines without metadata, treat as foreign or noise.
5. Mark job as disabled if command line begins with `#`.

Important detail:

* Preserve `rawLines` so we can maintain exact formatting.

### **10. Implement `cronValidator.ts`**

Capabilities:

* Validate cron expression using `cron-parser.parseExpression()`.
* Validate command path:

  * Check allowed prefixes
  * Verify file exists with `fs.stat`
  * Verify executable bit
* Validate uniqueness (script duplicates)

### **11. Implement `cronSerializer.ts`**

Responsibilities:

* Convert array of `CronJob` objects → chronologically serialized crontab text.
* Emit metadata lines exactly:

  ```
  # cronmcp:id=...
  # cronmcp:desc=...
  ```
* Emit command line:

  * Enabled: `* * * * * command ...`
  * Disabled: `# * * * * * command ...`

**Must preserve foreign entries** unchanged and in place.

---

# 🧨 **PHASE 4 — MCP Interface Layer**

Each MCP tool maps cleanly to a domain operation.

## **Tool 1 — list_jobs**

Implementation details:

* Load crontab
* Parse into CronJobs
* For each:

  * Compute natural-language schedule summary
* Return sorted output:

  * enabled/disabled
  * managed/foreign

## **Tool 2 — create_or_update_job**

Steps:

1. Parse NL schedule → cron (if needed)
2. Validate
3. Load all jobs
4. Look for existing job matching same command path:

   * If found → return a structured "conflict" response
5. Create metadata ID
6. Add entry
7. Serialize + write

Return job details.

## **Tool 3 — disable_job**

* Locate by ID or command
* Mark `enabled = false`
* Serialize + write

## **Tool 4 — enable_job**

Inverse of above.

## **Tool 5 — delete_job**

* Remove metadata block + line
* Serialize + write

## **Tool 6 — explain_schedule**

* Parse cron → human-readable summary
* Use `cron-parser` + custom logic

## **Tool 7 — nl_to_cron**

Natural-language schedule considerations:

* Use `later.parse.text` as first-pass
* Fallback to small rules-engine for common patterns
* Reserve optional LLM fallback for edge cases

Return canonical cron expression.

---

# 🧬 **PHASE 5 — Safety Features**

### **12. Safe-diff**

Implement a diff display for human confirmations.

### **13. Backups**

Use timestamped files:

```
/var/backups/cronmcp/<YYYYMMDD-HHMMSS>.bak
```

### **14. Allow-list enforcement**

Add config file:

`/etc/cronmcp/config.yaml`:

```yaml
allowedCommandPrefixes:
  - /opt/app
  - /usr/local/bin
```

### **15. systemd service**

`systemd/cron-mcp.service`:

```
[Unit]
Description=Cron MCP Server
After=network.target

[Service]
ExecStart=/usr/bin/node /opt/cron-mcp/dist/mcp/server.js
User=cronmcp
Group=cronmcp
Restart=always

[Install]
WantedBy=multi-user.target
```

---

# 🧱 **PHASE 6 — Testing Suite**

### **16. Unit tests**

* Parsing cron + metadata
* Serializing round-trip stability
* Natural-language schedule parsing
* Duplicate detection
* Invalid schedule rejection

### **17. Integration tests**

* Spawn a temporary “fake crontab” using a stub binary
* Verify writing/reading correctness

---

# 🎯 **PHASE 7 — MVP Completion Criteria**

The MVP is done when:

* ✔ MCP server runs on localhost
* ✔ All tools implemented
* ✔ Metadata model stable
* ✔ Foreign entries preserved 100%
* ✔ Natural-language scheduling succeeds for at least 90% of common patterns
* ✔ Deployment script functional
* ✔ Diff + backup system works

---

# 📡 **PHASE 8 — Extended Features (Post-MVP)**

1. Multi-server orchestration (SSH)
2. Global cron inventory dashboard
3. Job execution logs (journalctl integration)
4. Secret injection for commands
5. Auto-repair suggestions for failed jobs
6. Cron sandbox testing (“dry-run execution”)

---

If you'd like, the next step is:

### ✅ Generate the actual **initial project scaffold (file structure + starter code)**

or

### ✅ Write the **MCP tool definitions (JSON schema)** for each operation

or

### ✅ Implement the **parsing + metadata system** first (the hardest part)

Tell me which path you want to take next, and I’ll produce the exact code.
