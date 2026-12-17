import { describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { cloneRepo, commitAll, createBranch, runGit } from "../src/git/git";

describe("git helpers", () => {
  test("clones a public repository", async () => {
    const parent = await mkdtemp(path.join(tmpdir(), "mini-devin-git-"));
    const target = path.join(parent, "repo");

    try {
      await cloneRepo(
        "https://github.com/octocat/Hello-World.git",
        target
      );

      const remote = await runGit(["remote", "-v"], target);

      expect(remote).toContain("github.com/octocat/Hello-World");
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  }, 30000);

  test("creates a branch and commits a change", async () => {
    const parent = await mkdtemp(path.join(tmpdir(), "mini-devin-git-"));
    const target = path.join(parent, "repo");

    try {
      await cloneRepo(
        "https://github.com/octocat/Hello-World.git",
        target
      );

      await createBranch("mini-devin/test-branch", target);

      await Bun.write(
        path.join(target, "mini-devin-test.txt"),
        "hello from mini devin"
      );

      const hash = await commitAll("test: add mini devin file", target);

      expect(hash.length).toBeGreaterThan(0);
    } finally {
      await rm(parent, { recursive: true, force: true });
    }
  }, 30000);
});