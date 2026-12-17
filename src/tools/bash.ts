import { tool } from "@langchain/core/tools";
import z from "zod";
import { WORKSPACE_DIR } from "../config";

export type ProcessResult = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

export type CommandResult = ProcessResult & {
  command: string;
  truncated: boolean;
};

// The side-effect boundary. Everything that touches the OS lives here.
export type ProcessRunner = (
  command: string,
  cwd: string,
) => Promise<ProcessResult>;

const shellArgs =
  process.platform === "win32"
    ? ["cmd", "/d", "/c"]
    : ["bash", "-lc"];

export const spawnRunner: ProcessRunner = async (command, cwd) => {
  const child = Bun.spawn([...shellArgs, command], {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
  });

  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);

  return { exitCode, stdout, stderr };
};

// PURE: protect the model's context window from huge output.
export function truncate(
  text: string,
  maxChars = 8000,
): { text: string; truncated: boolean } {
  if (text.length <= maxChars) return { text, truncated: false };

  return {
    text: `${text.slice(0, maxChars)}\n... [truncated ${text.length - maxChars} chars]`,
    truncated: true,
  };
}

// PURE: one stable shape the model always sees.
export function formatResult(result: CommandResult): string {
  const lines = [
    `Command: ${result.command}`,
    `Exit code: ${result.exitCode}`,
    "",
    "STDOUT:",
    result.stdout || "(empty)",
    "",
    "STDERR:",
    result.stderr || "(empty)",
  ];

  if (result.truncated) lines.push("", "[output truncated]");
  return lines.join("\n");
}

export async function runBash(
  command: string,
  cwd: string,
  runner: ProcessRunner = spawnRunner,
  maxChars = 8000,
): Promise<CommandResult> {
  const { exitCode, stdout, stderr } = await runner(command, cwd);
  const out = truncate(stdout, maxChars);
  const err = truncate(stderr, maxChars);

  return {
    command,
    exitCode,
    stdout: out.text,
    stderr: err.text,
    truncated: out.truncated || err.truncated,
  };
}

export const bashTool = tool(
  async ({ command }) => {
    try {
      return formatResult(await runBash(command, WORKSPACE_DIR));
    } catch (error) {
      return `Error: ${error instanceof Error ? error.message : String(error)}`;
    }
  },
  {
    name: "bash",
    description:
      "Run a shell command inside the workspace. Use it to explore files, " +
      "edit code, and run tests. Returns exit code, stdout and stderr.",
    schema: z.object({
      command: z
        .string()
        .describe("The shell command to run, e.g. 'ls -la' or 'bun test'."),
    }),
  },
);