/**
 * GenZPlug — Posts Routes
 * GET  /api/posts/feed          - personalized algorithm feed
 * GET  /api/posts/trending      - trending posts
 * GET  /api/posts/:id           - single post
 * POST /api/posts               - create post
 * PUT  /api/posts/:id           - edit post
 * DELETE /api/posts/:id         - delete post
 * POST /api/posts/:id/like      - toggle like
 * POST /api/posts/:id/save      - toggle save
 * POST /api/posts/:id/share     - increment share count
 * POST /api/posts/:id/report    - report post
 * GET  /api/posts/:id/comments  - get comments
 * POST /api/posts/:id/comments  - add comment
 * DELETE /api/posts/:id/comments/:commentId
 * GET  /api/posts/user/:userId  - user's posts
 */

const router = require("express").Router();
const { body } = require("express-validator");
const mongoose = require("mongoose");
const { Post, Comment, Report } = require("../models/Post");
const { Notification } = require("../models/Notification");
const User = require("../models/User");
const { AppError } = require("../middleware/errorHandler");
const { emitToUser } = require("../socket");

// ─── Helpers ──────────────────────────────────────────────────────────────────
const populatePost = (query) =>
  query
    .populate("author", "displayName username avatar isVerified level badges role")
    .populate("mentions", "displayName username avatar");

// ─── GET /feed ────────────────────────────────────────────────────────────────
router.get("/feed", async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const skip = (page - 1) * limit;
    const user = req.user;

    // Get IDs of blocked users to exclude
    const excluded = [...(user.blockedUsers || []), user._id];

    // Weighted feed: 70% personalized (from following), 30% trending
    const followingIds = user.following || [];

    let feedPosts;
    if (followingIds.length > 0) {
      // Personalized + trending blend
      const [personalizedPosts, trendingPosts] = await Promise.all([
        Post.find({
          author:     { $in: followingIds, $nin: excluded },
          visibility: { $in: ["public", "followers"] },
          isHidden:   false,
        })
          .sort({ createdAt: -1 })
          .limit(Math.ceil(limit * 0.7))
          .lean(),
        Post.find({
          author:     { $nin: [...excluded, ...followingIds] },
          visibility: "public",
          isHidden:   false,
          createdAt:  { $gte: new Date(Date.now() - 48 * 3600 * 1000) },
        })
          .sort({ score: -1 })
          .limit(Math.ceil(limit * 0.3))
          .lean(),
      ]);

      // Interleave: 2 personalized : 1 trending
      feedPosts = [];
      let pi = 0, ti = 0;
      while (pi < personalizedPosts.length || ti < trendingPosts.length) {
        if (pi < personalizedPosts.length) feedPosts.push(personalizedPosts[pi++]);
        if (pi < personalizedPosts.length) feedPosts.push(personalizedPosts[pi++]);
        if (ti < trendingPosts.length)     feedPosts.push(trendingPosts[ti++]);
      }
    } else {
      // New user: show trending + newest
      feedPosts = await Post.find({
        author:     { $nin: excluded },
        visibility: "public",
        isHidden:   false,
      })
        .sort({ score: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean();
    }

    await populatePost(
      Post.find({ _id: { $in: feedPosts.map(p => p._id) } })
    );

    const populatedPosts = await populatePost(
      Post.find({ _id: { $in: feedPosts.map(p => p._id) } })
    );

    // Attach extra client-side fields
    const enriched = populatedPosts.map(post => ({
      ...post.toObject(),
      isLiked:  post.likes.some(id => id.toString() === user._id.toString()),
      isSaved:  post.saves.some(id => id.toString() === user._id.toString()),
    }));

    res.json({ success: true, posts: enriched, page: +page });
  } catch (err) { next(err); }
});

// ─── GET /trending ────────────────────────────────────────────────────────────
router.get("/trending", async (req, res, next) => {
  try {
    const { limit = 30, since = 24 } = req.query; // since = hours
    const posts = await populatePost(
      Post.find({
        visibility: "public",
        isHidden:   false,
        createdAt:  { $gte: new Date(Date.now() - since * 3600 * 1000) },
      })
        .sort({ score: -1 })
        .limit(+limit)
    );
    res.json({ success: true, posts });
  } catch (err) { next(err); }
});

