import { describe, expect, test } from "bun:test";
import { previewToolCalls } from "../src/sandbox/dry-run";
import type { DryRunModel } from "../src/sandbox/dry-run";

describe("previewToolCalls", () => {
  test("returns tool call descriptions without running tools", async () => {
    const fakeModel = {
      invoke: async () => ({
        content: "",
        tool_calls: [
          {
            name: "write_workspace_file",
            args: {
              filePath: "dry-run-test.txt",
              content: "no changes",
            },
            id: "call-1",
          },
        ],
      }),
    } as unknown as DryRunModel;

    const lines = await previewToolCalls(
      fakeModel,
      "Create dry-run-test.txt",
      "1. Write the file."
    );

    expect(lines).toEqual([
      'write_workspace_file: {"filePath":"dry-run-test.txt","content":"no changes"}',
    ]);
  });

  test("returns final text when no tools are requested", async () => {
    const fakeModel = {
      invoke: async () => ({
        content: "No tools needed.",
        tool_calls: [],
      }),
    } as unknown as DryRunModel;

    const lines = await previewToolCalls(
      fakeModel,
      "Say hello",
      "1. Answer the user."
    );

    expect(lines).toEqual(["No tools needed."]);
  });
});