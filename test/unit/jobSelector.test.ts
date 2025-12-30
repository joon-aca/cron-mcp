/**
 * Tests for resolving job selectors (jobId or command)
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { resolveJobSelector } from "../../src/domain/cronValidator.js";
import type { CronJob } from "../../src/domain/cronJobModel.js";

function job(partial: Partial<CronJob> & Pick<CronJob, "id" | "schedule" | "command" | "enabled" | "source" | "rawLines">): CronJob {
  return {
    description: undefined,
    ...partial,
  };
}

describe("resolveJobSelector", () => {
  it("resolves by jobId", () => {
    const jobs: CronJob[] = [
      job({ id: "a", schedule: "0 * * * *", command: "/bin/true", enabled: true, source: "managed", rawLines: [] }),
    ];

    const r = resolveJobSelector({ jobId: "a" }, jobs);
    assert.strictEqual(r.ok, true);
    if (r.ok) {
      assert.strictEqual(r.job.id, "a");
      assert.strictEqual(r.matchedBy, "jobId");
    }
  });

  it("resolves by command when unique", () => {
    const jobs: CronJob[] = [
      job({ id: "a", schedule: "0 * * * *", command: "/opt/a.sh --x", enabled: true, source: "managed", rawLines: [] }),
      job({ id: "b", schedule: "0 * * * *", command: "/opt/b.sh", enabled: true, source: "managed", rawLines: [] }),
    ];

    const r = resolveJobSelector({ command: "/opt/b.sh" }, jobs);
    assert.strictEqual(r.ok, true);
    if (r.ok) {
      assert.strictEqual(r.job.id, "b");
      assert.strictEqual(r.matchedBy, "command");
    }
  });

  it("rejects ambiguous command matches", () => {
    const jobs: CronJob[] = [
      job({ id: "a", schedule: "0 * * * *", command: "/opt/a.sh --x", enabled: true, source: "managed", rawLines: [] }),
      job({ id: "b", schedule: "0 * * * *", command: "/opt/a.sh --y", enabled: true, source: "managed", rawLines: [] }),
    ];

    const r = resolveJobSelector({ command: "/opt/a.sh" }, jobs);
    assert.strictEqual(r.ok, false);
    if (!r.ok) {
      assert.strictEqual(r.matchedBy, "command");
      assert.ok(r.error.includes("ambiguous"));
    }
  });
});
