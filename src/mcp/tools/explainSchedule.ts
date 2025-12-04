/**
 * Explain Schedule Tool - Convert cron expression to human-readable text
 */

import { z } from "zod";
import { summarizeCron, getNextOccurrences, validateCronExpression } from "../../domain/index.js";

/**
 * Input schema for explain_schedule
 */
export const explainScheduleSchema = z.object({
  /** Cron expression to explain */
  schedule: z.string().min(1),
  /** Include next N occurrences */
  showNextOccurrences: z.number().min(0).max(10).optional().default(3),
});

export type ExplainScheduleInput = z.infer<typeof explainScheduleSchema>;

export interface ExplainScheduleResult {
  schedule: string;
  explanation: string;
  nextOccurrences?: string[];
  valid: boolean;
  error?: string;
}

/**
 * Explain a cron schedule in human-readable terms
 */
export async function explainSchedule(input: ExplainScheduleInput): Promise<ExplainScheduleResult> {
  const { schedule, showNextOccurrences } = input;
  
  // Validate the expression
  try {
    validateCronExpression(schedule);
  } catch (err) {
    return {
      schedule,
      explanation: "",
      valid: false,
      error: `Invalid cron expression: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  
  // Get human-readable explanation
  const explanation = summarizeCron(schedule);
  
  // Get next occurrences if requested
  let nextOccurrences: string[] | undefined;
  if (showNextOccurrences && showNextOccurrences > 0) {
    const dates = getNextOccurrences(schedule, showNextOccurrences);
    nextOccurrences = dates.map(d => d.toISOString());
  }
  
  return {
    schedule,
    explanation,
    nextOccurrences,
    valid: true,
  };
}
