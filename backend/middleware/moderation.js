/**
 * GenZPlug — Content Moderation Middleware
 *
 * Layers:
 *   1. Profanity / slur filter (configurable word list)
 *   2. Spam detection (duplicate content, excessive links)
 *   3. Flood control (too many posts/messages in short window)
 *   4. Toxicity score (basic heuristic — swap for Perspective API in prod)
 *   5. Auto-report threshold (kicks to human review queue)
 *
 * Usage on a route:
 *   router.post("/posts", authenticate, moderateContent("post"), handler)
 *   router.post("/messages/:id", authenticate, moderateContent("message"), handler)
 */

const crypto = require("crypto");
const { Report } = require("../models/Post");
const { checkRateLimit } = require("./cache");
const { AppError }       = require("./errorHandler");

// ─── Word lists ───────────────────────────────────────────────────────────────
// Load from DB / env in production; kept minimal here as placeholder
const BLOCKED_WORDS   = (process.env.BLOCKED_WORDS   || "").split(",").filter(Boolean);
const FLAGGED_WORDS   = (process.env.FLAGGED_WORDS   || "").split(",").filter(Boolean);
const MAX_LINKS_POST  = 3;
const MAX_LINKS_MSG   = 2;

// ─── Helpers ──────────────────────────────────────────────────────────────────
function extractLinks(text) {
  return (text || "").match(/https?:\/\/[^\s]+/gi) || [];
}

function hashContent(text) {
  return crypto.createHash("sha256").update((text || "").toLowerCase().trim()).digest("hex").slice(0, 16);
}

function basicToxicityScore(text) {
  const t      = (text || "").toLowerCase();
  let score    = 0;
  const caps   = (text || "").replace(/[^A-Z]/g, "").length;
  const total  = (text || "").replace(/\s/g, "").length;

  if (total > 10 && caps / total > 0.6) score += 0.2; // ALL CAPS penalty
  const exclamations = (text || "").split("!").length - 1;
  if (exclamations > 4) score += 0.1;

  for (const word of FLAGGED_WORDS) {
    const re = new RegExp(`\\b${word}\\b`, "i");
    if (re.test(t)) score += 0.25;
  }

  return Math.min(1, score);
}

function containsBlockedContent(text) {
  const t = (text || "").toLowerCase();
  for (const word of BLOCKED_WORDS) {
    if (new RegExp(`\\b${word}\\b`, "i").test(t)) return true;
  }
  return false;
}

// ─── Main middleware factory ──────────────────────────────────────────────────
function moderateContent(type = "post") {
  const floodKey   = type === "post" ? "post-flood" : "msg-flood";
  const floodLimit = type === "post" ? 10 : 30;
  const floodWin   = type === "post" ? 3600 : 60; // 10 posts/hr or 30 msgs/min

  return async (req, res, next) => {
    const text   = req.body?.content || req.body?.text || "";
    const userId = req.user._id.toString();

    // 1. Skip moderation for admins/moderators
    if (["admin","moderator"].includes(req.user.role)) return next();

    // 2. Flood / rate control
    const flood = await checkRateLimit(`${floodKey}:${userId}`, floodLimit, floodWin);
    if (!flood.allowed) {
      return next(new AppError(`Slow down! You're posting too fast. (${type === "post" ? "10/hr" : "30/min"})`, 429));
    }

    // 3. Empty content check (allow if media present)
    if (!text.trim() && !req.body?.media?.length && !req.body?.attachments?.length) {
      return next(new AppError("Content cannot be empty", 400));
    }

    // 4. Blocked word check — hard reject
    if (text && containsBlockedContent(text)) {
      await autoReport(userId, req.body, "hate", "Blocked keyword detected");
      return next(new AppError("Your message contains content that violates our community guidelines.", 422));
    }

    // 5. Link spam
    const links    = extractLinks(text);
    const maxLinks = type === "post" ? MAX_LINKS_POST : MAX_LINKS_MSG;
    if (links.length > maxLinks) {
      return next(new AppError(`Too many links in one ${type} (max ${maxLinks})`, 422));
    }

    // 6. Duplicate content detection (within 5 minutes)
    const contentHash = hashContent(text);
    if (text.length > 20) {
      const dedupKey  = `gz:dedup:${userId}:${contentHash}`;
      const duplicate = await checkRateLimit(`dedup:${userId}:${contentHash}`, 1, 300);
      if (!duplicate.allowed) {
        return next(new AppError("You just posted identical content. Please wait before reposting.", 429));
      }
    }

    // 7. Toxicity scoring — flag but don't block
    const toxicity = basicToxicityScore(text);
    req.moderation = { toxicity, links: links.length, hash: contentHash };

    if (toxicity >= 0.7) {
      // Auto-flag for human review (don't block — let AI handle nuance)
      req.moderationFlag = true;
      await autoReport(userId, { content: text, type }, "harassment", `Auto-flagged: toxicity ${toxicity.toFixed(2)}`);
    }

    // 8. Attach moderation metadata to request
    req.body._moderation = {
      toxicity,
      linkCount:  links.length,
      flagged:    req.moderationFlag || false,
      checkedAt:  new Date(),
    };

    next();
  };
}

