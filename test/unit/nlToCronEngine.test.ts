/**
 * Unit tests for NL→cron engine
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import { isCronExpression, nlToCronExpression } from "../../src/domain/nlToCronEngine.js";

describe("nlToCronExpression", () => {
  it("matches common patterns (case-insensitive + trim)", () => {
    assert.strictEqual(nlToCronExpression(" every minute "), "* * * * *");
    assert.strictEqual(nlToCronExpression("EVERY 15 MINUTES"), "*/15 * * * *");
    assert.strictEqual(nlToCronExpression("Daily at noon"), "0 12 * * *");
  });

  it("parses 'every <day> at <time>'", () => {
    assert.strictEqual(nlToCronExpression("every monday at 2pm"), "0 14 * * 1");
    assert.strictEqual(nlToCronExpression("every fri at 2:30 am"), "30 2 * * 5");
  });

  it("parses 'at <time> on <day>'", () => {
    assert.strictEqual(nlToCronExpression("at 14:30 on tuesday"), "30 14 * * 2");
  });

  it("parses daily time phrases", () => {
    assert.strictEqual(nlToCronExpression("daily at 2:15am"), "15 2 * * *");
    assert.strictEqual(nlToCronExpression("at 7pm daily"), "0 19 * * *");
  });

  it("passes through cron-like inputs", () => {
    assert.strictEqual(nlToCronExpression("*/5 * * * *"), "*/5 * * * *");
    assert.strictEqual(nlToCronExpression("0 0 1 * *"), "0 0 1 * *");
  });

  it("throws for unparseable input", () => {
    assert.throws(
      () => nlToCronExpression("do it when the server feels like it"),
      /Unable to parse schedule/
    );
  });
});

describe("isCronExpression", () => {
  it("recognizes basic 5-part expressions", () => {
    assert.strictEqual(isCronExpression("* * * * *"), true);
    assert.strictEqual(isCronExpression("*/5 * * * *"), true);
    assert.strictEqual(isCronExpression("0 0 1 * *"), true);
  });

  it("rejects non-5-part and unsupported tokens", () => {
    assert.strictEqual(isCronExpression("* * * *"), false);
    assert.strictEqual(isCronExpression("0 0 L * *"), false);
    assert.strictEqual(isCronExpression("@daily"), false);
  });
});
