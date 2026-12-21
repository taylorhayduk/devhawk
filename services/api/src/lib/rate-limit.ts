import type { RequestHandler } from "express";

/**
 * At most `limit` requests per visitor address in each minute, then 429 until the minute ends.
 * Kept in memory: enough for one small server, and it forgets everything on restart.
 */
export function rateLimit(limit: number, windowMs = 60_000, now = Date.now): RequestHandler {
  const seen = new Map<string, { count: number; resetAt: number }>();
  return (req, res, next) => {
    const time = now();
    // Render sits behind Cloudflare, which sets this header itself. The proxies in
    // X-Forwarded-For change between requests, so req.ip alone would never add up.
    const key = req.get("cf-connecting-ip") ?? req.ip ?? "unknown";
    let entry = seen.get(key);
    if (!entry || entry.resetAt <= time) {
      // Drop finished windows now and then, so the map can't grow without end.
      if (seen.size > 10_000) for (const [k, e] of seen) if (e.resetAt <= time) seen.delete(k);
      entry = { count: 0, resetAt: time + windowMs };
      seen.set(key, entry);
    }
    entry.count++;
    if (entry.count <= limit) return next();
    res.set("Retry-After", String(Math.ceil((entry.resetAt - time) / 1000)));
    res.status(429).json({ error: "Too many searches. Wait a minute and try again." });
  };
}
