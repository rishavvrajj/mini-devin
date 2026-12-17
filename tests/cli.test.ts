import { describe, expect, test } from "bun:test";
import { parseArgs } from "../src/cli";

describe("parseArgs", () => {
  test("extracts task, repo and dry-run flag", () => {
    expect(
      parseArgs(["--repo", "https://github.com/acme/widgets.git", "--dry-run", "change", "heading"]),
    ).toEqual({
      repo: "https://github.com/acme/widgets.git",
      task: "change heading",
      dryRun: true,
    });
  });

  test("rejects --repo without a value", () => {
    expect(() => parseArgs(["--repo"])).toThrow("--repo requires");
  });
});