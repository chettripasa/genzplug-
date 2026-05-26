/**
 * GenZPlug — Messages Route
 * GET  /api/messages                   - list conversations
 * POST /api/messages                   - start/get conversation
 * GET  /api/messages/:id               - conversation + messages
 * DELETE /api/messages/:id/messages/:mid
 */
const msgRouter = require("express").Router();
const { DirectMessage } = require("../models/Server");
const User = require("../models/User");
const { AppError } = require("../middleware/errorHandler");

msgRouter.get("/", async (req, res, next) => {
  try {
    const convos = await DirectMessage.find({ participants: req.user._id })
      .sort({ "lastMessage.at": -1 })
      .populate("participants", "displayName username avatar isOnline lastSeen")
      .populate("lastMessage.sender", "displayName");
    res.json({ success: true, conversations: convos });
  } catch (err) { next(err); }
});

msgRouter.post("/", async (req, res, next) => {
  try {
    const { recipientId, isGroup, groupName, participantIds } = req.body;
    let participants;

    if (isGroup) {
      participants = [...new Set([req.user._id.toString(), ...(participantIds || [])])];
    } else {
      if (!recipientId) throw new AppError("Recipient required", 400);
      const target = await User.findById(recipientId);
      if (!target) throw new AppError("User not found", 404);
      participants = [req.user._id, target._id].sort();
    }

    let convo = isGroup ? null : await DirectMessage.findOne({ participants: { $all: participants, $size: 2 } });
    if (!convo) {
      convo = await DirectMessage.create({ participants, isGroup: isGroup || false, groupName });
    }

    await convo.populate("participants", "displayName username avatar isOnline lastSeen");
    res.json({ success: true, conversation: convo });
  } catch (err) { next(err); }
});

msgRouter.get("/:id", async (req, res, next) => {
  try {
    const { before, limit = 50 } = req.query;
    const convo = await DirectMessage.findById(req.params.id)
      .populate("participants", "displayName username avatar isOnline lastSeen");
    if (!convo) throw new AppError("Conversation not found", 404);
    if (!convo.participants.some(p => p._id.toString() === req.user._id.toString())) {
      throw new AppError("Not a participant", 403);
    }

    let msgs = convo.messages;
    if (before) msgs = msgs.filter(m => m.createdAt < new Date(before));
    msgs = msgs.slice(-+limit);

    // Mark unread as read
    convo.messages.forEach(m => {
      if (!m.readBy.includes(req.user._id)) m.readBy.push(req.user._id);
    });
    await convo.save();

    res.json({ success: true, conversation: convo, messages: msgs });
  } catch (err) { next(err); }
});

// ─── Notifications Route ──────────────────────────────────────────────────────
const notifRouter = require("express").Router();
const { Notification } = require("../models/Notification");

notifRouter.get("/", async (req, res, next) => {
  try {
    const { page = 1, limit = 30, unreadOnly } = req.query;
    const filter = { recipient: req.user._id };
    if (unreadOnly === "true") filter.read = false;
    const notifs = await Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(+limit)
      .populate("sender", "displayName username avatar");
    const unreadCount = await Notification.countDocuments({ recipient: req.user._id, read: false });
    res.json({ success: true, notifications: notifs, unreadCount, page: +page });
  } catch (err) { next(err); }
});

notifRouter.put("/read-all", async (req, res, next) => {
  try {
    await Notification.updateMany({ recipient: req.user._id, read: false }, { $set: { read: true, readAt: new Date() } });
    res.json({ success: true });
  } catch (err) { next(err); }
});

notifRouter.put("/:id/read", async (req, res, next) => {
  try {
    const notif = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user._id },
      { $set: { read: true, readAt: new Date() } },
      { new: true }
    );
    if (!notif) throw new AppError("Not found", 404);
    res.json({ success: true, notification: notif });
  } catch (err) { next(err); }
});

notifRouter.delete("/clear", async (req, res, next) => {
  try {
    await Notification.deleteMany({ recipient: req.user._id, read: true });
    res.json({ success: true, message: "Cleared read notifications" });
  } catch (err) { next(err); }
});

// ─── Search Route ─────────────────────────────────────────────────────────────
const searchRouter = require("express").Router();
const { Post } = require("../models/Post");
const { Server: ServerModel } = require("../models/Server");

