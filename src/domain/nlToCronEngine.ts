/**
 * Natural Language to Cron Engine
 * Converts natural language schedule descriptions to cron expressions
 */

// @ts-expect-error - later.js doesn't have proper types
import later from "later";

/**
 * Common schedule patterns with their cron equivalents
 */
const COMMON_PATTERNS: Record<string, string> = {
  // Minutes
  "every minute": "* * * * *",
  "every 5 minutes": "*/5 * * * *",
  "every 10 minutes": "*/10 * * * *",
  "every 15 minutes": "*/15 * * * *",
  "every 30 minutes": "*/30 * * * *",
  "every half hour": "*/30 * * * *",
  
  // Hours
  "every hour": "0 * * * *",
  "hourly": "0 * * * *",
  "every 2 hours": "0 */2 * * *",
  "every 4 hours": "0 */4 * * *",
  "every 6 hours": "0 */6 * * *",
  "every 12 hours": "0 */12 * * *",
  
  // Daily
  "daily": "0 0 * * *",
  "every day": "0 0 * * *",
  "daily at midnight": "0 0 * * *",
  "every day at midnight": "0 0 * * *",
  "every night": "0 0 * * *",
  "every morning": "0 9 * * *",
  "every evening": "0 18 * * *",
  "daily at noon": "0 12 * * *",
  "every day at noon": "0 12 * * *",
  
  // Weekly
  "weekly": "0 0 * * 0",
  "every week": "0 0 * * 0",
  "every sunday": "0 0 * * 0",
  "every monday": "0 0 * * 1",
  "every tuesday": "0 0 * * 2",
  "every wednesday": "0 0 * * 3",
  "every thursday": "0 0 * * 4",
  "every friday": "0 0 * * 5",
  "every saturday": "0 0 * * 6",
  "on weekdays": "0 0 * * 1-5",
  "every weekday": "0 0 * * 1-5",
  "on weekends": "0 0 * * 0,6",
  "every weekend": "0 0 * * 0,6",
  
  // Monthly
  "monthly": "0 0 1 * *",
  "every month": "0 0 1 * *",
  "first of the month": "0 0 1 * *",
  "first day of the month": "0 0 1 * *",
  "last day of the month": "0 0 L * *", // Note: L is not standard cron
  "1st of every month": "0 0 1 * *",
  "15th of every month": "0 0 15 * *",
  
  // Yearly
  "yearly": "0 0 1 1 *",
  "annually": "0 0 1 1 *",
  "every year": "0 0 1 1 *",
};

/**
 * Day name to cron day number mapping
 */
const DAY_MAP: Record<string, number> = {
  sunday: 0, sun: 0,
  monday: 1, mon: 1,
  tuesday: 2, tue: 2,
  wednesday: 3, wed: 3,
  thursday: 4, thu: 4,
  friday: 5, fri: 5,
  saturday: 6, sat: 6,
};

/**
 * Parse time from natural language (e.g., "2pm", "14:30", "2:30 pm")
 */
function parseTime(text: string): { hour: number; minute: number } | null {
  // Match patterns like "2pm", "2:30pm", "14:00", "2:30 PM"
  const timeRegex = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i;
  const match = text.match(timeRegex);
  
  if (!match) return null;
  
  let hour = parseInt(match[1], 10);
  const minute = match[2] ? parseInt(match[2], 10) : 0;
  const ampm = match[3]?.toLowerCase();
  
  if (ampm === "pm" && hour < 12) hour += 12;
  if (ampm === "am" && hour === 12) hour = 0;
  
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  
  return { hour, minute };
}

/**
 * Parse day of week from text
 */
function parseDayOfWeek(text: string): number | null {
  const lower = text.toLowerCase();
  for (const [name, num] of Object.entries(DAY_MAP)) {
    if (lower.includes(name)) {
      return num;
    }
  }
  return null;
}

/**
 * Try to parse using later.js
 */
