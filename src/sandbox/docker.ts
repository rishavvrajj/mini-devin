import type { ProcessResult, ProcessRunner } from "../tools/bash";

export type DockerOptions = {
  container: string;
  image: string;
  mountSource: string;
  workdir?: string;
};

export type DockerExec = (args: string[]) => Promise<ProcessResult>;

// PURE: the exact arguments for starting the sandbox.
export function buildRunArgs(options: DockerOptions): string[] {
  const workdir = options.workdir ?? "/workspace";

  return [
    "run",
    "-d",
    "--name", options.container,
    "--network", "none",
    "-v", `${options.mountSource}:${workdir}`,
    "-w", workdir,
    options.image,
    "sleep",
    "infinity",
  ];
}

// PURE: the exact arguments for one command inside it.
export function buildExecArgs(
  options: DockerOptions,
  command: string,
): string[] {
  return [
    "exec",
    "-w", options.workdir ?? "/workspace",
    options.container,
    "bash",
    "-lc",
    command,
  ];
}

// The only place that touches Docker.
const realDockerExec: DockerExec = async (args) => {
  const child = Bun.spawn(["docker", ...args], {
    stdout: "pipe",
    stderr: "pipe",
  });

  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);

  return { exitCode, stdout, stderr };
};

// Adapter: DockerExec -> ProcessRunner. Injectable for tests.
export function createDockerRunner(
  options: DockerOptions,
  exec: DockerExec = realDockerExec,
): ProcessRunner {
  return async (command) => exec(buildExecArgs(options, command));
}

export type DockerHooks = {
  start: (options: DockerOptions) => Promise<void>;
  stop: (options: DockerOptions) => Promise<void>;
};

export const dockerHooks: DockerHooks = {
  start: async (options) => {
    await realDockerExec(buildRunArgs(options));
  },
  stop: async (options) => {
    await realDockerExec(["rm", "-f", options.container]);
  },
};

// Resource owner: acquire -> use -> ALWAYS release.
export async function withDockerSandbox<T>(
  options: DockerOptions,
  fn: (runner: ProcessRunner) => Promise<T>,
  hooks: DockerHooks = dockerHooks,
): Promise<T> {
  await hooks.start(options);

  try {
    return await fn(createDockerRunner(options));
  } finally {
    await hooks.stop(options);
  }
}