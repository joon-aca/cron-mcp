/**
 * Tests for crontab parsing and serialization round-trips
 * 
 * Covers:
 * - Metadata + jobs round-trip
 * - Foreign blocks stay in place
 * - Enabling/disabling works (enabled: false → commented job line)
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { parseCrontab, parseCrontabText } from "../../src/domain/cronParser.js";
import { serializeCrontab, serializeJob } from "../../src/domain/cronSerializer.js";
import { CronJob, ParsedCrontab } from "../../src/domain/cronJobModel.js";

describe("Crontab Round-trip", () => {
  describe("Metadata + jobs round-trip", () => {
    it("should preserve managed job metadata through parse/serialize cycle", () => {
      const original = [
        "# cronmcp:id=job-123",
        "# cronmcp:desc=Daily backup",
        "0 2 * * * /usr/local/bin/backup.sh",
      ];

      const parsed = parseCrontab(original);
      assert.strictEqual(parsed.jobs.length, 1);
      assert.strictEqual(parsed.jobs[0].id, "job-123");
      assert.strictEqual(parsed.jobs[0].description, "Daily backup");
      assert.strictEqual(parsed.jobs[0].schedule, "0 2 * * *");
      assert.strictEqual(parsed.jobs[0].command, "/usr/local/bin/backup.sh");
      assert.strictEqual(parsed.jobs[0].source, "managed");

      const serialized = serializeCrontab(parsed);
      
      // Should contain metadata
      assert.ok(serialized.some(l => l.includes("cronmcp:id=job-123")));
      assert.ok(serialized.some(l => l.includes("cronmcp:desc=Daily backup")));
      assert.ok(serialized.some(l => l === "0 2 * * * /usr/local/bin/backup.sh"));
    });

    it("should preserve multiple managed jobs", () => {
      const original = [
        "# cronmcp:id=job-1",
        "# cronmcp:desc=First job",
        "0 1 * * * /opt/first.sh",
        "",
        "# cronmcp:id=job-2",
        "# cronmcp:desc=Second job",
        "0 2 * * * /opt/second.sh",
      ];

      const parsed = parseCrontab(original);
      assert.strictEqual(parsed.jobs.length, 2);
      assert.strictEqual(parsed.jobs[0].id, "job-1");
      assert.strictEqual(parsed.jobs[1].id, "job-2");

      const serialized = serializeCrontab(parsed);
      const text = serialized.join("\n");

      // Both jobs should be present
      assert.ok(text.includes("job-1"));
      assert.ok(text.includes("job-2"));
      assert.ok(text.includes("/opt/first.sh"));
      assert.ok(text.includes("/opt/second.sh"));
    });

    it("should preserve environment variables", () => {
      const original = [
        "SHELL=/bin/bash",
        "PATH=/usr/bin:/bin:/usr/local/bin",
        "MAILTO=admin@example.com",
        "",
        "# cronmcp:id=test-job",
        "0 * * * * /opt/test.sh",
      ];

      const parsed = parseCrontab(original);
      assert.strictEqual(parsed.envVars["SHELL"], "/bin/bash");
      assert.strictEqual(parsed.envVars["PATH"], "/usr/bin:/bin:/usr/local/bin");
      assert.strictEqual(parsed.envVars["MAILTO"], "admin@example.com");

      const serialized = serializeCrontab(parsed);
      
      // Env vars should be at the top
      assert.ok(serialized.some(l => l === "SHELL=/bin/bash"));
      assert.ok(serialized.some(l => l === "PATH=/usr/bin:/bin:/usr/local/bin"));
      assert.ok(serialized.some(l => l === "MAILTO=admin@example.com"));
    });
  });

  describe("Foreign blocks preservation", () => {
    it("should preserve foreign (unmanaged) jobs", () => {
      const original = [
        "# Legacy backup - do not modify",
        "30 3 * * * /opt/legacy/backup.sh",
      ];

      const parsed = parseCrontab(original);
      assert.strictEqual(parsed.jobs.length, 1);
      assert.strictEqual(parsed.jobs[0].source, "foreign");
      assert.strictEqual(parsed.jobs[0].schedule, "30 3 * * *");
      assert.strictEqual(parsed.jobs[0].command, "/opt/legacy/backup.sh");

      const serialized = serializeCrontab(parsed);
      
      // Should preserve original rawLines for foreign jobs
      assert.ok(serialized.some(l => l.includes("Legacy backup")));
      assert.ok(serialized.some(l => l.includes("/opt/legacy/backup.sh")));
    });

    it("should preserve mixed managed and foreign jobs", () => {
      const original = [
        "# Foreign job from sysadmin",
        "0 4 * * * /etc/cron.daily/sysadmin-task",
        "",
        "# cronmcp:id=managed-job",
        "# cronmcp:desc=My managed job",
        "0 5 * * * /opt/managed.sh",
        "",
        "# Another foreign job",
        "15 * * * * /usr/local/bin/hourly.sh",
      ];

      const parsed = parseCrontab(original);
      assert.strictEqual(parsed.jobs.length, 3);
      assert.strictEqual(parsed.jobs[0].source, "foreign");
      assert.strictEqual(parsed.jobs[1].source, "managed");
      assert.strictEqual(parsed.jobs[1].id, "managed-job");
      assert.strictEqual(parsed.jobs[2].source, "foreign");

      const serialized = serializeCrontab(parsed);
      const text = serialized.join("\n");

      // All jobs should be present
      assert.ok(text.includes("sysadmin-task"));
      assert.ok(text.includes("managed-job"));
      assert.ok(text.includes("hourly.sh"));
    });

    it("should preserve foreign job comments exactly", () => {
      const original = [
        "# This is a very important job",
        "# WARNING: Do not modify without approval",
        "0 0 * * 0 /opt/critical/weekly.sh",
      ];

      const parsed = parseCrontab(original);
      const job = parsed.jobs[0];
      
      assert.strictEqual(job.source, "foreign");
      assert.strictEqual(job.rawLines.length, 3);
      assert.ok(job.rawLines[0].includes("very important job"));
      assert.ok(job.rawLines[1].includes("WARNING"));

      const serialized = serializeCrontab(parsed);
      
      // Comments should be preserved
      assert.ok(serialized.some(l => l.includes("very important job")));
      assert.ok(serialized.some(l => l.includes("WARNING")));
    });
  });

  describe("Enable/Disable functionality", () => {
    it("should parse disabled (commented) cron entry", () => {
      const original = [
        "# cronmcp:id=disabled-job",
        "# cronmcp:desc=Temporarily disabled",
        "# 0 2 * * * /opt/disabled.sh",
      ];

      const parsed = parseCrontab(original);
      assert.strictEqual(parsed.jobs.length, 1);
      assert.strictEqual(parsed.jobs[0].enabled, false);
      assert.strictEqual(parsed.jobs[0].schedule, "0 2 * * *");
      assert.strictEqual(parsed.jobs[0].command, "/opt/disabled.sh");
    });

    it("should serialize disabled job as commented line", () => {
      const job: CronJob = {
        id: "test-disabled",
        schedule: "0 3 * * *",
        command: "/opt/test.sh",
        description: "Disabled job",
        enabled: false,
        source: "managed",
        rawLines: [],
      };

      const lines = serializeJob(job);
      
      // Should have metadata and commented cron line
      assert.ok(lines.some(l => l.includes("cronmcp:id=test-disabled")));
      assert.ok(lines.some(l => l.startsWith("#") && l.includes("0 3 * * *") && l.includes("/opt/test.sh")));
    });

    it("should serialize enabled job as uncommented line", () => {
      const job: CronJob = {
        id: "test-enabled",
        schedule: "0 4 * * *",
        command: "/opt/active.sh",
        description: "Active job",
        enabled: true,
        source: "managed",
        rawLines: [],
      };

      const lines = serializeJob(job);
      
      // Cron line should not be commented
      const cronLine = lines.find(l => l.includes("/opt/active.sh"));
      assert.ok(cronLine);
      assert.ok(!cronLine.startsWith("#"), "Enabled job should not be commented");
    });

    it("should toggle job from enabled to disabled", () => {
      const original = [
        "# cronmcp:id=toggle-job",
        "# cronmcp:desc=Will be disabled",
        "0 5 * * * /opt/toggle.sh",
      ];

      const parsed = parseCrontab(original);
      assert.strictEqual(parsed.jobs[0].enabled, true);

      // Disable the job
      parsed.jobs[0].enabled = false;

      const serialized = serializeCrontab(parsed);
      const cronLine = serialized.find(l => l.includes("/opt/toggle.sh"));
      
      assert.ok(cronLine);
      assert.ok(cronLine.startsWith("#"), "Disabled job should be commented");
    });

    it("should toggle job from disabled to enabled", () => {
      const original = [
        "# cronmcp:id=toggle-job",
        "# cronmcp:desc=Will be enabled",
        "# 0 6 * * * /opt/toggle.sh",
      ];

      const parsed = parseCrontab(original);
      assert.strictEqual(parsed.jobs[0].enabled, false);

      // Enable the job
      parsed.jobs[0].enabled = true;
      // For managed jobs, clear rawLines to trigger fresh serialization
      parsed.jobs[0].rawLines = [];

      const serialized = serializeCrontab(parsed);
      const cronLine = serialized.find(l => l.includes("/opt/toggle.sh") && !l.includes("cronmcp:"));
      
      assert.ok(cronLine, "Should have a cron line with the command");
      assert.ok(!cronLine.startsWith("#"), "Enabled job should not be commented");
    });

    it("should handle disabled foreign job", () => {
      const original = [
        "# Old disabled task",
        "# 30 2 * * * /opt/old-task.sh",
      ];

      const parsed = parseCrontab(original);
      assert.strictEqual(parsed.jobs.length, 1);
      assert.strictEqual(parsed.jobs[0].source, "foreign");
      assert.strictEqual(parsed.jobs[0].enabled, false);
      assert.strictEqual(parsed.jobs[0].command, "/opt/old-task.sh");
    });
  });

  describe("Full round-trip integrity", () => {
    it("should produce parseable output from serialization", () => {
      const original = [
        "SHELL=/bin/bash",
        "",
        "# cronmcp:id=job-a",
        "# cronmcp:desc=Job A",
        "0 1 * * * /opt/a.sh",
        "",
        "# Foreign comment",
        "0 2 * * * /opt/foreign.sh",
        "",
        "# cronmcp:id=job-b",
        "# cronmcp:desc=Job B (disabled)",
        "# 0 3 * * * /opt/b.sh",
      ];

      // First parse
      const parsed1 = parseCrontab(original);
      assert.strictEqual(parsed1.jobs.length, 3);

      // Serialize
      const serialized = serializeCrontab(parsed1);

      // Parse again
      const parsed2 = parseCrontab(serialized);
      
      // Should have same structure
      assert.strictEqual(parsed2.jobs.length, 3);
      assert.strictEqual(parsed2.envVars["SHELL"], "/bin/bash");
      
      // Jobs should match
      assert.strictEqual(parsed2.jobs[0].id, "job-a");
      assert.strictEqual(parsed2.jobs[0].enabled, true);
      
      assert.strictEqual(parsed2.jobs[1].source, "foreign");
      assert.strictEqual(parsed2.jobs[1].enabled, true);
      
      // Job B - check it still parses correctly
      // Note: managed disabled job will be re-serialized with metadata
      const jobB = parsed2.jobs.find(j => j.command === "/opt/b.sh");
      assert.ok(jobB, "Job B should exist");
      assert.strictEqual(jobB.enabled, false);
    });

    it("should preserve complex crontab through multiple cycles", () => {
      const original = [
        "# Environment setup",
        "SHELL=/bin/zsh",
        "PATH=/usr/local/bin:/usr/bin:/bin",
        "MAILTO=ops@company.com",
        "",
        "# cronmcp:id=backup-daily",
        "# cronmcp:desc=Daily database backup",
        "0 2 * * * /opt/backup/db-backup.sh --daily",
        "",
        "# cronmcp:id=backup-weekly", 
        "# cronmcp:desc=Weekly full backup",
        "0 3 * * 0 /opt/backup/full-backup.sh",
        "",
        "# System maintenance - managed by IT",
        "30 4 * * * /etc/cron.daily/maintenance",
        "",
        "# cronmcp:id=disabled-task",
        "# cronmcp:desc=Temporarily disabled",
        "# 0 5 * * * /opt/disabled-task.sh",
      ];

      let parsed = parseCrontab(original);
      
      // Multiple parse/serialize cycles
      for (let i = 0; i < 3; i++) {
        const serialized = serializeCrontab(parsed);
        parsed = parseCrontab(serialized);
      }

      // Verify integrity after multiple cycles
      assert.strictEqual(parsed.jobs.length, 4);
      assert.strictEqual(parsed.envVars["SHELL"], "/bin/zsh");
      assert.strictEqual(parsed.envVars["MAILTO"], "ops@company.com");

      const backupDaily = parsed.jobs.find(j => j.id === "backup-daily");
      assert.ok(backupDaily);
      assert.strictEqual(backupDaily.enabled, true);
      assert.ok(backupDaily.command.includes("--daily"));

      const disabledTask = parsed.jobs.find(j => j.id === "disabled-task");
      assert.ok(disabledTask);
      assert.strictEqual(disabledTask.enabled, false);
    });
  });

  describe("Edge cases", () => {
    it("should handle empty crontab", () => {
      const parsed = parseCrontab([]);
      assert.strictEqual(parsed.jobs.length, 0);
      assert.deepStrictEqual(parsed.envVars, {});

      const serialized = serializeCrontab(parsed);
      assert.strictEqual(serialized.length, 0);
    });

    it("should handle crontab with only env vars", () => {
      const original = [
        "SHELL=/bin/bash",
        "PATH=/usr/bin",
      ];

      const parsed = parseCrontab(original);
      assert.strictEqual(parsed.jobs.length, 0);
      assert.strictEqual(parsed.envVars["SHELL"], "/bin/bash");

      const serialized = serializeCrontab(parsed);
      assert.ok(serialized.includes("SHELL=/bin/bash"));
    });

    it("should handle commands with special characters", () => {
      const original = [
        "# cronmcp:id=special-cmd",
        "0 * * * * /opt/script.sh --arg=\"value with spaces\" 2>&1 | tee /var/log/output.log",
      ];

      const parsed = parseCrontab(original);
      assert.ok(parsed.jobs[0].command.includes("--arg=\"value with spaces\""));
      assert.ok(parsed.jobs[0].command.includes("2>&1"));

      const serialized = serializeCrontab(parsed);
      const cmdLine = serialized.find(l => l.includes("script.sh"));
      assert.ok(cmdLine);
      assert.ok(cmdLine.includes("--arg=\"value with spaces\""));
    });

    it("should handle job with no description", () => {
      const original = [
        "# cronmcp:id=no-desc-job",
        "0 0 * * * /opt/no-desc.sh",
      ];

      const parsed = parseCrontab(original);
      assert.strictEqual(parsed.jobs[0].id, "no-desc-job");
      assert.strictEqual(parsed.jobs[0].description, undefined);
      assert.strictEqual(parsed.jobs[0].source, "managed");
    });

    it("should handle consecutive blank lines", () => {
      const original = [
        "# cronmcp:id=job1",
        "0 1 * * * /opt/job1.sh",
        "",
        "",
        "",
        "# cronmcp:id=job2",
        "0 2 * * * /opt/job2.sh",
      ];

      const parsed = parseCrontab(original);
      assert.strictEqual(parsed.jobs.length, 2);
    });
  });
});
