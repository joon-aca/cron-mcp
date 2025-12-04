/**
 * Crontab Writer - Adapter for writing to the current user's crontab
 * This module handles interaction with `crontab -`
 */

import { runShell } from "../util/shell.js";
import { writeBackup } from "../util/backup.js";
import { readCrontab } from "./crontabReader.js";

export interface WriteOptions {
  /** Skip backup creation (not recommended) */
  skipBackup?: boolean;
  /** Custom backup directory */
  backupDir?: string;
}

/**
 * Write new content to the current user's crontab
 * Creates a backup before writing by default
 * @param lines - Array of lines to write
 * @param options - Write options
 * @returns Path to backup file (if backup was created)
 */
export async function writeCrontab(
  lines: string[],
  options: WriteOptions = {}
): Promise<string | undefined> {
  // Join lines and ensure trailing newline
  const text = lines.join("\n") + "\n";
  
  let backupPath: string | undefined;
  
  // Create backup of current crontab first
  if (!options.skipBackup) {
    try {
      const currentLines = await readCrontab();
      if (currentLines.length > 0) {
        const currentText = currentLines.join("\n") + "\n";
        backupPath = await writeBackup(currentText, options.backupDir);
      }
    } catch (err) {
      // If we can't read current crontab, proceed without backup
      console.error("Warning: Could not create backup:", err);
    }
  }

  // Write new crontab via stdin
  const { exitCode, stderr } = await runShell("crontab", ["-"], { stdin: text });

  if (exitCode !== 0) {
    throw new Error(`Failed to write crontab: ${stderr}`);
  }

  return backupPath;
}

/**
 * Write crontab for a specific user (requires appropriate permissions)
 * @param user - Username to write crontab for
 * @param lines - Array of lines to write
 * @param options - Write options
 */
export async function writeCrontabForUser(
  user: string,
  lines: string[],
  options: WriteOptions = {}
): Promise<string | undefined> {
  const text = lines.join("\n") + "\n";
  
  let backupPath: string | undefined;
  
  if (!options.skipBackup) {
    try {
      const { stdout, exitCode } = await runShell("crontab", ["-u", user, "-l"]);
      if (exitCode === 0 && stdout.trim()) {
        backupPath = await writeBackup(stdout, options.backupDir);
      }
    } catch (err) {
      console.error("Warning: Could not create backup:", err);
    }
  }

  const { exitCode, stderr } = await runShell("crontab", ["-u", user, "-"], { stdin: text });

  if (exitCode !== 0) {
    throw new Error(`Failed to write crontab for user ${user}: ${stderr}`);
  }

  return backupPath;
}

/**
 * Remove the current user's crontab entirely
 * Creates a backup before removal by default
 */
export async function removeCrontab(options: WriteOptions = {}): Promise<string | undefined> {
  let backupPath: string | undefined;
  
  if (!options.skipBackup) {
    try {
      const currentLines = await readCrontab();
      if (currentLines.length > 0) {
        const currentText = currentLines.join("\n") + "\n";
        backupPath = await writeBackup(currentText, options.backupDir);
      }
    } catch {
      // Proceed without backup
    }
  }

  const { exitCode, stderr } = await runShell("crontab", ["-r"]);

  if (exitCode !== 0 && !stderr.includes("no crontab for")) {
    throw new Error(`Failed to remove crontab: ${stderr}`);
  }

  return backupPath;
}
