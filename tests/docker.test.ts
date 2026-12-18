import { describe, expect, test } from "bun:test";
import {
    buildExecArgs,
    buildRunArgs,
    createDockerRunner,
    withDockerSandbox,
    type DockerHooks,
    type DockerOptions,
} from "../src/sandbox/docker";

const options: DockerOptions = {
    container: "mini-devin-test",
    image: "mini-devin-sandbox:latest",
    mountSource: "C:/repo",
};

describe("buildRunArgs", () => {
    test("starts detached with no network and the workspace mounted", () => {
        const args = buildRunArgs(options);

        expect(args).toContain("-d");
        expect(args).toContain("--network");
        expect(args[args.indexOf("--network") + 1]).toBe("none");
        expect(args).toContain("C:/repo:/workspace");
        expect(args).toContain("mini-devin-sandbox:latest");
    });
});

describe("buildExecArgs", () => {
    test("passes the model's command to a shell inside the container", () => {
        const args = buildExecArgs(options, "ls -la");

        expect(args).toContain("exec");
        expect(args).toContain("mini-devin-test");
        expect(args[args.length - 1]).toBe("ls -la");
    });
});

describe("createDockerRunner", () => {
    test("uses the injected exec, never a real Docker daemon", async () => {
        const seen: string[][] = [];
        const fakeExec = async (args: string[]) => {
            seen.push(args);
            return { exitCode: 0, stdout: "ok", stderr: "" };
        };

        const runner = createDockerRunner(options, fakeExec);
        const result = await runner("bun test", "ignored");

        expect(result.stdout).toBe("ok");
        expect(seen[0]?.[0]).toBe("exec");
        expect(seen[0]?.at(-1)).toBe("bun test");
    });
});

describe("withDockerSandbox", () => {
    const makeHooks = (events: string[]): DockerHooks => ({
        start: async () => { events.push("start"); },
        stop: async () => { events.push("stop"); },
    });

    test("cleans up after success", async () => {
        const events: string[] = [];

        const value = await withDockerSandbox(
            options,
            async () => "done",
            makeHooks(events),
        );

        expect(value).toBe("done");
        expect(events).toEqual(["start", "stop"]);
    });

    test("cleans up even when the work throws", async () => {
        const events: string[] = [];

        await expect(
            withDockerSandbox(
                options,
                async () => { throw new Error("agent exploded"); },
                makeHooks(events),
            ),
        ).rejects.toThrow("agent exploded");

        expect(events).toEqual(["start", "stop"]);
    });
});