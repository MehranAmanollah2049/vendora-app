// Local entry: validate env, connect to MongoDB, then listen (PRD §9.2).
import { EnvError, getEnv } from "./config/env.js";

try {
  getEnv();
} catch (error) {
  if (error instanceof EnvError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}

// Imported only after env is valid, since these modules read it on load.
const { default: app } = await import("./app.js");
const { API_BASE_PATH } = await import("./config/api.js");
const { connectDb, disconnectDb } = await import("./db/connect.js");
const { resumeExpiries } = await import("./modules/orders/order.service.js");
const { resumeAnnouncements } =
  await import("./modules/seller/codes.service.js");
const { logger } = await import("./lib/logger.js");
const { rescheduleAll } =
  await import("./modules/autoprocess/autoprocess.service.js");
const { readSettings } = await import("./modules/settings/settings.service.js");
const { storiesTick, STORIES_TICK_MS } =
  await import("./modules/stories/auto-stories.service.js");

const env = getEnv();

try {
  await connectDb();
  logger.info("connected to MongoDB");
  await resumeExpiries();
  await resumeAnnouncements();
  // The local driver's timers ended with the last process (PRD §8.2).
  if (env.JOB_DRIVER === "local") {
    await rescheduleAll(await readSettings());
    // QStash's schedule does this on Vercel (scripts/schedule-jobs).
    const tick = () =>
      void storiesTick().catch((err: unknown) =>
        logger.error({ err }, "stories tick failed"),
      );
    tick();
    setInterval(tick, STORIES_TICK_MS).unref();
  }
} catch (error) {
  // Keep serving: GET /health reports db "down" and retries the connection.
  logger.error(
    { err: error },
    "MongoDB connection failed; is it running? (pnpm db:start)",
  );
}

const server = app.listen(env.PORT, () => {
  logger.info(`API listening on http://localhost:${env.PORT}${API_BASE_PATH}`);
});

function shutdown(signal: string) {
  logger.info(`${signal} received, shutting down`);
  server.close(() => {
    void disconnectDb().finally(() => process.exit(0));
  });
}
process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));
