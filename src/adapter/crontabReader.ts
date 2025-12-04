/**
 * Crontab Reader - Adapter for reading the current user's crontab
 * This module handles interaction with `crontab -l`
 */

import { runShell, ShellError } from "../util/shell.js";

/** Indicates the source/state of the crontab snapshot */
export type CrontabSource = "user" | "empty" | "error";

/**
 * Structured snapshot of a crontab
 */
export interface CrontabSnapshot {
  /** Raw crontab text exactly as returned by `crontab -l`, normalized to Unix LF */
  rawText: string;
  /** Raw crontab lines (split on '\n') */
  lines: string[];
  /** Indicates whether this is from an actual crontab, empty state, or error */
  source: CrontabSource;
  /** Error message if source is "error" */
  error?: string;
}

export interface ReadCrontabOptions {
  /** Optional user to read crontab for (crontab -u <user> -l) */
  user?: string;
}

/**
 * Normalize newlines to '\n' for consistent internal representation
 */
function normalizeNewlines(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}

/**
 * Detects the "no crontab for <user>" message in stderr
 */
function isNoCrontabMessage(stderr: string): boolean {
  const normalized = stderr.toLowerCase();
  return normalized.includes("no crontab for");
}

/**
 * Read the crontab for a given user (or the current user if unspecified).
 * Returns a CrontabSnapshot that downstream layers can parse.
 * 
 * @param options - Optional user specification
 * @returns CrontabSnapshot with lines, rawText, and source indicator
 */
export async function readCrontab(
  options: ReadCrontabOptions = {}
): Promise<CrontabSnapshot> {
  const { user } = options;

  const args: string[] = [];
  if (user) {
    args.push("-u", user);
  }
  args.push("-l");

  try {
    const result = await runShell("crontab", args, {
      tolerateNonZeroExit: true,
    });

    // "no crontab for user" is a normal case - return empty snapshot
    if (result.exitCode !== 0 && isNoCrontabMessage(result.stderr)) {
      return {
        rawText: "",
        lines: [],
        source: "empty",
      };
    }

    // Any other non-zero exit is an error
    if (result.exitCode !== 0) {
      throw new ShellError("crontab", args, result);
    }

    // Normalize and split into lines
    const normalized = normalizeNewlines(result.stdout.trimEnd());
    const lines = normalized === "" ? [] : normalized.split("\n");

    return {
      rawText: normalized,
      lines,
      source: "user",
    };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Unknown error";
    return {
      rawText: "",
      lines: [],
      source: "error",
      error: errorMessage,
    };
  }
}

/**
 * Read crontab for a specific user (convenience wrapper)
 * @param user - Username to read crontab for
 * @returns CrontabSnapshot
 */
export async function readCrontabForUser(user: string): Promise<CrontabSnapshot> {
  return readCrontab({ user });
}