searchRouter.get("/", async (req, res, next) => {
  try {
    const { q, type = "all", page = 1, limit = 20 } = req.query;
    if (!q || q.trim().length < 2) throw new AppError("Search query must be at least 2 characters", 400);

    const results = {};

    if (type === "all" || type === "users") {
      results.users = await User.find({ $text: { $search: q }, isBanned: false })
        .select("displayName username avatar isVerified level badges")
        .sort({ score: { $meta: "textScore" } })
        .limit(+limit);
    }

    if (type === "all" || type === "posts") {
      results.posts = await Post.find({ $text: { $search: q }, isHidden: false, visibility: "public" })
        .sort({ score: { $meta: "textScore" } })
        .limit(+limit)
        .populate("author", "displayName username avatar isVerified");
    }

    if (type === "all" || type === "servers") {
      results.servers = await ServerModel.find({ $text: { $search: q }, isPublic: true })
        .sort({ score: { $meta: "textScore" } })
        .limit(+limit)
        .select("-members -bannedWords");
    }

    if (type === "all" || type === "tags") {
      const tagAgg = await Post.aggregate([
        { $match: { isHidden: false } },
        { $unwind: "$tags" },
        { $match: { tags: new RegExp(q, "i") } },
        { $group: { _id: "$tags", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]);
      results.tags = tagAgg.map(t => ({ tag: t._id, count: t.count }));
    }

    res.json({ success: true, query: q, results });
  } catch (err) { next(err); }
});

searchRouter.get("/trending-tags", async (req, res, next) => {
  try {
    const since = new Date(Date.now() - 24 * 3600 * 1000);
    const tags  = await Post.aggregate([
      { $match: { createdAt: { $gte: since }, isHidden: false } },
      { $unwind: "$tags" },
      { $group: { _id: "$tags", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 20 },
    ]);
    res.json({ success: true, tags: tags.map(t => ({ tag: t._id, count: t.count })) });
  } catch (err) { next(err); }
});

// ─── Watch Party Route ────────────────────────────────────────────────────────
const watchRouter = require("express").Router();
const { WatchParty } = require("../models/Notification");

watchRouter.get("/", async (req, res, next) => {
  try {
    const parties = await WatchParty.find({ status: { $in: ["waiting","live"] }, isPublic: true })
      .sort({ viewerCount: -1 })
      .limit(30)
      .populate("host", "displayName username avatar isVerified");
    res.json({ success: true, parties });
  } catch (err) { next(err); }
});

watchRouter.post("/", async (req, res, next) => {
  try {
    const { title, description, videoType, videoUrl, videoId, isPublic, maxViewers } = req.body;
    if (!title || !videoType || !videoUrl) throw new AppError("title, videoType and videoUrl required", 400);

    const party = await WatchParty.create({
      host: req.user._id,
      title, description, videoType, videoUrl, videoId,
      isPublic: isPublic !== false,
      maxViewers: maxViewers || 500,
      inviteCode: Math.random().toString(36).slice(2, 10).toUpperCase(),
    });
    await party.populate("host", "displayName username avatar");
    res.status(201).json({ success: true, party });
  } catch (err) { next(err); }
});

watchRouter.get("/:id", async (req, res, next) => {
  try {
    const party = await WatchParty.findById(req.params.id).populate("host", "displayName username avatar isVerified");
    if (!party) throw new AppError("Watch party not found", 404);
    res.json({ success: true, party });
  } catch (err) { next(err); }
});

watchRouter.post("/:id/start", async (req, res, next) => {
  try {
    const party = await WatchParty.findById(req.params.id);
    if (!party) throw new AppError("Not found", 404);
    if (party.host.toString() !== req.user._id.toString()) throw new AppError("Host only", 403);
    party.status    = "live";
    party.startedAt = new Date();
    await party.save();
    res.json({ success: true, party });
  } catch (err) { next(err); }
});

watchRouter.post("/:id/end", async (req, res, next) => {
  try {
    const party = await WatchParty.findById(req.params.id);
    if (!party) throw new AppError("Not found", 404);
    if (party.host.toString() !== req.user._id.toString() && req.user.role !== "admin") throw new AppError("Host only", 403);
    party.status  = "ended";
    party.endedAt = new Date();
    await party.save();
    res.json({ success: true, party });
  } catch (err) { next(err); }
});

// ─── Games Route ──────────────────────────────────────────────────────────────
const gameRouter = require("express").Router();
const { GameSession, LeaderboardEntry } = require("../models/Notification");

const GAMES_CATALOG = [
  { slug: "neon-clash",  name: "Neon Clash",  genre: "Battle",   icon: "⚔️",  maxPlayers: 8,  minPlayers: 2, xpPerWin: 50 },
  { slug: "pixel-rush",  name: "Pixel Rush",  genre: "Puzzle",   icon: "🧩",  maxPlayers: 4,  minPlayers: 1, xpPerWin: 30 },
  { slug: "orbit-wars",  name: "Orbit Wars",  genre: "Strategy", icon: "🚀",  maxPlayers: 6,  minPlayers: 2, xpPerWin: 45 },
  { slug: "word-duel",   name: "Word Duel",   genre: "Word",     icon: "📝",  maxPlayers: 2,  minPlayers: 2, xpPerWin: 25 },
  { slug: "stack-king",  name: "Stack King",  genre: "Arcade",   icon: "🏰",  maxPlayers: 4,  minPlayers: 1, xpPerWin: 20 },
  { slug: "math-blitz",  name: "Math Blitz",  genre: "Quiz",     icon: "🧮",  maxPlayers: 8,  minPlayers: 1, xpPerWin: 20 },
];

gameRouter.get("/catalog", (req, res) => res.json({ success: true, games: GAMES_CATALOG }));

gameRouter.get("/sessions", async (req, res, next) => {
  try {
    const { game, status = "lobby" } = req.query;
    const filter = { status, isPublic: true };
    if (game) filter.game = game;
    const sessions = await GameSession.find(filter)
      .populate("host", "displayName username avatar")
      .populate("players.user", "displayName avatar");
    res.json({ success: true, sessions });
  } catch (err) { next(err); }
});

gameRouter.post("/sessions", async (req, res, next) => {
  try {
    const { game, isPublic } = req.body;
    const gameMeta = GAMES_CATALOG.find(g => g.slug === game);
    if (!gameMeta) throw new AppError("Unknown game", 400);

    const session = await GameSession.create({
      game, host: req.user._id,
      maxPlayers: gameMeta.maxPlayers,
      isPublic:   isPublic !== false,
      inviteCode: Math.random().toString(36).slice(2, 8).toUpperCase(),
      players:    [{ user: req.user._id, score: 0, ready: false }],
    });
    await session.populate("host", "displayName username avatar");
    res.status(201).json({ success: true, session, gameMeta });
  } catch (err) { next(err); }
});

gameRouter.get("/leaderboard/:game", async (req, res, next) => {
  try {
    const { season = "2025-S1", limit = 50 } = req.query;
    const entries = await LeaderboardEntry.find({ game: req.params.game, season })
      .sort({ score: -1 })
      .limit(+limit)
      .populate("user", "displayName username avatar level badges isVerified");

    const ranked = entries.map((e, i) => ({ ...e.toObject(), rank: i + 1 }));

    // Find requester's entry
    const myEntry = await LeaderboardEntry.findOne({ user: req.user._id, game: req.params.game, season });
    res.json({ success: true, leaderboard: ranked, myEntry });
  } catch (err) { next(err); }
});

gameRouter.post("/sessions/:id/score", async (req, res, next) => {
  try {
    const { score } = req.body;
    const session = await GameSession.findById(req.params.id);
    if (!session) throw new AppError("Session not found", 404);

    await GameSession.updateOne(
      { _id: session._id, "players.user": req.user._id },
      { $set: { "players.$.score": score } }
    );

    // Update leaderboard
    await LeaderboardEntry.findOneAndUpdate(
      { user: req.user._id, game: session.game, season: "2025-S1" },
      { $max: { score } },
      { upsert: true, new: true }
    );

    // Award XP
    const gameMeta = GAMES_CATALOG.find(g => g.slug === session.game);
    if (gameMeta && !session.xpAwarded) {
      await req.user.addXP?.(gameMeta.xpPerWin).catch(() => {});
    }

    res.json({ success: true, score });
  } catch (err) { next(err); }
});

// ─── Creator Route ────────────────────────────────────────────────────────────
const creatorRouter = require("express").Router();
const { requireCreator } = require("../middleware/auth");

creatorRouter.post("/apply", async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    if (user.isCreator) return res.json({ success: true, message: "Already a creator" });
    if (user.followers?.length < 100) throw new AppError("You need at least 100 followers to apply", 400);

    user.isCreator = true;
    user.role      = "creator";
    await user.save({ validateBeforeSave: false });

    await Notification.create({
      recipient: user._id,
      type:      "system",
      title:     "🎉 Creator status approved!",
      body:      "You can now upload content, receive tips, and sell merch on GenZPlug.",
    });

    res.json({ success: true, message: "Creator status granted!" });
  } catch (err) { next(err); }
});

creatorRouter.get("/analytics", requireCreator, async (req, res, next) => {
  try {
    const { period = "30d" } = req.query;
    const days = period === "7d" ? 7 : period === "90d" ? 90 : 30;
    const since = new Date(Date.now() - days * 86400000);

    const [posts, totalLikes, totalViews] = await Promise.all([
      Post.find({ author: req.user._id, createdAt: { $gte: since } }).select("likes views commentCount shares createdAt"),
      Post.aggregate([{ $match: { author: req.user._id } }, { $group: { _id: null, total: { $sum: { $size: "$likes" } } } }]),
      Post.aggregate([{ $match: { author: req.user._id } }, { $group: { _id: null, total: { $sum: "$views" } } }]),
    ]);

    const postsByDay = posts.reduce((acc, p) => {
      const day = p.createdAt.toISOString().slice(0, 10);
      if (!acc[day]) acc[day] = { posts: 0, likes: 0, views: 0, comments: 0 };
      acc[day].posts++;
      acc[day].likes    += p.likes.length;
      acc[day].views    += p.views;
      acc[day].comments += p.commentCount;
      return acc;
    }, {});

    res.json({
      success: true,
      overview: {
        followers:   req.user.followers?.length || 0,
        totalLikes:  totalLikes[0]?.total || 0,
        totalViews:  totalViews[0]?.total || 0,
        totalPosts:  req.user.stats?.totalPosts || 0,
        earnings:    req.user.stats?.totalEarnings || 0,
      },
      postsByDay,
      period,
    });
  } catch (err) { next(err); }
});

creatorRouter.get("/subscription-tiers", requireCreator, (req, res) => {
  res.json({
    success: true,
    tiers: [
      { id: "basic",    name: "Fan",      price: 4.99,  perks: ["Early access","Discord badge"] },
      { id: "standard",name: "Supporter", price: 9.99,  perks: ["All Fan perks","Monthly shoutout","Exclusive content"] },
      { id: "premium",  name: "VIP",      price: 24.99, perks: ["All Supporter perks","1-on-1 monthly call","Co-create opportunity"] },
    ],
  });
});

// ─── Upload Route (AWS S3 pre-signed URLs) ────────────────────────────────────
const uploadRouter = require("express").Router();
const { S3Client, PutObjectCommand, GetObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { v4: uuidv4 }   = require("uuid");
const path = require("path");

const s3 = new S3Client({
  region:      process.env.AWS_REGION || "us-east-1",
  credentials: {
    accessKeyId:     process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

const ALLOWED_IMAGE_TYPES = ["image/jpeg","image/png","image/webp","image/gif"];
const ALLOWED_VIDEO_TYPES = ["video/mp4","video/quicktime","video/webm"];
const ALLOWED_AUDIO_TYPES = ["audio/mpeg","audio/wav","audio/ogg"];
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;   // 10MB
const MAX_VIDEO_SIZE = 500 * 1024 * 1024;  // 500MB

uploadRouter.post("/presign", async (req, res, next) => {
  try {
    const { filename, contentType, fileSize, context } = req.body;
    if (!filename || !contentType) throw new AppError("filename and contentType required", 400);

    const isImage = ALLOWED_IMAGE_TYPES.includes(contentType);
    const isVideo = ALLOWED_VIDEO_TYPES.includes(contentType);
    const isAudio = ALLOWED_AUDIO_TYPES.includes(contentType);

    if (!isImage && !isVideo && !isAudio) throw new AppError("File type not allowed", 415);
    if (isImage && fileSize > MAX_IMAGE_SIZE) throw new AppError("Image too large (max 10MB)", 413);
    if (isVideo && fileSize > MAX_VIDEO_SIZE) throw new AppError("Video too large (max 500MB)", 413);

    const ext    = path.extname(filename).toLowerCase();
    const folder = isVideo ? "videos" : isAudio ? "audio" : "images";
    const key    = `${folder}/${req.user._id}/${uuidv4()}${ext}`;

    const command  = new PutObjectCommand({
      Bucket:      process.env.AWS_S3_BUCKET,
      Key:         key,
      ContentType: contentType,
    });
    const signedUrl = await getSignedUrl(s3, command, { expiresIn: 300 }); // 5 min

    const publicUrl = `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;

    res.json({ success: true, uploadUrl: signedUrl, publicUrl, key });
  } catch (err) { next(err); }
});

uploadRouter.post("/confirm", async (req, res, next) => {
  try {
    const { key, context } = req.body;
    // Update user's avatar/banner if that was the upload context
    if (context === "avatar") await User.findByIdAndUpdate(req.user._id, { avatar: `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}` });
    if (context === "banner") await User.findByIdAndUpdate(req.user._id, { banner: `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}` });
    res.json({ success: true, message: "Upload confirmed" });
  } catch (err) { next(err); }
});

module.exports = {
  msgRouter,
  notifRouter,
  searchRouter,
  watchRouter,
  gameRouter,
  creatorRouter,
  uploadRouter,
};
