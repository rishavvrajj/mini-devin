import path from 'node:path'
import { tool } from '@langchain/core/tools'
import z from 'zod'

const projectRoot = process.cwd();

const ALLOWED_COMMANDS: Record<string, string[]> = {
    "bun test": ["bun", "test"],
}

export async function runWorkspaceCommand(command: string): Promise<string> {
    const normalized = command.trim().replace(/\s+/g, " ");
    const args = ALLOWED_COMMANDS[normalized];

    if(!args) {
        throw new Error(
            `Command not allowed: "${command}". Allowed commands: bun test`
        );
    }

    const process = Bun.spawn(args, {
        cwd: projectRoot, 
        stdout: "pipe",
        stderr: "pipe",
    })

    const exitCode = await process.exited;
    const stdout = await new Response(process.stdout).text();
    const stderr = await new Response(process.stderr).text();

    return [
        `Exit code: ${exitCode}`,
        "",
        "STDOUT:",
        stdout || "(empty)",
        "",
        "STDERR:",
        stderr || "(empty)",
    ].join("\n");
}

export const runCommandTool = tool(
    async ({ command }) => {
        try {
            return await runWorkspaceCommand(command);
        } catch (error) {
            return `Error: ${error instanceof Error ? error.message : String(error)}`
        }
    },
    {
        name: "run_workspace_command",
        description: "Run an allowed command in the project and return its output. The only allowed command right now is: bun test.",
        schema: z.object({
            command: z
                .string()
                .describe("The command to run. Currently only 'bun test' is allowed"),
        })
    }
)