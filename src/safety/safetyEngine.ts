/**
 * Safety Engine
 * 
 * The central coordinator for all safety checks, diffing, and atomic writes.
 * This is the single entry point for any operation that modifies the crontab.
 */

import { writeCrontab } from "../adapter/crontabWriter.js";
import { diffEngine } from "./diffEngine.js";
import { commandValidator } from "./commandValidator.js";
import { scheduleValidator } from "./scheduleValidator.js";
import { scopeValidator } from "./scopeValidator.js";
import { backupService } from "./backupService.js";
import type { SafetyConfig } from "./config.js";
import {
  type SafetyContext,
  type ApplyPlan,
  type MutationResponse,
  type SafetyIssue,
  createEmptySafetyReport,
} from "./types.js";

export interface SafetyEngine {
  /**
   * Analyze the proposed change and generate a safety plan.
   * Does NOT modify the system.
   */
  planApply(ctx: SafetyContext, cfg: SafetyConfig): Promise<ApplyPlan>;

  /**
   * Execute the plan if safety checks pass.
   * Handles backup and atomic write.
   */
  execute(
    plan: ApplyPlan,
    afterCrontab: string,
    cfg: SafetyConfig,
    options?: { dryRun?: boolean; user?: string }
  ): Promise<MutationResponse>;
}

export const safetyEngine: SafetyEngine = {
  async planApply(ctx: SafetyContext, cfg: SafetyConfig): Promise<ApplyPlan> {
    const allIssues: SafetyIssue[] = [];

    // 1. Compute Diff
    const diff = diffEngine.compute(ctx.beforeCrontab, ctx.afterCrontab);

    // 2. Validate Affected Jobs
    for (const job of ctx.affectedJobs) {
      // Command Validation
      const cmdReport = commandValidator.validate(job.command, cfg.command);
      allIssues.push(...cmdReport.issues);

      // Schedule Validation
      const schedReport = scheduleValidator.validate(job.schedule, cfg.schedule);
      allIssues.push(...schedReport.issues);

      // Scope/Foreign Job Validation
      const scopeReport = scopeValidator.validateJobModification(job, cfg.scope);
      allIssues.push(...scopeReport.issues);
    }

    const canProceed = !allIssues.some(i => i.severity === "error");

    return {
      diff,
      safety: {
        issues: allIssues,
        canProceed,
      },
    };
  },

  async execute(
    plan: ApplyPlan,
    afterCrontab: string,
    cfg: SafetyConfig,
    options: { dryRun?: boolean; user?: string } = {}
  ): Promise<MutationResponse> {
    const dryRun = options.dryRun === true;
    const user = options.user;

    // 1. Refuse if blocked by safety
    if (!plan.safety.canProceed) {
      return {
        status: "blocked",
        dryRun: dryRun || undefined,
        diff: plan.diff,
        safety: plan.safety,
      };
    }

    // 2. Handle No-op
    if (plan.diff.isNoop) {
      return {
        status: "no-op",
        dryRun: dryRun || undefined,
        diff: plan.diff,
        safety: plan.safety,
      };
    }

    // 2.5 Dry-run: return planned change without writing
    if (dryRun) {
      return {
        status: "planned",
        dryRun: true,
        diff: plan.diff,
        safety: plan.safety,
      };
    }

    // 3. Create Backup of OLD content (before state)
    const backup = await backupService.createBackup(plan.diff.before, cfg.backup);
    
    if (!backup.success) {
      // If backup fails, we treat it as a safety error and abort
      const issues = [...plan.safety.issues];
      issues.push({
        code: "backup_failed",
        severity: "error",
        message: "Failed to create backup of current crontab. Aborting write.",
        details: { error: backup.error },
      });

      return {
        status: "blocked",
        dryRun: dryRun || undefined,
        diff: plan.diff,
        safety: { issues, canProceed: false },
      };
    }

    // 4. Write New Crontab
    try {
      // We skip the internal backup of writeCrontab because we just did it manually
      // (and we backed up the OLD content, whereas writeCrontab backs up NEW)
      await writeCrontab(afterCrontab, { skipBackup: true, user });
    } catch (error: any) {
      const issues = [...plan.safety.issues];
      issues.push({
        code: "write_failed",
        severity: "error",
        message: "Failed to write new crontab.",
        details: { error: error.message },
      });

      return {
        status: "blocked",
        dryRun: dryRun || undefined,
        diff: plan.diff,
        safety: { issues, canProceed: false },
        backupPath: backup.path, // Return backup path so user knows we saved state
      };
    }

    // 5. Success
    return {
      status: "applied",
      dryRun: dryRun || undefined,
      diff: plan.diff,
      safety: plan.safety,
      backupPath: backup.path,
    };
  }
};
