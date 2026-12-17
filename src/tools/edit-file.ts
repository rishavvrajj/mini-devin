import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { tool } from "@langchain/core/tools";
import { z } from "zod";

const workspaceDir = path.resolve(process.cwd(), "workspace");

function resolveWorkspacePath(filePath: string): string {
  const fullPath = path.resolve(workspaceDir, filePath);
  const relative = path.relative(workspaceDir, fullPath);

  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("You can only edit files inside the workspace folder.");
  }

  return fullPath;
}

export async function editWorkspaceFile(
  filePath: string,
  oldText: string,
  newText: string
): Promise<string> {
  if (!oldText) {
    throw new Error("The old text cannot be empty.");
  }

  const fullPath = resolveWorkspacePath(filePath);
  const original = await readFile(fullPath, "utf8");

  const occurrences = original.split(oldText).length - 1;

  if (occurrences === 0) {
    throw new Error(
      "The old text was not found. Read the file first and copy the exact text."
    );
  }

  if (occurrences > 1) {
    throw new Error(
      "The old text appears more than once. Use a longer, more specific piece of text."
    );
  }

  const updated = original.replace(oldText, newText);
  await writeFile(fullPath, updated, "utf8");

  return `Edited ${filePath} successfully.`;
}

export const editFileTool = tool(
  async ({ filePath, oldText, newText }) => {
    try {
      return await editWorkspaceFile(filePath, oldText, newText);
    } catch (error) {
      return `Error: ${
        error instanceof Error ? error.message : String(error)
      }`;
    }
  },
  {
    name: "edit_workspace_file",
    description:
      "Replace one exact piece of text in a file inside the workspace folder. Read the file first. The old text must appear exactly once.",
    schema: z.object({
      filePath: z
        .string()
        .describe("The relative path of the file inside the workspace folder."),
      oldText: z
        .string()
        .describe("The exact existing text to replace."),
      newText: z
        .string()
        .describe("The new text that should replace the old text."),
    }),
  }
);