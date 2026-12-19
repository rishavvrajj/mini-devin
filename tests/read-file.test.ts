import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { readWorkspaceFile } from "../src/tools/read-file";

const fixture = "__mini-devin-read-test.txt";
const fixturePath = path.join(process.cwd(), "workspace", fixture);

describe("readWorkspaceFile", () => {
  beforeAll(async () => {
    await mkdir(path.dirname(fixturePath), { recursive: true });
    await writeFile(fixturePath, "Hello from Mini Devin!");
  });

  afterAll(async () => {
    await rm(fixturePath, { force: true });
  });

  test("reads a file inside the workspace", async () => {
    const content = await readWorkspaceFile(fixture);

    expect(content).toContain("Hello from Mini Devin!");
  });

  test("blocks files outside the workspace", async () => {
    await expect(readWorkspaceFile("../package.json")).rejects.toThrow(
      "You can only read files inside the workspace folder."
    );
  });
});
