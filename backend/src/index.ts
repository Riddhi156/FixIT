import { createApp } from "./app";
import { env, dbHost, dbPort, dbUrlFromHostEnv, isRender } from "./config/env";
import { runMigrations } from "./db/migrate";
import { pool } from "./db/pool";
import { closeRedis } from "./lib/redis";
import { logger } from "./observability/logger";
import { startJobEventListener, stopJobEventListener } from "./events/jobEvents";
import { closeQueues } from "./queues";

async function main(): Promise<void> {
  // Startup environment & database connection diagnostics (without secret leakage)
  logger.info(
    {
      node_env: env.nodeEnv,
      is_render: isRender,
      database_host: dbHost,
      database_port: dbPort,
      db_url_from_host_env: dbUrlFromHostEnv,
    },
    "[startup] environment configuration initialized",
  );

  // Schema first: the LISTEN/NOTIFY bridge and the queues below both assume
  // the current tables exist.
  const result = await runMigrations((msg) => logger.info(msg));
  if (result.drifted.length > 0) {
    logger.error(
      { drifted: result.drifted },
      "migration files changed after being applied — resolve before serving traffic",
    );
    process.exit(1);
  }

  // Bridges Postgres NOTIFY events (new pending job, status change) into the
  // BullMQ queues. Without this the dispatch trigger fires into the void.
  await startJobEventListener();

  const app = createApp();
  const server = app.listen(env.port, () => {
    logger.info(
      {
        port: env.port,
        cors_origins: env.corsOrigins,
        node_env: env.nodeEnv,
      },
      `FixIt API listening on http://localhost:${env.port}`,
    );
  });

  // ─── Graceful shutdown ────────────────────────────────────────────────────
  // Stop accepting connections, let in-flight requests finish, then release the
  // DB pool, Redis and the LISTEN connection. Without this, a rolling deploy
  // drops requests and leaks Postgres connections.
  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, "shutting down");

    const forced = setTimeout(() => {
      logger.error("graceful shutdown timed out after 15s — forcing exit");
      process.exit(1);
    }, 15_000);
    forced.unref();

    server.close();
    await stopJobEventListener().catch((err) =>
      logger.error({ err }, "error stopping job event listener"),
    );
    await closeQueues().catch((err) =>
      logger.error({ err }, "error closing queues"),
    );
    await closeRedis().catch(() => {});
    await pool.end().catch(() => {});
    clearTimeout(forced);
    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err) => {
  logger.error({ err }, "API failed to start");
  process.exit(1);
});
