/**
 * Safety Configuration
 * 
 * Defines the configuration structure for the safety layer and provides
 * a loader to read from YAML or JSON config files.
 */

import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { parse as parseYaml } from "yaml";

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

function getDefaultBackupDir(): string {
  // Compute at call-time so tests can override HOME deterministically.
  return path.join(os.homedir(), ".cronmcp", "backups");
}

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

export function getDefaultSafetyConfig(): SafetyConfig {
  return {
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
      directory: getDefaultBackupDir(),
    },
  };
}

// Kept for backwards-compat exports; note this is a snapshot at import-time.
export const DEFAULT_SAFETY_CONFIG: SafetyConfig = getDefaultSafetyConfig();

// ============================================================================
// Config Loader
// ============================================================================

/**
 * Load safety configuration from disk.
 * Tries locations in order:
 * 1. Explicit path (if provided)
 * 2. ~/.cronmcp/config.yaml
 * 3. ~/.cronmcp/config.yml
 * 4. ~/.cronmcp/config.json
 * 5. /etc/cronmcp/config.yaml
 * 6. /etc/cronmcp/config.yml
 * 7. /etc/cronmcp/config.json
 * 
 * Returns default config if no file found.
 */
export async function loadSafetyConfig(configPath?: string): Promise<SafetyConfig> {
  const effectiveConfigPath =
    configPath ??
    process.env.CRON_MCP_CONFIG ??
    process.env.CRONMCP_CONFIG;

  const defaults = getDefaultSafetyConfig();

  // 1. Determine potential paths
  const pathsToTry: string[] = [];
  
  if (effectiveConfigPath) {
    pathsToTry.push(effectiveConfigPath);
  }

  const userDir = path.join(os.homedir(), ".cronmcp");
  pathsToTry.push(path.join(userDir, "config.yaml"));
  pathsToTry.push(path.join(userDir, "config.yml"));
  pathsToTry.push(path.join(userDir, "config.json"));

  pathsToTry.push("/etc/cronmcp/config.yaml");
  pathsToTry.push("/etc/cronmcp/config.yml");
  pathsToTry.push("/etc/cronmcp/config.json");

  const parseConfigText = (filePath: string, content: string): any => {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === ".json") {
      return JSON.parse(content);
    }
    if (ext === ".yaml" || ext === ".yml") {
      return parseYaml(content);
    }

    // Fallback (unknown extension): try JSON first, then YAML
    try {
      return JSON.parse(content);
    } catch {
      return parseYaml(content);
    }
  };
  
  // 2. Try to load first existing file
  for (const p of pathsToTry) {
    try {
      const content = await fs.readFile(p, "utf8");
      const userConfig = parseConfigText(p, content);
      
      // Merge with defaults (deep merge would be better, but shallow per-section is okay for v1)
      return {
        scope: { ...defaults.scope, ...userConfig.scope },
        command: { ...defaults.command, ...userConfig.command },
        schedule: { ...defaults.schedule, ...userConfig.schedule },
        backup: { ...defaults.backup, ...userConfig.backup },
      };
    } catch (err: any) {
      // If file exists but is invalid (YAML/JSON), log error but continue
      if (err.code !== "ENOENT") {
        console.error(`Failed to parse config at ${p}:`, err.message);
      }
      // If ENOENT (not found), just continue to next path
    }
  }
  
  // 3. Fallback to defaults
  return defaults;
}
