/**
 * Scope Validator
 * 
 * Enforces operational boundaries:
 * 1. Foreign Job Protection: Prevent modifying jobs not managed by cronmcp
 * 2. User Scope: Ensure we are operating on the correct user's crontab (future)
 */

import type { CronJob } from "../domain/cronJobModel.js";
import type { ScopeConfig } from "./config.js";
import { 
  type SafetyReport, 
  type SafetyIssue, 
  createSafetyIssue, 
  createEmptySafetyReport 
} from "./types.js";

export interface ScopeValidator {
  /**
   * Validate that we are allowed to modify this specific job
   */
  validateJobModification(
    job: CronJob,
    cfg: ScopeConfig,
    options?: { allowForeignJobs?: boolean }
  ): SafetyReport;
}

export const scopeValidator: ScopeValidator = {
  validateJobModification(job: CronJob, cfg: ScopeConfig, options: { allowForeignJobs?: boolean } = {}): SafetyReport {
    // If scope enforcement is disabled, everything is allowed
    if (!cfg.enforceScope) {
      return createEmptySafetyReport();
    }

    // Explicit opt-in: allow modifying foreign jobs (high risk).
    if (options.allowForeignJobs === true) {
      return createEmptySafetyReport();
    }

    const issues: SafetyIssue[] = [];

    // Check if job is foreign (not managed by cronmcp)
    if (job.source === "foreign") {
      issues.push({
        code: "foreign_job_modification",
        severity: "error",
        message: "Cannot modify a foreign job (one not created/managed by cronmcp).",
        details: { 
          jobId: job.id,
          command: job.command,
          source: job.source
        },
      });
    }

    return {
      issues,
      canProceed: !issues.some(i => i.severity === "error"),
    };
  }
};
