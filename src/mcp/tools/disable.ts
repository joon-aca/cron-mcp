/**
 * Disable Job Tool - Disable (comment out) a cron job
 */

import { z } from "zod";
import { readCrontab } from "../../adapter/index.js";
import { parseCrontab, serializeCrontab, findJobById } from "../../domain/index.js";
import { 
  loadSafetyConfig, 
  safetyEngine, 
  scopeValidator,
  type MutationResponse,
  createSafetyIssue,
  createEmptySafetyReport
} from "../../safety/index.js";

/**
 * Input schema for disable_job
 */
export const disableJobSchema = z.object({
  /** Job ID to disable */
  jobId: z.string().min(1),
});

export type DisableJobInput = z.infer<typeof disableJobSchema>;

/**
 * Disable a cron job by commenting it out
 */
export async function disableJob(input: DisableJobInput): Promise<MutationResponse> {
  const { jobId } = input;
  
  // Load safety config
  const cfg = await loadSafetyConfig();
  
  // Load crontab
  const snapshot = await readCrontab();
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
  const jobsBefore = [...parsed.jobs];
  
  // Find the job
  const job = findJobById(jobId, parsed.jobs);
  if (!job) {
    return {
      status: "blocked",
      safety: createSafetyIssue(
        "write_failed",
        "error",
        `Job with ID "${jobId}" not found.`
      )
    };
  }
  
  // Check if already disabled
  if (!job.enabled) {
    return {
      status: "no-op",
      safety: createEmptySafetyReport()
    };
  }

  // Manual Scope Check
  // We don't pass the job to SafetyEngine because we want to allow disabling
  // unsafe jobs (e.g. forbidden commands), but we MUST still enforce scope.
  const scopeReport = scopeValidator.validateJobModification(job, cfg.scope);
  if (!scopeReport.canProceed) {
    return {
      status: "blocked",
      safety: scopeReport
    };
  }
  
  // Disable the job
  job.enabled = false;
  
  // Serialize
  const afterCrontab = serializeCrontab(parsed).join("\n");
  
  // Run Safety Engine
  // Pass empty affectedJobs to skip command/schedule validation
  const ctx = {
    beforeCrontab,
    afterCrontab,
    jobsBefore,
    jobsAfter: parsed.jobs,
    affectedJobs: [] 
  };
  
  const plan = await safetyEngine.planApply(ctx, cfg);
  const result = await safetyEngine.execute(plan, afterCrontab, cfg);
  
  if (result.status === "applied") {
    result.job = job;
  }
  
  return result;
}
