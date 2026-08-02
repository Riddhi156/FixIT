import IORedis, { type Redis } from "ioredis";
import { env } from "../config/env";

// BullMQ needs its own connections, separate from the app's shared client:
//
//   * maxRetriesPerRequest MUST be null. BullMQ uses blocking commands (BRPOPLPUSH)
//     that legitimately sit open for seconds; ioredis' default retry cap would
//     abort them.
//   * enableOfflineQueue MUST be true so commands issued during a brief Redis
//     blip are buffered rather than thrown away.
//
// These are the opposite of what the rate limiter wants (fail fast, no
// buffering), which is why the two don't share a connection.

const connections: Redis[] = [];

export function createQueueConnection(): Redis {
  const conn = new IORedis(env.redisUrl, {
    maxRetriesPerRequest: null,
    enableOfflineQueue: true,
    retryStrategy: (times) => Math.min(times * 500, 10_000),
  });
  connections.push(conn);
  return conn;
}

export async function closeQueueConnections(): Promise<void> {
  await Promise.all(
    connections.map((c) => c.quit().catch(() => c.disconnect())),
  );
  connections.length = 0;
}

/** Shared defaults for every queue in the system. */
export const defaultJobOptions = {
  // Exponential backoff on failure; most failures here are transient (a DB
  // blip, an FCM 503).
  attempts: 5,
  backoff: { type: "exponential" as const, delay: 2_000 },
  // Keep a short history for debugging without letting Redis grow unbounded.
  removeOnComplete: { age: 3_600, count: 1_000 },
  removeOnFail: { age: 24 * 3_600, count: 5_000 },
};