// ─── Auto-report helper ───────────────────────────────────────────────────────
async function autoReport(userId, content, reason, details) {
  try {
    await Report.create({
      reporter:   userId,   // system reporter
      target:     userId,   // targeting the user (content TBD)
      targetType: "user",
      reason,
      details:    details.slice(0, 500),
      status:     "pending",
    });
  } catch (err) {
    console.warn("Auto-report failed:", err.message);
  }
}

// ─── Profile bio moderation ───────────────────────────────────────────────────
function moderateBio(req, res, next) {
  const bio = req.body?.bio || "";
  if (bio && containsBlockedContent(bio)) {
    return next(new AppError("Bio contains prohibited content", 422));
  }
  if (extractLinks(bio).length > 2) {
    return next(new AppError("Bio can have at most 2 links", 422));
  }
  next();
}

// ─── Username validation ──────────────────────────────────────────────────────
const RESERVED_USERNAMES = [
  "admin","support","help","genzplug","system","moderator","mod","staff",
  "official","team","bot","null","undefined","root","me","profile","api",
];

function validateUsername(username) {
  if (RESERVED_USERNAMES.includes(username.toLowerCase())) {
    return "This username is reserved";
  }
  if (containsBlockedContent(username)) {
    return "Username contains prohibited content";
  }
  return null;
}

// ─── Image moderation (placeholder — integrate AWS Rekognition / Google Vision) ─
async function moderateImage(imageUrl) {
  // In production, call AWS Rekognition or similar:
  // const { RekognitionClient, DetectModerationLabelsCommand } = require("@aws-sdk/client-rekognition");
  // const client = new RekognitionClient({ region: process.env.AWS_REGION });
  // const result = await client.send(new DetectModerationLabelsCommand({ Image: { S3Object: ... } }));
  // return result.ModerationLabels.some(l => l.Confidence > 80);

  console.log("Image moderation placeholder for:", imageUrl);
  return false; // placeholder
}

// ─── Server message moderation ────────────────────────────────────────────────
function moderateServerMessage(server) {
  return async (req, res, next) => {
    const text = req.body?.content || "";
    if (!text.trim() && !req.body?.attachments?.length) {
      return next(new AppError("Message cannot be empty", 400));
    }

    // Check server banned words
    const banned = server?.bannedWords || [];
    const t      = text.toLowerCase();
    if (banned.some(w => t.includes(w.toLowerCase()))) {
      return next(new AppError("Your message contains content banned in this server", 422));
    }

    // Flood for this specific server
    const flood = await checkRateLimit(
      `server-msg:${req.user._id}:${server._id}`,
      server.slowMode ? 1 : 60,
      server.slowMode || 60
    );
    if (!flood.allowed) {
      const wait = server.slowMode || 1;
      return next(new AppError(`Slow mode: please wait ${wait}s before sending again`, 429));
    }

    next();
  };
}

module.exports = {
  moderateContent,
  moderateBio,
  validateUsername,
  moderateImage,
  moderateServerMessage,
  containsBlockedContent,
  basicToxicityScore,
};
