/**
 * Create or Update Job Tool - Create a new cron job or update existing
 */

import { z } from "zod";
import { readCrontab, writeCrontab } from "../../adapter/index.js";
import {
  parseCrontab,
  serializeCrontab,
  validateCronExpression,
  findDuplicatesByCommand,
  createCronJob,
  nlToCronExpression,
  isCronExpression,
  type CronJob,
  type ParsedCrontab,
} from "../../domain/index.js";

/**
 * Input schema for create_or_update_job
 */
export const createOrUpdateSchema = z.object({
  /** Command to execute */
  command: z.string().min(1),
  /** Schedule - cron expression OR natural language */
  schedule: z.string().min(1),
  /** Optional description */
  description: z.string().optional(),
  /** Force update if job with same command exists */
  forceUpdate: z.boolean().optional().default(false),
});

export type CreateOrUpdateInput = z.infer<typeof createOrUpdateSchema>;

export interface CreateOrUpdateResult {
  status: "created" | "updated" | "conflict" | "error";
  jobId?: string;
  schedule?: string;
  conflict?: {
    jobId: string;
    existingSchedule: string;
    message: string;
  };
  error?: string;
}

/**
 * Create a new cron job or update existing
 */
export async function createOrUpdateJob(input: CreateOrUpdateInput): Promise<CreateOrUpdateResult> {
  const { command, schedule, description, forceUpdate } = input;
  
  // 1. Convert natural language to cron if needed
  let cronExpr: string;
  try {
    if (isCronExpression(schedule)) {
      cronExpr = schedule;
    } else {
      cronExpr = nlToCronExpression(schedule);
    }
  } catch (err) {
    return {
      status: "error",
      error: `Failed to parse schedule: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  
  // 2. Validate the cron expression
  try {
    validateCronExpression(cronExpr);
  } catch (err) {
    return {
      status: "error",
      error: `Invalid cron expression: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  
  // 3. Load current crontab
  const snapshot = await readCrontab();
  if (snapshot.source === "error") {
    return {
      status: "error",
      error: `Failed to read crontab: ${snapshot.error}`,
    };
  }
  
  const parsed = parseCrontab(snapshot.lines);
  
  // 4. Check for duplicates
  const duplicates = findDuplicatesByCommand(command, parsed.jobs);
  
  if (duplicates.length > 0 && !forceUpdate) {
    const existing = duplicates[0];
    return {
      status: "conflict",
      conflict: {
        jobId: existing.id,
        existingSchedule: existing.schedule,
        message: `A job with command "${command}" already exists. Use forceUpdate=true to update it.`,
      },
    };
  }
  
  // 5. Create or update
  let resultJobId: string;
  let resultStatus: "created" | "updated";
  
  if (duplicates.length > 0) {
    // Update existing job
    const existing = duplicates[0];
    existing.schedule = cronExpr;
    if (description !== undefined) {
      existing.description = description;
    }
    existing.enabled = true;
    resultJobId = existing.id;
    resultStatus = "updated";
  } else {
    // Create new job
    const newJob = createCronJob(command, cronExpr, description);
    parsed.jobs.push(newJob);
    resultJobId = newJob.id;
    resultStatus = "created";
  }
  
  // 6. Write back
  try {
    const lines = serializeCrontab(parsed);
    await writeCrontab(lines);
  } catch (err) {
    return {
      status: "error",
      error: `Failed to write crontab: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  
  return {
    status: resultStatus,
    jobId: resultJobId,
    schedule: cronExpr,
  };
}
