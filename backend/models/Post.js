/**
 * GenZPlug — Post / Comment / Like Models
 */

const mongoose = require("mongoose");

// ─── Comment ─────────────────────────────────────────────────────────────────
const commentSchema = new mongoose.Schema({
  post:     { type: mongoose.Schema.Types.ObjectId, ref: "Post", required: true },
  author:   { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  content:  { type: String, required: true, maxlength: 2000 },
  parent:   { type: mongoose.Schema.Types.ObjectId, ref: "Comment", default: null },
  likes:    [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  isEdited: { type: Boolean, default: false },
  isHidden: { type: Boolean, default: false },
}, { timestamps: true });

commentSchema.index({ post: 1, createdAt: -1 });
commentSchema.index({ author: 1 });

const Comment = mongoose.model("Comment", commentSchema);

// ─── Post ─────────────────────────────────────────────────────────────────────
const mediaSchema = new mongoose.Schema({
  type:     { type: String, enum: ["image","video","gif"], required: true },
  url:      { type: String, required: true },
  thumbnail:{ type: String },
  width:    { type: Number },
  height:   { type: Number },
  duration: { type: Number }, // seconds (video)
  size:     { type: Number }, // bytes
}, { _id: false });

const postSchema = new mongoose.Schema({
  author:    { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  content:   { type: String, maxlength: 5000, default: "" },
  media:     [mediaSchema],
  tags:      [{ type: String, maxlength: 50 }],
  mentions:  [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],

  // Engagement
  likes:     [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  saves:     [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  shares:    { type: Number, default: 0 },
  views:     { type: Number, default: 0 },
  commentCount: { type: Number, default: 0 },

  // Visibility
  visibility: { type: String, enum: ["public","followers","private"], default: "public" },
  server:    { type: mongoose.Schema.Types.ObjectId, ref: "Server", default: null },
  channel:   { type: String, default: null },

  // Moderation
  isHidden:  { type: Boolean, default: false },
  reportCount:{ type: Number, default: 0 },

  // Algorithm score (updated periodically)
  score:     { type: Number, default: 0 },
  isPinned:  { type: Boolean, default: false },
  isSponsored:{ type: Boolean, default: false },
}, {
  timestamps: true,
  toJSON:  { virtuals: true },
  toObject:{ virtuals: true },
});

// ─── Indexes ─────────────────────────────────────────────────────────────────
postSchema.index({ author: 1, createdAt: -1 });
postSchema.index({ createdAt: -1 });
postSchema.index({ score: -1 });
postSchema.index({ tags: 1 });
postSchema.index({ server: 1, channel: 1, createdAt: -1 });
postSchema.index({ content: "text", tags: "text" });

// ─── Virtuals ─────────────────────────────────────────────────────────────────
postSchema.virtual("likeCount").get(function () { return this.likes?.length ?? 0; });
postSchema.virtual("saveCount").get(function () { return this.saves?.length ?? 0; });

// ─── Static: update algorithm score ──────────────────────────────────────────
postSchema.statics.refreshScore = async function (postId) {
  const post = await this.findById(postId);
  if (!post) return;

  const ageHours   = (Date.now() - post.createdAt) / 3_600_000;
  const engagement = post.likes.length * 1 + post.commentCount * 2 + post.shares * 3 + post.views * 0.1;
  const decay      = Math.pow(ageHours + 2, 1.5);
  post.score       = engagement / decay;
  return post.save();
};

const Post    = mongoose.model("Post", postSchema);

// ─── Report ───────────────────────────────────────────────────────────────────
const reportSchema = new mongoose.Schema({
  reporter:  { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  target:    { type: mongoose.Schema.Types.ObjectId, required: true },
  targetType:{ type: String, enum: ["post","comment","user","server","message"], required: true },
  reason:    { type: String, required: true, enum: ["spam","harassment","nsfw","hate","misinformation","other"] },
  details:   { type: String, maxlength: 1000 },
  status:    { type: String, enum: ["pending","reviewed","actioned","dismissed"], default: "pending" },
  reviewedBy:{ type: mongoose.Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });

const Report = mongoose.model("Report", reportSchema);

module.exports = { Post, Comment, Report };
