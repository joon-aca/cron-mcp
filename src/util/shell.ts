/**
 * Shell utility for safe command execution
 * This is the boundary between Cron MCP and the OS
 */

import { execa, type ExecaError } from "execa";

export interface ShellResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export interface ShellOptions {
  stdin?: string;
  cwd?: string;
  timeout?: number;
}

/**
 * Execute a shell command safely with optional stdin piping
 * @param cmd - The command to execute
 * @param args - Command arguments
 * @param opts - Additional options (stdin, cwd, timeout)
 * @returns Promise with stdout, stderr, and exit code
 */
export async function runShell(
  cmd: string,
  args: string[],
  opts: ShellOptions = {}
): Promise<ShellResult> {
  try {
    const result = await execa(cmd, args, {
      input: opts.stdin,
      cwd: opts.cwd,
      timeout: opts.timeout,
      reject: false, // Don't throw on non-zero exit
      env: {
        ...process.env,
        // Ensure consistent locale for parsing
        LC_ALL: "C",
        LANG: "C",
      },
    });

    return {
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.exitCode ?? 0,
    };
  } catch (err: unknown) {
    const execaErr = err as ExecaError;
    return {
      stdout: execaErr.stdout ?? "",
      stderr: execaErr.stderr ?? execaErr.message ?? "Unknown error",
      exitCode: execaErr.exitCode ?? 1,
    };
  }
}
