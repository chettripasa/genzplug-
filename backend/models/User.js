/**
 * GenZPlug — User Model
 */

const mongoose = require("mongoose");
const bcrypt   = require("bcryptjs");

const badgeSchema = new mongoose.Schema({
  id:        { type: String, required: true },
  name:      { type: String, required: true },
  icon:      { type: String, required: true },
  earnedAt:  { type: Date, default: Date.now },
}, { _id: false });

const socialLinkSchema = new mongoose.Schema({
  platform: { type: String },
  url:      { type: String },
}, { _id: false });

const userSchema = new mongoose.Schema({
  // Core identity
  username:    { type: String, required: true, unique: true, lowercase: true, trim: true, minlength: 3, maxlength: 30, match: /^[a-z0-9_]+$/ },
  email:       { type: String, required: true, unique: true, lowercase: true, trim: true },
  password:    { type: String, minlength: 8, select: false },
  displayName: { type: String, required: true, trim: true, maxlength: 50 },

  // Profile
  avatar:      { type: String, default: null },
  banner:      { type: String, default: null },
  bio:         { type: String, maxlength: 300, default: "" },
  location:    { type: String, maxlength: 100 },
  website:     { type: String, maxlength: 200 },
  socialLinks: [socialLinkSchema],

  // Auth
  googleId:    { type: String, sparse: true },
  appleId:     { type: String, sparse: true },
  isVerified:  { type: Boolean, default: false },
  verifyToken: { type: String, select: false },
  resetToken:  { type: String, select: false },
  resetExpire: { type: Date,   select: false },
  refreshTokens: [{ type: String, select: false }],

  // Status & role
  role:        { type: String, enum: ["user","creator","moderator","admin"], default: "user" },
  isCreator:   { type: Boolean, default: false },
  isBanned:    { type: Boolean, default: false },
  banReason:   { type: String },
  isOnline:    { type: Boolean, default: false },
  lastSeen:    { type: Date, default: Date.now },

  // Gamification
  level:       { type: Number, default: 1, min: 1 },
  xp:          { type: Number, default: 0, min: 0 },
  badges:      [badgeSchema],

  // Social graph
  followers:   [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  following:   [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  blockedUsers:[{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],

  // Creator stats (denormalized for perf)
  stats: {
    totalPosts:    { type: Number, default: 0 },
    totalViews:    { type: Number, default: 0 },
    totalLikes:    { type: Number, default: 0 },
    totalEarnings: { type: Number, default: 0 },
  },

  // Privacy
  privacy: {
    profilePublic:   { type: Boolean, default: true },
    showOnlineStatus:{ type: Boolean, default: true },
    allowDMs:        { type: String, enum: ["everyone","following","none"], default: "everyone" },
  },

  // Preferences
  preferences: {
    theme:           { type: String, enum: ["dark","light","auto"], default: "dark" },
    notifications:   { type: Object, default: {} },
    emailDigest:     { type: Boolean, default: true },
  },
}, {
  timestamps: true,
  toJSON:  { virtuals: true },
  toObject:{ virtuals: true },
});

// ─── Virtuals ────────────────────────────────────────────────────────────────
userSchema.virtual("followerCount").get(function () {
  return this.followers?.length ?? 0;
});
userSchema.virtual("followingCount").get(function () {
  return this.following?.length ?? 0;
});

// ─── Indexes ─────────────────────────────────────────────────────────────────
userSchema.index({ username: 1 });
userSchema.index({ email: 1 });
userSchema.index({ createdAt: -1 });
userSchema.index({ "stats.totalFollowers": -1 });
userSchema.index({ username: "text", displayName: "text", bio: "text" });

// ─── Hooks ───────────────────────────────────────────────────────────────────
userSchema.pre("save", async function (next) {
  if (!this.isModified("password") || !this.password) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// ─── Methods ─────────────────────────────────────────────────────────────────
userSchema.methods.comparePassword = async function (plain) {
  return bcrypt.compare(plain, this.password);
};

userSchema.methods.addXP = async function (amount) {
  this.xp += amount;
  const newLevel = Math.floor(Math.sqrt(this.xp / 100)) + 1;
  if (newLevel > this.level) {
    this.level = newLevel;
    // Return levelup event so caller can emit to client
    await this.save();
    return { leveledUp: true, level: newLevel };
  }
  await this.save();
  return { leveledUp: false };
};

userSchema.methods.isFollowing = function (userId) {
  return this.following.some(id => id.toString() === userId.toString());
};

module.exports = mongoose.model("User", userSchema);
