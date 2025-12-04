# Cron MCP — Development Roadmap

A concrete, step-by-step development plan for building the Cron MCP server.

---

## Phase Overview

| Phase | Description | Status |
|-------|-------------|--------|
| 1 | Repository Bootstrap & Project Skeleton | ✅ Complete |
| 2 | Cron Adapter Layer | ✅ Complete |
| 3 | Domain Model Layer | ✅ Complete |
| 4 | MCP Interface Layer (Tools) | 🔲 Not Started |
| 5 | Safety Features | 🔲 Not Started |
| 6 | Testing Suite | 🔲 Not Started |
| 7 | MVP Completion | 🔲 Not Started |
| 8 | Extended Features | 🔲 Future |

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

## PHASE 4 — MCP Interface Layer 🔲

### To Implement

Each tool maps to domain operations:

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
- Find job by ID or command
- Set `enabled = false`
- Serialize and write (comments out the line)

#### Tool 4: `cron_enable_job`
- Find job by ID or command
- Set `enabled = true`
- Serialize and write (uncomments the line)

#### Tool 5: `cron_delete_job`
- Find job by ID or command
- Remove from jobs array
- Serialize and write

#### Tool 6: `cron_explain_schedule`
- Parse cron expression
- Generate human-readable description
- Example: `"0 14 * * 1"` → `"Every Monday at 2:00 PM"`

#### Tool 7: `cron_nl_to_cron`
- Parse natural language via `later.parse.text()`
- Convert to standard 5-field cron expression
- Handle common patterns:
  - "every Monday at 2pm"
  - "daily at midnight"
  - "every 15 minutes"
  - "first day of the month"

---

## PHASE 5 — Safety Features 🔲

### To Implement

- [ ] `src/util/diff.ts` — Enhanced diff display for confirmations
- [ ] Configuration file support (`~/.cronmcp/config.yaml`)
  - `allowedCommandPrefixes`
  - `backupDir`
  - `maxBackups`
- [ ] Structured error responses for all failure modes
- [ ] Dry-run mode for testing changes

---

## PHASE 6 — Testing Suite 🔲

### To Implement

- [ ] Unit tests for parser (various crontab formats)
- [ ] Unit tests for serializer (round-trip stability)
- [ ] Unit tests for validator
- [ ] Unit tests for metadata handling
- [ ] Integration tests with mock crontab binary
- [ ] MCP tool response format tests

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
|------|---------|
| `src/index.ts` | Entry point |
| `src/mcp/server.ts` | MCP server setup |
| `src/domain/cronParser.ts` | Crontab parsing logic |
| `src/domain/cronSerializer.ts` | Crontab serialization |
| `src/adapter/crontabReader.ts` | Read from system |
| `src/adapter/crontabWriter.ts` | Write to system |
