/**
 * Simple diff utility for displaying crontab changes
 * Produces a human-readable diff for confirmation
 */

export interface DiffLine {
  type: "unchanged" | "added" | "removed";
  content: string;
  lineNumber?: number;
}

/**
 * Generate a simple line-by-line diff between two text arrays
 * @param oldLines - Original lines
 * @param newLines - New lines
 * @returns Array of diff lines with change indicators
 */
export function diffLines(oldLines: string[], newLines: string[]): DiffLine[] {
  const result: DiffLine[] = [];
  const maxLen = Math.max(oldLines.length, newLines.length);

  // Simple line-by-line comparison (not optimal, but clear)
  // For a production system, consider using a proper diff algorithm
  let oldIdx = 0;
  let newIdx = 0;

  while (oldIdx < oldLines.length || newIdx < newLines.length) {
    const oldLine = oldLines[oldIdx];
    const newLine = newLines[newIdx];

    if (oldLine === newLine) {
      result.push({ type: "unchanged", content: oldLine, lineNumber: newIdx + 1 });
      oldIdx++;
      newIdx++;
    } else if (oldIdx >= oldLines.length) {
      // Only new lines remain
      result.push({ type: "added", content: newLine, lineNumber: newIdx + 1 });
      newIdx++;
    } else if (newIdx >= newLines.length) {
      // Only old lines remain
      result.push({ type: "removed", content: oldLine });
      oldIdx++;
    } else {
      // Lines differ - show as removal then addition
      result.push({ type: "removed", content: oldLine });
      result.push({ type: "added", content: newLine, lineNumber: newIdx + 1 });
      oldIdx++;
      newIdx++;
    }
  }

  return result;
}

/**
 * Format diff lines as a unified diff string
 * @param oldLines - Original lines
 * @param newLines - New lines
 * @returns Formatted diff string
 */
export function formatDiff(oldLines: string[], newLines: string[]): string {
  const diff = diffLines(oldLines, newLines);
  const lines: string[] = [
    "--- current crontab",
    "+++ proposed crontab",
    "",
  ];

  for (const line of diff) {
    switch (line.type) {
      case "unchanged":
        lines.push(`  ${line.content}`);
        break;
      case "added":
        lines.push(`+ ${line.content}`);
        break;
      case "removed":
        lines.push(`- ${line.content}`);
        break;
    }
  }

  return lines.join("\n");
}

/**
 * Check if there are any changes between old and new lines
 */
export function hasChanges(oldLines: string[], newLines: string[]): boolean {
  if (oldLines.length !== newLines.length) return true;
  return oldLines.some((line, i) => line !== newLines[i]);
}
