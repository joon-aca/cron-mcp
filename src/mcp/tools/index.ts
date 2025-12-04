/**
 * MCP Tool Registration - Register all Cron MCP tools
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

// Tool implementations will be added in Phase 4
// import { registerListJobs } from "./listJobs.js";
// import { registerCreateOrUpdate } from "./createOrUpdate.js";
// import { registerDisable } from "./disable.js";
// import { registerEnable } from "./enable.js";
// import { registerDelete } from "./delete.js";
// import { registerExplainSchedule } from "./explainSchedule.js";
// import { registerNlToCron } from "./nlToCron.js";

/**
 * Register all Cron MCP tools with the server
 * @param server - The MCP server instance
 */
export function registerTools(server: McpServer): void {
  // Placeholder - tools will be registered in Phase 4
  // Example registration:
  //
  // server.tool(
  //   "cron_list_jobs",
  //   "List all cron jobs on this system",
  //   {},
  //   async () => {
  //     // Implementation
  //     return { content: [{ type: "text", text: "..." }] };
  //   }
  // );

  console.error("Cron MCP: Tools will be registered in Phase 4");
}
