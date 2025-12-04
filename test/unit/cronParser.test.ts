/**
 * Basic tests for cron parser
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { parseCrontab, parseCronLine, isCronLine } from "../../src/domain/cronParser.js";

describe("cronParser", () => {
  describe("isCronLine", () => {
    it("should recognize valid cron lines", () => {
      assert.strictEqual(isCronLine("* * * * * /bin/true"), true);
      assert.strictEqual(isCronLine("0 2 * * 1 /opt/app/cleanup.sh"), true);
      assert.strictEqual(isCronLine("*/15 * * * * /usr/local/bin/task.sh"), true);
    });

    it("should reject invalid lines", () => {
      assert.strictEqual(isCronLine(""), false);
      assert.strictEqual(isCronLine("# comment"), false);
      assert.strictEqual(isCronLine("SHELL=/bin/bash"), false);
    });
  });

  describe("parseCronLine", () => {
    it("should parse a basic cron line", () => {
      const result = parseCronLine("0 2 * * 1 /opt/app/cleanup.sh");
      assert.deepStrictEqual(result, {
        schedule: "0 2 * * 1",
        command: "/opt/app/cleanup.sh",
      });
    });

    it("should parse command with arguments", () => {
      const result = parseCronLine("*/5 * * * * /usr/bin/script.sh --verbose arg1");
      assert.deepStrictEqual(result, {
        schedule: "*/5 * * * *",
        command: "/usr/bin/script.sh --verbose arg1",
      });
    });
  });

  describe("parseCrontab", () => {
    it("should parse empty crontab", () => {
      const result = parseCrontab([]);
      assert.strictEqual(result.jobs.length, 0);
    });

    it("should parse simple crontab", () => {
      const lines = [
        "# cronmcp:id=abc123",
        "# cronmcp:desc=Test job",
        "0 2 * * * /opt/test.sh",
      ];
      const result = parseCrontab(lines);
      
      assert.strictEqual(result.jobs.length, 1);
      assert.strictEqual(result.jobs[0].id, "abc123");
      assert.strictEqual(result.jobs[0].description, "Test job");
      assert.strictEqual(result.jobs[0].schedule, "0 2 * * *");
      assert.strictEqual(result.jobs[0].command, "/opt/test.sh");
      assert.strictEqual(result.jobs[0].source, "managed");
      assert.strictEqual(result.jobs[0].enabled, true);
    });

    it("should handle foreign jobs", () => {
      const lines = ["30 4 * * * /some/script.sh"];
      const result = parseCrontab(lines);
      
      assert.strictEqual(result.jobs.length, 1);
      assert.strictEqual(result.jobs[0].source, "foreign");
    });
  });
});
