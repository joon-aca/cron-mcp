/**
 * Unit tests for dry-run behavior in the SafetyEngine
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { safetyEngine } from "../../src/safety/safetyEngine.js";
import type { ApplyPlan, CronDiff, SafetyReport } from "../../src/safety/types.js";
import type { SafetyConfig } from "../../src/safety/config.js";

const cfg: SafetyConfig = {
  scope: { mode: "user", enforceScope: true },
  command: { enforceAllowlist: false, allowedCommandPrefixes: [], forbiddenSubstrings: [] },
  schedule: { minimumIntervalMinutes: 1, warnIfIntervalBelowMinutes: 5 },
  backup: { enabled: true, directory: "/tmp" },
};

function planOf(diff: CronDiff, safety: SafetyReport): ApplyPlan {
  return { diff, safety };
}

describe("safetyEngine.execute (dryRun)", () => {
  it("returns planned and does not set backupPath", async () => {
    const diff: CronDiff = {
      isNoop: false,
      before: "before",
      after: "after",
      changes: [{ type: "change", before: "a", after: "b" }],
      unified: "--- before\n+++ after",
    };

    const safety: SafetyReport = { issues: [], canProceed: true };
    const result = await safetyEngine.execute(planOf(diff, safety), "after", cfg, { dryRun: true });

    assert.strictEqual(result.status, "planned");
    assert.strictEqual(result.dryRun, true);
    assert.ok(result.diff);
    assert.ok(result.safety);
    assert.strictEqual(result.backupPath, undefined);
  });

  it("returns blocked with dryRun flag when safety cannot proceed", async () => {
    const diff: CronDiff = {
      isNoop: false,
      before: "before",
      after: "after",
      changes: [{ type: "add", after: "x" }],
    };

    const safety: SafetyReport = {
      canProceed: false,
      issues: [{ code: "write_failed", severity: "error", message: "blocked" }],
    };

    const result = await safetyEngine.execute(planOf(diff, safety), "after", cfg, { dryRun: true });
    assert.strictEqual(result.status, "blocked");
    assert.strictEqual(result.dryRun, true);
  });

  it("returns no-op and preserves dryRun flag when diff is noop", async () => {
    const diff: CronDiff = {
      isNoop: true,
      before: "same",
      after: "same",
      changes: [],
    };

    const safety: SafetyReport = { issues: [], canProceed: true };
    const result = await safetyEngine.execute(planOf(diff, safety), "same", cfg, { dryRun: true });

    assert.strictEqual(result.status, "no-op");
    assert.strictEqual(result.dryRun, true);
  });
});
