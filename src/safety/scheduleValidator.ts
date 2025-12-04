/**
 * Schedule Validator
 * 
 * Validates cron expressions for syntax and safety (frequency).
 */

import parser from "cron-parser";
import type { ScheduleValidationConfig } from "./config.js";
import { 
  type SafetyReport, 
  type SafetyIssue, 
  createSafetyIssue, 
  createEmptySafetyReport 
} from "./types.js";

export interface ScheduleValidator {
  validate(expr: string, cfg: ScheduleValidationConfig): SafetyReport;
}

export const scheduleValidator: ScheduleValidator = {
  validate(expr: string, cfg: ScheduleValidationConfig): SafetyReport {
    const issues: SafetyIssue[] = [];

    // 1. Syntax Validation
    try {
      // Try to parse and get next date to ensure it's valid
      const interval = parser.parseExpression(expr);
      
      // 2. Frequency Guard
      // We need at least two occurrences to calculate interval
      if (cfg.minimumIntervalMinutes > 0 || cfg.warnIfIntervalBelowMinutes > 0) {
        const t1 = interval.next().toDate().getTime();
        const t2 = interval.next().toDate().getTime();
        const diffMs = t2 - t1;
        const diffMinutes = diffMs / (1000 * 60);

        // Check for hard error (too frequent)
        if (diffMinutes < cfg.minimumIntervalMinutes) {
          issues.push({
            code: "schedule_too_frequent",
            severity: "error",
            message: `Schedule runs every ${diffMinutes.toFixed(2)} minutes, which is below the minimum allowed (${cfg.minimumIntervalMinutes} min).`,
            details: { 
              intervalMinutes: diffMinutes,
              minimumAllowed: cfg.minimumIntervalMinutes
            },
          });
        } 
        // Check for warning (frequent but allowed)
        else if (diffMinutes < cfg.warnIfIntervalBelowMinutes) {
          issues.push({
            code: "schedule_too_frequent",
            severity: "warning",
            message: `Schedule runs every ${diffMinutes.toFixed(2)} minutes. This is frequent (warning threshold: ${cfg.warnIfIntervalBelowMinutes} min).`,
            details: { 
              intervalMinutes: diffMinutes,
              warningThreshold: cfg.warnIfIntervalBelowMinutes
            },
          });
        }
      }

    } catch (err: any) {
      issues.push({
        code: "schedule_invalid",
        severity: "error",
        message: `Invalid cron expression: ${expr}`,
        details: { error: err.message },
      });
    }

    return {
      issues,
      canProceed: !issues.some(i => i.severity === "error"),
    };
  }
};
