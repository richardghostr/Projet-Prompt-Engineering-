// Protection found with P3: every POST /api/inspect can cost up to four
// JSON-RPC calls on a paid provider, so the number of inspections is capped
// per client (fixed window) and globally (concurrent inspections).

export interface Limits {
  /** Inspections allowed per client and per window. */
  perWindow: number;
  windowMs: number;
  /** Inspections allowed to run at the same time, all clients together. */
  maxConcurrent: number;
}

export const DEFAULT_LIMITS: Limits = { perWindow: 10, windowMs: 60_000, maxConcurrent: 5 };

function positiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadLimits(env: NodeJS.ProcessEnv = process.env): Limits {
  return {
    perWindow: positiveInteger(env.RATE_LIMIT_PER_MINUTE, DEFAULT_LIMITS.perWindow),
    windowMs: DEFAULT_LIMITS.windowMs,
    maxConcurrent: positiveInteger(env.MAX_CONCURRENT_INSPECTIONS, DEFAULT_LIMITS.maxConcurrent),
  };
}

export type RateDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

export interface RateLimiter {
  check(key: string): RateDecision;
}

/** Fixed-window counter per key (the client IP). */
export function createRateLimiter(limits: Limits, now: () => number = Date.now): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();

  return {
    check(key) {
      const time = now();

      // Forget finished windows so the map cannot grow without bound.
      if (windows.size > 10_000) {
        for (const [k, w] of windows) if (time - w.start >= limits.windowMs) windows.delete(k);
      }

      let window = windows.get(key);
      if (!window || time - window.start >= limits.windowMs) {
        window = { start: time, count: 0 };
        windows.set(key, window);
      }

      if (window.count >= limits.perWindow) {
        const retryAfterSeconds = Math.max(1, Math.ceil((window.start + limits.windowMs - time) / 1000));
        return { allowed: false, retryAfterSeconds };
      }
      window.count += 1;
      return { allowed: true };
    },
  };
}
