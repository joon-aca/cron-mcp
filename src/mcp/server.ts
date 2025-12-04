/**
 * Cron MCP Server - Main entry point
 * 
 * This is a Model Context Protocol server that provides safe,
 * structured tools for managing Unix cron jobs conversationally.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerTools } from "./tools/index.js";

const SERVER_NAME = "cron-mcp";
const SERVER_VERSION = "0.1.0";

/**
 * Initialize and start the MCP server
 */
async function startServer(): Promise<void> {
  // Create the MCP server
  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  // Register all cron management tools
  registerTools(server);

  // Create stdio transport for communication
  const transport = new StdioServerTransport();

  // Connect and start serving
  await server.connect(transport);

  console.error(`${SERVER_NAME} v${SERVER_VERSION} started`);
}

// Run the server
startServer().catch((err) => {
  console.error("Failed to start Cron MCP server:", err);
  process.exit(1);
});
