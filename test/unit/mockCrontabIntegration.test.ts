/**
 * Integration-style tests using a mock `crontab` binary via PATH.
 * Ensures we never touch the real system crontab.
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { createOrUpdateJob } from "../../src/mcp/tools/createOrUpdate.js";
import { enableJob } from "../../src/mcp/tools/enable.js";
import { disableJob } from "../../src/mcp/tools/disable.js";
import { deleteJob } from "../../src/mcp/tools/delete.js";
import { listJobs } from "../../src/mcp/tools/listJobs.js";

async function chmodX(filePath: string): Promise<void> {
  const st = await fs.stat(filePath);
  await fs.chmod(filePath, st.mode | 0o111);
}

async function writeMockCrontab(binDir: string): Promise<void> {
  const scriptPath = path.join(binDir, "crontab");
  const script = `#!/usr/bin/env bash
set -euo pipefail

state="\${CRONMCP_CRONTAB_STATE:-}"
if [[ -z "$state" ]]; then
  echo "CRONMCP_CRONTAB_STATE not set" 1>&2
  exit 2
fi

user="\${USER:-unknown}"
mode=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    -u)
      user="$2"
      shift 2
      ;;
    -l)
      mode="list"
      shift
      ;;
    -r)
      mode="remove"
      shift
      ;;
    -)
      mode="write"
      shift
      ;;
    *)
      shift
      ;;
  esac
done

case "$mode" in
  list)
    if [[ -f "$state" ]]; then
      cat "$state"
      exit 0
    else
      echo "no crontab for $user" 1>&2
      exit 1
    fi
    ;;
  write)
    cat > "$state"
    exit 0
    ;;
  remove)
    if [[ -f "$state" ]]; then
      rm "$state"
      exit 0
    else
      echo "no crontab for $user" 1>&2
      exit 1
    fi
    ;;
  *)
    echo "unsupported crontab args" 1>&2
    exit 2
    ;;
esac
`;

  await fs.writeFile(scriptPath, script, "utf8");
  await chmodX(scriptPath);
}

async function withMockCrontab<T>(
  initialCrontabText: string | null,
  run: (ctx: { stateFile: string; homeDir: string }) => Promise<T>
): Promise<T> {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "cronmcp-mock-"));
  const binDir = path.join(tempRoot, "bin");
  const homeDir = path.join(tempRoot, "home");
  await fs.mkdir(binDir, { recursive: true });
  await fs.mkdir(homeDir, { recursive: true });

  const stateFile = path.join(tempRoot, "crontab.txt");
  if (initialCrontabText !== null) {
    await fs.writeFile(stateFile, initialCrontabText, "utf8");
  }

  await writeMockCrontab(binDir);

  // Minimal safety config: disable backups (avoid filesystem writes outside temp), keep permissive command policy.
  const cfgPath = path.join(tempRoot, "config.json");
  await fs.writeFile(
    cfgPath,
    JSON.stringify(
      {
        backup: { enabled: false },
        command: { enforceAllowlist: false, forbiddenSubstrings: [] },
        schedule: { minimumIntervalMinutes: 1, warnIfIntervalBelowMinutes: 5 },
        scope: { mode: "user", enforceScope: true },
      },
      null,
      2
    ),
    "utf8"
  );

  const oldEnv = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    USER: process.env.USER,
    CRONMCP_CRONTAB_STATE: process.env.CRONMCP_CRONTAB_STATE,
    CRON_MCP_CONFIG: process.env.CRON_MCP_CONFIG,
    CRONMCP_CONFIG: process.env.CRONMCP_CONFIG,
  };

  try {
    process.env.PATH = `${binDir}:${oldEnv.PATH ?? ""}`;
    process.env.HOME = homeDir;
    process.env.CRONMCP_CRONTAB_STATE = stateFile;
    process.env.CRON_MCP_CONFIG = cfgPath;
    delete process.env.CRONMCP_CONFIG;

    return await run({ stateFile, homeDir });
  } finally {
    process.env.PATH = oldEnv.PATH;
    process.env.HOME = oldEnv.HOME;
    process.env.USER = oldEnv.USER;
    process.env.CRONMCP_CRONTAB_STATE = oldEnv.CRONMCP_CRONTAB_STATE;
    process.env.CRON_MCP_CONFIG = oldEnv.CRON_MCP_CONFIG;
    process.env.CRONMCP_CONFIG = oldEnv.CRONMCP_CONFIG;
  }
}

describe("mock crontab integration", () => {
  it("create/disable/enable/delete round-trip preserves foreign entries", async () => {
    const foreignLine = "0 1 * * * /usr/bin/backup --daily";
    const initial = [
      "# a foreign comment",
      foreignLine,
      "",
    ].join("\n");

    await withMockCrontab(initial, async ({ stateFile }) => {
      // Create
      const createRes = await createOrUpdateJob({
        user: "root",
        command: "/opt/app/run.sh",
        schedule: "every hour",
        description: "hello",
        forceUpdate: false,
        dryRun: false,
        allowForeignJobs: true,
      });
      assert.strictEqual(createRes.status, "applied");
      assert.ok(createRes.job);

      const jobId = createRes.job.id;

      // Foreign job still listed
      const listed1 = await listJobs({});
      assert.ok(listed1.jobs.some(j => j.source === "foreign" && j.command.includes("/usr/bin/backup")));
      assert.ok(listed1.jobs.some(j => j.source === "managed" && j.command === "/opt/app/run.sh"));

      // Disable by command
      const disableRes = await disableJob({ user: "root", command: "/opt/app/run.sh", dryRun: false, allowForeignJobs: true });
      // Disable/enable/delete should all be able to target root when requested
      // (Actual permission depends on how cron-mcp is launched.)
      // For the mock crontab binary, this is always allowed.
      assert.ok(disableRes.status === "applied" || disableRes.status === "planned" || disableRes.status === "no-op");

      const listed2 = await listJobs({ enabled: false, source: "managed" });
      assert.ok(listed2.jobs.some(j => j.command === "/opt/app/run.sh"));

      // Enable by jobId
      const enableRes = await enableJob({ user: "root", jobId, dryRun: false, allowForeignJobs: true });
      assert.ok(enableRes.status === "applied" || enableRes.status === "planned" || enableRes.status === "no-op");

      // Delete by jobId
      const delRes = await deleteJob({ user: "root", jobId, dryRun: false, allowForeignJobs: true });
      assert.ok(delRes.status === "applied" || delRes.status === "planned" || delRes.status === "no-op");

      const finalJobs = await listJobs({});
      assert.ok(finalJobs.jobs.some(j => j.source === "foreign" && j.command.includes("/usr/bin/backup")));
      assert.ok(finalJobs.jobs.every(j => j.command !== "/opt/app/run.sh"));

      const finalText = await fs.readFile(stateFile, "utf8");
      assert.ok(finalText.includes(foreignLine));
    });
  });

  it("dryRun does not modify mock crontab state", async () => {
    await withMockCrontab(null, async ({ stateFile }) => {
      // state file should not exist initially
      await assert.rejects(() => fs.readFile(stateFile, "utf8"));

      const res = await createOrUpdateJob({
        user: "root",
        command: "/opt/app/run.sh",
        schedule: "every hour",
        forceUpdate: false,
        dryRun: true,
        allowForeignJobs: true,
      });

      assert.strictEqual(res.status, "planned");
      // still no state file written
      await assert.rejects(() => fs.readFile(stateFile, "utf8"));
    });
  });
});
