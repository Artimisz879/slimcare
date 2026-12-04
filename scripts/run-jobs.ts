import "dotenv/config";
import prisma from "../src/lib/database";
import { runDueJobs } from "../src/modules/jobs/service";

/**
 * Local/dev job tick: `npx tsx scripts/run-jobs.ts`.
 * Production uses POST /api/internal/jobs/run from cron so the built app is the
 * only thing that has to exist on the server (no tsx/dev dependencies).
 */
async function main() {
  const summary = await runDueJobs({ workerId: `cli-${process.pid}` });
  console.log(JSON.stringify(summary));
  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  process.exitCode = 1;
});
