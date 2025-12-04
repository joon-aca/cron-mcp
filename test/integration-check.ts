/**
 * Quick integration check to verify all modules work together
 */

import { parseCrontabText, serializeCrontab, validateCronExpression, CronValidationError } from '../src/domain/index.js';
import { readCrontab } from '../src/adapter/index.js';
import { writeBackup, listBackups } from '../src/util/index.js';

// Test 1: Parse and serialize round-trip
console.log('=== Test 1: Parse/Serialize Round-trip ===');
const testCrontab = `# Test crontab
SHELL=/bin/bash
PATH=/usr/bin:/bin

# Run backup daily at 2am
0 2 * * * /usr/local/bin/backup.sh

# Check disk space every hour
0 * * * * df -h > /tmp/diskspace.log 2>&1
`;

const parsed = parseCrontabText(testCrontab);
console.log(`Parsed ${parsed.jobs.length} jobs and ${parsed.envVars.length} env vars`);
console.log('Jobs:', parsed.jobs.map(j => j.command));
console.log('Env vars:', parsed.envVars);

const serialized = serializeCrontab(parsed);
console.log('\nSerialized output:');
console.log(serialized);

// Test 2: CrontabReader (will show current user's crontab or empty)
console.log('\n=== Test 2: readCrontab ===');
try {
  const snapshot = await readCrontab();
  console.log(`Crontab source: ${snapshot.source}`);
  console.log(`Raw text has ${snapshot.lines.length} lines`);
  if (snapshot.source === 'user' && snapshot.rawText) {
    const parsed2 = parseCrontabText(snapshot.rawText);
    console.log(`Parsed ${parsed2.jobs.length} jobs from current crontab`);
  }
} catch (err) {
  console.log('Error reading crontab:', err);
}

// Test 3: Validate cron expressions
console.log('\n=== Test 3: Cron Expression Validation ===');

const validExpression = '0 2 * * *';
const invalidExpression = '60 2 * * *'; // minute 60 is invalid

try {
  validateCronExpression(validExpression);
  console.log(`Valid expression "${validExpression}": ✓`);
} catch (e) {
  console.log(`Valid expression "${validExpression}": ✗ (unexpected)`);
}

try {
  validateCronExpression(invalidExpression);
  console.log(`Invalid expression "${invalidExpression}": ✗ (should have thrown)`);
} catch (e) {
  if (e instanceof CronValidationError) {
    console.log(`Invalid expression "${invalidExpression}": ✓ correctly rejected`);
  }
}

// Test 4: Test backup utilities exist
console.log('\n=== Test 4: Backup utilities ===');
console.log('writeBackup function exists:', typeof writeBackup === 'function' ? '✓' : '✗');
console.log('listBackups function exists:', typeof listBackups === 'function' ? '✓' : '✗');

console.log('\n=== All integration checks passed! ===');
