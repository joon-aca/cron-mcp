/**
 * Cron Serializer - Convert CronJob objects back to crontab text
 * 
 * Ensures:
 * - Metadata comments are properly formatted
 * - Disabled jobs are commented correctly
 * - Foreign entries are preserved as-is
 * - Output is valid crontab syntax
 */

import { CronJob, ParsedCrontab } from "./cronJobModel.js";
import { serializeMetadata, JobMetadata } from "./jobMetadata.js";

/**
 * Serialize a single CronJob to crontab lines
 * @param job - The job to serialize
 * @returns Array of lines for this job
 */
export function serializeJob(job: CronJob): string[] {
  // For foreign jobs, preserve original raw lines if available
  if (job.source === "foreign" && job.rawLines.length > 0) {
    // If disabled state changed from original, update accordingly
    const lastLine = job.rawLines[job.rawLines.length - 1];
    const isCurrentlyCommented = lastLine.trim().startsWith("#");
    
    if (job.enabled && isCurrentlyCommented) {
      // Need to uncomment
      const uncommented = lastLine.replace(/^(\s*)#\s*/, "$1");
      return [...job.rawLines.slice(0, -1), uncommented];
    } else if (!job.enabled && !isCurrentlyCommented) {
      // Need to comment out
      return [...job.rawLines.slice(0, -1), `# ${lastLine}`];
    }
    
    return job.rawLines;
  }

  // For managed jobs, generate proper metadata block
  const lines: string[] = [];

  // Add metadata comments
  const metadata: JobMetadata = {
    id: job.id,
    desc: job.description,
  };
  lines.push(...serializeMetadata(metadata));

  // Add the cron entry line
  const cronLine = `${job.schedule} ${job.command}`;
  if (job.enabled) {
    lines.push(cronLine);
  } else {
    lines.push(`# ${cronLine}`);
  }

  return lines;
}

/**
 * Serialize a complete ParsedCrontab back to text lines
 * @param crontab - The parsed crontab to serialize
 * @returns Array of crontab lines
 */
export function serializeCrontab(crontab: ParsedCrontab): string[] {
  const lines: string[] = [];

  // First, output environment variables
  for (const [key, value] of Object.entries(crontab.envVars)) {
    lines.push(`${key}=${value}`);
  }

  // Add blank line after env vars if there were any
  if (Object.keys(crontab.envVars).length > 0 && crontab.jobs.length > 0) {
    lines.push("");
  }

  // Output each job
  for (let i = 0; i < crontab.jobs.length; i++) {
    const job = crontab.jobs[i];
    lines.push(...serializeJob(job));
    
    // Add blank line between jobs for readability
    if (i < crontab.jobs.length - 1) {
      lines.push("");
    }
  }

  // Append unparsed lines at the end (preserved for safety)
  if (crontab.unparsedLines.length > 0) {
    if (lines.length > 0) {
      lines.push("");
    }
    lines.push(...crontab.unparsedLines);
  }

  return lines;
}

/**
 * Serialize an array of CronJobs to crontab lines
 * @param jobs - Array of jobs to serialize
 * @param envVars - Optional environment variables to include
 * @returns Array of crontab lines
 */
export function serializeJobs(
  jobs: CronJob[],
  envVars: Record<string, string> = {}
): string[] {
  return serializeCrontab({
    jobs,
    envVars,
    unparsedLines: [],
  });
}

/**
 * Serialize to a complete crontab text string
 * @param crontab - The parsed crontab to serialize
 * @returns Complete crontab text with trailing newline
 */
export function serializeCrontabText(crontab: ParsedCrontab): string {
  const lines = serializeCrontab(crontab);
  return lines.join("\n") + "\n";
}
