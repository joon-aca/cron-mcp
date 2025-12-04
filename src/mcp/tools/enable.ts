/**
 * Enable Job Tool - Enable a previously-disabled cron job
 */

import { z } from "zod";
import { readCrontab } from "../../adapter/index.js";
import { parseCrontab, serializeCrontab, findJobById } from "../../domain/index.js";
import { 
  loadSafetyConfig, 
  safetyEngine, 
  type MutationResponse,
  createSafetyIssue,
  createEmptySafetyReport
} from "../../safety/index.js";

/**
 * Input schema for enable_job
 */
export const enableJobSchema = z.object({
  /** Job ID to enable */
  jobId: z.string().min(1),
});

export type EnableJobInput = z.infer<typeof enableJobSchema>;

/**
 * Enable a previously-disabled cron job
 */
export async function enableJob(input: EnableJobInput): Promise<MutationResponse> {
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
  
  // Check if already enabled
  if (job.enabled) {
    return {
      status: "no-op",
      safety: createEmptySafetyReport()
    };
  }
  
  // Enable the job
  job.enabled = true;
  
  // Serialize
  const afterCrontab = serializeCrontab(parsed).join("\n");
  
  // Run Safety Engine
  const ctx = {
    beforeCrontab,
    afterCrontab,
    jobsBefore,
    jobsAfter: parsed.jobs,
    affectedJobs: [job]
  };
  
  const plan = await safetyEngine.planApply(ctx, cfg);
  const result = await safetyEngine.execute(plan, afterCrontab, cfg);
  
  if (result.status === "applied") {
    result.job = job;
  }
  
  return result;
}
