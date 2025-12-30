/**
 * List Jobs Tool - List all cron jobs with human-readable summaries
 */

import { z } from "zod";
import { readCrontab } from "../../adapter/index.js";
import { parseCrontab, summarizeCron, type CronJob } from "../../domain/index.js";

/**
 * Input schema for list_jobs (no required inputs)
 */
export const listJobsSchema = z.object({
  /** Optional crontab user (e.g. "root"). Requires the server process to have permission. */
  user: z.string().min(1).optional(),
  /** Filter by enabled status */
  enabled: z.boolean().optional(),
  /** Filter by source (managed/foreign) */
  source: z.enum(["managed", "foreign"]).optional(),
});

export type ListJobsInput = z.infer<typeof listJobsSchema>;

/**
 * Job info returned by list_jobs
 */
export interface JobInfo {
  id: string;
  schedule: string;
  humanSchedule: string;
  command: string;
  description: string | null;
  enabled: boolean;
  source: "managed" | "foreign";
}

/**
 * List all cron jobs
 */
export async function listJobs(input: ListJobsInput = {}): Promise<{ jobs: JobInfo[] }> {
  const snapshot = await readCrontab({ user: input.user });
  
  if (snapshot.source === "error") {
    throw new Error(`Failed to read crontab: ${snapshot.error}`);
  }
  
  const parsed = parseCrontab(snapshot.lines);
  
  let jobs = parsed.jobs;
  
  // Apply filters
  if (input.enabled !== undefined) {
    jobs = jobs.filter(j => j.enabled === input.enabled);
  }
  if (input.source !== undefined) {
    jobs = jobs.filter(j => j.source === input.source);
  }
  
  // Transform to output format
  const result: JobInfo[] = jobs.map(j => ({
    id: j.id,
    schedule: j.schedule,
    humanSchedule: summarizeCron(j.schedule),
    command: j.command,
    description: j.description ?? null,
    enabled: j.enabled,
    source: j.source,
  }));
  
  // Sort: enabled first, then managed before foreign
  result.sort((a, b) => {
    if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
    if (a.source !== b.source) return a.source === "managed" ? -1 : 1;
    return 0;
  });
  
  return { jobs: result };
}
