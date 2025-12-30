/**
 * MCP Tool Registration - Register all Cron MCP tools
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { toolBlocked, toolOk, toMcpTextResult } from "../toolEnvelope.js";

// Import tool implementations
import { listJobs, listJobsSchema } from "./listJobs.js";
import { createOrUpdateJob, createOrUpdateSchema } from "./createOrUpdate.js";
import { disableJob, disableJobSchema } from "./disable.js";
import { enableJob, enableJobSchema } from "./enable.js";
import { deleteJob, deleteJobSchema } from "./delete.js";
import { explainSchedule, explainScheduleSchema } from "./explainSchedule.js";
import { nlToCron, nlToCronSchema } from "./nlToCron.js";

function blockedMessageFrom(result: any): string {
  const msg = result?.safety?.issues?.[0]?.message;
  return typeof msg === "string" && msg.length > 0 ? msg : "Operation blocked";
}

/**
 * Register all Cron MCP tools with the server
 * @param server - The MCP server instance
 */
export function registerTools(server: McpServer): void {
  
  // Tool 1: List all cron jobs
  server.tool(
    "cron_list_jobs",
    "List all cron jobs (managed and foreign) with human-readable schedule summaries",
    {
      user: z.string().optional().describe("Optional crontab user (e.g. 'root'). Requires server permission."),
      enabled: z.boolean().optional().describe("Filter by enabled status"),
      source: z.enum(["managed", "foreign"]).optional().describe("Filter by source type"),
    },
    async (args) => {
      try {
        const input = listJobsSchema.parse(args);
        const result = await listJobs(input);
        return toMcpTextResult(toolOk("cron_list_jobs", "ok", result));
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return toMcpTextResult(toolBlocked("cron_list_jobs", message));
      }
    }
  );

  // Tool 2: Create or update a cron job
  server.tool(
    "cron_create_or_update_job",
    "Create a new cron job or update an existing one if the command already exists",
    {
      user: z.string().optional().describe("Optional crontab user (e.g. 'root'). Requires server permission."),
      command: z.string().describe("The command to execute"),
      schedule: z.string().describe("Cron expression (e.g., '0 2 * * 1') or natural language (e.g., 'every Monday at 2am')"),
      description: z.string().optional().describe("Human-readable description of what this job does"),
      forceUpdate: z.boolean().optional().describe("If true, update existing job with same command instead of returning conflict"),
      dryRun: z.boolean().optional().describe("If true, compute diff + safety report but do not write"),
      allowForeignJobs: z.boolean().optional().describe("DANGEROUS: allow modifying foreign jobs (not created/managed by cronmcp)."),
    },
    async (args) => {
      try {
        const input = createOrUpdateSchema.parse(args);
        const result = await createOrUpdateJob(input);
        const status =
          result.status === "blocked" ? "blocked" : (result.status as "applied" | "no-op" | "planned");
        return toMcpTextResult(
          status === "blocked"
            ? toolBlocked("cron_create_or_update_job", blockedMessageFrom(result), result)
            : toolOk("cron_create_or_update_job", status, result)
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return toMcpTextResult(toolBlocked("cron_create_or_update_job", message));
      }
    }
  );

  // Tool 3: Disable a cron job
  server.tool(
    "cron_disable_job",
    "Disable (comment out) a cron job without removing it",
    {
      user: z.string().optional().describe("Optional crontab user (e.g. 'root'). Requires server permission."),
      jobId: z.string().optional().describe("The ID of the job to disable"),
      command: z.string().optional().describe("The command to match (must resolve to exactly one job)"),
      dryRun: z.boolean().optional().describe("If true, compute diff + safety report but do not write"),
      allowForeignJobs: z.boolean().optional().describe("DANGEROUS: allow modifying foreign jobs (not created/managed by cronmcp)."),
    },
    async (args) => {
      try {
        const input = disableJobSchema.parse(args);
        const result = await disableJob(input);
        const status =
          result.status === "blocked" ? "blocked" : (result.status as "applied" | "no-op" | "planned");
        return toMcpTextResult(
          status === "blocked"
            ? toolBlocked("cron_disable_job", blockedMessageFrom(result), result)
            : toolOk("cron_disable_job", status, result)
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return toMcpTextResult(toolBlocked("cron_disable_job", message));
      }
    }
  );

  // Tool 4: Enable a cron job
  server.tool(
    "cron_enable_job",
    "Enable a previously-disabled cron job",
    {
      user: z.string().optional().describe("Optional crontab user (e.g. 'root'). Requires server permission."),
      jobId: z.string().optional().describe("The ID of the job to enable"),
      command: z.string().optional().describe("The command to match (must resolve to exactly one job)"),
      dryRun: z.boolean().optional().describe("If true, compute diff + safety report but do not write"),
      allowForeignJobs: z.boolean().optional().describe("DANGEROUS: allow modifying foreign jobs (not created/managed by cronmcp)."),
    },
    async (args) => {
      try {
        const input = enableJobSchema.parse(args);
        const result = await enableJob(input);
        const status =
          result.status === "blocked" ? "blocked" : (result.status as "applied" | "no-op" | "planned");
        return toMcpTextResult(
          status === "blocked"
            ? toolBlocked("cron_enable_job", blockedMessageFrom(result), result)
            : toolOk("cron_enable_job", status, result)
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return toMcpTextResult(toolBlocked("cron_enable_job", message));
      }
    }
  );

  // Tool 5: Delete a cron job
  server.tool(
    "cron_delete_job",
    "Remove a cron job entirely from the crontab",
    {
      user: z.string().optional().describe("Optional crontab user (e.g. 'root'). Requires server permission."),
      jobId: z.string().optional().describe("The ID of the job to delete"),
      command: z.string().optional().describe("The command to match (must resolve to exactly one job)"),
      dryRun: z.boolean().optional().describe("If true, compute diff + safety report but do not write"),
      allowForeignJobs: z.boolean().optional().describe("DANGEROUS: allow modifying foreign jobs (not created/managed by cronmcp)."),
    },
    async (args) => {
      try {
        const input = deleteJobSchema.parse(args);
        const result = await deleteJob(input);
        const status =
          result.status === "blocked" ? "blocked" : (result.status as "applied" | "no-op" | "planned");
        return toMcpTextResult(
          status === "blocked"
            ? toolBlocked("cron_delete_job", blockedMessageFrom(result), result)
            : toolOk("cron_delete_job", status, result)
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return toMcpTextResult(toolBlocked("cron_delete_job", message));
      }
    }
  );

  // Tool 6: Explain a cron schedule
  server.tool(
    "cron_explain_schedule",
    "Convert a cron expression into a human-readable explanation",
    {
      schedule: z.string().describe("The cron expression to explain (e.g., '0 14 * * 1')"),
      showNextOccurrences: z.number().optional().describe("Number of upcoming occurrences to show (0-10, default 3)"),
    },
    async (args) => {
      try {
        const input = explainScheduleSchema.parse(args);
        const result = await explainSchedule(input);
        return toMcpTextResult(
          result.valid
            ? toolOk("cron_explain_schedule", "ok", result)
            : toolBlocked("cron_explain_schedule", result.error ?? "Invalid schedule", result)
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return toMcpTextResult(toolBlocked("cron_explain_schedule", message));
      }
    }
  );

  // Tool 7: Convert natural language to cron
  server.tool(
    "cron_nl_to_cron",
    "Convert a natural language schedule description to a cron expression",
    {
      text: z.string().describe("Natural language schedule (e.g., 'every Monday at 2pm', 'daily at midnight')"),
    },
    async (args) => {
      try {
        const input = nlToCronSchema.parse(args);
        const result = await nlToCron(input);
        return toMcpTextResult(
          result.valid
            ? toolOk("cron_nl_to_cron", "ok", result)
            : toolBlocked("cron_nl_to_cron", result.error ?? "Failed to parse schedule", result)
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return toMcpTextResult(toolBlocked("cron_nl_to_cron", message));
      }
    }
  );

  console.error("Cron MCP: All 7 tools registered");
}
