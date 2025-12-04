/**
 * Backup utility for crontab safety
 * Creates timestamped backups before any write operation
 */

import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";

// Default backup directory - can be configured
const DEFAULT_BACKUP_DIR = process.env.CRONMCP_BACKUP_DIR 
  || path.join(os.homedir(), ".cronmcp", "backups");

/**
 * Write a backup of the crontab content before modification
 * @param content - The crontab content to backup
 * @param backupDir - Optional custom backup directory
 * @returns The path to the backup file
 */
export async function writeBackup(
  content: string,
  backupDir: string = DEFAULT_BACKUP_DIR
): Promise<string> {
  // Generate timestamp-based filename
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = path.join(backupDir, `cron-${ts}.bak`);

  // Ensure backup directory exists
  await fs.mkdir(backupDir, { recursive: true });
  
  // Write backup file
  await fs.writeFile(filename, content, "utf8");

  return filename;
}

/**
 * List available backups, sorted by date (newest first)
 * @param backupDir - Optional custom backup directory
 * @returns Array of backup file paths
 */
export async function listBackups(
  backupDir: string = DEFAULT_BACKUP_DIR
): Promise<string[]> {
  try {
    const files = await fs.readdir(backupDir);
    return files
      .filter(f => f.startsWith("cron-") && f.endsWith(".bak"))
      .map(f => path.join(backupDir, f))
      .sort()
      .reverse();
  } catch {
    return [];
  }
}

/**
 * Read a backup file
 * @param backupPath - Path to the backup file
 * @returns The backup content
 */
export async function readBackup(backupPath: string): Promise<string> {
  return await fs.readFile(backupPath, "utf8");
}

/**
 * Prune old backups, keeping only the most recent N
 * @param keepCount - Number of backups to keep
 * @param backupDir - Optional custom backup directory
 * @returns Number of backups deleted
 */
export async function pruneBackups(
  keepCount: number = 50,
  backupDir: string = DEFAULT_BACKUP_DIR
): Promise<number> {
  const backups = await listBackups(backupDir);
  const toDelete = backups.slice(keepCount);
  
  for (const backup of toDelete) {
    await fs.unlink(backup);
  }
  
  return toDelete.length;
}
