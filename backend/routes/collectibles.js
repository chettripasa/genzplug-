/**
 * GenZPlug — Digital Collectibles / NFT System
 *
 * Off-chain "social NFTs" — platform-native digital collectibles
 * (No gas fees, no blockchain complexity for users)
 *
 * Concepts:
 *   • Creators mint limited-edition digital items (badges, art, clips)
 *   • Users collect, trade, and display them on profiles
 *   • Rarity tiers: Common → Rare → Epic → Legendary
 *   • Trading through platform escrow (no external wallet needed)
 *
 * GET  /api/collectibles                - browse marketplace
 * GET  /api/collectibles/:id            - single collectible
 * POST /api/collectibles                - mint new (creator only)
 * GET  /api/collectibles/user/:userId   - user's collection
 * POST /api/collectibles/:id/buy        - buy from marketplace
 * POST /api/collectibles/:id/list       - list for sale
 * POST /api/collectibles/:id/unlist     - remove listing
 * POST /api/collectibles/:id/gift       - gift to another user
 * GET  /api/collectibles/leaderboard    - top collectors
 */

const router = require("express").Router();
const mongoose = require("mongoose");
const { AppError } = require("../middleware/errorHandler");
const { requireCreator } = require("../middleware/auth");
const { Notification } = require("../models/Notification");
const { emitToUser } = require("../socket");
const User = require("../models/User");

