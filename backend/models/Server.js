/**
 * GenZPlug — Server / Channel / Message Models
 */

const mongoose = require("mongoose");

// ─── Role ─────────────────────────────────────────────────────────────────────
const roleSchema = new mongoose.Schema({
  name:        { type: String, required: true },
  color:       { type: String, default: "#a855f7" },
  position:    { type: Number, default: 0 },
  permissions: {
    manageServer:   { type: Boolean, default: false },
    manageRoles:    { type: Boolean, default: false },
    manageChannels: { type: Boolean, default: false },
    kickMembers:    { type: Boolean, default: false },
    banMembers:     { type: Boolean, default: false },
    sendMessages:   { type: Boolean, default: true },
    readMessages:   { type: Boolean, default: true },
    attachFiles:    { type: Boolean, default: true },
    mentionAll:     { type: Boolean, default: false },
    manageMessages: { type: Boolean, default: false },
    connectVoice:   { type: Boolean, default: true },
    speakVoice:     { type: Boolean, default: true },
  },
}, { _id: true });

// ─── Channel ─────────────────────────────────────────────────────────────────
const channelSchema = new mongoose.Schema({
  server:      { type: mongoose.Schema.Types.ObjectId, ref: "Server", required: true },
  name:        { type: String, required: true, maxlength: 100 },
  type:        { type: String, enum: ["text","voice","video","announcement"], default: "text" },
  topic:       { type: String, maxlength: 500 },
  position:    { type: Number, default: 0 },
  category:    { type: String, maxlength: 100 },
  isPrivate:   { type: Boolean, default: false },
  allowedRoles:[{ type: mongoose.Schema.Types.ObjectId }],
  slowMode:    { type: Number, default: 0 }, // seconds between messages
  isArchived:  { type: Boolean, default: false },
  lastMessage: {
    content:   String,
    author:    { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    at:        Date,
  },
}, { timestamps: true });

channelSchema.index({ server: 1, position: 1 });

// ─── Server ───────────────────────────────────────────────────────────────────
const memberSchema = new mongoose.Schema({
  user:       { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  roles:      [{ type: mongoose.Schema.Types.ObjectId }],
  nickname:   { type: String, maxlength: 50 },
  joinedAt:   { type: Date, default: Date.now },
  isMuted:    { type: Boolean, default: false },
  isBanned:   { type: Boolean, default: false },
  banReason:  { type: String },
}, { _id: false });

const serverSchema = new mongoose.Schema({
  name:        { type: String, required: true, maxlength: 100 },
  description: { type: String, maxlength: 1000 },
  icon:        { type: String },
  banner:      { type: String },
  owner:       { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  category:    { type: String, enum: ["Gaming","Creative","Tech","Music","Entertainment","Sports","Education","Other"], default: "Other" },
  tags:        [{ type: String, maxlength: 30 }],
  isPublic:    { type: Boolean, default: true },
  isVerified:  { type: Boolean, default: false },
  inviteCode:  { type: String, unique: true },
  members:     [memberSchema],
  roles:       [roleSchema],
  memberCount: { type: Number, default: 1 },
  onlineCount: { type: Number, default: 0 },
  // Discoverability
  boosts:      { type: Number, default: 0 },
  score:       { type: Number, default: 0 },
  // Moderation
  bannedWords: [{ type: String }],
  verificationLevel: { type: String, enum: ["none","low","medium","high"], default: "low" },
}, {
  timestamps: true,
  toJSON: { virtuals: true },
});

serverSchema.index({ name: "text", description: "text", tags: "text" });
serverSchema.index({ score: -1 });
serverSchema.index({ category: 1, score: -1 });
serverSchema.index({ inviteCode: 1 });

// Auto-generate invite code
serverSchema.pre("save", function (next) {
  if (!this.inviteCode) {
    this.inviteCode = Math.random().toString(36).slice(2, 10).toUpperCase();
  }
  next();
});

// ─── Message ──────────────────────────────────────────────────────────────────
const reactionSchema = new mongoose.Schema({
  emoji:   { type: String, required: true },
  users:   [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
}, { _id: false });

const messageSchema = new mongoose.Schema({
  channel:   { type: mongoose.Schema.Types.ObjectId, ref: "Channel", required: true },
  server:    { type: mongoose.Schema.Types.ObjectId, ref: "Server", required: true },
  author:    { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  content:   { type: String, maxlength: 4000 },
  attachments:[{
    url:    { type: String },
    type:   { type: String, enum: ["image","video","file","audio"] },
    name:   { type: String },
    size:   { type: Number },
  }],
  reactions: [reactionSchema],
  replyTo:   { type: mongoose.Schema.Types.ObjectId, ref: "Message", default: null },
  mentions:  [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  isEdited:  { type: Boolean, default: false },
  isDeleted: { type: Boolean, default: false },
  isPinned:  { type: Boolean, default: false },
  system:    { type: Boolean, default: false }, // system messages (join, leave, etc.)
}, { timestamps: true });

messageSchema.index({ channel: 1, createdAt: -1 });
messageSchema.index({ server: 1, author: 1 });

// ─── DM / Direct Message ──────────────────────────────────────────────────────
const directMessageSchema = new mongoose.Schema({
  // Sorted participant IDs so "A,B" === "B,A"
  participants: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  messages: [{
    sender:     { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    content:    { type: String, maxlength: 4000 },
    attachments:[{ url: String, type: String, name: String }],
    reactions:  [reactionSchema],
    isEdited:   { type: Boolean, default: false },
    isDeleted:  { type: Boolean, default: false },
    readBy:     [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    createdAt:  { type: Date, default: Date.now },
  }],
  lastMessage: {
    content: String,
    sender:  { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    at:      Date,
  },
  isGroup:    { type: Boolean, default: false },
  groupName:  { type: String, maxlength: 100 },
  groupIcon:  { type: String },
}, { timestamps: true });

directMessageSchema.index({ participants: 1 });
directMessageSchema.index({ "lastMessage.at": -1 });

const Server        = mongoose.model("Server", serverSchema);
const Channel       = mongoose.model("Channel", channelSchema);
const Message       = mongoose.model("Message", messageSchema);
const DirectMessage = mongoose.model("DirectMessage", directMessageSchema);

module.exports = { Server, Channel, Message, DirectMessage };
