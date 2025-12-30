/**
 * Unit tests for mutation tool schemas (XOR jobId/command + dryRun)
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { enableJobSchema } from "../../src/mcp/tools/enable.js";
import { disableJobSchema } from "../../src/mcp/tools/disable.js";
import { deleteJobSchema } from "../../src/mcp/tools/delete.js";
import { createOrUpdateSchema } from "../../src/mcp/tools/createOrUpdate.js";

describe("mutation tool schemas", () => {
  it("enableJobSchema requires exactly one of jobId/command", () => {
    assert.throws(() => enableJobSchema.parse({}), /Provide exactly one/);
    assert.throws(() => enableJobSchema.parse({ jobId: "a", command: "b" }), /Provide exactly one/);

    const a = enableJobSchema.parse({ jobId: "abc" });
    assert.strictEqual(a.jobId, "abc");
    assert.strictEqual(a.dryRun, false);

    const b = enableJobSchema.parse({ command: "/opt/x.sh", dryRun: true });
    assert.strictEqual(b.command, "/opt/x.sh");
    assert.strictEqual(b.dryRun, true);
  });

  it("disableJobSchema requires exactly one of jobId/command", () => {
    assert.throws(() => disableJobSchema.parse({}), /Provide exactly one/);
    assert.throws(() => disableJobSchema.parse({ jobId: "a", command: "b" }), /Provide exactly one/);
    const ok = disableJobSchema.parse({ jobId: "abc", dryRun: true });
    assert.strictEqual(ok.dryRun, true);
  });

  it("deleteJobSchema requires exactly one of jobId/command", () => {
    assert.throws(() => deleteJobSchema.parse({}), /Provide exactly one/);
    assert.throws(() => deleteJobSchema.parse({ jobId: "a", command: "b" }), /Provide exactly one/);
    const ok = deleteJobSchema.parse({ command: "/bin/true" });
    assert.strictEqual(ok.dryRun, false);
  });

  it("createOrUpdateSchema defaults dryRun=false", () => {
    const v = createOrUpdateSchema.parse({ command: "/bin/true", schedule: "0 * * * *" });
    assert.strictEqual(v.dryRun, false);
  });
});
