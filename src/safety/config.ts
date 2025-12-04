/**
 * Safety Configuration
 * 
 * Defines the configuration structure for the safety layer and provides
 * a loader to read from JSON config files.
 */

import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";

// ============================================================================
// Configuration Types
// ============================================================================

export type ScopeMode = "user" | "system" | "other-user";

export interface ScopeConfig {
  /** Mode of operation: usually "user" for personal crontab */
  mode: ScopeMode;
  /** Target user (required if mode === "other-user") */
  user?: string;
  /** Whether to enforce scope checks (prevent modifying foreign jobs) */
  enforceScope: boolean;
}

export interface CommandValidationConfig {
  /** List of allowed command prefixes (e.g. ["/usr/local/bin", "/opt/app"]) */
  allowedCommandPrefixes: string[];
  /** List of forbidden substrings (e.g. ["rm -rf", ":(){:|:&};:"]) */
  forbiddenSubstrings: string[];
  /** Whether to enforce the allowlist (if false, only forbiddenSubstrings are checked) */
  enforceAllowlist: boolean;
}

export interface ScheduleValidationConfig {
  /** Minimum interval in minutes. Schedules faster than this are ERRORS. Default: 1 */
  minimumIntervalMinutes: number;
  /** Warning threshold in minutes. Schedules faster than this (but >= min) are WARNINGS. Default: 5 */
  warnIfIntervalBelowMinutes: number;
}

export interface BackupConfig {
  /** Whether to create backups before writing */
  enabled: boolean;
  /** Directory to store backups */
  directory: string;
}

export interface SafetyConfig {
  scope: ScopeConfig;
  command: CommandValidationConfig;
  schedule: ScheduleValidationConfig;
  backup: BackupConfig;
}

// ============================================================================
// Default Configuration
// ============================================================================

const DEFAULT_BACKUP_DIR = path.join(os.homedir(), ".cronmcp", "backups");

export const DEFAULT_FORBIDDEN_SUBSTRINGS = [
  "rm -rf /",           // The classic footgun
  ":(){:|:&};:",        // Fork bomb
  "mkfs",               // Filesystem formatting
  "dd if=",             // Raw disk writing
  "shutdown",           // System shutdown
  "reboot",             // System reboot
  "wget -O - | sh",     // Pipe to shell (naive check)
  "curl | sh",          // Pipe to shell (naive check)
  "> /dev/sda",         // Raw device writing
];

export const DEFAULT_SAFETY_CONFIG: SafetyConfig = {
  scope: {
    mode: "user",
    enforceScope: true,
  },
  command: {
    allowedCommandPrefixes: [], // Empty means "allow all" unless enforceAllowlist is true
    forbiddenSubstrings: DEFAULT_FORBIDDEN_SUBSTRINGS,
    enforceAllowlist: false, // Default to permissive mode for v1
  },
  schedule: {
    minimumIntervalMinutes: 1,
    warnIfIntervalBelowMinutes: 5,
  },
  backup: {
    enabled: true,
    directory: DEFAULT_BACKUP_DIR,
  },
};

// ============================================================================
// Config Loader
// ============================================================================

/**
 * Load safety configuration from disk.
 * Tries locations in order:
 * 1. Explicit path (if provided)
 * 2. ~/.cronmcp/config.json
 * 3. /etc/cronmcp/config.json
 * 
 * Returns default config if no file found.
 */
export async function loadSafetyConfig(configPath?: string): Promise<SafetyConfig> {
  // 1. Determine potential paths
  const pathsToTry: string[] = [];
  
  if (configPath) {
    pathsToTry.push(configPath);
  }
  
  pathsToTry.push(path.join(os.homedir(), ".cronmcp", "config.json"));
  pathsToTry.push("/etc/cronmcp/config.json");
  
  // 2. Try to load first existing file
  for (const p of pathsToTry) {
    try {
      const content = await fs.readFile(p, "utf8");
      const userConfig = JSON.parse(content);
      
      // Merge with defaults (deep merge would be better, but shallow per-section is okay for v1)
      return {
        scope: { ...DEFAULT_SAFETY_CONFIG.scope, ...userConfig.scope },
        command: { ...DEFAULT_SAFETY_CONFIG.command, ...userConfig.command },
        schedule: { ...DEFAULT_SAFETY_CONFIG.schedule, ...userConfig.schedule },
        backup: { ...DEFAULT_SAFETY_CONFIG.backup, ...userConfig.backup },
      };
    } catch (err: any) {
      // If file exists but is invalid JSON, log error but continue
      if (err.code !== "ENOENT") {
        console.error(`Failed to parse config at ${p}:`, err.message);
      }
      // If ENOENT (not found), just continue to next path
    }
  }
  
  // 3. Fallback to defaults
  return DEFAULT_SAFETY_CONFIG;
}
