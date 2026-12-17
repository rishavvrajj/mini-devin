import { describe, expect, test, spyOn } from "bun:test";
import { runWorkspaceCommand, runCommandTool } from "../src/tools/run-command";

describe("runWorkspaceCommand", () => {
  test("blocks disallowed commands", async () => {
    await expect(runWorkspaceCommand("rm -rf /")).rejects.toThrow(
      'Command not allowed: "rm -rf /". Allowed commands: bun test'
    );
  });

  test("runs allowed command 'bun test' with mocked spawn", async () => {
    const mockProcess = {
      exited: Promise.resolve(0),
      stdout: new Response("All tests passed!").body,
      stderr: new Response("").body,
    };
    spyOn(Bun, "spawn").mockReturnValue(mockProcess as any);

    const result = await runWorkspaceCommand("bun test");
    expect(result).toContain("Exit code: 0");
    expect(result).toContain("All tests passed!");
  });

  test("runCommandTool returns error for disallowed commands", async () => {
    const result = await runCommandTool.invoke({ command: "rm -rf /" });
    expect(result).toContain("Command not allowed");
  });
});
