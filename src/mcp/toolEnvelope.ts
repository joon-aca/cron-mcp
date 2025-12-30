/**
 * MCP Tool Envelope
 *
 * MCP requires tool handlers to return { content: [{ type: "text", text: "..." }] }.
 * This module standardizes the JSON payload inside that text.
 */

export type ToolStatus = "ok" | "applied" | "no-op" | "planned" | "blocked";

export type ToolEnvelope<T> =
  | {
      tool: string;
      ok: true;
      status: Exclude<ToolStatus, "blocked">;
      result: T;
    }
  | {
      tool: string;
      ok: false;
      status: "blocked";
      error: { message: string };
      result?: unknown;
    };

export function toolOk<T>(tool: string, status: Exclude<ToolStatus, "blocked">, result: T): ToolEnvelope<T> {
  return { tool, ok: true, status, result };
}

export function toolBlocked(tool: string, message: string, result?: unknown): ToolEnvelope<never> {
  return {
    tool,
    ok: false,
    status: "blocked",
    error: { message },
    ...(result === undefined ? {} : { result }),
  };
}

export function toMcpTextResult(payload: unknown): { content: Array<{ type: "text"; text: string }> } {
  return { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] };
}
