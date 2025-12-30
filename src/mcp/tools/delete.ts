/**
 * Delete Job Tool - Remove a cron job entirely
 */

import { z } from "zod";
import { readCrontab } from "../../adapter/index.js";
import { parseCrontab, serializeCrontab, resolveJobSelector } from "../../domain/index.js";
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
  /** Optional crontab user (e.g. "root"). Requires the server process to have permission. */
  user: z.string().min(1).optional(),
  /** Job ID to delete */
  jobId: z.string().min(1).optional(),
  /** Command to match (must resolve to exactly one job) */
  command: z.string().min(1).optional(),
  /** If true, compute diff + safety but do not write */
  dryRun: z.boolean().optional().default(false),
  /** Dangerous: allow modifying foreign jobs (not created/managed by cronmcp). */
  allowForeignJobs: z.boolean().optional().default(false),
}).refine(
  (v) => (v.jobId ? 1 : 0) + (v.command ? 1 : 0) === 1,
  { message: "Provide exactly one of jobId or command" }
);

export type DeleteJobInput = z.infer<typeof deleteJobSchema>;

/**
 * Delete a cron job entirely
 */
export async function deleteJob(input: DeleteJobInput): Promise<MutationResponse> {
  const { user, jobId, command, dryRun, allowForeignJobs } = input;
  
  // Load safety config
  const cfg = await loadSafetyConfig();
  
  // Load crontab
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
  const jobsBefore = [...parsed.jobs];
  
  // Find the job
  const resolved = resolveJobSelector({ jobId, command }, parsed.jobs);
  if (!resolved.ok) {
    return {
      status: "blocked",
      safety: createSafetyIssue("write_failed", "error", resolved.error)
    };
  }

  const job = resolved.job;

  // Manual Scope Check
  // We don't pass the job to SafetyEngine because we want to allow deleting
  // unsafe jobs, but we MUST still enforce scope.
  const scopeReport = scopeValidator.validateJobModification(job, cfg.scope, { allowForeignJobs });
  if (!scopeReport.canProceed) {
    return {
      status: "blocked",
      safety: scopeReport
    };
  }
  
  // Remove the job from the list (preserve stable indices for segment fixup)
  const removedIndex = parsed.jobs.findIndex(j => j.id === job.id);
  if (removedIndex === -1) {
    return {
      status: "blocked",
      safety: createSafetyIssue("write_failed", "error", "Job not found")
    };
  }

  parsed.jobs.splice(removedIndex, 1);

  // Update segments so serializeCrontab reflects the removal.
  // Any jobIndex greater than the removed index must shift down by 1.
  if (parsed.segments) {
    parsed.segments = parsed.segments
      .filter(seg => !(seg.kind === "job" && seg.jobIndex === removedIndex))
      .map(seg => {
        if (seg.kind !== "job") return seg;
        if (seg.jobIndex > removedIndex) return { ...seg, jobIndex: seg.jobIndex - 1 };
        return seg;
      });
  }
  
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
  const result = await safetyEngine.execute(plan, afterCrontab, cfg, { dryRun, user });
  
  if (result.status === "applied" || result.status === "planned") {
    // For delete, we return the deleted job info
    result.job = job;
  }
  
  return result;
}
