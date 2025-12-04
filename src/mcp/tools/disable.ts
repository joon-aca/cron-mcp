/**
 * Disable Job Tool - Disable (comment out) a cron job
 */

import { z } from "zod";
import { readCrontab, writeCrontab } from "../../adapter/index.js";
import { parseCrontab, serializeCrontab, findJobById } from "../../domain/index.js";

/**
 * Input schema for disable_job
 */
export const disableJobSchema = z.object({
  /** Job ID to disable */
  jobId: z.string().min(1),
});

export type DisableJobInput = z.infer<typeof disableJobSchema>;

export interface DisableJobResult {
  status: "ok" | "error" | "not_found" | "already_disabled";
  message: string;
}

/**
 * Disable a cron job by commenting it out
 */
export async function disableJob(input: DisableJobInput): Promise<DisableJobResult> {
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
  
  // Check if already disabled
  if (!job.enabled) {
    return {
      status: "already_disabled",
      message: `Job "${jobId}" is already disabled.`,
    };
  }
  
  // Disable the job
  job.enabled = false;
  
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
    message: `Job "${jobId}" has been disabled.`,
  };
}
