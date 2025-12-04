/**
 * Job Factory - Create new CronJob instances with proper metadata
 */

import { CronJob } from "./cronJobModel.js";
import { generateJobId } from "./jobMetadata.js";

/**
 * Create a new managed CronJob
 */
export function createCronJob(
  command: string,
  schedule: string,
  description?: string
): CronJob {
  const id = generateJobId();
  
  return {
    id,
    schedule,
    command,
    description,
    enabled: true,
    source: "managed",
    rawLines: [], // Will be populated by serializer
  };
}
