/**
 * GenZPlug — Notification + WatchParty Models
 */

const mongoose = require("mongoose");

// ─── Notification ─────────────────────────────────────────────────────────────
const notificationSchema = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  sender:    { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  type:      {
    type: String,
    required: true,
    enum: [
      "like","comment","mention","follow","reply",
      "server_invite","watch_invite","game_invite",
      "tip","subscription","purchase","sale",
      "system","achievement","level_up","badge",
    ],
  },
  title:     { type: String, maxlength: 200 },
  body:      { type: String, maxlength: 500 },
  link:      { type: String },  // deep link
  image:     { type: String },
  data:      { type: mongoose.Schema.Types.Mixed }, // extra payload

  read:      { type: Boolean, default: false },
  readAt:    { type: Date },
  pushed:    { type: Boolean, default: false }, // web-push sent
}, { timestamps: true });

notificationSchema.index({ recipient: 1, read: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 }); // TTL: 90 days

// ─── Watch Party ──────────────────────────────────────────────────────────────
const watchPartySchema = new mongoose.Schema({
  host:      { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  server:    { type: mongoose.Schema.Types.ObjectId, ref: "Server" },
  title:     { type: String, required: true, maxlength: 200 },
  description: { type: String, maxlength: 1000 },

  // Video source
  videoType: { type: String, enum: ["youtube","upload","external"], required: true },
  videoUrl:  { type: String, required: true },
  videoId:   { type: String }, // YouTube video ID

  // State
  status:    { type: String, enum: ["waiting","live","ended"], default: "waiting" },
  isPublic:  { type: Boolean, default: true },
  inviteCode:{ type: String },
  maxViewers:{ type: Number, default: 500 },

  // Sync state (ephemeral, also kept in Redis)
  playback: {
    isPlaying: { type: Boolean, default: false },
    position:  { type: Number, default: 0 },     // seconds
    updatedAt: { type: Date, default: Date.now },
  },

  // Participants
  viewers:   [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  viewerCount: { type: Number, default: 0 },
  peakViewers: { type: Number, default: 0 },

  // Reactions log (last 100)
  reactions: [{
    user:   { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    emoji:  { type: String },
    at:     { type: Date, default: Date.now },
  }],

  startedAt: { type: Date },
  endedAt:   { type: Date },
}, { timestamps: true });

watchPartySchema.index({ status: 1, isPublic: 1 });
watchPartySchema.index({ host: 1 });
watchPartySchema.index({ inviteCode: 1 }, { sparse: true });

// ─── Game Session ─────────────────────────────────────────────────────────────
const gameSessionSchema = new mongoose.Schema({
  game:      { type: String, required: true }, // game slug
  host:      { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  players:   [{
    user:   { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    score:  { type: Number, default: 0 },
    rank:   { type: Number },
    ready:  { type: Boolean, default: false },
  }],
  maxPlayers:{ type: Number, default: 8 },
  status:    { type: String, enum: ["lobby","active","finished"], default: "lobby" },
  isPublic:  { type: Boolean, default: true },
  inviteCode:{ type: String },
  gameState: { type: mongoose.Schema.Types.Mixed }, // game-specific JSON state
  startedAt: { type: Date },
  endedAt:   { type: Date },
  xpAwarded: { type: Boolean, default: false },
}, { timestamps: true });

gameSessionSchema.index({ game: 1, status: 1 });

// ─── Leaderboard ──────────────────────────────────────────────────────────────
const leaderboardEntrySchema = new mongoose.Schema({
  user:      { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  game:      { type: String, required: true },
  score:     { type: Number, default: 0 },
  wins:      { type: Number, default: 0 },
  losses:    { type: Number, default: 0 },
  rank:      { type: Number },
  season:    { type: String, default: "2025-S1" },
}, { timestamps: true });

leaderboardEntrySchema.index({ game: 1, score: -1 });
leaderboardEntrySchema.index({ user: 1, game: 1, season: 1 }, { unique: true });

const Notification   = mongoose.model("Notification", notificationSchema);
const WatchParty     = mongoose.model("WatchParty", watchPartySchema);
const GameSession    = mongoose.model("GameSession", gameSessionSchema);
const LeaderboardEntry = mongoose.model("LeaderboardEntry", leaderboardEntrySchema);

module.exports = { Notification, WatchParty, GameSession, LeaderboardEntry };