// ─── GET /user/:userId ────────────────────────────────────────────────────────
router.get("/user/:userId", async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const isOwnProfile = req.params.userId === req.user._id.toString();

    const visibility = isOwnProfile
      ? { $in: ["public","followers","private"] }
      : req.user.following.includes(req.params.userId)
        ? { $in: ["public","followers"] }
        : "public";

    const posts = await populatePost(
      Post.find({ author: req.params.userId, visibility, isHidden: false })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(+limit)
    );
    const total = await Post.countDocuments({ author: req.params.userId, isHidden: false });
    res.json({ success: true, posts, total, page: +page });
  } catch (err) { next(err); }
});

// ─── GET /:id ─────────────────────────────────────────────────────────────────
router.get("/:id", async (req, res, next) => {
  try {
    const post = await populatePost(Post.findById(req.params.id));
    if (!post || post.isHidden) throw new AppError("Post not found", 404);
    // Increment view count (async, non-blocking)
    Post.findByIdAndUpdate(req.params.id, { $inc: { views: 1 } }).exec();
    res.json({ success: true, post });
  } catch (err) { next(err); }
});

// ─── POST / ───────────────────────────────────────────────────────────────────
router.post("/", [
  body("content").optional().isString().isLength({ max: 5000 }),
  body("visibility").optional().isIn(["public","followers","private"]),
  body("tags").optional().isArray({ max: 10 }),
], async (req, res, next) => {
  try {
    const { content, media, tags, mentions, visibility, server, channel } = req.body;
    if (!content && (!media || media.length === 0)) {
      throw new AppError("Post must have content or media", 400);
    }

    const post = await Post.create({
      author: req.user._id, content, media, tags, mentions, visibility, server, channel,
    });
    await populatePost(Post.findById(post._id));

    // Update user stats
    await User.findByIdAndUpdate(req.user._id, { $inc: { "stats.totalPosts": 1 } });

    // Notify followers (batch, non-blocking)
    setImmediate(async () => {
      try {
        const followers = await User.find({ following: req.user._id }, "_id").lean();
        if (followers.length > 0 && followers.length <= 5000) {
          const notifs = followers.map(f => ({
            recipient: f._id,
            sender:    req.user._id,
            type:      "system",
            title:     `${req.user.displayName} posted something`,
            body:      content?.slice(0, 100) || "New media post",
            link:      `/post/${post._id}`,
          }));
          await Notification.insertMany(notifs, { ordered: false });
        }
      } catch (e) { console.error("Post notification error:", e); }
    });

    res.status(201).json({ success: true, post });
  } catch (err) { next(err); }
});

// ─── PUT /:id ─────────────────────────────────────────────────────────────────
router.put("/:id", async (req, res, next) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) throw new AppError("Post not found", 404);
    if (post.author.toString() !== req.user._id.toString()) throw new AppError("Not your post", 403);

    const allowed = ["content", "visibility", "tags"];
    allowed.forEach(f => { if (req.body[f] !== undefined) post[f] = req.body[f]; });
    await post.save();
    res.json({ success: true, post });
  } catch (err) { next(err); }
});

// ─── DELETE /:id ──────────────────────────────────────────────────────────────
router.delete("/:id", async (req, res, next) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) throw new AppError("Post not found", 404);
    const isOwner = post.author.toString() === req.user._id.toString();
    const isAdmin = ["admin","moderator"].includes(req.user.role);
    if (!isOwner && !isAdmin) throw new AppError("Not authorized", 403);

    await Promise.all([
      post.deleteOne(),
      Comment.deleteMany({ post: post._id }),
      User.findByIdAndUpdate(post.author, { $inc: { "stats.totalPosts": -1 } }),
    ]);
    res.json({ success: true, message: "Post deleted" });
  } catch (err) { next(err); }
});

