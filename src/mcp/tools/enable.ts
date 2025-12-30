/**
 * Enable Job Tool - Enable a previously-disabled cron job
 */

import { z } from "zod";
import { readCrontab } from "../../adapter/index.js";
import { parseCrontab, serializeCrontab, resolveJobSelector } from "../../domain/index.js";
import { 
  loadSafetyConfig, 
  safetyEngine, 
  scopeValidator,
  type MutationResponse,
  createSafetyIssue,
  createEmptySafetyReport
} from "../../safety/index.js";

/**
 * Input schema for enable_job
 */
export const enableJobSchema = z.object({
  /** Optional crontab user (e.g. "root"). Requires the server process to have permission. */
  user: z.string().min(1).optional(),
  /** Job ID to enable */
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

export type EnableJobInput = z.infer<typeof enableJobSchema>;

/**
 * Enable a previously-disabled cron job
 */
export async function enableJob(input: EnableJobInput): Promise<MutationResponse> {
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
  
  // Explicit opt-in to modify foreign jobs
  const scopeReport = scopeValidator.validateJobModification(job, cfg.scope, { allowForeignJobs });
  if (!scopeReport.canProceed) {
    return { status: "blocked", safety: scopeReport, dryRun: dryRun || undefined };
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
  const result = await safetyEngine.execute(plan, afterCrontab, cfg, { dryRun, user });
  
  if (result.status === "applied" || result.status === "planned") {
    result.job = job;
  }
  
  return result;
}
