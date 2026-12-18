import { runAgent } from "./agent/agent";
import { parseArgs } from "./cli";
import { logger } from "./utils/logger";
import { getModelConfig } from "./utils/model";
import { redactToken } from "./git/workflow";

let args;
try {
  args = parseArgs(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

if (!args.task) {
  console.log(
    'Usage: bun run src/index.ts [--repo <github-url>] [--dry-run] "your task here"',
  );
  process.exit(1);
}

try {
  getModelConfig();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

runAgent(args.task, { dryRun: args.dryRun, repoUrl: args.repo }).catch((error) => {
  const raw = error instanceof Error ? error.message : String(error);
  // Never print the token (git remotes and some API errors can include it).
  const safe = redactToken(raw, process.env.GITHUB_TOKEN ?? "");
  logger.error("Something went wrong:");
  logger.error(safe);
  process.exit(1);
});
