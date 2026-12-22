import type { Request, Response, NextFunction } from 'express';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

interface RateLimitOptions {
  /** Max requests allowed per window */
  limit: number;
  /** Window duration in seconds */
  windowSeconds: number;
  /** Prefix to separate different limiters in Redis (e.g. "submit", "auth") */
  prefix: string;
  /** Optional custom key extractor (defaults to client IP) */
  keyGenerator?: (req: Request) => string;
}

interface MemoryBucket {
  count: number;
  resetAt: number;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    const firstForwardedIp = forwarded.split(',')[0]?.trim();
    if (firstForwardedIp) {
      return firstForwardedIp;
    }
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function createUpstashLimiter(limit: number, windowSeconds: number, prefix: string): Ratelimit | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  // Use in-memory during automated tests or when Upstash isn't configured
  if (!url || !token || process.env.NODE_ENV === 'test') {
    return null;
  }

  const redis = new Redis({ url, token });
  return new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(limit, `${windowSeconds} s`),
    analytics: true,
    prefix: `widget_platform:${prefix}`,
  });
}

export function createRateLimiter(options: RateLimitOptions) {
  const { limit, windowSeconds, prefix, keyGenerator } = options;
  const upstash = createUpstashLimiter(limit, windowSeconds, prefix);

  // Fallback in-memory store for local dev / Vitest
  const memoryStore = new Map<string, MemoryBucket>();
  const windowMs = windowSeconds * 1000;

  return async function rateLimitMiddleware(req: Request, res: Response, next: NextFunction) {
    const key = keyGenerator ? keyGenerator(req) : getClientIp(req);

    // 1. Distributed Upstash Redis path
    if (upstash) {
      try {
        const result = await upstash.limit(key);

        res.setHeader('X-RateLimit-Limit', String(result.limit));
        res.setHeader('X-RateLimit-Remaining', String(result.remaining));
        res.setHeader('X-RateLimit-Reset', String(result.reset));
        res.setHeader('X-RateLimit-Backend', 'upstash-redis');

        if (!result.success) {
          const retryAfter = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
          res.setHeader('Retry-After', String(retryAfter));
          return res.status(429).json({
            error: {
              code: 'RATE_LIMITED',
              message: 'Too many requests. Please try again shortly.',
              retryAfterSeconds: retryAfter,
            },
          });
        }

        return next();
      } catch (err) {
        // Fail-open: never drop legitimate leads if Redis has a transient network blip
        console.warn('[rateLimit] Upstash Redis error, failing open:', err);
        res.setHeader('X-RateLimit-Backend', 'fail-open');
        return next();
      }
    }

    // 2. In-memory fallback path (tests / local without Redis)
    const now = Date.now();
    const bucket = memoryStore.get(key);

    if (!bucket || now >= bucket.resetAt) {
      memoryStore.set(key, { count: 1, resetAt: now + windowMs });
      res.setHeader('X-RateLimit-Limit', String(limit));
      res.setHeader('X-RateLimit-Remaining', String(limit - 1));
      res.setHeader('X-RateLimit-Backend', 'memory');
      return next();
    }

    bucket.count += 1;
    const remaining = Math.max(0, limit - bucket.count);
    res.setHeader('X-RateLimit-Limit', String(limit));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Backend', 'memory');

    if (bucket.count > limit) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please try again shortly.',
          retryAfterSeconds: retryAfter,
        },
      });
    }

    return next();
  };
}