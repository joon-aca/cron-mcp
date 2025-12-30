/**
 * Unit tests for MCP tool envelope helpers
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { toolOk, toolBlocked, toMcpTextResult } from "../../src/mcp/toolEnvelope.js";

describe("toolEnvelope", () => {
  it("wraps ok results", () => {
    const payload = toolOk("cron_test", "planned", { a: 1 });
    assert.strictEqual(payload.tool, "cron_test");
    assert.strictEqual(payload.ok, true);
    assert.strictEqual(payload.status, "planned");
  });

  it("wraps blocked results and can include result", () => {
    const payload = toolBlocked("cron_test", "nope", { detail: true });
    assert.strictEqual(payload.ok, false);
    assert.strictEqual(payload.status, "blocked");
    assert.strictEqual(payload.error.message, "nope");
    assert.deepStrictEqual(payload.result, { detail: true });
  });

  it("formats MCP response content", () => {
    const mcp = toMcpTextResult({ x: 1 });
    assert.strictEqual(Array.isArray(mcp.content), true);
    assert.strictEqual(mcp.content[0].type, "text");
    assert.strictEqual(typeof mcp.content[0].text, "string");
    assert.ok(mcp.content[0].text.includes("\"x\": 1"));
  });
});
