/**
 * Cron Humanize - Convert cron expressions to human-readable descriptions
 */

import parser from "cron-parser";

/**
 * Day of week names
 */
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * Month names
 */
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

/**
 * Format a time from hour and minute
 */
function formatTime(hour: number, minute: number): string {
  const h = hour % 12 || 12;
  const ampm = hour < 12 ? "AM" : "PM";
  const m = minute.toString().padStart(2, "0");
  return `${h}:${m} ${ampm}`;
}

/**
 * Parse a cron field into its values
 */
function parseField(field: string, min: number, max: number): number[] | "all" {
  if (field === "*") return "all";
  
  const values: Set<number> = new Set();
  const parts = field.split(",");
  
  for (const part of parts) {
    if (part.includes("/")) {
      // Step values: */5 or 1-10/2
      const [range, stepStr] = part.split("/");
      const step = parseInt(stepStr, 10);
      let start = min;
      let end = max;
      
      if (range !== "*") {
        if (range.includes("-")) {
          [start, end] = range.split("-").map(n => parseInt(n, 10));
        } else {
          start = parseInt(range, 10);
        }
      }
      
      for (let i = start; i <= end; i += step) {
        values.add(i);
      }
    } else if (part.includes("-")) {
      // Range: 1-5
      const [start, end] = part.split("-").map(n => parseInt(n, 10));
      for (let i = start; i <= end; i++) {
        values.add(i);
      }
    } else {
      // Single value
      values.add(parseInt(part, 10));
    }
  }
  
  return Array.from(values).sort((a, b) => a - b);
}

/**
 * Convert a cron expression to a human-readable description
 * @param expression - Standard 5-field cron expression
 * @returns Human-readable description
 */
export function summarizeCron(expression: string): string {
  try {
    // First validate the expression
    parser.parseExpression(expression);
  } catch {
    return `Invalid cron expression: ${expression}`;
  }

  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) {
    return `Invalid cron expression (expected 5 fields): ${expression}`;
  }

  const [minuteField, hourField, dayOfMonthField, monthField, dayOfWeekField] = parts;

  const minutes = parseField(minuteField, 0, 59);
  const hours = parseField(hourField, 0, 23);
  const daysOfMonth = parseField(dayOfMonthField, 1, 31);
  const months = parseField(monthField, 1, 12);
  const daysOfWeek = parseField(dayOfWeekField, 0, 6);

  // Build description
  const timeParts: string[] = [];
  
  // Time description
  if (minutes === "all" && hours === "all") {
    timeParts.push("Every minute");
  } else if (minutes === "all") {
    timeParts.push("Every minute");
  } else if (hours === "all") {
    if (Array.isArray(minutes) && minutes.length === 1 && minutes[0] === 0) {
      timeParts.push("At the start of every hour");
    } else if (Array.isArray(minutes)) {
      const interval = minutes.length > 1 ? minutes[1] - minutes[0] : 0;
      if (interval > 0 && minutes.every((m, i) => i === 0 || m - minutes[i-1] === interval)) {
        timeParts.push(`Every ${interval} minutes`);
      } else {
        timeParts.push(`At minute ${minutes.join(", ")} of every hour`);
      }
    }
  } else if (Array.isArray(minutes) && Array.isArray(hours)) {
    if (minutes.length === 1 && hours.length === 1) {
      timeParts.push(`At ${formatTime(hours[0], minutes[0])}`);
    } else if (minutes.length === 1) {
      const times = hours.map(h => formatTime(h, minutes[0]));
      timeParts.push(`At ${times.join(", ")}`);
    } else {
      timeParts.push(`At minutes ${minutes.join(", ")} past hours ${hours.join(", ")}`);
    }
  }

  // Day of week description
  if (daysOfWeek !== "all" && Array.isArray(daysOfWeek)) {
    if (daysOfWeek.length === 5 && !daysOfWeek.includes(0) && !daysOfWeek.includes(6)) {
      timeParts.push("on weekdays");
    } else if (daysOfWeek.length === 2 && daysOfWeek.includes(0) && daysOfWeek.includes(6)) {
      timeParts.push("on weekends");
    } else if (daysOfWeek.length === 1) {
      timeParts.push(`on ${DAYS[daysOfWeek[0]]}s`);
    } else {
      const dayNames = daysOfWeek.map(d => DAYS[d]);
      timeParts.push(`on ${dayNames.join(", ")}`);
    }
  }

  // Day of month description
  if (daysOfMonth !== "all" && Array.isArray(daysOfMonth)) {
    if (daysOfMonth.length === 1) {
      const day = daysOfMonth[0];
      const suffix = day === 1 ? "st" : day === 2 ? "nd" : day === 3 ? "rd" : "th";
      timeParts.push(`on the ${day}${suffix}`);
    } else {
      timeParts.push(`on days ${daysOfMonth.join(", ")}`);
    }
  }

  // Month description
  if (months !== "all" && Array.isArray(months)) {
    if (months.length === 1) {
      timeParts.push(`in ${MONTHS[months[0] - 1]}`);
    } else {
      const monthNames = months.map(m => MONTHS[m - 1]);
      timeParts.push(`in ${monthNames.join(", ")}`);
    }
  }

  return timeParts.join(" ") || expression;
}

/**
 * Get the next N occurrences of a cron schedule
 */
export function getNextOccurrences(expression: string, count: number = 5): Date[] {
  try {
    const interval = parser.parseExpression(expression);
    const dates: Date[] = [];
    
    for (let i = 0; i < count; i++) {
      dates.push(interval.next().toDate());
    }
    
    return dates;
  } catch {
    return [];
  }
}
