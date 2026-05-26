/**
 * GenZPlug — Admin Routes
 * All routes require admin or moderator role
 */

const router = require("express").Router();
const { requireAdmin, requireModerator } = require("../middleware/auth");
const User    = require("../models/User");
const { Post, Comment, Report } = require("../models/Post");
const { Server } = require("../models/Server");
const { Order }  = require("../models/Store");
const { Notification } = require("../models/Notification");
const { AppError } = require("../middleware/errorHandler");
const { emitToUser, onlineUsers } = require("../socket");

// All admin routes require at minimum moderator
router.use(requireModerator);

// ─── GET /dashboard ───────────────────────────────────────────────────────────
router.get("/dashboard", async (req, res, next) => {
  try {
    const [
      totalUsers, activeToday, newToday, totalPosts, totalServers,
      pendingReports, totalOrders, totalRevenue, bannedUsers,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ lastSeen: { $gte: new Date(Date.now() - 86400000) } }),
      User.countDocuments({ createdAt: { $gte: new Date(Date.now() - 86400000) } }),
      Post.countDocuments({ isHidden: false }),
      Server.countDocuments(),
      Report.countDocuments({ status: "pending" }),
      Order.countDocuments({ status: { $ne: "pending" } }),
      Order.aggregate([{ $match: { status: "paid" } }, { $group: { _id: null, total: { $sum: "$total" } } }]),
      User.countDocuments({ isBanned: true }),
    ]);

    const mrr = await Order.aggregate([
      { $match: { status: "paid", createdAt: { $gte: new Date(Date.now() - 30 * 86400000) } } },
      { $group: { _id: null, total: { $sum: "$total" } } },
    ]);

    res.json({
      success: true,
      stats: {
        totalUsers,
        activeToday,
        newToday,
        totalPosts,
        totalServers,
        pendingReports,
        totalOrders,
        totalRevenue:  totalRevenue[0]?.total || 0,
        mrr:           mrr[0]?.total || 0,
        bannedUsers,
        onlineNow:     onlineUsers.size,
      },
    });
  } catch (err) { next(err); }
});

// ─── GET /users ───────────────────────────────────────────────────────────────
router.get("/users", async (req, res, next) => {
  try {
    const { page = 1, limit = 25, q, role, status, sort = "-createdAt" } = req.query;
    const filter = {};
    if (q)      filter.$or = [{ username: new RegExp(q, "i") }, { email: new RegExp(q, "i") }, { displayName: new RegExp(q, "i") }];
    if (role)   filter.role = role;
    if (status === "banned")    filter.isBanned = true;
    if (status === "verified")  filter.isVerified = true;
    if (status === "creators")  filter.isCreator = true;

    const users = await User.find(filter).sort(sort).skip((page - 1) * limit).limit(+limit).select("-password -refreshTokens");
    const total = await User.countDocuments(filter);
    res.json({ success: true, users, total, page: +page });
  } catch (err) { next(err); }
});

// ─── GET /users/:id ───────────────────────────────────────────────────────────
router.get("/users/:id", async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select("-password -refreshTokens");
    if (!user) throw new AppError("User not found", 404);
    const [postCount, reportCount] = await Promise.all([
      Post.countDocuments({ author: user._id }),
      Report.countDocuments({ target: user._id }),
    ]);
    res.json({ success: true, user, postCount, reportCount });
  } catch (err) { next(err); }
});

// ─── PUT /users/:id ───────────────────────────────────────────────────────────
router.put("/users/:id", requireAdmin, async (req, res, next) => {
  try {
    const allowed = ["role","isVerified","isCreator","displayName"];
    const updates = {};
    allowed.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });

    const user = await User.findByIdAndUpdate(req.params.id, updates, { new: true }).select("-password");
    if (!user) throw new AppError("User not found", 404);
    res.json({ success: true, user });
  } catch (err) { next(err); }
});

// ─── POST /users/:id/ban ──────────────────────────────────────────────────────
router.post("/users/:id/ban", async (req, res, next) => {
  try {
    const { reason, duration } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) throw new AppError("User not found", 404);
    if (user.role === "admin") throw new AppError("Cannot ban an admin", 403);

    user.isBanned  = true;
    user.banReason = reason || "Terms of Service violation";
    await user.save({ validateBeforeSave: false });

    emitToUser(user._id.toString(), "account:banned", { reason: user.banReason });

    await Notification.create({
      recipient: user._id,
      type:      "system",
      title:     "Your account has been suspended",
      body:      `Reason: ${user.banReason}. Contact support@genzplug.com to appeal.`,
    });

    res.json({ success: true, message: `User ${user.username} banned` });
  } catch (err) { next(err); }
});

// ─── POST /users/:id/unban ────────────────────────────────────────────────────
router.post("/users/:id/unban", async (req, res, next) => {
  try {
    const user = await User.findByIdAndUpdate(req.params.id, { isBanned: false, banReason: null }, { new: true });
    if (!user) throw new AppError("User not found", 404);

    await Notification.create({ recipient: user._id, type: "system", title: "Your account has been reinstated", body: "You can now access GenZPlug again." });
    emitToUser(user._id.toString(), "account:reinstated", {});
    res.json({ success: true, message: `User ${user.username} unbanned` });
  } catch (err) { next(err); }
});

