/**
 * Utility module exports
 */

export { runShell, ShellError, type ShellResult, type ShellOptions } from "./shell.js";
export { writeBackup, listBackups, readBackup, pruneBackups } from "./backup.js";
export { diffLines, formatDiff, hasChanges, type DiffLine } from "./diff.js";
