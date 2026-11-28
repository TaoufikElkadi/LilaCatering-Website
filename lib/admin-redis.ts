// Server-only Upstash Redis client, shared by the price store and the admin
// login rate limiter. Returns null when no credentials are configured.
// Accepts both the Upstash names and the ones Vercel's Marketplace injects.

import { Redis } from '@upstash/redis';

let client: Redis | null | undefined;

export function getRedis(): Redis | null {
  if (client !== undefined) return client;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  client = url && token ? new Redis({ url, token, automaticDeserialization: false }) : null;
  return client;
}
