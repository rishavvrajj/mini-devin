import { tool } from "@langchain/core/tools";
import { readFile } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"

const WORKSPACE_DIR = path.resolve(process.cwd(), "workspace")

export async function readWorkspaceFile(filePath: string): Promise<string> {
    const fullPath = path.resolve(WORKSPACE_DIR, filePath);
    const relative = path.relative(WORKSPACE_DIR, fullPath);

    if (relative.startsWith("..") || path.isAbsolute(relative)) {
        throw new Error("You can only read files inside the workspace folder.");
    }

    return readFile(fullPath, "utf8")
}

export const readFileTool = tool(
    async ({ filePath }) => {
        try {
            return await readWorkspaceFile(filePath);
        } catch (error) {
            return `Error: ${error instanceof Error ? error.message : String(error)}`;
        }
    },
    {
        name: "read_workspace_file",
        description: "Read a text inside the workspace folder. Use a relative path such as hello.txt.",
        schema: z.object({
            filePath: z
                .string()
                .describe("The relative path of the file inside the workspace folder.")
        })
    }
)