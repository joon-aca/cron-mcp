/**
 * Delete Job Tool - Remove a cron job entirely
 */

import { z } from "zod";
import { readCrontab, writeCrontab } from "../../adapter/index.js";
import { parseCrontab, serializeCrontab, findJobById } from "../../domain/index.js";

/**
 * Input schema for delete_job
 */
export const deleteJobSchema = z.object({
  /** Job ID to delete */
  jobId: z.string().min(1),
});

export type DeleteJobInput = z.infer<typeof deleteJobSchema>;

export interface DeleteJobResult {
  status: "ok" | "error" | "not_found";
  message: string;
}

/**
 * Delete a cron job entirely
 */
export async function deleteJob(input: DeleteJobInput): Promise<DeleteJobResult> {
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
  
  // Remove the job from the list
  parsed.jobs = parsed.jobs.filter(j => j.id !== jobId);
  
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
    message: `Job "${jobId}" has been deleted.`,
  };
}
