/**
 * Domain module exports
 */

export {
  type CronJob,
  type ParsedCrontab,
  type JobConflict,
  type JobInput,
  type JobOperationResult,
} from "./cronJobModel.js";

export {
  isMetadataLine,
  parseMetadataLine,
  parseMetadata,
  serializeMetadata,
  generateJobId,
  createNewMetadata,
  updateMetadata,
  METADATA_PREFIX,
  type MetadataKey,
  type JobMetadata,
} from "./jobMetadata.js";

export {
  parseCrontab,
  parseCrontabText,
  parseCronLine,
  parseDisabledCronLine,
  isCronLine,
  isDisabledCronLine,
} from "./cronParser.js";

export {
  serializeCrontab,
  serializeCrontabText,
  serializeJob,
  serializeJobs,
} from "./cronSerializer.js";

export {
  validateCronExpression,
  validateCommandPath,
  validateCommandExists,
  checkFilePermissions,
  findDuplicatesByCommand,
  findJobsByCommand,
  findJobById,
  resolveJobSelector,
  validateNewJob,
  CronValidationError,
  type ValidationOptions,
  type ValidationResult,
  type JobSelector,
  type ResolveJobSelectorResult,
} from "./cronValidator.js";

export {
  summarizeCron,
  getNextOccurrences,
} from "./cronHumanize.js";

export {
  nlToCronExpression,
  isCronExpression,
} from "./nlToCronEngine.js";

export {
  createCronJob,
} from "./jobFactory.js";