function tryLaterParse(text: string): string | null {
  try {
    // Use later.js text parser
    const schedule = later.parse.text(text);
    
    if (schedule.error !== -1 || !schedule.schedules || schedule.schedules.length === 0) {
      return null;
    }
    
    const s = schedule.schedules[0];
    
    // Convert later.js schedule to cron
    // later.js uses 1-indexed minutes/hours arrays
    const minute = s.m ? s.m[0] : 0;
    const hour = s.h ? s.h[0] : 0;
    const dayOfMonth = s.D ? s.D.join(",") : "*";
    const month = s.M ? s.M.join(",") : "*";
    const dayOfWeek = s.d ? s.d.map((d: number) => d === 1 ? 0 : d - 1).join(",") : "*";
    
    return `${minute} ${hour} ${dayOfMonth} ${month} ${dayOfWeek}`;
  } catch {
    return null;
  }
}

/**
 * Convert natural language schedule to cron expression
 * @param text - Natural language schedule description
 * @returns Cron expression
 * @throws Error if unable to parse
 */
export function nlToCronExpression(text: string): string {
  const normalized = text.toLowerCase().trim();
  
  // Check common patterns first
  if (COMMON_PATTERNS[normalized]) {
    return COMMON_PATTERNS[normalized];
  }
  
  // Try pattern matching for "every X at Y" style
  const everyAtMatch = normalized.match(/every\s+(\w+)\s+at\s+(.+)/i);
  if (everyAtMatch) {
    const [, dayOrPeriod, timeStr] = everyAtMatch;
    const time = parseTime(timeStr);
    
    if (time) {
      const day = parseDayOfWeek(dayOrPeriod);
      if (day !== null) {
        // "every monday at 2pm" -> "0 14 * * 1"
        return `${time.minute} ${time.hour} * * ${day}`;
      }
      
      if (dayOrPeriod === "day") {
        // "every day at 2pm" -> "0 14 * * *"
        return `${time.minute} ${time.hour} * * *`;
      }
      
      if (dayOrPeriod === "weekday") {
        return `${time.minute} ${time.hour} * * 1-5`;
      }
    }
  }
  
  // Try "at X every Y" pattern
  const atEveryMatch = normalized.match(/at\s+(.+?)\s+(?:every|on)\s+(\w+)/i);
  if (atEveryMatch) {
    const [, timeStr, dayStr] = atEveryMatch;
    const time = parseTime(timeStr);
    const day = parseDayOfWeek(dayStr);
    
    if (time && day !== null) {
      return `${time.minute} ${time.hour} * * ${day}`;
    }
  }
  
  // Try "daily at X" or "X daily"
  const dailyAtMatch = normalized.match(/(?:daily\s+at|at)\s+(.+?)(?:\s+daily)?$/i);
  if (dailyAtMatch || normalized.includes("daily")) {
    const timeMatch = normalized.match(/(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i);
    if (timeMatch) {
      const time = parseTime(timeMatch[1]);
      if (time) {
        return `${time.minute} ${time.hour} * * *`;
      }
    }
  }
  
  // Try later.js as fallback
  const laterResult = tryLaterParse(text);
  if (laterResult) {
    return laterResult;
  }
  
  // If all else fails, check if it looks like a cron expression already
  const cronRegex = /^(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)$/;
  if (cronRegex.test(normalized)) {
    return normalized;
  }
  
  throw new Error(`Unable to parse schedule: "${text}". Try a format like "every Monday at 2pm" or "daily at midnight".`);
}

/**
 * Check if text looks like a cron expression
 */
export function isCronExpression(text: string): boolean {
  const parts = text.trim().split(/\s+/);
  if (parts.length !== 5) return false;
  
  // Basic validation - each part should be valid cron syntax
  const cronFieldRegex = /^(\*|(\d+(-\d+)?)(,\d+(-\d+)?)*)(\/\d+)?$/;
  return parts.every(part => cronFieldRegex.test(part) || part === "*");
}
