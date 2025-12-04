/**
 * Enable Job Tool - Enable a previously-disabled cron job
 */

import { z } from "zod";
import { readCrontab, writeCrontab } from "../../adapter/index.js";
import { parseCrontab, serializeCrontab, findJobById } from "../../domain/index.js";

/**
 * Input schema for enable_job
 */
export const enableJobSchema = z.object({
  /** Job ID to enable */
  jobId: z.string().min(1),
});

export type EnableJobInput = z.infer<typeof enableJobSchema>;

export interface EnableJobResult {
  status: "ok" | "error" | "not_found" | "already_enabled";
  message: string;
}

/**
 * Enable a previously-disabled cron job
 */
export async function enableJob(input: EnableJobInput): Promise<EnableJobResult> {
  const { jobId } = input;
  
  // Load crontab
  const snapshot = await readCrontab();
  if (snapshot.source === "error") {
    return {
      status: "error",
      message: `Failed to read crontab: ${snapshot.error}`,
    };
  }
  
  const parsed = parseCrontab(snapshot.lines);
  
  // Find the job
  const job = findJobById(jobId, parsed.jobs);
  if (!job) {
    return {
      status: "not_found",
      message: `Job with ID "${jobId}" not found.`,
    };
  }
  
  // Check if already enabled
  if (job.enabled) {
    return {
      status: "already_enabled",
      message: `Job "${jobId}" is already enabled.`,
    };
  }
  
  // Enable the job
  job.enabled = true;
  
  // Write back
  try {
    const lines = serializeCrontab(parsed);
    await writeCrontab(lines);
  } catch (err) {
    return {
      status: "error",
      message: `Failed to write crontab: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  
  return {
    status: "ok",
    message: `Job "${jobId}" has been enabled.`,
  };
}
