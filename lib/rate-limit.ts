// Best-effort in-memory sliding-window limiter. It protects a single server
// instance from bursts. On serverless hosts each instance has its own memory, so
// the AUTHORITATIVE limits (cooldown, vote uniqueness) live in the database.

type Bucket = number[];
const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
  const cutoff = now - windowMs;
  const hits = (buckets.get(key) ?? []).filter((t) => t > cutoff);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return { ok: false as const, retryAfterMs: Math.max(1, hits[0] + windowMs - now) };
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 10_000) {
    for (const [k, v] of buckets) if (!v.some((t) => t > cutoff)) buckets.delete(k);
  }
  return { ok: true as const, remaining: limit - hits.length };
}

export function _resetRateLimits(): void {
  buckets.clear();
}
