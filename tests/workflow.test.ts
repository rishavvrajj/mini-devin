import { describe, expect, test } from "bun:test";
import {
  buildAuthenticatedUrl,
  buildBranchName,
  cloneRepository,
  commitChanges,
  createFeatureBranch,
  hasChanges,
  parseRepoUrl,
  pushBranch,
  redactToken,
  type GitRunner,
} from "../src/git/workflow";

type Call = { args: string[]; cwd: string };

function recordingRunner(responses: Record<string, string> = {}): {
  runner: GitRunner;
  calls: Call[];
} {
  const calls: Call[] = [];
  const runner: GitRunner = async (args, cwd) => {
    calls.push({ args, cwd });
    return responses[args[0] ?? ""] ?? "";
  };
  return { runner, calls };
}

describe("parseRepoUrl", () => {
  test("handles https URLs with .git suffix", () => {
    expect(parseRepoUrl("https://github.com/acme/widgets.git")).toEqual({
      owner: "acme",
      repo: "widgets",
    });
  });

  test("handles ssh URLs", () => {
    expect(parseRepoUrl("git@github.com:acme/widgets.git")).toEqual({
      owner: "acme",
      repo: "widgets",
    });
  });

  test("rejects anything else", () => {
    expect(() => parseRepoUrl("not-a-repo")).toThrow("Unsupported GitHub");
  });
});

describe("buildAuthenticatedUrl", () => {
  test("percent-encodes the token", () => {
    const url = buildAuthenticatedUrl(
      { owner: "acme", repo: "widgets" },
      "p@ss word",
    );

    expect(url).toContain("p%40ss%20word");
    expect(url).toContain("x-access-token:");
  });
});

describe("redactToken", () => {
  test("removes both plain and encoded forms", () => {
    const message = "fatal: auth failed for x-access-token:s3cr3t@github.com";

    expect(redactToken(message, "s3cr3t")).not.toContain("s3cr3t");
  });
});

describe("buildBranchName", () => {
  test("is deterministic when the timestamp is provided", () => {
    expect(buildBranchName("Change the main heading to TESTING", 1000)).toBe(
      "mini-devin/change-the-main-heading-to-testing-1000",
    );
  });
});

describe("git workflow", () => {
  test("clone passes the URL and target directory", async () => {
    const { runner, calls } = recordingRunner();

    await cloneRepository("https://github.com/acme/widgets.git", "/tmp/w", runner);

    expect(calls[0]?.args).toEqual([
      "clone",
      "https://github.com/acme/widgets.git",
      "/tmp/w",
    ]);
  });

  test("createFeatureBranch branches from origin/base", async () => {
    const { runner, calls } = recordingRunner();

    await createFeatureBranch("mini-devin/x", "/repo", "main", runner);

    expect(calls[0]?.args).toEqual([
      "checkout",
      "-b",
      "mini-devin/x",
      "origin/main",
    ]);
  });

  test("commitChanges runs add, commit, rev-parse in order", async () => {
    const { runner, calls } = recordingRunner({ "rev-parse": "abc1234" });

    const sha = await commitChanges("fix heading", "/repo", runner);

    expect(sha).toBe("abc1234");
    expect(calls.map((c) => c.args.join(" "))).toEqual([
      "add -A",
      "commit -m fix heading",
      "rev-parse --short HEAD",
    ]);
  });

  test("pushBranch sets upstream", async () => {
    const { runner, calls } = recordingRunner();

    await pushBranch("mini-devin/x", "/repo", runner);

    expect(calls[0]?.args).toEqual(["push", "-u", "origin", "mini-devin/x"]);
  });

  test("hasChanges reflects git status", async () => {
    expect(
      await hasChanges("/repo", recordingRunner({ status: " M src/app.tsx" }).runner),
    ).toBe(true);
    expect(await hasChanges("/repo", recordingRunner().runner)).toBe(false);
  });
});