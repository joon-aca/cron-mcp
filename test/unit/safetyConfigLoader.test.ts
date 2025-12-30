/**
 * Tests for safety config loader (YAML + JSON)
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { loadSafetyConfig } from "../../src/safety/config.js";

describe("loadSafetyConfig", () => {
  it("loads YAML config from explicit path and merges with defaults", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "cronmcp-config-"));
    const filePath = path.join(dir, "config.yaml");

    await fs.writeFile(
      filePath,
      [
        "command:",
        "  enforceAllowlist: true",
        "  allowedCommandPrefixes:",
        "    - /opt/app",
        "backup:",
        "  enabled: false",
      ].join("\n"),
      "utf8"
    );

    const cfg = await loadSafetyConfig(filePath);
    assert.strictEqual(cfg.command.enforceAllowlist, true);
    assert.deepStrictEqual(cfg.command.allowedCommandPrefixes, ["/opt/app"]);
    assert.strictEqual(cfg.backup.enabled, false);

    // Still has defaults for untouched sections
    assert.strictEqual(cfg.scope.enforceScope, true);
    assert.strictEqual(typeof cfg.schedule.minimumIntervalMinutes, "number");
  });

  it("loads JSON config from explicit path and merges with defaults", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "cronmcp-config-"));
    const filePath = path.join(dir, "config.json");

    await fs.writeFile(
      filePath,
      JSON.stringify(
        {
          schedule: { minimumIntervalMinutes: 10 },
          scope: { enforceScope: false },
        },
        null,
        2
      ),
      "utf8"
    );

    const cfg = await loadSafetyConfig(filePath);
    assert.strictEqual(cfg.schedule.minimumIntervalMinutes, 10);
    assert.strictEqual(cfg.scope.enforceScope, false);

    // Still has defaults for untouched sections
    assert.strictEqual(Array.isArray(cfg.command.forbiddenSubstrings), true);
  });
});