// ─── POST /:id/like ───────────────────────────────────────────────────────────
router.post("/:id/like", async (req, res, next) => {
  try {
    const post    = await Post.findById(req.params.id);
    if (!post) throw new AppError("Post not found", 404);
    const uid     = req.user._id;
    const liked   = post.likes.includes(uid);
    const update  = liked ? { $pull: { likes: uid } } : { $addToSet: { likes: uid } };
    await Post.findByIdAndUpdate(req.params.id, update);

    if (!liked && post.author.toString() !== uid.toString()) {
      const notif = await Notification.create({
        recipient: post.author,
        sender:    uid,
        type:      "like",
        title:     `${req.user.displayName} liked your post`,
        body:      post.content?.slice(0, 80),
        link:      `/post/${post._id}`,
      });
      emitToUser(post.author.toString(), "notification", notif);
    }

    // Refresh score async
    Post.refreshScore(post._id).catch(() => {});

    res.json({ success: true, liked: !liked, likeCount: post.likes.length + (liked ? -1 : 1) });
  } catch (err) { next(err); }
});

// ─── POST /:id/save ───────────────────────────────────────────────────────────
router.post("/:id/save", async (req, res, next) => {
  try {
    const post  = await Post.findById(req.params.id);
    if (!post)  throw new AppError("Post not found", 404);
    const uid   = req.user._id;
    const saved = post.saves.includes(uid);
    await Post.findByIdAndUpdate(req.params.id, saved ? { $pull: { saves: uid } } : { $addToSet: { saves: uid } });
    res.json({ success: true, saved: !saved });
  } catch (err) { next(err); }
});

// ─── POST /:id/share ──────────────────────────────────────────────────────────
router.post("/:id/share", async (req, res, next) => {
  try {
    const post = await Post.findByIdAndUpdate(req.params.id, { $inc: { shares: 1 } }, { new: true });
    if (!post) throw new AppError("Post not found", 404);
    Post.refreshScore(post._id).catch(() => {});
    res.json({ success: true, shares: post.shares });
  } catch (err) { next(err); }
});

// ─── GET /:id/comments ────────────────────────────────────────────────────────
router.get("/:id/comments", async (req, res, next) => {
  try {
    const { page = 1, limit = 30 } = req.query;
    const comments = await Comment.find({ post: req.params.id, parent: null, isHidden: false })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(+limit)
      .populate("author", "displayName username avatar level isVerified");
    res.json({ success: true, comments, page: +page });
  } catch (err) { next(err); }
});

// ─── POST /:id/comments ───────────────────────────────────────────────────────
router.post("/:id/comments", [
  body("content").trim().isLength({ min: 1, max: 2000 }).withMessage("Comment required (max 2000 chars)"),
], async (req, res, next) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post || post.isHidden) throw new AppError("Post not found", 404);

    const comment = await Comment.create({
      post:    req.params.id,
      author:  req.user._id,
      content: req.body.content.trim(),
      parent:  req.body.parentId || null,
    });
    await Post.findByIdAndUpdate(req.params.id, { $inc: { commentCount: 1 } });
    await comment.populate("author", "displayName username avatar level isVerified");

    if (post.author.toString() !== req.user._id.toString()) {
      const notif = await Notification.create({
        recipient: post.author,
        sender:    req.user._id,
        type:      "comment",
        title:     `${req.user.displayName} commented on your post`,
        body:      comment.content.slice(0, 100),
        link:      `/post/${post._id}`,
      });
      emitToUser(post.author.toString(), "notification", notif);
    }

    Post.refreshScore(post._id).catch(() => {});
    res.status(201).json({ success: true, comment });
  } catch (err) { next(err); }
});

// ─── POST /:id/report ─────────────────────────────────────────────────────────
router.post("/:id/report", [
  body("reason").isIn(["spam","harassment","nsfw","hate","misinformation","other"]),
], async (req, res, next) => {
  try {
    const existing = await Report.findOne({ reporter: req.user._id, target: req.params.id });
    if (existing) return res.json({ success: true, message: "Already reported" });

    await Report.create({ reporter: req.user._id, target: req.params.id, targetType: "post", reason: req.body.reason, details: req.body.details });
    await Post.findByIdAndUpdate(req.params.id, { $inc: { reportCount: 1 } });
    res.json({ success: true, message: "Report submitted" });
  } catch (err) { next(err); }
});

module.exports = router;
