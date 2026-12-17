export type CliArgs = {
  task: string;
  repo?: string;
  dryRun: boolean;
};

export function parseArgs(argv: string[]): CliArgs {
  const dryRun = argv.includes("--dry-run");
  const words: string[] = [];
  let repo: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === "--dry-run") continue;

    if (arg === "--repo") {
      const value = argv[++i];
      if (!value) throw new Error("--repo requires a GitHub URL");
      repo = value;
      continue;
    }

    if (arg !== undefined) words.push(arg);
  }

  return { task: words.join(" ").trim(), repo, dryRun };
}