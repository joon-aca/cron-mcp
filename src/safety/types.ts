/**
 * Safety Types - Core contracts for the safety layer
 * 
 * These types define the safety report structure used across all validators
 * and the mutation response format for MCP tools.
 */

import type { CronJob } from "../domain/cronJobModel.js";

// ============================================================================
// Safety Issue Types
// ============================================================================

export type SafetyIssueSeverity = "error" | "warning";

export type SafetyIssueCode =
  | "command_not_allowed"
  | "command_forbidden_pattern"
  | "schedule_invalid"
  | "schedule_too_frequent"
  | "scope_violation"
  | "foreign_job_modification"
  | "job_conflict"
  | "backup_failed"
  | "write_failed";

/**
 * A single safety issue detected during validation
 */
export interface SafetyIssue {
  code: SafetyIssueCode;
  severity: SafetyIssueSeverity;
  message: string;
  details?: Record<string, unknown>;
}

/**
 * Aggregated safety report from all validators
 */
export interface SafetyReport {
  issues: SafetyIssue[];
  /** true if there are no severity === "error" issues */
  canProceed: boolean;
}

// ============================================================================
// Diff Types
// ============================================================================

export type DiffChangeType = "add" | "remove" | "change";

/**
 * A single change in the diff
 */
export interface DiffChange {
  type: DiffChangeType;
  /** Present for remove/change */
  before?: string;
  /** Present for add/change */
  after?: string;
}

/**
 * Complete diff between two crontab states
 */
export interface CronDiff {
  /** True if before === after */
  isNoop: boolean;
  /** Original crontab content */
  before: string;
  /** New crontab content */
  after: string;
  /** Individual line changes */
  changes: DiffChange[];
  /** Human-readable unified diff format */
  unified?: string;
}

// ============================================================================
// Apply Plan Types
// ============================================================================

/**
 * The result of SafetyEngine.planApply()
 * Contains the diff and safety report, but NO mutation has occurred yet.
 */
export interface ApplyPlan {
  diff: CronDiff;
  safety: SafetyReport;
}

/**
 * Context provided to SafetyEngine for validation
 */
export interface SafetyContext {
  /** Crontab content before mutation */
  beforeCrontab: string;
  /** Crontab content after proposed mutation */
  afterCrontab: string;
  /** Parsed jobs from before state */
  jobsBefore: CronJob[];
  /** Parsed jobs from after state */
  jobsAfter: CronJob[];
  /** Jobs that this operation intends to add/modify/delete */
  affectedJobs: CronJob[];
}

// ============================================================================
// Mutation Response Types (for MCP tools)
// ============================================================================

export type MutationStatus = "applied" | "blocked" | "no-op" | "planned";

/**
 * Standard response format for all mutating MCP tools
 */
export interface MutationResponse {
  status: MutationStatus;
  /** True if this mutation was a dry-run (planned but not applied) */
  dryRun?: boolean;
  /** The affected job (for single-job operations) */
  job?: CronJob;
  /** Affected jobs (for multi-job operations) */
  jobs?: CronJob[];
  /** The diff that was (or would be) applied */
  diff?: CronDiff;
  /** Safety report with any issues/warnings */
  safety: SafetyReport;
  /** Path to backup file (if created) */
  backupPath?: string;
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Create an empty (passing) SafetyReport
 */
export function createEmptySafetyReport(): SafetyReport {
  return { issues: [], canProceed: true };
}

/**
 * Merge multiple SafetyReports into one
 */
export function mergeSafetyReports(...reports: SafetyReport[]): SafetyReport {
  const allIssues = reports.flatMap(r => r.issues);
  const hasError = allIssues.some(i => i.severity === "error");
  return {
    issues: allIssues,
    canProceed: !hasError,
  };
}

/**
 * Create a SafetyReport with a single issue
 */
export function createSafetyIssue(
  code: SafetyIssueCode,
  severity: SafetyIssueSeverity,
  message: string,
  details?: Record<string, unknown>
): SafetyReport {
  const issue: SafetyIssue = { code, severity, message, details };
  return {
    issues: [issue],
    canProceed: severity !== "error",
  };
}
