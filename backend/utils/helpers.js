# GenZPlug — Backend Utils
# Shared utility functions used across routes

/**
 * GenZPlug — Utility Functions
 */

const crypto = require("crypto");

// ─── Pagination ───────────────────────────────────────────────────────────────
function paginate(page = 1, limit = 20, maxLimit = 100) {
  const take = Math.min(+limit, maxLimit);
  const skip = (Math.max(+page, 1) - 1) * take;
  return { skip, limit: take, page: Math.max(+page, 1) };
}

// ─── Random invite code ───────────────────────────────────────────────────────
function generateCode(length = 8) {
  return crypto.randomBytes(length).toString("base64url").slice(0, length).toUpperCase();
}

// ─── Format number ────────────────────────────────────────────────────────────
function fmtNum(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000)     return (n / 1_000).toFixed(1) + "K";
  return String(n);
}

// ─── Slugify ──────────────────────────────────────────────────────────────────
function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

// ─── Sanitize HTML (strip all tags) ──────────────────────────────────────────
function stripHtml(str) {
  return (str || "").replace(/<[^>]*>/g, "").trim();
}

// ─── Extract hashtags ─────────────────────────────────────────────────────────
function extractHashtags(text) {
  return [...new Set((text || "").match(/#[a-zA-Z0-9_]+/g)?.map(t => t.slice(1).toLowerCase()) || [])];
}

// ─── Extract @mentions ────────────────────────────────────────────────────────
function extractMentions(text) {
  return [...new Set((text || "").match(/@[a-zA-Z0-9_]+/g)?.map(m => m.slice(1).toLowerCase()) || [])];
}

// ─── Time ago ─────────────────────────────────────────────────────────────────
function timeAgo(date) {
  const secs = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (secs < 60)   return "just now";
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400)return `${Math.floor(secs / 3600)}h ago`;
  if (secs < 604800)return `${Math.floor(secs / 86400)}d ago`;
  return new Date(date).toLocaleDateString("en-US", { month:"short", day:"numeric" });
}

// ─── Chunk array ─────────────────────────────────────────────────────────────
function chunk(arr, size) {
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) chunks.push(arr.slice(i, i + size));
  return chunks;
}

// ─── Safe async wrapper ───────────────────────────────────────────────────────
function tryCatch(fn) {
  return async (req, res, next) => {
    try { await fn(req, res, next); }
    catch (err) { next(err); }
  };
}

// ─── Build cursor-based pagination response ───────────────────────────────────
function cursorResponse(items, limit, cursorField = "createdAt") {
  const hasMore  = items.length === limit;
  const nextCursor = hasMore ? items[items.length - 1][cursorField] : null;
  return { items: hasMore ? items.slice(0, -1) : items, hasMore, nextCursor };
}

// ─── IP from request ──────────────────────────────────────────────────────────
function getIP(req) {
  return (
    req.headers["cf-connecting-ip"] ||  // Cloudflare
    req.headers["x-real-ip"]        ||  // Nginx
    req.headers["x-forwarded-for"]?.split(",")[0].trim() ||
    req.socket.remoteAddress ||
    "0.0.0.0"
  );
}

// ─── Validation helpers ───────────────────────────────────────────────────────
const validators = {
  isEmail:    str => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str),
  isUsername: str => /^[a-z0-9_]{3,30}$/i.test(str),
  isURL:      str => { try { new URL(str); return true; } catch { return false; } },
  isObjectId: str => /^[0-9a-fA-F]{24}$/.test(str),
};

// ─── XP level formula ─────────────────────────────────────────────────────────
function xpToLevel(xp)       { return Math.floor(Math.sqrt(xp / 100)) + 1; }
function levelToXP(level)    { return Math.pow(level - 1, 2) * 100; }
function xpForNextLevel(xp)  { const l = xpToLevel(xp); return levelToXP(l + 1); }
function xpProgress(xp)      {
  const l    = xpToLevel(xp);
  const curr = levelToXP(l);
  const next = levelToXP(l + 1);
  return { level: l, current: xp - curr, required: next - curr, pct: ((xp - curr) / (next - curr)) * 100 };
}

module.exports = {
  paginate,
  generateCode,
  fmtNum,
  slugify,
  stripHtml,
  extractHashtags,
  extractMentions,
  timeAgo,
  chunk,
  tryCatch,
  cursorResponse,
  getIP,
  validators,
  xpToLevel,
  levelToXP,
  xpForNextLevel,
  xpProgress,
};
