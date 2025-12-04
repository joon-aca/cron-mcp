/**
 * Command Validator
 * 
 * Enforces safety policies on shell commands:
 * 1. Allow-list enforcement (optional)
 * 2. Deny-list enforcement (forbidden substrings)
 */

import type { CommandValidationConfig } from "./config.js";
import { 
  type SafetyReport, 
  type SafetyIssue, 
  createSafetyIssue, 
  createEmptySafetyReport 
} from "./types.js";

export interface CommandValidator {
  validate(command: string, cfg: CommandValidationConfig): SafetyReport;
}

export const commandValidator: CommandValidator = {
  validate(command: string, cfg: CommandValidationConfig): SafetyReport {
    const issues: SafetyIssue[] = [];
    const normalizedCommand = command.trim();

    // 1. Allow-list Enforcement (Prefix Check)
    if (cfg.enforceAllowlist && cfg.allowedCommandPrefixes.length > 0) {
      // Extract the executable (first token)
      // Handles simple cases. Complex shell pipelines might need smarter parsing,
      // but for v1 safety, checking the entry point is the standard.
      const executable = normalizedCommand.split(/\s+/)[0];
      
      const isAllowed = cfg.allowedCommandPrefixes.some(prefix => 
        executable.startsWith(prefix)
      );

      if (!isAllowed) {
        issues.push({
          code: "command_not_allowed",
          severity: "error",
          message: `Command executable '${executable}' is not in the allowed prefixes list.`,
          details: { 
            executable,
            allowedPrefixes: cfg.allowedCommandPrefixes 
          },
        });
      }
    }

    // 2. Deny-list Enforcement (Forbidden Substrings)
    for (const pattern of cfg.forbiddenSubstrings) {
      if (normalizedCommand.includes(pattern)) {
        issues.push({
          code: "command_forbidden_pattern",
          severity: "error",
          message: `Command contains forbidden pattern: "${pattern}"`,
          details: { pattern },
        });
      }
    }

    return {
      issues,
      canProceed: !issues.some(i => i.severity === "error"),
    };
  }
};
