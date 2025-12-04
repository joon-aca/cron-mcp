/**
 * Cron Serializer - Convert CronJob objects back to crontab text
 * 
 * Ensures:
 * - Metadata comments are properly formatted
 * - Disabled jobs are commented correctly
 * - Foreign entries are preserved as-is
 * - Output is valid crontab syntax
 * - Exact ordering preserved via segments
 */

import { CronJob, ParsedCrontab, CrontabSegment } from "./cronJobModel.js";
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
 * Serialize a complete ParsedCrontab back to text lines using segments
 * @param crontab - The parsed crontab to serialize
 * @returns Array of crontab lines
 */
export function serializeCrontab(crontab: ParsedCrontab): string[] {
  const lines: string[] = [];

  // Use segments if available for exact round-trip fidelity
  if (crontab.segments && crontab.segments.length > 0) {
    for (const segment of crontab.segments) {
      switch (segment.kind) {
        case "job": {
          const job = crontab.jobs[segment.jobIndex];
          if (job) {
            lines.push(...serializeJob(job));
          }
          break;
        }
        case "env": {
          lines.push(`${segment.key}=${segment.value}`);
          break;
        }
        case "raw": {
          lines.push(...segment.lines);
          break;
        }
      }
    }
    return lines;
  }

  // Fallback: legacy behavior for backward compatibility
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
  // Build segments for proper serialization
  const segments: CrontabSegment[] = [];
  
  // Add env var segments
  for (const [key, value] of Object.entries(envVars)) {
    segments.push({ kind: "env", key, value });
  }
  
  // Add blank line between env vars and jobs
  if (Object.keys(envVars).length > 0 && jobs.length > 0) {
    segments.push({ kind: "raw", lines: [""] });
  }
  
  // Add job segments with blank lines between
  for (let i = 0; i < jobs.length; i++) {
    segments.push({ kind: "job", jobIndex: i });
    if (i < jobs.length - 1) {
      segments.push({ kind: "raw", lines: [""] });
    }
  }

  return serializeCrontab({
    jobs,
    segments,
    envVars,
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
