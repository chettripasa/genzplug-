/**
 * GenZPlug — Users Route
 * GET  /api/users/:id          - public profile
 * PUT  /api/users/me           - update own profile
 * POST /api/users/:id/follow   - follow/unfollow
 * POST /api/users/:id/block    - block user
 * GET  /api/users/:id/followers
 * GET  /api/users/:id/following
 */

const userRouter = require("express").Router();
const { body }   = require("express-validator");
const User       = require("../models/User");
const { Notification } = require("../models/Notification");
const { AppError } = require("../middleware/errorHandler");
const { emitToUser } = require("../socket");

userRouter.get("/me", (req, res) => res.json({ success: true, user: req.user }));

userRouter.put("/me", [
  body("displayName").optional().trim().isLength({ min: 1, max: 50 }),
  body("bio").optional().isLength({ max: 300 }),
  body("username").optional().trim().isLength({ min: 3, max: 30 }).matches(/^[a-z0-9_]+$/i),
], async (req, res, next) => {
  try {
    const allowed = ["displayName","bio","location","website","socialLinks","preferences","privacy","username","avatar","banner"];
    const updates = {};
    allowed.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });

    if (updates.username) {
      updates.username = updates.username.toLowerCase();
      const taken = await User.findOne({ username: updates.username, _id: { $ne: req.user._id } });
      if (taken) throw new AppError("Username already taken", 409);
    }

    const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true, runValidators: true }).select("-password -refreshTokens");
    res.json({ success: true, user });
  } catch (err) { next(err); }
});

userRouter.get("/:id", async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select("-password -refreshTokens -blockedUsers");
    if (!user) throw new AppError("User not found", 404);
    const isFollowing = req.user.following.some(id => id.toString() === req.params.id);
    res.json({ success: true, user: { ...user.toObject(), isFollowing } });
  } catch (err) { next(err); }
});

userRouter.post("/:id/follow", async (req, res, next) => {
  try {
    if (req.params.id === req.user._id.toString()) throw new AppError("Cannot follow yourself", 400);
    const target = await User.findById(req.params.id);
    if (!target) throw new AppError("User not found", 404);

    const isFollowing = req.user.following.some(id => id.toString() === req.params.id);
    if (isFollowing) {
      await User.findByIdAndUpdate(req.user._id, { $pull: { following: target._id } });
      await User.findByIdAndUpdate(target._id,   { $pull: { followers: req.user._id } });
    } else {
      await User.findByIdAndUpdate(req.user._id, { $addToSet: { following: target._id } });
      await User.findByIdAndUpdate(target._id,   { $addToSet: { followers: req.user._id } });
      const notif = await Notification.create({ recipient: target._id, sender: req.user._id, type: "follow", title: `${req.user.displayName} followed you` });
      emitToUser(target._id.toString(), "notification", notif);
    }
    res.json({ success: true, following: !isFollowing });
  } catch (err) { next(err); }
});

userRouter.post("/:id/block", async (req, res, next) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { $addToSet: { blockedUsers: req.params.id } });
    await User.findByIdAndUpdate(req.user._id, { $pull: { following: req.params.id, followers: req.params.id } });
    res.json({ success: true, message: "User blocked" });
  } catch (err) { next(err); }
});

userRouter.get("/:id/followers", async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const user = await User.findById(req.params.id).populate({
      path: "followers", select: "displayName username avatar isVerified level",
      options: { skip: (page - 1) * limit, limit: +limit },
    });
    if (!user) throw new AppError("User not found", 404);
    res.json({ success: true, followers: user.followers, total: user.followers.length });
  } catch (err) { next(err); }
});

userRouter.get("/:id/following", async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const user = await User.findById(req.params.id).populate({
      path: "following", select: "displayName username avatar isVerified level",
      options: { skip: (page - 1) * limit, limit: +limit },
    });
    if (!user) throw new AppError("User not found", 404);
    res.json({ success: true, following: user.following, total: user.following.length });
  } catch (err) { next(err); }
});

module.exports = userRouter;
