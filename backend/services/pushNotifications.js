/**
 * GenZPlug — Web Push Notification Service
 *
 * Uses web-push (VAPID) to send push notifications to subscribed browsers.
 * Frontend registers a push subscription, stores it server-side.
 * Called from routes/admin.js (announcements) and socket events (notifications).
 *
 * Setup:
 *   1. npm install web-push
 *   2. Run: node -e "const wp=require('web-push');console.log(wp.generateVAPIDKeys())"
 *   3. Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in .env
 *
 * GET  /api/push/vapid-key          — returns public key for client subscription
 * POST /api/push/subscribe           — save browser push subscription
 * DELETE /api/push/unsubscribe       — remove subscription
 */

const router   = require("express").Router();
const mongoose = require("mongoose");
const { authenticate } = require("../middleware/auth");

// ─── Push Subscription Model ──────────────────────────────────────────────────
const pushSubSchema = new mongoose.Schema({
  user:         { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  endpoint:     { type: String, required: true, unique: true },
  keys: {
    auth:   { type: String, required: true },
    p256dh: { type: String, required: true },
  },
  userAgent:    { type: String },
  createdAt:    { type: Date, default: Date.now },
  lastUsed:     { type: Date, default: Date.now },
  isActive:     { type: Boolean, default: true },
});
pushSubSchema.index({ user: 1 });
pushSubSchema.index({ endpoint: 1 }, { unique: true });

const PushSubscription = mongoose.model("PushSubscription", pushSubSchema);

// ─── Web Push setup ───────────────────────────────────────────────────────────
let webpush;
let pushEnabled = false;

try {
  webpush = require("web-push");
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    webpush.setVapidDetails(
      `mailto:${process.env.EMAIL_FROM || "admin@genzplug.com"}`,
      process.env.VAPID_PUBLIC_KEY,
      process.env.VAPID_PRIVATE_KEY,
    );
    pushEnabled = true;
    console.log("📲  Web Push enabled");
  }
} catch {
  console.warn("⚠️  web-push not installed — push notifications disabled");
}

// ─── Routes ───────────────────────────────────────────────────────────────────
router.get("/vapid-key", (req, res) => {
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY || null, enabled: pushEnabled });
});

router.post("/subscribe", authenticate, async (req, res, next) => {
  try {
    const { endpoint, keys } = req.body;
    if (!endpoint || !keys?.auth || !keys?.p256dh) {
      return res.status(400).json({ error: "Invalid subscription object" });
    }

    await PushSubscription.findOneAndUpdate(
      { endpoint },
      {
        user:      req.user._id,
        endpoint,
        keys,
        userAgent: req.headers["user-agent"]?.slice(0, 200),
        isActive:  true,
        lastUsed:  new Date(),
      },
      { upsert: true, new: true }
    );

    res.json({ success: true, message: "Push subscription saved" });
  } catch (err) { next(err); }
});

router.delete("/unsubscribe", authenticate, async (req, res, next) => {
  try {
    const { endpoint } = req.body;
    await PushSubscription.findOneAndDelete({ user: req.user._id, endpoint });
    res.json({ success: true });
  } catch (err) { next(err); }
});

// ─── Push service functions ───────────────────────────────────────────────────
async function sendPushToUser(userId, payload) {
  if (!pushEnabled) return { sent: 0, failed: 0 };

  const subs = await PushSubscription.find({ user: userId, isActive: true }).lean();
  let sent = 0, failed = 0;

  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: sub.keys },
        JSON.stringify({
          title:   payload.title  || "GenZPlug ⚡",
          body:    payload.body   || "",
          icon:    payload.icon   || "/icons/icon-192.png",
          badge:   "/icons/badge-72.png",
          image:   payload.image,
          data:    { url: payload.link || "/" },
          type:    payload.type   || "general",
          tag:     payload.type   || "general",
          vibrate: [200, 100, 200],
          renotify: true,
        }),
        { TTL: 3600 } // 1 hour TTL
      );
      sent++;
      await PushSubscription.findOneAndUpdate({ endpoint: sub.endpoint }, { lastUsed: new Date() });
    } catch (err) {
      failed++;
      // 410 Gone = subscription expired; remove it
      if (err.statusCode === 410 || err.statusCode === 404) {
        await PushSubscription.findOneAndUpdate({ endpoint: sub.endpoint }, { isActive: false });
      }
      console.warn("Push send failed:", err.message);
    }
  }

  return { sent, failed, total: subs.length };
}

async function broadcastPush(payload, limit = 1000) {
  if (!pushEnabled) return { sent: 0, failed: 0, total: 0 };

  const subs = await PushSubscription.find({ isActive: true }).limit(limit).lean();
  let sent = 0, failed = 0;

  // Batch in chunks of 50 to avoid overwhelming
  const { chunk } = require("../utils/helpers");
  const chunks = chunk(subs, 50);

  for (const batch of chunks) {
    await Promise.all(batch.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          JSON.stringify({
            title:  payload.title || "GenZPlug ⚡",
            body:   payload.body  || "",
            icon:   "/icons/icon-192.png",
            data:   { url: payload.link || "/" },
            tag:    "announcement",
            renotify: true,
          })
        );
        sent++;
      } catch (err) {
        failed++;
        if (err.statusCode === 410 || err.statusCode === 404) {
          await PushSubscription.findOneAndUpdate({ endpoint: sub.endpoint }, { isActive: false });
        }
      }
    }));
    // Small delay between batches
    await new Promise(r => setTimeout(r, 100));
  }

  return { sent, failed, total: subs.length };
}

async function getSubscriptionStats() {
  const [total, active, byUserAgg] = await Promise.all([
    PushSubscription.countDocuments(),
    PushSubscription.countDocuments({ isActive: true }),
    PushSubscription.aggregate([
      { $group: { _id: "$user", count: { $sum: 1 } } },
      { $group: { _id: null, uniqueUsers: { $sum: 1 }, avgPerUser: { $avg: "$count" } } },
    ]),
  ]);
  return { total, active, uniqueUsers: byUserAgg[0]?.uniqueUsers || 0, avgPerUser: byUserAgg[0]?.avgPerUser || 0 };
}

module.exports = { router, sendPushToUser, broadcastPush, getSubscriptionStats, PushSubscription };