// ─── Collectible Schema ───────────────────────────────────────────────────────
const collectibleSchema = new mongoose.Schema({
  // Identity
  name:        { type: String, required: true, maxlength: 200 },
  description: { type: String, maxlength: 2000 },
  creator:     { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  imageUrl:    { type: String, required: true },
  animationUrl:{ type: String }, // for animated collectibles

  // Rarity
  rarity:      { type: String, enum: ["common","rare","epic","legendary"], default: "common" },
  totalSupply: { type: Number, required: true, min: 1, max: 10000 },
  minted:      { type: Number, default: 0 },

  // Type
  type:        { type: String, enum: ["badge","artwork","clip","avatar","frame","emote"], default: "badge" },
  tags:        [{ type: String }],

  // Marketplace
  floorPrice:  { type: Number, default: 0 }, // lowest active listing
  totalVolume: { type: Number, default: 0 }, // all-time trading volume
  status:      { type: String, enum: ["active","paused","sold_out"], default: "active" },

  // Stats
  ownerCount:  { type: Number, default: 0 },
  viewCount:   { type: Number, default: 0 },
}, { timestamps: true });

collectibleSchema.index({ rarity: 1, floorPrice: 1 });
collectibleSchema.index({ creator: 1 });
collectibleSchema.index({ type: 1, status: 1 });
collectibleSchema.index({ name: "text", description: "text" });

// ─── Token Schema (individual owned instance) ─────────────────────────────────
const tokenSchema = new mongoose.Schema({
  collectible:  { type: mongoose.Schema.Types.ObjectId, ref: "Collectible", required: true },
  owner:        { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  tokenNumber:  { type: Number, required: true }, // e.g. "14 of 100"
  mintedAt:     { type: Date, default: Date.now },
  transferHistory: [{
    from:  { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    to:    { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    price: { type: Number },
    at:    { type: Date, default: Date.now },
  }],

  // Marketplace listing
  isListed:   { type: Boolean, default: false },
  listPrice:  { type: Number },
  listedAt:   { type: Date },

  // Display
  isDisplayed:{ type: Boolean, default: false }, // shown on profile
}, { timestamps: true });

tokenSchema.index({ owner: 1, collectible: 1 });
tokenSchema.index({ collectible: 1, tokenNumber: 1 }, { unique: true });
tokenSchema.index({ isListed: 1, listPrice: 1 });

const Collectible = mongoose.model("Collectible", collectibleSchema);
const CollectibleToken = mongoose.model("CollectibleToken", tokenSchema);

const RARITY_COLORS = { common:"#a855f7", rare:"#3b82f6", epic:"#f59e0b", legendary:"#f43f5e" };
const RARITY_MULTIPLIER = { common:1, rare:2.5, epic:8, legendary:25 };

// ─── GET / ─── marketplace ────────────────────────────────────────────────────
router.get("/", async (req, res, next) => {
  try {
    const { rarity, type, sort = "-createdAt", page = 1, limit = 24, q } = req.query;
    const filter = { status: "active" };
    if (rarity) filter.rarity = rarity;
    if (type)   filter.type   = type;
    if (q)      filter.$text  = { $search: q };

    const collectibles = await Collectible.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(+limit)
      .populate("creator", "displayName username avatar isVerified");

    const total = await Collectible.countDocuments(filter);
    res.json({ success: true, collectibles, total, page: +page });
  } catch (err) { next(err); }
});

// ─── GET /user/:userId ── user's collection ────────────────────────────────────
router.get("/user/:userId", async (req, res, next) => {
  try {
    const { page = 1, limit = 24 } = req.query;
    const tokens = await CollectibleToken.find({ owner: req.params.userId })
      .sort({ mintedAt: -1 })
      .skip((page - 1) * limit)
      .limit(+limit)
      .populate({
        path:     "collectible",
        populate: { path: "creator", select: "displayName username avatar isVerified" },
      });

    const stats = await CollectibleToken.aggregate([
      { $match: { owner: new mongoose.Types.ObjectId(req.params.userId) } },
      { $lookup: { from: "collectibles", localField: "collectible", foreignField: "_id", as: "c" } },
      { $unwind: "$c" },
      { $group: {
          _id:           "$c.rarity",
          count:         { $sum: 1 },
          estimatedValue:{ $sum: "$c.floorPrice" },
      }},
    ]);

    res.json({ success: true, tokens, stats });
  } catch (err) { next(err); }
});

// ─── GET /:id ─────────────────────────────────────────────────────────────────
router.get("/:id", async (req, res, next) => {
  try {
    const collectible = await Collectible.findById(req.params.id)
      .populate("creator", "displayName username avatar isVerified");
    if (!collectible) throw new AppError("Collectible not found", 404);

    // Fetch active listings
    const listings = await CollectibleToken.find({ collectible: req.params.id, isListed: true })
      .sort({ listPrice: 1 })
      .limit(20)
      .populate("owner", "displayName username avatar");

    // Recent transfers
    const recentTransfers = await CollectibleToken.find({ collectible: req.params.id })
      .sort({ updatedAt: -1 })
      .limit(10)
      .populate("owner", "displayName username avatar");

    Collectible.findByIdAndUpdate(req.params.id, { $inc: { viewCount: 1 } }).exec();

    res.json({ success: true, collectible, listings, recentTransfers });
  } catch (err) { next(err); }
});

// ─── POST / ── mint new collectible ───────────────────────────────────────────
router.post("/", requireCreator, async (req, res, next) => {
  try {
    const { name, description, imageUrl, animationUrl, rarity, totalSupply, type, tags } = req.body;
    if (!name || !imageUrl || !rarity || !totalSupply) {
      throw new AppError("name, imageUrl, rarity, totalSupply required", 400);
    }
    if (!["common","rare","epic","legendary"].includes(rarity)) throw new AppError("Invalid rarity", 400);
    const maxSupply = { common: 10000, rare: 1000, epic: 100, legendary: 10 };
    if (totalSupply > maxSupply[rarity]) throw new AppError(`Max supply for ${rarity}: ${maxSupply[rarity]}`, 400);

    const collectible = await Collectible.create({
      name, description, imageUrl, animationUrl, rarity, totalSupply, type, tags: tags || [],
      creator: req.user._id,
    });

    await collectible.populate("creator", "displayName username avatar isVerified");
    res.status(201).json({ success: true, collectible, rarityColor: RARITY_COLORS[rarity] });
  } catch (err) { next(err); }
});

// ─── POST /:id/buy ── purchase a listed token ────────────────────────────────
router.post("/:id/buy", async (req, res, next) => {
  try {
    const collectible = await Collectible.findById(req.params.id);
    if (!collectible) throw new AppError("Collectible not found", 404);

    const { tokenId } = req.body;
    let token;

    if (tokenId) {
      // Buy specific listed token
      token = await CollectibleToken.findOne({ _id: tokenId, collectible: req.params.id, isListed: true });
      if (!token) throw new AppError("Token not listed or not found", 404);
      if (token.owner.toString() === req.user._id.toString()) throw new AppError("Already own this token", 400);

      // Process payment (simplified — integrate Stripe in production)
      const price    = token.listPrice!;
      const platform = price * 0.025; // 2.5% marketplace fee
      const seller   = price - platform;

      // Update seller earnings
      await User.findByIdAndUpdate(token.owner, { $inc: { "stats.totalEarnings": seller } });

      // Transfer token
      token.transferHistory.push({ from: token.owner, to: req.user._id, price, at: new Date() });
      token.owner      = req.user._id;
      token.isListed   = false;
      token.listPrice  = undefined;
      token.listedAt   = undefined;
      await token.save();

      // Update floor price
      const nextFloor = await CollectibleToken.findOne({ collectible: req.params.id, isListed: true }).sort({ listPrice: 1 });
      await Collectible.findByIdAndUpdate(req.params.id, {
        floorPrice:  nextFloor?.listPrice || 0,
        $inc:        { totalVolume: price },
      });

      // Notify seller
      const notif = await Notification.create({
        recipient: token.transferHistory[token.transferHistory.length - 1].from,
        sender:    req.user._id,
        type:      "sale",
        title:     `Your "${collectible.name}" sold for $${price}! 🎉`,
        body:      `+$${seller.toFixed(2)} added to your earnings`,
      });
      emitToUser(notif.recipient.toString(), "notification", notif);

    } else {
      // Mint new token from supply
      if (collectible.minted >= collectible.totalSupply) throw new AppError("Sold out!", 400);
      if (collectible.status !== "active") throw new AppError("Not available", 400);

      const tokenNumber = collectible.minted + 1;
      token = await CollectibleToken.create({
        collectible: collectible._id,
        owner:       req.user._id,
        tokenNumber,
        transferHistory: [{ from: collectible.creator, to: req.user._id, price: 0 }],
      });

      await Collectible.findByIdAndUpdate(collectible._id, {
        $inc: { minted: 1, ownerCount: 1 },
        status: tokenNumber >= collectible.totalSupply ? "sold_out" : "active",
      });
    }

    await token.populate("collectible");
    await token.populate("owner", "displayName username avatar");

    // Award badge for legendary items
    if (collectible.rarity === "legendary") {
      const notif = await Notification.create({
        recipient: req.user._id,
        type:      "achievement",
        title:     `🏆 Legendary Collector!`,
        body:      `You own a Legendary collectible: ${collectible.name}`,
      });
      emitToUser(req.user._id.toString(), "notification", notif);
    }

    res.json({ success: true, token, collectible });
  } catch (err) { next(err); }
});

// ─── POST /:id/list ── list token for sale ────────────────────────────────────
router.post("/:id/list", async (req, res, next) => {
  try {
    const { tokenId, price } = req.body;
    if (!price || price <= 0) throw new AppError("Valid price required", 400);

    const token = await CollectibleToken.findOne({ _id: tokenId, collectible: req.params.id, owner: req.user._id });
    if (!token) throw new AppError("Token not found or not yours", 404);

    token.isListed  = true;
    token.listPrice = price;
    token.listedAt  = new Date();
    await token.save();

    // Update floor price if this listing is lower
    const collectible = await Collectible.findById(req.params.id);
    if (!collectible!.floorPrice || price < collectible!.floorPrice) {
      await Collectible.findByIdAndUpdate(req.params.id, { floorPrice: price });
    }

    res.json({ success: true, token });
  } catch (err) { next(err); }
});

// ─── POST /:id/unlist ─────────────────────────────────────────────────────────
router.post("/:id/unlist", async (req, res, next) => {
  try {
    const token = await CollectibleToken.findOneAndUpdate(
      { collectible: req.params.id, owner: req.user._id, isListed: true },
      { isListed: false, listPrice: undefined, listedAt: undefined },
      { new: true }
    );
    if (!token) throw new AppError("No listed token found", 404);
    res.json({ success: true, token });
  } catch (err) { next(err); }
});

// ─── POST /:id/gift ───────────────────────────────────────────────────────────
router.post("/:id/gift", async (req, res, next) => {
  try {
    const { tokenId, recipientId, message } = req.body;
    if (!recipientId) throw new AppError("Recipient required", 400);
    if (recipientId === req.user._id.toString()) throw new AppError("Cannot gift to yourself", 400);

    const recipient = await User.findById(recipientId);
    if (!recipient) throw new AppError("Recipient not found", 404);

    const token = await CollectibleToken.findOne({ _id: tokenId, collectible: req.params.id, owner: req.user._id, isListed: false });
    if (!token) throw new AppError("Token not found or is listed for sale", 404);

    const collectible = await Collectible.findById(req.params.id);
    token.transferHistory.push({ from: req.user._id, to: recipientId, price: 0 });
    token.owner = recipientId;
    await token.save();

    const notif = await Notification.create({
      recipient: recipientId,
      sender:    req.user._id,
      type:      "gift",
      title:     `${req.user.displayName} gifted you a collectible! 🎁`,
      body:      `You received "${collectible?.name}"${message ? `: "${message}"` : ""}`,
      image:     collectible?.imageUrl,
    });
    emitToUser(recipientId, "notification", notif);

    res.json({ success: true, message: "Gifted successfully!" });
  } catch (err) { next(err); }
});

// ─── GET /leaderboard ── top collectors ───────────────────────────────────────
router.get("/leaderboard/top", async (req, res, next) => {
  try {
    const topCollectors = await CollectibleToken.aggregate([
      { $lookup: { from: "collectibles", localField: "collectible", foreignField: "_id", as: "c" } },
      { $unwind: "$c" },
      { $group: {
          _id:            "$owner",
          totalItems:     { $sum: 1 },
          legendaryCount: { $sum: { $cond: [{ $eq: ["$c.rarity","legendary"] }, 1, 0] } },
          epicCount:      { $sum: { $cond: [{ $eq: ["$c.rarity","epic"] },      1, 0] } },
          rareCount:      { $sum: { $cond: [{ $eq: ["$c.rarity","rare"] },      1, 0] } },
          estimatedValue: { $sum: "$c.floorPrice" },
      }},
      { $addFields: {
          score: { $add: [
            { $multiply: ["$legendaryCount", 100] },
            { $multiply: ["$epicCount",      25]  },
            { $multiply: ["$rareCount",      5]   },
            "$totalItems",
          ]},
      }},
      { $sort: { score: -1 } },
      { $limit: 50 },
      { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "user",
          pipeline: [{ $project: { displayName:1, username:1, avatar:1, isVerified:1, level:1 } }] } },
      { $unwind: "$user" },
    ]);

    res.json({ success: true, leaderboard: topCollectors.map((c, i) => ({ ...c, rank: i + 1 })) });
  } catch (err) { next(err); }
});

module.exports = { router, Collectible, CollectibleToken };
