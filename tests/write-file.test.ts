import { describe, expect, test } from "bun:test";
import { writeWorkspaceFile } from "../src/tools/write-file";
import { readWorkspaceFile } from "../src/tools/read-file";

describe("writeWorkspaceFile", () => {
  test("writes a file inside the workspace", async () => {
    const result = await writeWorkspaceFile("test-output.txt", "Hello world!");
    expect(result).toContain("Wrote 12 characters to test-output.txt");

    const content = await readWorkspaceFile("test-output.txt");
    expect(content).toBe("Hello world!");
  });

  test("blocks files outside the workspace", async () => {
    await expect(writeWorkspaceFile("../package.json", "malicious")).rejects.toThrow(
      "You can only write files inside the workspace folder."
    );
  });
});
