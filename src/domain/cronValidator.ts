/**
 * Cron Validator - Validate cron expressions and commands
 * 
 * Provides validation for:
 * - Cron expression syntax
 * - Command paths (against allow-list)
 * - File existence and permissions
 * - Duplicate detection
 */

import parser from "cron-parser";
import fs from "node:fs/promises";
import path from "node:path";
import { CronJob } from "./cronJobModel.js";

/**
 * Validation error with details
 */
export class CronValidationError extends Error {
  constructor(
    message: string,
    public readonly field: string,
    public readonly value: string
  ) {
    super(message);
    this.name = "CronValidationError";
  }
}

/**
 * Validate a cron expression syntax
 * @param expression - The cron expression to validate (5 fields)
 * @throws CronValidationError if invalid
 */
export function validateCronExpression(expression: string): void {
  try {
    parser.parseExpression(expression);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Invalid cron expression";
    throw new CronValidationError(
      `Invalid cron expression: ${message}`,
      "schedule",
      expression
    );
  }
}

/**
 * Validate a command against allowed prefixes
 * @param command - The command string
 * @param allowedPrefixes - List of allowed path prefixes
 * @throws CronValidationError if not allowed
 */
export function validateCommandPath(
  command: string,
  allowedPrefixes: string[]
): void {
  // If no prefixes configured, allow all (but warn)
  if (allowedPrefixes.length === 0) {
    return;
  }

  // Extract the executable path from the command
  // Handle cases like: /path/to/script.sh arg1 arg2
  // Or: /usr/bin/env python /path/to/script.py
  const parts = command.trim().split(/\s+/);
  const executable = parts[0];

  // Check if executable starts with any allowed prefix
  const isAllowed = allowedPrefixes.some(prefix => 
    executable.startsWith(prefix)
  );

  if (!isAllowed) {
    throw new CronValidationError(
      `Command path not in allowed prefixes: ${allowedPrefixes.join(", ")}`,
      "command",
      executable
    );
  }
}

/**
 * Check if a file exists and is executable
 * @param filePath - Path to check
 * @returns Object with exists and executable flags
 */
export async function checkFilePermissions(
  filePath: string
): Promise<{ exists: boolean; executable: boolean; isFile: boolean }> {
  try {
    const stats = await fs.stat(filePath);
    const isFile = stats.isFile();
    
    // Check executable bit (any of user/group/other)
    const executable = (stats.mode & 0o111) !== 0;
    
    return { exists: true, executable, isFile };
  } catch {
    return { exists: false, executable: false, isFile: false };
  }
}

/**
 * Validate that a command's script exists and is executable
 * @param command - The command string
 * @throws CronValidationError if script doesn't exist or isn't executable
 */
export async function validateCommandExists(command: string): Promise<void> {
  // Extract the executable path
  const parts = command.trim().split(/\s+/);
  let executable = parts[0];

  // Skip validation for built-in commands or env wrappers
  if (!executable.startsWith("/")) {
    // Relative path or command name - skip validation
    return;
  }

  const { exists, executable: isExecutable, isFile } = await checkFilePermissions(executable);

  if (!exists) {
    throw new CronValidationError(
      `Command file does not exist: ${executable}`,
      "command",
      executable
    );
  }

  if (!isFile) {
    throw new CronValidationError(
      `Command path is not a file: ${executable}`,
      "command",
      executable
    );
  }

  if (!isExecutable) {
    throw new CronValidationError(
      `Command file is not executable: ${executable}`,
      "command",
      executable
    );
  }
}

/**
 * Find duplicate jobs by command
 * @param command - Command to check
 * @param existingJobs - List of existing jobs
 * @returns Matching jobs (if any)
 */
export function findDuplicatesByCommand(
  command: string,
  existingJobs: CronJob[]
): CronJob[] {
  // Normalize command for comparison
  const normalizedCommand = command.trim();
  
  return existingJobs.filter(job => {
    // Check for exact match
    if (job.command.trim() === normalizedCommand) {
      return true;
    }
    
    // Check for same script path (ignoring arguments)
    const existingScript = job.command.trim().split(/\s+/)[0];
    const newScript = normalizedCommand.split(/\s+/)[0];
    
    return existingScript === newScript;
  });
}

