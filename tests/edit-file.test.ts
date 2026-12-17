import { describe, expect, test, beforeEach } from "bun:test";
import { editWorkspaceFile } from "../src/tools/edit-file";
import { writeWorkspaceFile } from "../src/tools/write-file";
import { readWorkspaceFile } from "../src/tools/read-file";

describe("editWorkspaceFile", () => {
  beforeEach(async () => {
    await writeWorkspaceFile("edit-test.txt", "Hello world! Welcome to Devin.");
  });

  test("edits a file inside the workspace successfully", async () => {
    const result = await editWorkspaceFile("edit-test.txt", "world", "universe");
    expect(result).toBe("Edited edit-test.txt successfully.");

    const content = await readWorkspaceFile("edit-test.txt");
    expect(content).toBe("Hello universe! Welcome to Devin.");
  });

  test("throws error when oldText is empty", async () => {
    await expect(editWorkspaceFile("edit-test.txt", "", "new")).rejects.toThrow(
      "The old text cannot be empty."
    );
  });

  test("blocks editing files outside the workspace", async () => {
    await expect(editWorkspaceFile("../package.json", "old", "new")).rejects.toThrow(
      "You can only edit files inside the workspace folder."
    );
  });

  test("throws error when oldText is not found", async () => {
    await expect(
      editWorkspaceFile("edit-test.txt", "NonExistent", "NewText")
    ).rejects.toThrow(
      "The old text was not found. Read the file first and copy the exact text."
    );
  });

  test("throws error when oldText appears more than once", async () => {
    await writeWorkspaceFile("edit-test.txt", "apple banana apple");
    await expect(
      editWorkspaceFile("edit-test.txt", "apple", "orange")
    ).rejects.toThrow(
      "The old text appears more than once. Use a longer, more specific piece of text."
    );
  });
});
