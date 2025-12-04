/**
 * Delete Job Tool - Remove a cron job entirely
 */

import { z } from "zod";
import { readCrontab } from "../../adapter/index.js";
import { parseCrontab, serializeCrontab, findJobById } from "../../domain/index.js";
import { 
  loadSafetyConfig, 
  safetyEngine, 
  scopeValidator,
  type MutationResponse,
  createSafetyIssue
} from "../../safety/index.js";

/**
 * Input schema for delete_job
 */
export const deleteJobSchema = z.object({
  /** Job ID to delete */
  jobId: z.string().min(1),
});

export type DeleteJobInput = z.infer<typeof deleteJobSchema>;

/**
 * Delete a cron job entirely
 */
export async function deleteJob(input: DeleteJobInput): Promise<MutationResponse> {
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

  // Manual Scope Check
  // We don't pass the job to SafetyEngine because we want to allow deleting
  // unsafe jobs, but we MUST still enforce scope.
  const scopeReport = scopeValidator.validateJobModification(job, cfg.scope);
  if (!scopeReport.canProceed) {
    return {
      status: "blocked",
      safety: scopeReport
    };
  }
  
  // Remove the job from the list
  parsed.jobs = parsed.jobs.filter(j => j.id !== jobId);
  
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
    // For delete, we return the deleted job info
    result.job = job;
  }
  
  return result;
}
