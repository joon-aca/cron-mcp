/**
 * Diff Engine
 * 
 * Computes semantic differences between crontab states.
 * Wraps the basic line-diff utility to provide structured safety diffs.
 */

import { diffLines, formatDiff, hasChanges, type DiffLine } from "../util/diff.js";
import type { CronDiff, DiffChange } from "./types.js";

export interface DiffEngine {
  compute(before: string, after: string): CronDiff;
}

export const diffEngine: DiffEngine = {
  compute(before: string, after: string): CronDiff {
    const beforeLines = before.split("\n");
    const afterLines = after.split("\n");
    
    // Use existing utility for line-by-line diff
    const rawDiff = diffLines(beforeLines, afterLines);
    
    // Convert to structured changes
    const changes: DiffChange[] = [];
    
    for (let i = 0; i < rawDiff.length; i++) {
      const line = rawDiff[i];
      
      if (line.type === "unchanged") {
        continue;
      }
      
      // Check for modification (remove followed immediately by add)
      if (line.type === "removed" && i + 1 < rawDiff.length) {
        const nextLine = rawDiff[i + 1];
        if (nextLine.type === "added") {
          // It's a modification
          changes.push({
            type: "change",
            before: line.content,
            after: nextLine.content,
          });
          i++; // Skip next line
          continue;
        }
      }
      
      // Otherwise it's a simple add or remove
      if (line.type === "added") {
        changes.push({
          type: "add",
          after: line.content,
        });
      } else if (line.type === "removed") {
        changes.push({
          type: "remove",
          before: line.content,
        });
      }
    }
    
    return {
      isNoop: !hasChanges(beforeLines, afterLines),
      before,
      after,
      changes,
      unified: formatDiff(beforeLines, afterLines),
    };
  }
};
