/**
 * Cron Parser - Parse crontab text into structured CronJob objects
 * 
 * Handles:
 * - Standard cron entries (5-field)
 * - Extended cron entries (6-field with seconds, though uncommon)
 * - Environment variable definitions
 * - Comments (both regular and metadata)
 * - Disabled (commented-out) cron entries
 * - Preserves unknown/foreign entries
 */

import { CronJob, ParsedCrontab } from "./cronJobModel.js";
import { isMetadataLine, parseMetadata, JobMetadata } from "./jobMetadata.js";

/** Regex to match a cron schedule (5 fields) */
const CRON_SCHEDULE_REGEX = /^(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(.+)$/;

/** Regex to match environment variable definition */
const ENV_VAR_REGEX = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/;

/** Regex to match a disabled (commented) cron entry */
const DISABLED_CRON_REGEX = /^#\s*(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(.+)$/;

/**
 * Regex patterns for valid cron field values
 * Each field can be: number, asterisk, ranges (1-5), lists (1,2,3), steps, or combinations
 */
const CRON_FIELD_PATTERN = /^(\*|[0-9]+(-[0-9]+)?(,[0-9]+(-[0-9]+)?)*)(\/[0-9]+)?$/;

/**
 * Check if a value looks like a valid cron schedule field
 */
function looksLikeCronField(value: string): boolean {
  // Must match the cron field pattern
  return CRON_FIELD_PATTERN.test(value);
}

/**
 * Check if 5 values look like a cron schedule (minute, hour, day, month, weekday)
 */
function looksLikeCronSchedule(fields: string[]): boolean {
  if (fields.length !== 5) return false;
  return fields.every(f => looksLikeCronField(f));
}

/**
 * Check if a line looks like a cron schedule entry
 */
export function isCronLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) {
    return false;
  }
  const match = trimmed.match(CRON_SCHEDULE_REGEX);
  if (!match) return false;
  
  // Validate that the first 5 fields look like cron fields
  return looksLikeCronSchedule([match[1], match[2], match[3], match[4], match[5]]);
}

/**
 * Check if a line is a disabled cron entry
 */
export function isDisabledCronLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith("#")) {
    return false;
  }
  // Check if it's a metadata line (not a disabled cron)
  if (isMetadataLine(trimmed)) {
    return false;
  }
  const match = trimmed.match(DISABLED_CRON_REGEX);
  if (!match) return false;
  
  // Validate that the first 5 fields look like cron fields, not just any words
  return looksLikeCronSchedule([match[1], match[2], match[3], match[4], match[5]]);
}

/**
 * Parse a single cron line into schedule and command
 */
export function parseCronLine(line: string): { schedule: string; command: string } | null {
  const trimmed = line.trim();
  const match = trimmed.match(CRON_SCHEDULE_REGEX);
  
  if (!match) {
    return null;
  }

  const schedule = `${match[1]} ${match[2]} ${match[3]} ${match[4]} ${match[5]}`;
  const command = match[6];

  return { schedule, command };
}

/**
 * Parse a disabled cron line
 */
export function parseDisabledCronLine(line: string): { schedule: string; command: string } | null {
  const trimmed = line.trim();
  const match = trimmed.match(DISABLED_CRON_REGEX);
  
  if (!match) {
    return null;
  }

  const schedule = `${match[1]} ${match[2]} ${match[3]} ${match[4]} ${match[5]}`;
  const command = match[6];

  return { schedule, command };
}

/**
 * Parse environment variable line
 */
export function parseEnvVar(line: string): { key: string; value: string } | null {
  const trimmed = line.trim();
  const match = trimmed.match(ENV_VAR_REGEX);
  
  if (!match) {
    return null;
  }

  return { key: match[1], value: match[2] };
}

/**
 * Parse a complete crontab into structured data
 * @param lines - Array of crontab lines
 * @returns Parsed crontab with jobs, env vars, and unparsed lines
 */
export function parseCrontab(lines: string[]): ParsedCrontab {
  const jobs: CronJob[] = [];
  const envVars: Record<string, string> = {};
  const unparsedLines: string[] = [];

  let currentMetadataLines: string[] = [];
  let currentMetadata: JobMetadata = {};
  let lineIndex = 0;

  while (lineIndex < lines.length) {
    const line = lines[lineIndex];
    const trimmed = line.trim();

    // Empty line - reset metadata accumulator
    if (!trimmed) {
      if (currentMetadataLines.length > 0) {
        // Orphaned metadata lines - preserve as unparsed
        unparsedLines.push(...currentMetadataLines);
        currentMetadataLines = [];
        currentMetadata = {};
      }
      lineIndex++;
      continue;
    }

    // Metadata comment line
    if (isMetadataLine(line)) {
      currentMetadataLines.push(line);
      currentMetadata = parseMetadata(currentMetadataLines);
      lineIndex++;
      continue;
    }

    // Environment variable
    const envMatch = parseEnvVar(line);
    if (envMatch && !line.trim().startsWith("#")) {
      envVars[envMatch.key] = envMatch.value;
      lineIndex++;
      continue;
    }

    // Active cron entry
    if (isCronLine(line)) {
      const parsed = parseCronLine(line);
      if (parsed) {
        const rawLines = [...currentMetadataLines, line];
        const isManaged = currentMetadata.id !== undefined;

        jobs.push({
          id: currentMetadata.id ?? `foreign-${jobs.length}`,
          schedule: parsed.schedule,
          command: parsed.command,
          description: currentMetadata.desc,
          enabled: true,
          source: isManaged ? "managed" : "foreign",
          rawLines,
        });

        currentMetadataLines = [];
        currentMetadata = {};
        lineIndex++;
        continue;
      }
    }

    // Disabled cron entry
    if (isDisabledCronLine(line)) {
      const parsed = parseDisabledCronLine(line);
      if (parsed) {
        const rawLines = [...currentMetadataLines, line];
        const isManaged = currentMetadata.id !== undefined;

        jobs.push({
          id: currentMetadata.id ?? `foreign-${jobs.length}`,
          schedule: parsed.schedule,
          command: parsed.command,
          description: currentMetadata.desc,
          enabled: false,
          source: isManaged ? "managed" : "foreign",
          rawLines,
        });

        currentMetadataLines = [];
        currentMetadata = {};
        lineIndex++;
        continue;
      }
    }

    // Regular comment (not metadata, not disabled cron)
    if (trimmed.startsWith("#")) {
      // Could be a comment before a job, preserve in current context
      currentMetadataLines.push(line);
      lineIndex++;
      continue;
    }

    // Unknown line - preserve as unparsed
    if (currentMetadataLines.length > 0) {
      unparsedLines.push(...currentMetadataLines);
      currentMetadataLines = [];
      currentMetadata = {};
    }
    unparsedLines.push(line);
    lineIndex++;
  }

  // Handle any remaining metadata lines
  if (currentMetadataLines.length > 0) {
    unparsedLines.push(...currentMetadataLines);
  }

  return { jobs, envVars, unparsedLines };
}

/**
 * Convenience function to parse raw crontab text
 */
export function parseCrontabText(text: string): ParsedCrontab {
  const lines = text.split("\n");
  // Remove trailing empty line if present
  if (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }
  return parseCrontab(lines);
}