/**
 * Find a job by ID
 * @param id - Job ID to find
 * @param existingJobs - List of existing jobs
 * @returns The matching job or undefined
 */
export function findJobById(id: string, existingJobs: CronJob[]): CronJob | undefined {
  return existingJobs.find(job => job.id === id);
}

export type JobSelector =
  | { jobId: string; command?: never }
  | { jobId?: never; command: string };

/**
 * Find jobs matching a command string.
 * Uses the same matching semantics as duplicate detection:
 * - exact command match OR
 * - same executable/script path (ignoring args)
 */
export function findJobsByCommand(command: string, existingJobs: CronJob[]): CronJob[] {
  return findDuplicatesByCommand(command, existingJobs);
}

export type ResolveJobSelectorResult =
  | { ok: true; job: CronJob; matchedBy: "jobId" | "command" }
  | { ok: false; error: string; matchedBy: "jobId" | "command" | "none"; matches?: CronJob[] };

/**
 * Resolve a job selector to a single job.
 *
 * Rules:
 * - If jobId is provided: must match exactly one job.
 * - If command is provided: must match exactly one job by command semantics.
 *   Ambiguous matches are rejected so callers can ask users for a jobId.
 */
export function resolveJobSelector(
  selector: { jobId?: string; command?: string },
  existingJobs: CronJob[]
): ResolveJobSelectorResult {
  if (selector.jobId && selector.command) {
    return {
      ok: false,
      matchedBy: "none",
      error: "Provide exactly one of jobId or command (not both).",
    };
  }

  if (selector.jobId) {
    const job = findJobById(selector.jobId, existingJobs);
    if (!job) {
      return {
        ok: false,
        matchedBy: "jobId",
        error: `Job with ID "${selector.jobId}" not found.`,
      };
    }
    return { ok: true, matchedBy: "jobId", job };
  }

  if (selector.command) {
    const matches = findJobsByCommand(selector.command, existingJobs);
    if (matches.length === 0) {
      return {
        ok: false,
        matchedBy: "command",
        error: `No job found matching command "${selector.command}".`,
      };
    }

    if (matches.length > 1) {
      const ids = matches.map(j => j.id).join(", ");
      return {
        ok: false,
        matchedBy: "command",
        matches,
        error: `Command match is ambiguous (${matches.length} jobs: ${ids}). Please specify jobId instead.`,
      };
    }

    return { ok: true, matchedBy: "command", job: matches[0] };
  }

  return {
    ok: false,
    matchedBy: "none",
    error: "Missing selector: provide jobId or command.",
  };
}

/**
 * Comprehensive validation for a new job
 */
export interface ValidationOptions {
  allowedPrefixes?: string[];
  checkFileExists?: boolean;
  checkDuplicates?: boolean;
}

export interface ValidationResult {
  valid: boolean;
  errors: CronValidationError[];
  warnings: string[];
  duplicates: CronJob[];
}

export async function validateNewJob(
  schedule: string,
  command: string,
  existingJobs: CronJob[],
  options: ValidationOptions = {}
): Promise<ValidationResult> {
  const errors: CronValidationError[] = [];
  const warnings: string[] = [];
  let duplicates: CronJob[] = [];

  // Validate cron expression
  try {
    validateCronExpression(schedule);
  } catch (err) {
    if (err instanceof CronValidationError) {
      errors.push(err);
    }
  }

  // Validate command path against allow-list
  if (options.allowedPrefixes && options.allowedPrefixes.length > 0) {
    try {
      validateCommandPath(command, options.allowedPrefixes);
    } catch (err) {
      if (err instanceof CronValidationError) {
        errors.push(err);
      }
    }
  }

  // Check if command file exists
  if (options.checkFileExists !== false) {
    try {
      await validateCommandExists(command);
    } catch (err) {
      if (err instanceof CronValidationError) {
        // This is a warning, not an error (script might be created later)
        warnings.push(err.message);
      }
    }
  }

  // Check for duplicates
  if (options.checkDuplicates !== false) {
    duplicates = findDuplicatesByCommand(command, existingJobs);
    if (duplicates.length > 0) {
      warnings.push(
        `Found ${duplicates.length} existing job(s) with similar command`
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    duplicates,
  };
}
