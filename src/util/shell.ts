/**
 * Shell utility for safe command execution
 * This is the boundary between Cron MCP and the OS
 */

import { execa } from "execa";

export interface ShellResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export interface ShellOptions {
  /** Optional stdin to pipe to the process */
  input?: string;
  /** Working directory */
  cwd?: string;
  /** Timeout in milliseconds */
  timeout?: number;
  /** Extra environment variables (merged with process.env) */
  env?: NodeJS.ProcessEnv;
  /** 
   * If true, do not throw on non-zero exit; instead return the result.
   * If false (default), non-zero exit throws ShellError.
   */
  tolerateNonZeroExit?: boolean;
}

/**
 * Structured error for shell command failures
 */
export class ShellError extends Error {
  public readonly command: string;
  public readonly args: string[];
  public readonly result: ShellResult;

  constructor(command: string, args: string[], result: ShellResult) {
    super(
      `Command failed: ${command} ${args.join(" ")} (exitCode=${result.exitCode})\n` +
        `stderr: ${result.stderr}`
    );
    this.name = "ShellError";
    this.command = command;
    this.args = args;
    this.result = result;
  }
}

/**
 * Execute a shell command safely with optional stdin piping.
 * This is the only place OS commands should be called from.
 * 
 * @param command - The command to execute
 * @param args - Command arguments
 * @param options - Additional options (input, cwd, timeout, env, tolerateNonZeroExit)
 * @returns Promise with stdout, stderr, and exit code
 * @throws ShellError if command fails and tolerateNonZeroExit is false
 */
export async function runShell(
  command: string,
  args: string[] = [],
  options: ShellOptions = {}
): Promise<ShellResult> {
  const { input, cwd, timeout, env, tolerateNonZeroExit = true } = options;

  try {
    const result = await execa(command, args, {
      input,
      cwd,
      timeout,
      reject: false, // We handle exitCode manually
      env: {
        ...process.env,
        ...env,
        // Ensure consistent locale for parsing
        LC_ALL: "C",
        LANG: "C",
      },
    });

    const shellResult: ShellResult = {
      stdout: result.stdout ?? "",
      stderr: result.stderr ?? "",
      exitCode: result.exitCode ?? 0,
    };

    if (!tolerateNonZeroExit && shellResult.exitCode !== 0) {
      throw new ShellError(command, args, shellResult);
    }

    return shellResult;
  } catch (err: unknown) {
    // Re-throw ShellError as-is
    if (err instanceof ShellError) {
      throw err;
    }

    // Wrap any other error into ShellError
    const errorMessage = err instanceof Error ? err.message : "Unknown error";
    const result: ShellResult = {
      stdout: "",
      stderr: errorMessage,
      exitCode: -1,
    };

    if (!tolerateNonZeroExit) {
      throw new ShellError(command, args, result);
    }

    return result;
  }
}
