import { runAgent } from "./agent/agent";
import { createRunHandler } from "./server/route";

const port = Number(process.env.PORT ?? 3000);

const server = Bun.serve({
  port,
  hostname: "0.0.0.0",
  fetch: createRunHandler(runAgent),
});

console.log(`Mini Devin API listening on http://localhost:${server.port}/run`);
