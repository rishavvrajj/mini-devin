import { readdir } from 'node:fs/promises'
import path from 'node:path'
import { tool } from '@langchain/core/tools'
import z from 'zod'

const workspaceDir = path.resolve(process.cwd(), "workspace");

function resolveWorkspacePath(input: string): string {
    const fullPath = path.resolve(workspaceDir, input);
    const relative = path.relative(workspaceDir, fullPath);

    if (relative.startsWith("..") || path.isAbsolute(relative)) {
        throw new Error("You can only list files inside the workspace folder.");
    }

    return fullPath;
}

export async function listWorkspaceFiles(directory = "."): Promise<string[]> {
    const root = resolveWorkspacePath(directory);
    const results: string[] = [];

    async function walk(current: string) {
        const entries = await readdir(current, { withFileTypes: true });

        for (const entry of entries) {
            if (entry.name === "node_modules" || entry.name === ".git") {
                continue;
            }

            const fullPath = path.join(current, entry.name)
            const relativePath = path
                .relative(workspaceDir, fullPath)
                .split(path.sep)
                .join("/");

            if (entry.isDirectory()) {
                results.push(`${relativePath}/`);
                await walk(fullPath)
            } else {
                results.push(relativePath);
            }
        }
    }

    await walk(root);
    return results.sort();
}

export const listFilesTool = tool(
    async ({ directory }) => {
        try {
            const files = await listWorkspaceFiles(directory ?? ".");

            if (files.length === 0) {
                return "No files found.";
            }

            return files.join("\n")
        } catch (error) {
            return `Error: ${error instanceof Error ? error.message : String(error)}`
        }
    },
    {
        name: "list_workspace_files",
        description: "List files and folders inside the workspace folder. Use this before reading or changing a project so you know that exists.",
        schema: z.object({
            directory: z
                .string()
                .optional()
                .describe("Relative folder to list, such as . or notes. Defaults to the workspace root.")
        })
    }
)