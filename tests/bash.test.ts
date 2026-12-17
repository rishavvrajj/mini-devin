import { describe, expect, test } from "bun:test";
import {
  formatResult,
  runBash,
  truncate,
  type ProcessRunner,
} from "../src/tools/bash";

describe("truncate", () => {
  test("leaves short output unchanged", () => {
    expect(truncate("hello", 10)).toEqual({
      text: "hello",
      truncated: false,
    });
  });

  test("caps long output and reports it", () => {
    const result = truncate("abcdefghij", 4);

    expect(result.text.startsWith("abcd")).toBe(true);
    expect(result.truncated).toBe(true);
  });
});

describe("formatResult", () => {
  test("always shows exit code and both streams", () => {
    const output = formatResult({
      command: "bun test",
      exitCode: 0,
      stdout: "18 pass",
      stderr: "",
      truncated: false,
    });

    expect(output).toContain("Exit code: 0");
    expect(output).toContain("STDOUT:\n18 pass");
    expect(output).toContain("STDERR:\n(empty)");
  });

  test("flags truncation so the model knows output is incomplete", () => {
    const output = formatResult({
      command: "cat big.txt",
      exitCode: 0,
      stdout: "abc",
      stderr: "",
      truncated: true,
    });

    expect(output).toContain("[output truncated]");
  });
});

describe("runBash", () => {
  test("uses the injected runner instead of spawning a process", async () => {
    const calls: string[] = [];
    const fake: ProcessRunner = async (command, cwd) => {
      calls.push(`${cwd}|${command}`);
      return { exitCode: 0, stdout: "done", stderr: "" };
    };

    const result = await runBash("bun test", "/repo", fake);

    expect(result.stdout).toBe("done");
    expect(calls).toEqual(["/repo|bun test"]);
  });

  test("truncates both streams from the runner", async () => {
    const fake: ProcessRunner = async () => ({
      exitCode: 1,
      stdout: "a".repeat(100),
      stderr: "b".repeat(100),
    });

    const result = await runBash("boom", "/repo", fake, 10);
    expect(result.exitCode).toBe(1);
    expect(result.truncated).toBe(true);
    expect(result.stdout.length).toBeLessThan(100);
    expect(result.stdout).toContain("[truncated 90 chars]");
    expect(result.stderr).toContain("[truncated 90 chars]");
  });

  test("lets runner errors propagate to the tool handler", async () => {
    const fake: ProcessRunner = async () => {
      throw new Error("spawn failed");
    };

    await expect(runBash("x", "/repo", fake)).rejects.toThrow("spawn failed");
  });
});