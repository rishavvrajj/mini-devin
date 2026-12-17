import { describe, expect, test } from "bun:test";
import { listWorkspaceFiles } from "../src/tools/list-files";

describe("listWorkspaceFiles", () => {
  test("lists files inside the workspace", async () => {
    const files = await listWorkspaceFiles(".");
    expect(files).toContain("hello.txt");
  });

  test("blocks directories outside the workspace", async () => {
    await expect(listWorkspaceFiles("../")).rejects.toThrow(
      "You can only list files inside the workspace folder."
    );
  });
});
