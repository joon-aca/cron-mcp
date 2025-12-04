# Cron MCP
Here is a **coherent, clean, complete project summary + base specification** for the Cron MCP project.
This is written as if for a project README, design doc, or proposal — a canonical foundation you can build the implementation on.

We're going to use this as the start of the development process. We'll lay out steps for development based on the description below. 

---

# 📘 **Cron MCP — Conversational Cron Management via Model Context Protocol**

## **Overview**

Cron MCP is a Model Context Protocol (MCP) server that exposes a **safe, structured, conversational interface** for managing Unix cron jobs.
Instead of manually editing crontab files or navigating multiple servers, users can describe scheduling intentions in natural language and rely on the Cron MCP to translate, validate, and apply those changes reliably.

Cron MCP acts as a local agent on each server, providing **LLM-safe tools** for:

* Listing scheduled cron tasks
* Creating new jobs from natural-language schedules
* Updating existing jobs when scripts change
* Enabling/disabling/commenting jobs
* Removing jobs entirely
* Converting cron expressions to human-readable descriptions
* Translating natural language into cron expressions

It is effectively **“ChatOps for crontab,”** built atop MCP so that modern chat-based developer tools (VS Code, Claude, others) can manage cron as a first-class capability.

---

# ⭐ **Core Problem Being Solved**

Traditional cron management is:

* Error-prone (`*/123 * * 1-7 *` typos happen)
* Non-discoverable (“What’s running on this box?”)
* Hard to maintain (“Is this script already scheduled?”)
* Spread across many servers with inconsistent formats
* Lacks metadata, descriptions, and history
* Not friendly to dynamic environments or conversational tools

Cron MCP provides:

* **Structured, validated, idempotent cron editing**
* **Natural-language scheduling**
* **Job metadata & stable identifiers**
* **Safe diffs and reversible updates**
* **Expose-only-safe-operations** boundary for AI tools

This unlocks a new workflow:

> “Run `/opt/app/cleanup.sh` every Monday at 2pm on prod.”
> The MCP server translates → validates → applies → confirms.

---

# 🧩 **High-Level Architecture**

Cron MCP consists of three internal layers:

### **1. Cron Adapter Layer**

Responsible for:

* Running `crontab -l` and `crontab -`
* Parsing raw crontab text into structured entries
* Serializing updated entries back to valid cron syntax
* Preserving comments, foreign entries, blank lines, and environment directives

This isolates all system interactions.

### **2. Cron Domain Model Layer**

Provides:

* A normalized `CronJob` model
* Stable job IDs stored in adjacent comment blocks
* Job descriptions
* Enable/disable behavior
* Duplicate detection (script-path matching)
* Safety validation (expression validity, allowed command paths, etc.)

This layer is **cron-aware**, not just text-aware.

### **3. MCP Interface Layer**

Exposes tools to the client:

* `cron_list_jobs`
* `cron_create_or_update_job`
* `cron_disable_job`
* `cron_enable_job`
* `cron_delete_job`
* `cron_explain_schedule`
* `cron_from_natural_language`

The client (LLM) uses these tools to perform operations safely and repeatably.

---

# 🧱 **CronJob Model**

Cron MCP represents every cron job internally as:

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

### Metadata storage in crontab:

Each managed job will appear as:

```
# cronmcp:id=cron-1a2b3c
# cronmcp:desc=Weekly cleanup tasks
0 2 * * 1 /opt/app/cleanup.sh --prune 30
```

Disabled jobs are commented but metadata remains intact.

This preserves reversibility, auditability, and safe updates.

---

# 🔧 **Operations the Cron MCP Supports**

### **1. List jobs**

Returns all jobs, categorized:

* Enabled / disabled
* Managed / foreign
* With English schedule summaries

### **2. Create job (new script)**

Steps:

1. Natural language → cron expression
2. Validate expression
3. Assert script path & permissions
4. Ensure no conflicting managed job exists
5. Add new entry with metadata block

### **3. Update job (script already scheduled)**