// ─── POST /users/:id/warn ─────────────────────────────────────────────────────
router.post("/users/:id/warn", async (req, res, next) => {
  try {
    const { message } = req.body;
    if (!message) throw new AppError("Warning message required", 400);
    const user = await User.findById(req.params.id);
    if (!user) throw new AppError("User not found", 404);

    const notif = await Notification.create({
      recipient: user._id,
      type:      "system",
      title:     "⚠️ Account Warning",
      body:      message,
    });
    emitToUser(user._id.toString(), "notification", notif);
    res.json({ success: true, message: "Warning sent" });
  } catch (err) { next(err); }
});

// ─── GET /reports ─────────────────────────────────────────────────────────────
router.get("/reports", async (req, res, next) => {
  try {
    const { status = "pending", page = 1, limit = 25, type } = req.query;
    const filter = { status };
    if (type) filter.targetType = type;

    const reports = await Report.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(+limit)
      .populate("reporter", "displayName username avatar");

    const total = await Report.countDocuments(filter);
    res.json({ success: true, reports, total, page: +page });
  } catch (err) { next(err); }
});

// ─── PUT /reports/:id ─────────────────────────────────────────────────────────
router.put("/reports/:id", async (req, res, next) => {
  try {
    const { action } = req.body; // "actioned" | "dismissed"
    const report = await Report.findByIdAndUpdate(req.params.id,
      { status: action, reviewedBy: req.user._id },
      { new: true }
    );
    if (!report) throw new AppError("Report not found", 404);

    if (action === "actioned") {
      // Auto-hide reported content
      if (report.targetType === "post") {
        await Post.findByIdAndUpdate(report.target, { isHidden: true });
      } else if (report.targetType === "comment") {
        await Comment.findByIdAndUpdate(report.target, { isHidden: true });
      }
    }
    res.json({ success: true, report });
  } catch (err) { next(err); }
});

// ─── POST /posts/:id/hide ─────────────────────────────────────────────────────
router.post("/posts/:id/hide", async (req, res, next) => {
  try {
    const post = await Post.findByIdAndUpdate(req.params.id, { isHidden: true }, { new: true });
    if (!post) throw new AppError("Post not found", 404);
    res.json({ success: true, message: "Post hidden" });
  } catch (err) { next(err); }
});

// ─── POST /announce ───────────────────────────────────────────────────────────
router.post("/announce", requireAdmin, async (req, res, next) => {
  try {
    const { title, body, link } = req.body;
    if (!title || !body) throw new AppError("Title and body required", 400);

    // Batch create for all users (insertMany in chunks)
    const users = await User.find({}, "_id").lean();
    const CHUNK = 500;
    for (let i = 0; i < users.length; i += CHUNK) {
      const chunk = users.slice(i, i + CHUNK).map(u => ({
        recipient: u._id,
        type:      "system",
        title,
        body,
        link,
      }));
      await Notification.insertMany(chunk, { ordered: false });
    }

    // Broadcast to all connected sockets
    const { io: globalIO } = require("../socket");
    if (globalIO) globalIO.emit("announcement", { title, body, link });

    res.json({ success: true, message: `Announcement sent to ${users.length} users` });
  } catch (err) { next(err); }
});

// ─── GET /content-stats ───────────────────────────────────────────────────────
router.get("/content-stats", async (req, res, next) => {
  try {
    const now     = new Date();
    const day     = new Date(now - 86400000);
    const week    = new Date(now - 7 * 86400000);
    const month   = new Date(now - 30 * 86400000);

    const [postsDay, postsWeek, postsMonth, topPosts] = await Promise.all([
      Post.countDocuments({ createdAt: { $gte: day } }),
      Post.countDocuments({ createdAt: { $gte: week } }),
      Post.countDocuments({ createdAt: { $gte: month } }),
      Post.find({ isHidden: false }).sort({ score: -1 }).limit(10).populate("author", "displayName username"),
    ]);

    const tagAgg = await Post.aggregate([
      { $unwind: "$tags" },
      { $group: { _id: "$tags", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 20 },
    ]);

    res.json({
      success: true,
      posts: { day: postsDay, week: postsWeek, month: postsMonth },
      topPosts,
      trendingTags: tagAgg.map(t => ({ tag: t._id, count: t.count })),
    });
  } catch (err) { next(err); }
});

// ─── GET /revenue-stats ───────────────────────────────────────────────────────
router.get("/revenue-stats", requireAdmin, async (req, res, next) => {
  try {
    const revenueByDay = await Order.aggregate([
      { $match: { status: "paid", createdAt: { $gte: new Date(Date.now() - 30 * 86400000) } } },
      { $group: {
        _id:     { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
        revenue: { $sum: "$total" },
        orders:  { $sum: 1 },
      }},
      { $sort: { _id: 1 } },
    ]);

    const topSellers = await User.find({ "stats.totalEarnings": { $gt: 0 } })
      .sort({ "stats.totalEarnings": -1 })
      .limit(10)
      .select("displayName username avatar stats.totalEarnings");

    res.json({ success: true, revenueByDay, topSellers });
  } catch (err) { next(err); }
});

module.exports = router;
