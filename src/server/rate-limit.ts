import { ApiError } from "./errors";

// Simple in-memory limiter. Good enough for a single store; swap for Redis/Upstash when scaling out.
const buckets = new Map<string, { n: number; reset: number }>();

export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { n: 1, reset: now + windowMs });
    return;
  }
  b.n++;
  if (b.n > max) throw new ApiError(429, "rate_limited", "طلبات كثيرة، حاول بعد قليل");
}
