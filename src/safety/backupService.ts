/**
 * Backup Service
 * 
 * Wraps the low-level backup utility to provide a safety-layer compatible API.
 * Ensures backups are created according to configuration.
 */

import { writeBackup } from "../util/backup.js";
import type { BackupConfig } from "./config.js";

export interface BackupResult {
  success: boolean;
  path?: string;
  error?: unknown;
}

export interface BackupService {
  /**
   * Create a backup of the provided content
   * @param content - The crontab content to backup
   * @param cfg - Backup configuration
   */
  createBackup(content: string, cfg: BackupConfig): Promise<BackupResult>;
}

export const backupService: BackupService = {
  async createBackup(content: string, cfg: BackupConfig): Promise<BackupResult> {
    if (!cfg.enabled) {
      return { success: true };
    }

    try {
      const path = await writeBackup(content, cfg.directory);
      return { success: true, path };
    } catch (error) {
      return { success: false, error };
    }
  }
};
