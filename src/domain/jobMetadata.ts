/**
 * Job Metadata - Handles cronmcp metadata in comment blocks
 * 
 * Metadata format:
 *   # cronmcp:id=<uuid>
 *   # cronmcp:desc=<description>
 *   <schedule> <command>
 */

import { v4 as uuidv4 } from "uuid";

/** Prefix for all cronmcp metadata comments */
export const METADATA_PREFIX = "# cronmcp:";

/** Known metadata keys */
export type MetadataKey = "id" | "desc" | "created" | "updated";

/**
 * Parsed metadata from comment lines
 */
export type JobMetadata = {
  id?: string;
  desc?: string;
  created?: string;
  updated?: string;
};

/**
 * Check if a line is a cronmcp metadata comment
 */
export function isMetadataLine(line: string): boolean {
  return line.trimStart().startsWith(METADATA_PREFIX);
}

/**
 * Parse a single metadata line into key-value pair
 * @param line - A line like "# cronmcp:id=abc123"
 * @returns Tuple of [key, value] or null if invalid
 */
export function parseMetadataLine(line: string): [MetadataKey, string] | null {
  const trimmed = line.trimStart();
  if (!trimmed.startsWith(METADATA_PREFIX)) {
    return null;
  }

  const content = trimmed.slice(METADATA_PREFIX.length);
  const eqIndex = content.indexOf("=");
  
  if (eqIndex === -1) {
    return null;
  }

  const key = content.slice(0, eqIndex) as MetadataKey;
  const value = content.slice(eqIndex + 1);

  return [key, value];
}

/**
 * Parse metadata from an array of comment lines
 * @param lines - Array of potential metadata lines
 * @returns Parsed metadata object
 */
export function parseMetadata(lines: string[]): JobMetadata {
  const metadata: JobMetadata = {};

  for (const line of lines) {
    const parsed = parseMetadataLine(line);
    if (parsed) {
      const [key, value] = parsed;
      switch (key) {
        case "id":
          metadata.id = value;
          break;
        case "desc":
          metadata.desc = value;
          break;
        case "created":
          metadata.created = value;
          break;
        case "updated":
          metadata.updated = value;
          break;
      }
    }
  }

  return metadata;
}

/**
 * Serialize metadata to comment lines
 * @param metadata - Metadata to serialize
 * @returns Array of comment lines
 */
export function serializeMetadata(metadata: JobMetadata): string[] {
  const lines: string[] = [];

  if (metadata.id) {
    lines.push(`${METADATA_PREFIX}id=${metadata.id}`);
  }
  if (metadata.desc) {
    lines.push(`${METADATA_PREFIX}desc=${metadata.desc}`);
  }
  if (metadata.created) {
    lines.push(`${METADATA_PREFIX}created=${metadata.created}`);
  }
  if (metadata.updated) {
    lines.push(`${METADATA_PREFIX}updated=${metadata.updated}`);
  }

  return lines;
}

/**
 * Generate a new unique job ID
 */
export function generateJobId(): string {
  // Use short UUID for readability in crontab
  return uuidv4().split("-")[0];
}

/**
 * Create metadata block for a new job
 */
export function createNewMetadata(description?: string): JobMetadata {
  const now = new Date().toISOString();
  return {
    id: generateJobId(),
    desc: description,
    created: now,
    updated: now,
  };
}

/**
 * Update metadata for an existing job
 */
export function updateMetadata(existing: JobMetadata, description?: string): JobMetadata {
  return {
    ...existing,
    desc: description ?? existing.desc,
    updated: new Date().toISOString(),
  };
}
