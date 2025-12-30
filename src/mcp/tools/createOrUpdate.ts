/**
 * Create or Update Job Tool - Create a new cron job or update existing
 */

import { z } from "zod";
import { readCrontab } from "../../adapter/index.js";
import {
  parseCrontab,
  serializeCrontab,
  validateCronExpression,
  findDuplicatesByCommand,
  createCronJob,
  nlToCronExpression,
  isCronExpression,
  type CronJob,
} from "../../domain/index.js";
import { 
  loadSafetyConfig, 
  safetyEngine, 
  scopeValidator,
  type MutationResponse,
  createSafetyIssue,
  createEmptySafetyReport
} from "../../safety/index.js";

/**
 * Input schema for create_or_update_job
 */
export const createOrUpdateSchema = z.object({
  /** Optional crontab user (e.g. "root"). Requires the server process to have permission. */
  user: z.string().min(1).optional(),
  /** Command to execute */
  command: z.string().min(1),
  /** Schedule - cron expression OR natural language */
  schedule: z.string().min(1),
  /** Optional description */
  description: z.string().optional(),
  /** Force update if job with same command exists */
  forceUpdate: z.boolean().optional().default(false),
  /** If true, compute diff + safety but do not write */
  dryRun: z.boolean().optional().default(false),
  /** Dangerous: allow modifying foreign jobs (not created/managed by cronmcp). */
  allowForeignJobs: z.boolean().optional().default(false),
});

export type CreateOrUpdateInput = z.infer<typeof createOrUpdateSchema>;

/**
 * Create a new cron job or update existing
 */
export async function createOrUpdateJob(input: CreateOrUpdateInput): Promise<MutationResponse> {
  const { user, command, schedule, description, forceUpdate, dryRun, allowForeignJobs } = input;
  
  // Load safety config
  const cfg = await loadSafetyConfig();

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
      status: "blocked",
      safety: createSafetyIssue(
        "schedule_invalid",
        "error",
        `Failed to parse schedule: ${err instanceof Error ? err.message : String(err)}`
      )
    };
  }
  
  // 2. Validate the cron expression
  try {
    validateCronExpression(cronExpr);
  } catch (err) {
    return {
      status: "blocked",
      safety: createSafetyIssue(
        "schedule_invalid",
        "error",
        `Invalid cron expression: ${err instanceof Error ? err.message : String(err)}`
      )
    };
  }
  
  // 3. Load current crontab
  const snapshot = await readCrontab({ user });
  if (snapshot.source === "error") {
    return {
      status: "blocked",
      safety: createSafetyIssue(
        "write_failed",
        "error",
        `Failed to read crontab: ${snapshot.error}`
      )
    };
  }
  
  const beforeCrontab = snapshot.lines.join("\n");
  const parsed = parseCrontab(snapshot.lines);
  // Keep a copy of original jobs for safety context
  const jobsBefore = [...parsed.jobs];
  
  // 4. Check for duplicates
  const duplicates = findDuplicatesByCommand(command, parsed.jobs);
  
  if (duplicates.length > 0 && !forceUpdate) {
    const existing = duplicates[0];
    return {
      status: "blocked",
      safety: createSafetyIssue(
        "job_conflict",
        "warning",
        `A job with command "${command}" already exists. Use forceUpdate=true to update it.`,
        {
          conflict: {
            jobId: existing.id,
            existingSchedule: existing.schedule,
          }
        }
      )
    };
  }
  
  // 5. Create or update (in memory)
  let resultJob: CronJob;
  
  if (duplicates.length > 0) {
    // Update existing job
    const existing = duplicates[0];
    existing.schedule = cronExpr;
    if (description !== undefined) {
      existing.description = description;
    }
    existing.enabled = true;
    resultJob = existing;
  } else {
    // Create new job
    const newJob = createCronJob(command, cronExpr, description);
    parsed.jobs.push(newJob);

    // If the parsed crontab has segments (it always does when parsed from text),
    // we must also append a segment for the new job; otherwise serializeCrontab
    // will ignore it and the diff will appear as a no-op.
    if (parsed.segments) {
      const newJobIndex = parsed.jobs.length - 1;
      const last = parsed.segments[parsed.segments.length - 1];
      const lastIsBlankRaw =
        last?.kind === "raw" && last.lines.length > 0 && last.lines[last.lines.length - 1].trim() === "";

      if (parsed.segments.length > 0 && !lastIsBlankRaw) {
        parsed.segments.push({ kind: "raw", lines: [""] });
      }
      parsed.segments.push({ kind: "job", jobIndex: newJobIndex });
    }
    resultJob = newJob;
  }
  
  // 6. Serialize to get proposed state
  const afterCrontab = serializeCrontab(parsed).join("\n");
  
  // 7. Run Safety Engine
  const ctx = {
    beforeCrontab,
    afterCrontab,
    jobsBefore,
    jobsAfter: parsed.jobs,
    affectedJobs: [resultJob]
  };
  
  const plan = await safetyEngine.planApply(ctx, cfg);
  // If the update targets a foreign job, allowForeignJobs must be explicitly enabled.
  // (Scope enforcement can also be disabled via config.)
  if (resultJob.source === "foreign") {
    const scopeReport = scopeValidator.validateJobModification(resultJob, cfg.scope, { allowForeignJobs });
    if (!scopeReport.canProceed) {
      return {
        status: "blocked",
        diff: plan.diff,
        safety: scopeReport,
        dryRun: dryRun || undefined,
      };
    }
  }

  const result = await safetyEngine.execute(plan, afterCrontab, cfg, { dryRun, user });
  
  // Attach the job object to the result if successful
  if (result.status === "applied" || result.status === "planned") {
    result.job = resultJob;
  }
  
  return result;
}
