# Cron MCP — Development Roadmap

A concrete, step-by-step development plan for building the Cron MCP server.

---

## Phase Overview

| Phase | Description | Status |
| ----- | ----------- | ------ |
| 1 | Repository Bootstrap & Project Skeleton | ✅ Complete |
| 2 | Cron Adapter Layer | ✅ Complete |
| 3 | Domain Model Layer | ✅ Complete |
| 4 | MCP Interface Layer (Tools) | ✅ Complete |
| 5 | Safety Features | 🟨 In Progress |
| 6 | Testing Suite | 🟨 In Progress |
| 7 | MVP Completion | 🟨 In Progress |
| 8 | Extended Features | 🔲 Future |

---

## Current Repository Status (Dec 30, 2025)

Based on the current repo contents under `src/mcp/tools/` and `src/safety/`:

- **Phase 4 is implemented**: all 7 MCP tools exist and are registered in `src/mcp/tools/index.ts`.
- **Safety layer exists and is wired into mutation tools** (`createOrUpdate`, `enable`, `disable`, `delete`), including diff + backup + validation + atomic write.
- **Testing has started**: unit tests exist in `test/unit/` for parser and round-trip behavior.

Notes / Plan deviations (worth deciding explicitly):

- The safety config loader supports **YAML (preferred)** and **JSON** (`~/.cronmcp/config.yaml|yml|json`).
- Backup/diff functionality exists both in `src/util/*` and in the newer `src/safety/*` layer.

---

## PHASE 1 — Repository Bootstrap & Project Skeleton ✅

### Completed

- [x] Initialize repository with `master` branch
- [x] Node.js/TypeScript project setup (ESM modules)
- [x] Directory structure created
- [x] Dependencies installed:
  - `@modelcontextprotocol/sdk` — MCP server framework
  - `cron-parser` — Cron expression parsing/validation
  - `later` — Natural language schedule parsing
  - `execa` — Safe shell execution
  - `uuid` — Job ID generation
  - `yaml` — Configuration file support
- [x] TypeScript configuration (`tsconfig.json`)
- [x] ESLint configuration (`.eslintrc.json`)
- [x] Systemd service file (`systemd/cron-mcp.service`)

### Project Structure

```
cron-mcp/
├── src/
│   ├── adapter/
│   │   ├── crontabReader.ts
│   │   ├── crontabWriter.ts
│   │   └── index.ts
│   ├── domain/
│   │   ├── cronJobModel.ts
│   │   ├── cronParser.ts
│   │   ├── cronSerializer.ts
│   │   ├── cronValidator.ts
│   │   ├── jobMetadata.ts
│   │   └── index.ts
│   ├── mcp/
│   │   ├── server.ts
│   │   └── tools/
│   │       └── index.ts
│   ├── util/
│   │   ├── shell.ts
│   │   ├── backup.ts
│   │   ├── diff.ts
│   │   └── index.ts
│   └── index.ts
├── dist/
├── test/
├── systemd/
├── package.json
├── tsconfig.json
└── INSTALL.md
```

---

## PHASE 2 — Cron Adapter Layer ✅

### Completed

- [x] `src/adapter/crontabReader.ts`
  - `readCrontab()` — Execute `crontab -l`, return lines array
  - `readCrontabForUser(user)` — Read another user's crontab
  - Handle "no crontab for user" gracefully (return empty array)

- [x] `src/adapter/crontabWriter.ts`
  - `writeCrontab(lines, options)` — Write via `crontab -`
  - `writeCrontabForUser(user, lines, options)` — Write for specific user
  - `removeCrontab(options)` — Remove crontab entirely
  - Automatic backup before every write

- [x] `src/util/shell.ts`
  - `runShell(cmd, args, opts)` — Safe command execution via `execa`
  - Stdin piping support for `crontab -`
  - Consistent locale (`LC_ALL=C`)

- [x] `src/util/backup.ts`
  - `writeBackup(content)` — Timestamped backup files
  - `listBackups()` — List available backups
  - `readBackup(path)` — Restore from backup
  - `pruneBackups(keepCount)` — Clean old backups
  - Default location: `~/.cronmcp/backups/`

---

## PHASE 3 — Domain Model Layer ✅

### Completed

- [x] `src/domain/cronJobModel.ts`
  - `CronJob` type with id, schedule, command, description, enabled, source, rawLines
  - `ParsedCrontab` type for full crontab representation
  - `JobConflict`, `JobInput`, `JobOperationResult` types

- [x] `src/domain/jobMetadata.ts`
  - Parse `# cronmcp:id=xxx` and `# cronmcp:desc=xxx` comments
  - Serialize metadata back to comment lines
  - `generateJobId()` — Short UUID generation
  - `createNewMetadata()`, `updateMetadata()` helpers

- [x] `src/domain/cronParser.ts`
  - `parseCrontab(lines)` → `ParsedCrontab`
  - Handle enabled and disabled (commented) cron entries
  - Detect managed vs foreign jobs
  - Preserve environment variables
  - Track unparsed lines for safety

- [x] `src/domain/cronSerializer.ts`
  - `serializeCrontab(parsed)` → lines array
  - `serializeJob(job)` — Single job to lines
  - Preserve foreign entries unchanged
  - Proper metadata comment formatting

