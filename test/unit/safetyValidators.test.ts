/**
 * Unit tests for safety validators
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { commandValidator } from "../../src/safety/commandValidator.js";
import { scheduleValidator } from "../../src/safety/scheduleValidator.js";
import { scopeValidator } from "../../src/safety/scopeValidator.js";
import type { CommandValidationConfig, ScheduleValidationConfig, ScopeConfig } from "../../src/safety/config.js";
import type { CronJob } from "../../src/domain/cronJobModel.js";

describe("commandValidator", () => {
  it("blocks when enforceAllowlist is enabled and executable not allowed", () => {
    const cfg: CommandValidationConfig = {
      enforceAllowlist: true,
      allowedCommandPrefixes: ["/opt/app"],
      forbiddenSubstrings: [],
    };

    const report = commandValidator.validate("/usr/bin/ls -la", cfg);
    assert.strictEqual(report.canProceed, false);
    assert.strictEqual(report.issues.length, 1);
    assert.strictEqual(report.issues[0].code, "command_not_allowed");
  });

  it("allows when enforceAllowlist is enabled and executable is allowed", () => {
    const cfg: CommandValidationConfig = {
      enforceAllowlist: true,
      allowedCommandPrefixes: ["/opt/app"],
      forbiddenSubstrings: [],
    };

    const report = commandValidator.validate("/opt/app/run.sh --flag", cfg);
    assert.strictEqual(report.canProceed, true);
    assert.deepStrictEqual(report.issues, []);
  });

  it("blocks when command contains forbidden substring", () => {
    const cfg: CommandValidationConfig = {
      enforceAllowlist: false,
      allowedCommandPrefixes: [],
      forbiddenSubstrings: ["rm -rf /"],
    };

    const report = commandValidator.validate("rm -rf /", cfg);
    assert.strictEqual(report.canProceed, false);
    assert.ok(report.issues.some(i => i.code === "command_forbidden_pattern"));
  });
});

describe("scheduleValidator", () => {
  it("blocks invalid cron expressions", () => {
    const cfg: ScheduleValidationConfig = {
      minimumIntervalMinutes: 1,
      warnIfIntervalBelowMinutes: 5,
    };

    const report = scheduleValidator.validate("60 2 * * *", cfg);
    assert.strictEqual(report.canProceed, false);
    assert.ok(report.issues.some(i => i.code === "schedule_invalid"));
  });

  it("errors when schedule is too frequent", () => {
    const cfg: ScheduleValidationConfig = {
      minimumIntervalMinutes: 2,
      warnIfIntervalBelowMinutes: 5,
    };

    // every minute
    const report = scheduleValidator.validate("* * * * *", cfg);
    assert.strictEqual(report.canProceed, false);
    assert.ok(report.issues.some(i => i.code === "schedule_too_frequent" && i.severity === "error"));
  });

  it("warns when schedule is frequent but above minimum", () => {
    const cfg: ScheduleValidationConfig = {
      minimumIntervalMinutes: 1,
      warnIfIntervalBelowMinutes: 5,
    };

    // every 2 minutes
    const report = scheduleValidator.validate("*/2 * * * *", cfg);
    assert.strictEqual(report.canProceed, true);
    assert.ok(report.issues.some(i => i.code === "schedule_too_frequent" && i.severity === "warning"));
  });
});

describe("scopeValidator", () => {
  const foreignJob: CronJob = {
    id: "foreign-1",
    schedule: "0 * * * *",
    command: "/bin/true",
    enabled: true,
    source: "foreign",
    rawLines: ["0 * * * * /bin/true"],
  };

  it("blocks modification of foreign jobs when enforceScope is enabled", () => {
    const cfg: ScopeConfig = { mode: "user", enforceScope: true };
    const report = scopeValidator.validateJobModification(foreignJob, cfg);
    assert.strictEqual(report.canProceed, false);
    assert.ok(report.issues.some(i => i.code === "foreign_job_modification"));
  });

  it("allows modification of foreign jobs when explicitly allowed", () => {
    const cfg: ScopeConfig = { mode: "user", enforceScope: true };
    const report = scopeValidator.validateJobModification(foreignJob, cfg, { allowForeignJobs: true });
    assert.strictEqual(report.canProceed, true);
    assert.deepStrictEqual(report.issues, []);
  });

  it("allows modification when enforceScope is disabled", () => {
    const cfg: ScopeConfig = { mode: "user", enforceScope: false };
    const report = scopeValidator.validateJobModification(foreignJob, cfg);
    assert.strictEqual(report.canProceed, true);
    assert.deepStrictEqual(report.issues, []);
  });
});
