/**
 * CronJob Model - Core domain type for cron jobs
 * This is the canonical representation of a cron job in Cron MCP
 */

/**
 * Represents a single cron job with all its metadata
 */
export type CronJob = {
  /** Stable unique identifier, stored in comment metadata */
  id: string;
  
  /** Cron expression (e.g., "0 2 * * 1" for every Monday at 2am) */
  schedule: string;
  
  /** The command to execute, including arguments */
  command: string;
  
  /** Human-friendly description of what this job does */
  description?: string;
  
  /** Whether the job is currently enabled (not commented out) */
  enabled: boolean;
  
  /** Whether this job is managed by cronmcp or a foreign entry */
  source: "managed" | "foreign";
  
  /** The raw lines from the crontab, including metadata comments */
  rawLines: string[];
};

/**
 * Represents the result of parsing a crontab
 */
export type ParsedCrontab = {
  /** All parsed cron jobs */
  jobs: CronJob[];
  
  /** Environment variable definitions (e.g., SHELL=/bin/bash) */
  envVars: Record<string, string>;
  
  /** Lines that couldn't be parsed (preserved for safety) */
  unparsedLines: string[];
};

/**
 * Conflict information when a job already exists
 */
export type JobConflict = {
  /** The existing job that conflicts */
  existingJob: CronJob;
  
  /** Type of conflict */
  conflictType: "same_command" | "same_id" | "same_schedule_command";
  
  /** Human-readable description of the conflict */
  message: string;
};

/**
 * Input for creating or updating a job
 */
export type JobInput = {
  /** Cron schedule expression or natural language */
  schedule: string;
  
  /** Command to execute */
  command: string;
  
  /** Optional description */
  description?: string;
  
  /** Whether the schedule is natural language (needs conversion) */
  isNaturalLanguage?: boolean;
};

/**
 * Result of a job operation
 */
export type JobOperationResult = {
  success: boolean;
  job?: CronJob;
  conflict?: JobConflict;
  backupPath?: string;
  message: string;
};