- [x] `src/domain/cronValidator.ts`
  - `validateCronExpression(expr)` — Via cron-parser
  - `validateCommandPath(cmd, allowedPrefixes)` — Allow-list check
  - `validateCommandExists(cmd)` — File exists + executable
  - `findDuplicatesByCommand()` — Duplicate detection
  - `validateNewJob()` — Comprehensive validation

---

## PHASE 4 — MCP Interface Layer (Tools) ✅

### Implemented

All 7 tools are present under `src/mcp/tools/` and registered by the MCP server:

#### Tool 1: `cron_list_jobs`
- Load crontab via adapter
- Parse into CronJob array
- Generate human-readable schedule summaries
- Return sorted by: enabled/disabled, managed/foreign

#### Tool 2: `cron_create_or_update_job`
- Accept schedule (cron or natural language) + command + description
- Convert NL to cron if needed
- Validate expression and command
- Check for duplicates → return conflict if found
- Create new job with metadata
- Serialize and write

#### Tool 3: `cron_disable_job`
- Disable (comment out) a job by ID

#### Tool 4: `cron_enable_job`
- Enable (uncomment) a job by ID

#### Tool 5: `cron_delete_job`
- Delete a job by ID

#### Tool 6: `cron_explain_schedule`
- Parse cron expression
- Generate human-readable description
- Optionally include next occurrences

#### Tool 7: `cron_nl_to_cron`
- Parse natural language via `later`
- Convert to a 5-field cron expression
- Return cron + explanation

---

## PHASE 5 — Safety Features 🟨

### Implemented

- Diff computation and structured diff output (Safety Diff Engine)
- Safety configuration loader (currently JSON)
- Command/schedule/scope validators
- Backup-before-write inside the Safety Engine
- Mutation tools run through the Safety Engine before writing

### Still To Implement / Decide

- [ ] Decide config format: keep JSON or add YAML support (and update docs accordingly)
- [ ] Dry-run mode (compute diff + safety report but skip write)
- [ ] Standardize structured error codes (e.g., explicit duplicate/conflict code)

---

## PHASE 6 — Testing Suite 🟨

### Implemented

- Unit tests exist for parser + round-trip stability under `test/unit/`

### Still To Implement

- [ ] Unit tests for validators (cron, command, schedule interval)
- [ ] Unit tests for metadata edge-cases (missing id/desc, malformed tags)
- [ ] Unit tests for NL→cron engine (common phrases + failure cases)
- [ ] Integration tests with a mock `crontab` binary / adapter
- [ ] MCP tool response format + end-to-end tool behavior tests

---

## PHASE 7 — MVP Completion Criteria 🔲

MVP is complete when:

- [ ] MCP server runs and connects via stdio
- [ ] All 7 tools implemented and functional
- [ ] Metadata model stable (IDs persist across edits)
- [ ] Foreign entries preserved 100%
- [ ] Natural-language scheduling works for common patterns
- [ ] Backup system functional
- [ ] Basic error handling in place

---

## Implementation Checklist (Next)

An ordered checklist of the remaining work to reach a solid MVP:

1) **Tool UX/Inputs**
- [ ] Allow `cron_enable_job` / `cron_disable_job` / `cron_delete_job` to target by **jobId OR command** (plan originally allowed both)
- [ ] Standardize tool outputs (success/no-op/blocked) so every tool returns a predictable envelope

2) **Safety + Config**
- [ ] Decide and document config format (JSON vs YAML); implement YAML loader only if needed
- [ ] Add `dryRun` support to all mutation tools (produce diff + safety report without writing)
- [ ] Add a dedicated safety issue code for duplicates/conflicts (so create/update conflicts aren’t encoded as `write_failed`)

3) **Testing**
- [ ] Add unit tests for `src/safety/*Validator.ts` modules
- [ ] Add unit tests for NL parsing in `src/domain/nlToCronEngine.ts`
- [ ] Add integration tests for tool flows using a mocked crontab adapter (no real system crontab mutation)

4) **MVP Validation**
- [ ] Verify end-to-end: `npm run build && npm start` and exercise tools against a controlled crontab fixture (test harness)

---

## PHASE 8 — Extended Features (Post-MVP) 🔲

Future enhancements:

1. Multi-server orchestration via SSH
2. Global cron inventory dashboard
3. Job execution log integration (journalctl)
4. Secret/environment variable injection
5. Auto-repair suggestions for failed jobs
6. Dry-run/sandbox execution testing
7. Cron expression builder UI
8. Job dependency chains

---

## Quick Reference

### npm Scripts

```bash
npm run build    # Compile TypeScript
npm start        # Run the server
npm run dev      # Build + run
npm run lint     # ESLint check
npm run clean    # Remove dist/
```

### Key Files

| File | Purpose |
| ---- | ------- |
| `src/index.ts` | Entry point |
| `src/mcp/server.ts` | MCP server setup |
| `src/domain/cronParser.ts` | Crontab parsing logic |
| `src/domain/cronSerializer.ts` | Crontab serialization |
| `src/adapter/crontabReader.ts` | Read from system |
| `src/adapter/crontabWriter.ts` | Write to system |
