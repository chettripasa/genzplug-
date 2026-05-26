/**
 * GenZPlug — Redis Cache Middleware
 *
 * Implements cache-aside (lazy loading) pattern.
 * Usage:
 *   router.get("/posts/trending", cache("trending", 60), handler)
 *
 * Cache keys are namespaced and support per-user personalization.
 * Gracefully degrades when Redis is unavailable.
 */

const { createClient } = require("redis");

// ─── Redis client singleton ───────────────────────────────────────────────────
let redisClient = null;
let isConnected = false;

async function getRedis() {
  if (isConnected) return redisClient;

  redisClient = createClient({
    url:    process.env.REDIS_URL || "redis://localhost:6379",
    socket: { reconnectStrategy: retries => Math.min(retries * 100, 3000) },
  });

  redisClient.on("connect",        () => { isConnected = true;  console.log("🔴  Redis connected"); });
  redisClient.on("disconnect",     () => { isConnected = false; console.log("🔴  Redis disconnected"); });
  redisClient.on("error",          err => console.warn("Redis error:", err.message));
  redisClient.on("reconnecting",   () => console.log("Redis reconnecting..."));

  await redisClient.connect().catch(err => {
    console.warn("Redis unavailable, caching disabled:", err.message);
    isConnected = false;
  });

  return redisClient;
}

// ─── Cache middleware factory ─────────────────────────────────────────────────
/**
 * @param {string}  keyPrefix - Cache key prefix (e.g. "feed", "trending")
 * @param {number}  ttlSec    - TTL in seconds
 * @param {Function} keyFn    - Optional: generate key from req (default: keyPrefix:path)
 */
function cache(keyPrefix, ttlSec = 60, keyFn = null) {
  return async (req, res, next) => {
    const redis = await getRedis().catch(() => null);
    if (!redis || !isConnected) return next();

    const key = keyFn
      ? `gz:${keyPrefix}:${keyFn(req)}`
      : `gz:${keyPrefix}:${req.originalUrl}`;

    try {
      const cached = await redis.get(key);
      if (cached) {
        res.setHeader("X-Cache", "HIT");
        res.setHeader("X-Cache-Key", key);
        return res.json(JSON.parse(cached));
      }
    } catch (err) {
      console.warn("Redis get error:", err.message);
    }

    // Intercept res.json to cache the response
    const originalJson = res.json.bind(res);
    res.json = async (body) => {
      try {
        if (res.statusCode === 200) {
          await redis.set(key, JSON.stringify(body), { EX: ttlSec });
          res.setHeader("X-Cache", "MISS");
        }
      } catch (err) {
        console.warn("Redis set error:", err.message);
      }
      return originalJson(body);
    };

    next();
  };
}

// ─── User-personalised cache ──────────────────────────────────────────────────
function userCache(keyPrefix, ttlSec = 30) {
  return cache(keyPrefix, ttlSec, req => `user:${req.user?._id}:${req.originalUrl}`);
}

// ─── Manual cache helpers ─────────────────────────────────────────────────────
async function cacheSet(key, value, ttlSec = 60) {
  const redis = await getRedis().catch(() => null);
  if (!redis || !isConnected) return false;
  try {
    await redis.set(`gz:${key}`, JSON.stringify(value), { EX: ttlSec });
    return true;
  } catch { return false; }
}

async function cacheGet(key) {
  const redis = await getRedis().catch(() => null);
  if (!redis || !isConnected) return null;
  try {
    const v = await redis.get(`gz:${key}`);
    return v ? JSON.parse(v) : null;
  } catch { return null; }
}

async function cacheDel(key) {
  const redis = await getRedis().catch(() => null);
  if (!redis || !isConnected) return;
  try { await redis.del(`gz:${key}`); } catch {}
}

async function cacheDelPattern(pattern) {
  const redis = await getRedis().catch(() => null);
  if (!redis || !isConnected) return;
  try {
    const keys = await redis.keys(`gz:${pattern}`);
    if (keys.length) await redis.del(keys);
  } catch {}
}

// ─── Session / presence store ─────────────────────────────────────────────────
const presence = {
  async setOnline(userId, ttl = 120) {
    return cacheSet(`online:${userId}`, Date.now(), ttl);
  },
  async setOffline(userId) {
    return cacheDel(`online:${userId}`);
  },
  async isOnline(userId) {
    const v = await cacheGet(`online:${userId}`);
    return v !== null;
  },
  async getOnlineCount() {
    const redis = await getRedis().catch(() => null);
    if (!redis || !isConnected) return 0;
    const keys = await redis.keys("gz:online:*").catch(() => []);
    return keys.length;
  },
};

// ─── Rate limit with Redis (sliding window) ───────────────────────────────────
async function checkRateLimit(identifier, limit, windowSec) {
  const redis = await getRedis().catch(() => null);
  if (!redis || !isConnected) return { allowed: true, remaining: limit };

  const key = `gz:rl:${identifier}`;
  const now  = Date.now();
  const win  = windowSec * 1000;

  try {
    const pipeline = redis.multi();
    pipeline.zRemRangeByScore(key, 0, now - win);
    pipeline.zAdd(key, { score: now, value: String(now) });
    pipeline.zCard(key);
    pipeline.expire(key, windowSec);
    const results = await pipeline.exec();
    const count   = results[2];

    return { allowed: count <= limit, remaining: Math.max(0, limit - count), count };
  } catch {
    return { allowed: true, remaining: limit };
  }
}

// Middleware factory for custom Redis rate limiting
function redisRateLimit({ limit, windowSec, keyFn, message }) {
  return async (req, res, next) => {
    const id = keyFn ? keyFn(req) : req.ip;
    const { allowed, remaining } = await checkRateLimit(id, limit, windowSec);

    res.setHeader("X-RateLimit-Limit",     limit);
    res.setHeader("X-RateLimit-Remaining", remaining);

    if (!allowed) {
      return res.status(429).json({ error: message || "Rate limit exceeded" });
    }
    next();
  };
}

module.exports = {
  cache,
  userCache,
  cacheSet,
  cacheGet,
  cacheDel,
  cacheDelPattern,
  presence,
  checkRateLimit,
  redisRateLimit,
  getRedis,
};
