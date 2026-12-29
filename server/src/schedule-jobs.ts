// Registers QStash's cron schedules (PRD §8.2) after each production build on
// Vercel, so the timed jobs run on the server by themselves: nobody has to
// open the site. Elsewhere (local, CI, previews) it does nothing. Each
// schedule has a fixed id, so registering again updates it in place.
import { Client } from "@upstash/qstash";

if (process.env.VERCEL_ENV !== "production") process.exit(0);

const { getEnv } = await import("./config/env.js");
const { jobUrl, SCHEDULES } = await import("./lib/drivers/jobs.js");

const env = getEnv();
if (env.JOB_DRIVER !== "qstash") process.exit(0);

const client = new Client({
  baseUrl: env.QSTASH_URL!,
  token: env.QSTASH_TOKEN!,
});
for (const { name, cron } of SCHEDULES) {
  // A deploy without its schedule would leave stories to die quietly, so a
  // failure fails the build.
  await client.schedules.create({
    scheduleId: `vendora-${name}`,
    destination: jobUrl(env, name),
    cron,
    body: "{}",
    headers: { "Content-Type": "application/json" },
  });
  console.log(`schedule ${name}: ${cron}`);
}
