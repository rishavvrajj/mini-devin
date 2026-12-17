import { describe, expect, test } from "bun:test";
import { readWorkspaceFile } from "../src/tools/read-file";

describe("readWorkspaceFile", () => {
  test("reads a file inside the workspace", async () => {
    const content = await readWorkspaceFile("hello.txt");

    expect(content).toContain("Hello from the workspace!");
  });

  test("blocks files outside the workspace", async () => {
    await expect(readWorkspaceFile("../package.json")).rejects.toThrow(
      "You can only read files inside the workspace folder."
    );
  });
});