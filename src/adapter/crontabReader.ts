/**
 * Crontab Reader - Adapter for reading the current user's crontab
 * This module handles interaction with `crontab -l`
 */

import { runShell } from "../util/shell.js";

/**
 * Read the current user's crontab
 * @returns Array of crontab lines, empty array if no crontab exists
 */
export async function readCrontab(): Promise<string[]> {
  const { stdout, stderr, exitCode } = await runShell("crontab", ["-l"]);

  if (exitCode !== 0) {
    // "no crontab for <user>" is a normal case, not an error
    if (stderr.includes("no crontab for")) {
      return [];
    }
    throw new Error(`Failed to read crontab: ${stderr}`);
  }

  // Split into lines, preserving empty lines but removing trailing newline
  const lines = stdout.split("\n");
  
  // Remove trailing empty line if present (crontab usually ends with newline)
  if (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }

  return lines;
}

/**
 * Read crontab for a specific user (requires appropriate permissions)
 * @param user - Username to read crontab for
 * @returns Array of crontab lines
 */
export async function readCrontabForUser(user: string): Promise<string[]> {
  const { stdout, stderr, exitCode } = await runShell("crontab", ["-u", user, "-l"]);

  if (exitCode !== 0) {
    if (stderr.includes("no crontab for")) {
      return [];
    }
    throw new Error(`Failed to read crontab for user ${user}: ${stderr}`);
  }

  const lines = stdout.split("\n");
  if (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }

  return lines;
}
