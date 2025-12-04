/**
 * NL to Cron Tool - Convert natural language to cron expression
 */

import { z } from "zod";
import { nlToCronExpression, summarizeCron, validateCronExpression } from "../../domain/index.js";

/**
 * Input schema for nl_to_cron
 */
export const nlToCronSchema = z.object({
  /** Natural language schedule description */
  text: z.string().min(1),
});

export type NlToCronInput = z.infer<typeof nlToCronSchema>;

export interface NlToCronResult {
  input: string;
  cron: string;
  explanation: string;
  valid: boolean;
  error?: string;
}

/**
 * Convert natural language schedule to cron expression
 */
export async function nlToCron(input: NlToCronInput): Promise<NlToCronResult> {
  const { text } = input;
  
  try {
    // Convert to cron
    const cron = nlToCronExpression(text);
    
    // Validate the result
    validateCronExpression(cron);
    
    // Get explanation
    const explanation = summarizeCron(cron);
    
    return {
      input: text,
      cron,
      explanation,
      valid: true,
    };
  } catch (err) {
    return {
      input: text,
      cron: "",
      explanation: "",
      valid: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
