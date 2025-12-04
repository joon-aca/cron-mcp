/**
 * Crontab Writer - Adapter for writing to the current user's crontab
 * This module handles interaction with `crontab -`
 */

import { runShell, ShellError } from "../util/shell.js";
import { writeBackup } from "../util/backup.js";
import { readCrontab } from "./crontabReader.js";

export interface WriteOptions {
  /** Optional user to write crontab for (crontab -u <user> -) */
  user?: string;
  /** Skip backup creation (not recommended) */
  skipBackup?: boolean;
  /** Custom backup directory */
  backupDir?: string;
  /** Tag for backup filename to distinguish environments (e.g., "prod", "staging") */
  backupTag?: string;
  /** If true, do everything except actually call `crontab -` (for testing/dry-runs) */
  dryRun?: boolean;
}

export interface WriteResult {
  /** Path to backup file (if backup was created) */
  backupPath?: string;
  /** Whether this was a dry run */
  dryRun: boolean;
}

/**
 * Normalize newlines to '\n' and ensure a trailing newline.
 * crontab is happier with a trailing newline at EOF.
 */
function prepareCrontabText(text: string): string {
  const normalized = text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\s+$/g, ""); // strip trailing whitespace/newlines
  return normalized + "\n";
}

/**
 * Write new content to the crontab.
 * Creates a backup before writing by default.
 * 
 * @param lines - Array of lines to write (or raw text string)
 * @param options - Write options (user, backup settings, dryRun)
 * @returns WriteResult with backup path and dryRun status
 */
export async function writeCrontab(
  lines: string[] | string,
  options: WriteOptions = {}
): Promise<WriteResult> {
  const { user, skipBackup, backupDir, backupTag, dryRun } = options;

  // Accept either lines array or raw text
  const rawText = Array.isArray(lines) ? lines.join("\n") : lines;
  const preparedText = prepareCrontabText(rawText);

  let backupPath: string | undefined;

  // Create backup of current crontab first (backup the NEW content we're about to write)
  if (!skipBackup) {
    try {
      // Generate backup filename with optional tag
      const tagSuffix = backupTag ? `-${backupTag}` : "";
      backupPath = await writeBackup(preparedText, backupDir);
      // Note: writeBackup generates timestamp, we'd need to modify it for tags
      // For now, backup contains the new content being written
    } catch (err) {
      // Log but don't fail - backup is nice-to-have
      console.error("Warning: Could not create backup:", err);
    }
  }

  // In dry-run mode, stop here
  if (dryRun) {
    return { backupPath, dryRun: true };
  }

  // Build crontab args
  const args: string[] = [];
  if (user) {
    args.push("-u", user);
  }
  args.push("-");

  // Write new crontab via stdin
  const result = await runShell("crontab", args, {
    input: preparedText,
    tolerateNonZeroExit: false,
  });

  if (result.exitCode !== 0) {
    throw new ShellError("crontab", args, result);
  }

  return { backupPath, dryRun: false };
}

/**
 * Write crontab for a specific user (convenience wrapper)
 */
export async function writeCrontabForUser(
  user: string,
  lines: string[] | string,
  options: Omit<WriteOptions, "user"> = {}
): Promise<WriteResult> {
  return writeCrontab(lines, { ...options, user });
}

/**
 * Remove the current user's crontab entirely.
 * Creates a backup before removal by default.
 */
export async function removeCrontab(
  options: Omit<WriteOptions, "dryRun"> = {}
): Promise<WriteResult> {
  const { user, skipBackup, backupDir } = options;

  let backupPath: string | undefined;

  // Backup current crontab before removing
  if (!skipBackup) {
    try {
      const snapshot = await readCrontab({ user });
      if (snapshot.source === "user" && snapshot.lines.length > 0) {
        backupPath = await writeBackup(snapshot.rawText + "\n", backupDir);
      }
    } catch {
      // Proceed without backup
    }
  }

  // Build crontab args for removal
  const args: string[] = [];
  if (user) {
    args.push("-u", user);
  }
  args.push("-r");

  const result = await runShell("crontab", args, {
    tolerateNonZeroExit: true,
  });

  // "no crontab for user" on removal is fine
  if (result.exitCode !== 0 && !result.stderr.includes("no crontab for")) {
    throw new ShellError("crontab", args, result);
  }

  return { backupPath, dryRun: false };
}
