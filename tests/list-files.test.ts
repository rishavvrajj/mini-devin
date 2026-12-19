import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { listWorkspaceFiles } from "../src/tools/list-files";

const fixture = "__mini-devin-list-test.txt";
const fixturePath = path.join(process.cwd(), "workspace", fixture);

describe("listWorkspaceFiles", () => {
  beforeAll(async () => {
    await mkdir(path.dirname(fixturePath), { recursive: true });
    await writeFile(fixturePath, "fixture");
  });

  afterAll(async () => {
    await rm(fixturePath, { force: true });
  });

  test("lists files inside the workspace", async () => {
    const files = await listWorkspaceFiles(".");
    expect(files).toContain(fixture);
  });

  test("blocks directories outside the workspace", async () => {
    await expect(listWorkspaceFiles("../")).rejects.toThrow(
      "You can only list files inside the workspace folder."
    );
  });
});
