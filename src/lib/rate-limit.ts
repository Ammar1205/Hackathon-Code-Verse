/**
 * Lightweight in-memory sliding-window rate limiter for public QR menu submissions.
 */

interface Bucket {
  timestamps: number[];
}

const store = new Map<string, Bucket>();

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const bucket = store.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    store.set(key, bucket);
    return { allowed: false, retryAfterSec };
  }

  bucket.timestamps.push(now);
  store.set(key, bucket);

  // Periodic cleanup to avoid unbounded memory growth
  if (store.size > 2000) {
    for (const [k, b] of store.entries()) {
      if (b.timestamps.every((t) => t <= cutoff)) {
        store.delete(k);
      }
    }
  }

  return { allowed: true, retryAfterSec: 0 };
}
