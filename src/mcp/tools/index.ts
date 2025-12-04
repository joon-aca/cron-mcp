/**
 * MCP Tool Registration - Register all Cron MCP tools
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

// Import tool implementations
import { listJobs, listJobsSchema } from "./listJobs.js";
import { createOrUpdateJob, createOrUpdateSchema } from "./createOrUpdate.js";
import { disableJob, disableJobSchema } from "./disable.js";
import { enableJob, enableJobSchema } from "./enable.js";
import { deleteJob, deleteJobSchema } from "./delete.js";
import { explainSchedule, explainScheduleSchema } from "./explainSchedule.js";
import { nlToCron, nlToCronSchema } from "./nlToCron.js";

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
      enabled: z.boolean().optional().describe("Filter by enabled status"),
      source: z.enum(["managed", "foreign"]).optional().describe("Filter by source type"),
    },
    async (args) => {
      const result = await listJobs(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  // Tool 2: Create or update a cron job
  server.tool(
    "cron_create_or_update_job",
    "Create a new cron job or update an existing one if the command already exists",
    {
      command: z.string().describe("The command to execute"),
      schedule: z.string().describe("Cron expression (e.g., '0 2 * * 1') or natural language (e.g., 'every Monday at 2am')"),
      description: z.string().optional().describe("Human-readable description of what this job does"),
      forceUpdate: z.boolean().optional().describe("If true, update existing job with same command instead of returning conflict"),
    },
    async (args) => {
      const result = await createOrUpdateJob(args as z.infer<typeof createOrUpdateSchema>);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  // Tool 3: Disable a cron job
  server.tool(
    "cron_disable_job",
    "Disable (comment out) a cron job without removing it",
    {
      jobId: z.string().describe("The ID of the job to disable"),
    },
    async (args) => {
      const result = await disableJob(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  // Tool 4: Enable a cron job
  server.tool(
    "cron_enable_job",
    "Enable a previously-disabled cron job",
    {
      jobId: z.string().describe("The ID of the job to enable"),
    },
    async (args) => {
      const result = await enableJob(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  // Tool 5: Delete a cron job
  server.tool(
    "cron_delete_job",
    "Remove a cron job entirely from the crontab",
    {
      jobId: z.string().describe("The ID of the job to delete"),
    },
    async (args) => {
      const result = await deleteJob(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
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
      const result = await explainSchedule(args as z.infer<typeof explainScheduleSchema>);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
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
      const result = await nlToCron(args);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  console.error("Cron MCP: All 7 tools registered");
}
