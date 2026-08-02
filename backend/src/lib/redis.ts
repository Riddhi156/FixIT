import IORedis, { type Redis } from "ioredis";
import { env } from "../config/env";

// One shared connection for rate limiting and health checks. BullMQ needs its
// own connections with different settings (see queues/connection.ts), so it
// does not reuse this one.

let client: Redis | null = null;
let lastError: string | null = null;

export function getRedis(): Redis {
  if (!client) {
    client = new IORedis(env.redisUrl, {
      // Fail a command rather than queueing it forever when Redis is down; the
      // rate limiter has an in-process fallback and the health check needs a
      // timely answer.
      maxRetriesPerRequest: 2,
      enableOfflineQueue: false,
      lazyConnect: false,
      retryStrategy: (times) => Math.min(times * 200, 5_000),
    });

    let errLogged = false;
    client.on("error", (err) => {
      lastError = err.message;
      // ioredis emits this on every reconnect attempt; throttle to once per 30 seconds.
      if (process.env.NODE_ENV !== "test" && !errLogged) {
        errLogged = true;
        console.warn("[redis] connection unavailable (utilizing in-process memory fallback):", err.message);
        setTimeout(() => { errLogged = false; }, 30000);
      }
    });
    client.on("ready", () => {
      lastError = null;
      errLogged = false;
      console.log("[redis] ready");
    });
  }
  return client;
}

export interface RedisHealth {
  ok: boolean;
  latency_ms: number | null;
  error: string | null;
}

/** Real PING, used by GET /health. */
export async function checkRedis(): Promise<RedisHealth> {
  const started = Date.now();
  try {
    const pong = await getRedis().ping();
    return {
      ok: pong === "PONG",
      latency_ms: Date.now() - started,
      error: pong === "PONG" ? null : `unexpected reply: ${pong}`,
    };
  } catch (err) {
    return {
      ok: false,
      latency_ms: null,
      error: err instanceof Error ? err.message : (lastError ?? "unknown error"),
    };
  }
}

export async function closeRedis(): Promise<void> {
  if (client) {
    await client.quit().catch(() => client?.disconnect());
    client = null;
  }
}