If a script path matches an existing entry:

* MCP returns a conflict descriptor
* Client asks user whether to update/duplicate/cancel
* MCP applies the chosen behavior

### **4. Disable / enable**

Comment/uncomment job while preserving metadata.

### **5. Delete (remove entirely)**

Remove block (metadata + command).

### **6. Explain schedule**

Cron → Human language
Example: `"0 14 * * 1"` → `"Every Monday at 14:00 (server local time)"`

### **7. Natural-language scheduling**

Example inputs:

* “Every weekday at 6am”
* “First day of the month at midnight”
* “Every 15 minutes”
* “Mondays and Thursdays at 2pm”

These are converted via a language interpreter (later.js / Duckling / LLM).

---

# 🔒 **Safety Model**

Cron MCP enforces:

### **1. No arbitrary file editing**

Cron MCP controls **only** the crontab.

### **2. Expression validation**

A schedule must parse successfully before writing.

### **3. Optional command allow-lists**

Configurable paths such as:

```yaml
allowedCommandPrefixes:
  - "/opt/app"
  - "/usr/local/bin"
```

### **4. Safe diffs**

Before applying updates:

* Internally generate diff
* Apply atomically via `crontab -`

### **5. Backups**

Store last version in e.g.:

`/var/backups/cronmcp-<timestamp>.bak`

### **6. Multi-user scoping**

MCP may be configured per:

* System-wide cron
* User cron (`crontab -u deploy`)

Default is user-level for safety.

---

# 🏗️ **Deployment Model**

Cron MCP runs as a small daemon on the target server.

### Standard deployment:

* Install via devops/bootstrap script
* Run as a dedicated user via systemd
* Expose a **local Unix socket** or **localhost-only port**
* Clients discover and interact with the MCP endpoint

### Multi-server model:

You can deploy one Cron MCP per host, or centralize via SSH-based orchestration (optional).

---

# ✨ **Typical Usage Flows**

### **Add a job**

> User: “Run `/opt/app/cleanup.sh` every Monday at 2pm.”

→ MCP interprets
→ Converts schedule
→ Detects existing job (if any)
→ Writes safe diff
→ Responds with structured confirmation

---

### **List jobs**

> User: “What’s scheduled on this server right now?”

→ MCP returns structured list with English summaries.

---

### **Edit schedule**

> User: “Change the cleanup job to run every day at 3am.”

→ MCP finds job by ID or command
→ Updates schedule
→ Writes back

---

### **Disable job**

> User: “Disable the old backup job.”

→ MCP comments block and acknowledges.

---

### **Delete job**

> User: “Remove the old report generator.”

→ MCP deletes block + comments.

---

# 🔮 **Why this project matters**

Cron MCP becomes:

* A **standardized machine interface** for cron
* A foundation for ChatOps automation
* Safer than letting LLMs edit crontab directly
* A major convenience for developers who live in terminals
* A layer that turns "cron" into a predictable, introspectable system
* A glue layer for devops, observability, and audit systems

This fills a long-standing gap:
Cron has existed for 40 years without a structured API.
Cron MCP makes it programmable, safe, and conversational.

---

# 🧭 **Project Goals**

1. Provide a **robust domain model** for cron jobs.
2. Offer **stable MCP tools** for all important operations.
3. Maintain a clean, reversible, human-readable crontab.
4. Guarantee **safety and predictability** of operations.
5. Deploy easily as a lightweight agent on any Linux server.
6. Support multi-server/multi-environment workflows.
7. Enable rich conversational automation in modern IDEs and chat clients.

---

# 📦 **Minimum Viable Product Scope**

The MVP should include:

* MCP tools:

  * list_jobs
  * create_or_update_job
  * disable_job
  * enable_job
  * delete_job
  * explain_schedule
  * nl_to_cron (optional but recommended)

* Comment-based metadata

* Duplicate script detection

* High-quality cron parsing/validation

* Safe serialization

* Systemd deployment instructions

This gives a complete usable system from day one.

---


#personal/projects