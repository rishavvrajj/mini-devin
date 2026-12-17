import { tool } from "@langchain/core/tools";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path"
import z from "zod";

const workspaceDir = path.resolve(process.cwd(), "workspace");

function resolveWorkspacePath(filePath: string): string {
    const fullPath = path.resolve(workspaceDir, filePath);
    const relative = path.relative(workspaceDir, fullPath);

    if (relative.startsWith("..") || path.isAbsolute(relative)) {
        throw new Error("You can only write files inside the workspace folder.");
    }

    return fullPath;
}

export async function writeWorkspaceFile(
    filePath: string,
    content: string
): Promise<string> {
    const fullPath = resolveWorkspacePath(filePath);

    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, content, "utf8");

    return `Wrote ${content.length} characters to ${filePath}`;
}

export const writeFileTool = tool(
    async ({ filePath, content }) => {
        try {
            return await writeWorkspaceFile(filePath, content);
        } catch (error) {
            return `Error: ${error instanceof Error ? error.message : String(error)}`
        }
    },
    {
        name: "write_workspace_file",
        description: "Write text to a file inside the workspace folder. Creates folders if needed. Use a relative path such as notes/todo.txt.",
        schema: z.object({
            filePath: z.string().describe("The relative path of the file inside the workspace folder."),
            content: z.string().describe("The full text to write into the file."),
        }),
    }
)