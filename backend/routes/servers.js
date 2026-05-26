/**
 * GenZPlug — Servers Routes
 * GET  /api/servers                    - list/discover servers
 * GET  /api/servers/me                 - joined servers
 * GET  /api/servers/:id                - server detail
 * POST /api/servers                    - create server
 * PUT  /api/servers/:id                - update server
 * DELETE /api/servers/:id              - delete server
 * POST /api/servers/join/:inviteCode   - join by invite
 * POST /api/servers/:id/leave          - leave server
 * POST /api/servers/:id/kick/:userId   - kick member
 * POST /api/servers/:id/ban/:userId    - ban member
 * GET  /api/servers/:id/channels       - get channels
 * POST /api/servers/:id/channels       - create channel
 * PUT  /api/servers/:id/channels/:cid  - update channel
 * DELETE /api/servers/:id/channels/:cid
 * GET  /api/servers/:id/channels/:cid/messages  - get messages
 * POST /api/servers/:id/channels/:cid/messages  - send message
 * DELETE /api/servers/:id/channels/:cid/messages/:mid
 * POST /api/servers/:id/roles          - create role
 * PUT  /api/servers/:id/members/:uid/roles - assign roles
 * GET  /api/servers/:id/members        - list members
 */

const router = require("express").Router();
const { body } = require("express-validator");
const { Server, Channel, Message } = require("../models/Server");
const { Notification } = require("../models/Notification");
const User   = require("../models/User");
const { AppError }  = require("../middleware/errorHandler");
const { emitToUser } = require("../socket");

// ─── Helper: check membership & permission ────────────────────────────────────
const getMember = (server, userId) =>
  server.members.find(m => m.user.toString() === userId.toString() && !m.isBanned);

const hasPermission = (server, userId, perm) => {
  if (server.owner.toString() === userId.toString()) return true;
  const member = getMember(server, userId);
  if (!member) return false;
  for (const roleId of member.roles) {
    const role = server.roles.find(r => r._id.toString() === roleId.toString());
    if (role?.permissions?.[perm]) return true;
  }
  return false;
};

// ─── GET / (discover) ─────────────────────────────────────────────────────────
router.get("/", async (req, res, next) => {
  try {
    const { q, category, sort = "-score", page = 1, limit = 20 } = req.query;
    const filter = { isPublic: true };
    if (q)        filter.$text = { $search: q };
    if (category) filter.category = category;

    const servers = await Server.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(+limit)
      .populate("owner", "displayName username avatar")
      .select("-members -bannedWords");

    const total = await Server.countDocuments(filter);
    res.json({ success: true, servers, total, page: +page });
  } catch (err) { next(err); }
});

// ─── GET /me ──────────────────────────────────────────────────────────────────
router.get("/me", async (req, res, next) => {
  try {
    const servers = await Server.find({ "members.user": req.user._id, "members.isBanned": false })
      .populate("owner", "displayName username avatar")
      .select("-members -bannedWords")
      .sort({ "lastMessage.at": -1 });
    res.json({ success: true, servers });
  } catch (err) { next(err); }
});

// ─── GET /:id ─────────────────────────────────────────────────────────────────
router.get("/:id", async (req, res, next) => {
  try {
    const server = await Server.findById(req.params.id)
      .populate("owner", "displayName username avatar isVerified")
      .populate("members.user", "displayName username avatar isOnline lastSeen level");
    if (!server) throw new AppError("Server not found", 404);

    const isMember = !!getMember(server, req.user._id);
    if (!server.isPublic && !isMember) throw new AppError("This server is private", 403);

    res.json({ success: true, server, isMember });
  } catch (err) { next(err); }
});

// ─── POST / (create) ──────────────────────────────────────────────────────────
router.post("/", [
  body("name").trim().isLength({ min: 2, max: 100 }).withMessage("Server name: 2-100 characters"),
  body("category").isIn(["Gaming","Creative","Tech","Music","Entertainment","Sports","Education","Other"]),
], async (req, res, next) => {
  try {
    const { name, description, icon, banner, category, tags, isPublic } = req.body;

    const server = await Server.create({
      name, description, icon, banner, category,
      tags:     tags || [],
      isPublic: isPublic !== false,
      owner:    req.user._id,
      members:  [{ user: req.user._id, roles: [] }],
      roles: [
        {
          name: "@everyone",
          color: "#a855f7",
          position: 0,
          permissions: { sendMessages: true, readMessages: true, attachFiles: true, connectVoice: true, speakVoice: true },
        },
        {
          name: "Admin",
          color: "#f43f5e",
          position: 100,
          permissions: { manageServer: true, manageRoles: true, manageChannels: true, kickMembers: true, banMembers: true, sendMessages: true, readMessages: true, attachFiles: true, mentionAll: true, manageMessages: true, connectVoice: true, speakVoice: true },
        },
      ],
    });

    // Create default channels
    await Channel.insertMany([
      { server: server._id, name: "general",       type: "text",  position: 0, category: "Text Channels" },
      { server: server._id, name: "announcements", type: "announcement", position: 1, category: "Text Channels" },
      { server: server._id, name: "general-voice", type: "voice", position: 2, category: "Voice Channels" },
    ]);

    await server.populate("owner", "displayName username avatar");
    res.status(201).json({ success: true, server });
  } catch (err) { next(err); }
});

// ─── PUT /:id ─────────────────────────────────────────────────────────────────
router.put("/:id", async (req, res, next) => {
  try {
    const server = await Server.findById(req.params.id);
    if (!server) throw new AppError("Server not found", 404);
    if (!hasPermission(server, req.user._id, "manageServer")) throw new AppError("No permission", 403);

    const allowed = ["name","description","icon","banner","category","tags","isPublic","bannedWords","verificationLevel"];
    allowed.forEach(f => { if (req.body[f] !== undefined) server[f] = req.body[f]; });
    await server.save();
    res.json({ success: true, server });
  } catch (err) { next(err); }
});

// ─── DELETE /:id ──────────────────────────────────────────────────────────────
router.delete("/:id", async (req, res, next) => {
  try {
    const server = await Server.findById(req.params.id);
    if (!server) throw new AppError("Server not found", 404);
    if (server.owner.toString() !== req.user._id.toString() && req.user.role !== "admin") {
      throw new AppError("Only the server owner can delete it", 403);
    }
    await Promise.all([
      server.deleteOne(),
      Channel.deleteMany({ server: server._id }),
      Message.deleteMany({ server: server._id }),
    ]);
    res.json({ success: true, message: "Server deleted" });
  } catch (err) { next(err); }
});

// ─── POST /join/:inviteCode ───────────────────────────────────────────────────
router.post("/join/:inviteCode", async (req, res, next) => {
  try {
    const server = await Server.findOne({ inviteCode: req.params.inviteCode.toUpperCase() });
    if (!server) throw new AppError("Invalid invite code", 404);

    const isMember = getMember(server, req.user._id);
    if (isMember) return res.json({ success: true, message: "Already a member", server });

    const banned = server.members.find(m => m.user.toString() === req.user._id.toString() && m.isBanned);
    if (banned) throw new AppError("You are banned from this server", 403);

    server.members.push({ user: req.user._id, roles: [] });
    server.memberCount++;
    await server.save();

    // Notify server owner
    const notif = await Notification.create({
      recipient: server.owner,
      sender:    req.user._id,
      type:      "server_invite",
      title:     `${req.user.displayName} joined ${server.name}`,
    });
    emitToUser(server.owner.toString(), "notification", notif);

    res.json({ success: true, server });
  } catch (err) { next(err); }
});

// ─── POST /:id/leave ──────────────────────────────────────────────────────────
router.post("/:id/leave", async (req, res, next) => {
  try {
    const server = await Server.findById(req.params.id);
    if (!server) throw new AppError("Server not found", 404);
    if (server.owner.toString() === req.user._id.toString()) throw new AppError("Owner cannot leave. Transfer ownership or delete server.", 400);

    server.members  = server.members.filter(m => m.user.toString() !== req.user._id.toString());
    server.memberCount = Math.max(0, server.memberCount - 1);
    await server.save();
    res.json({ success: true, message: "Left server" });
  } catch (err) { next(err); }
});

// ─── GET /:id/members ─────────────────────────────────────────────────────────
router.get("/:id/members", async (req, res, next) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const server = await Server.findById(req.params.id)
      .populate({ path: "members.user", select: "displayName username avatar isOnline lastSeen level badges" });
    if (!server) throw new AppError("Server not found", 404);

    const members = server.members.filter(m => !m.isBanned).slice((page - 1) * limit, page * limit);
    res.json({ success: true, members, total: server.memberCount, page: +page });
  } catch (err) { next(err); }
});

// ─── POST /:id/kick/:userId ───────────────────────────────────────────────────
router.post("/:id/kick/:userId", async (req, res, next) => {
  try {
    const server = await Server.findById(req.params.id);
    if (!server) throw new AppError("Server not found", 404);
    if (!hasPermission(server, req.user._id, "kickMembers")) throw new AppError("No permission", 403);
    if (req.params.userId === server.owner.toString()) throw new AppError("Cannot kick the owner", 400);

    server.members = server.members.filter(m => m.user.toString() !== req.params.userId);
    server.memberCount = Math.max(0, server.memberCount - 1);
    await server.save();

    emitToUser(req.params.userId, "server:kicked", { serverId: server._id, serverName: server.name });
    res.json({ success: true, message: "Member kicked" });
  } catch (err) { next(err); }
});

// ─── POST /:id/ban/:userId ────────────────────────────────────────────────────
router.post("/:id/ban/:userId", async (req, res, next) => {
  try {
    const server = await Server.findById(req.params.id);
    if (!server) throw new AppError("Server not found", 404);
    if (!hasPermission(server, req.user._id, "banMembers")) throw new AppError("No permission", 403);

    const member = server.members.find(m => m.user.toString() === req.params.userId);
    if (member) {
      member.isBanned  = true;
      member.banReason = req.body.reason || "Banned by moderator";
    } else {
      server.members.push({ user: req.params.userId, isBanned: true, banReason: req.body.reason });
    }
    server.memberCount = Math.max(0, server.members.filter(m => !m.isBanned).length);
    await server.save();

    emitToUser(req.params.userId, "server:banned", { serverId: server._id, serverName: server.name, reason: req.body.reason });
    res.json({ success: true, message: "Member banned" });
  } catch (err) { next(err); }
});

// ─── GET /:id/channels ────────────────────────────────────────────────────────
router.get("/:id/channels", async (req, res, next) => {
  try {
    const server = await Server.findById(req.params.id);
    if (!server) throw new AppError("Server not found", 404);
    const isMember = getMember(server, req.user._id);
    if (!server.isPublic && !isMember) throw new AppError("Not a member", 403);

    const channels = await Channel.find({ server: req.params.id, isArchived: false }).sort({ position: 1 });
    // Group by category
    const grouped = channels.reduce((acc, ch) => {
      const cat = ch.category || "General";
      if (!acc[cat]) acc[cat] = [];
      acc[cat].push(ch);
      return acc;
    }, {});
    res.json({ success: true, channels, grouped });
  } catch (err) { next(err); }
});

// ─── POST /:id/channels ───────────────────────────────────────────────────────
router.post("/:id/channels", [
  body("name").trim().isLength({ min: 1, max: 100 }).matches(/^[a-z0-9-_]+$/i).withMessage("Channel name: alphanumeric/dashes only"),
  body("type").isIn(["text","voice","video","announcement"]),
], async (req, res, next) => {
  try {
    const server = await Server.findById(req.params.id);
    if (!server) throw new AppError("Server not found", 404);
    if (!hasPermission(server, req.user._id, "manageChannels")) throw new AppError("No permission", 403);

    const count   = await Channel.countDocuments({ server: req.params.id });
    const channel = await Channel.create({
      server:   req.params.id,
      name:     req.body.name.toLowerCase().replace(/\s+/g, "-"),
      type:     req.body.type,
      topic:    req.body.topic,
      category: req.body.category,
      position: count,
      isPrivate:req.body.isPrivate || false,
    });
    res.status(201).json({ success: true, channel });
  } catch (err) { next(err); }
});

// ─── GET /:id/channels/:cid/messages ─────────────────────────────────────────
router.get("/:id/channels/:cid/messages", async (req, res, next) => {
  try {
    const { before, limit = 50 } = req.query;
    const server  = await Server.findById(req.params.id);
    if (!server) throw new AppError("Server not found", 404);
    const isMember = getMember(server, req.user._id);
    if (!server.isPublic && !isMember) throw new AppError("Not a member", 403);

    const filter = { channel: req.params.cid, isDeleted: false };
    if (before) filter.createdAt = { $lt: new Date(before) };

    const messages = await Message.find(filter)
      .sort({ createdAt: -1 })
      .limit(+limit)
      .populate("author", "displayName username avatar level isVerified badges")
      .populate("replyTo", "content author");

    res.json({ success: true, messages: messages.reverse() });
  } catch (err) { next(err); }
});

// ─── POST /:id/channels/:cid/messages ────────────────────────────────────────
router.post("/:id/channels/:cid/messages", [
  body("content").optional().isLength({ max: 4000 }),
], async (req, res, next) => {
  try {
    const [server, channel] = await Promise.all([
      Server.findById(req.params.id),
      Channel.findById(req.params.cid),
    ]);
    if (!server || !channel) throw new AppError("Server or channel not found", 404);

    const isMember = getMember(server, req.user._id);
    if (!isMember) throw new AppError("Not a member of this server", 403);
    if (!hasPermission(server, req.user._id, "sendMessages")) throw new AppError("No permission to send messages", 403);
    if (!req.body.content && !req.body.attachments?.length) throw new AppError("Message cannot be empty", 400);

    // Slow mode check
    if (channel.slowMode > 0) {
      const lastMsg = await Message.findOne({ channel: channel._id, author: req.user._id }).sort({ createdAt: -1 });
      if (lastMsg && Date.now() - lastMsg.createdAt < channel.slowMode * 1000) {
        const wait = Math.ceil((channel.slowMode * 1000 - (Date.now() - lastMsg.createdAt)) / 1000);
        throw new AppError(`Slow mode: wait ${wait}s`, 429);
      }
    }

    const message = await Message.create({
      channel:     channel._id,
      server:      server._id,
      author:      req.user._id,
      content:     req.body.content?.trim(),
      attachments: req.body.attachments || [],
      replyTo:     req.body.replyTo || null,
      mentions:    req.body.mentions || [],
    });

    await Channel.findByIdAndUpdate(channel._id, {
      lastMessage: { content: message.content?.slice(0, 100), author: req.user._id, at: new Date() },
    });

    await message.populate("author", "displayName username avatar level isVerified badges");

    // Broadcast to channel room via Socket.io
    const { io } = require("../socket");
    if (io) io.to(`channel:${channel._id}`).emit("channel:message", message);

    // Notify mentions
    if (message.mentions?.length) {
      const notifs = message.mentions.map(uid => ({
        recipient: uid,
        sender:    req.user._id,
        type:      "mention",
        title:     `${req.user.displayName} mentioned you in #${channel.name}`,
        body:      message.content?.slice(0, 100),
        link:      `/servers/${server._id}/channels/${channel._id}`,
      }));
      const saved = await Notification.insertMany(notifs);
      saved.forEach(n => emitToUser(n.recipient.toString(), "notification", n));
    }

    res.status(201).json({ success: true, message });
  } catch (err) { next(err); }
});

// ─── DELETE /:id/channels/:cid/messages/:mid ─────────────────────────────────
router.delete("/:id/channels/:cid/messages/:mid", async (req, res, next) => {
  try {
    const [server, message] = await Promise.all([
      Server.findById(req.params.id),
      Message.findById(req.params.mid),
    ]);
    if (!server || !message) throw new AppError("Not found", 404);

    const isAuthor = message.author.toString() === req.user._id.toString();
    const canManage = hasPermission(server, req.user._id, "manageMessages");
    if (!isAuthor && !canManage) throw new AppError("No permission", 403);

    message.isDeleted = true;
    message.content   = "[Message deleted]";
    await message.save();

    const { io } = require("../socket");
    if (io) io.to(`channel:${message.channel}`).emit("channel:message_deleted", { messageId: message._id });

    res.json({ success: true, message: "Message deleted" });
  } catch (err) { next(err); }
});

// ─── POST /:id/roles ──────────────────────────────────────────────────────────
router.post("/:id/roles", async (req, res, next) => {
  try {
    const server = await Server.findById(req.params.id);
    if (!server) throw new AppError("Server not found", 404);
    if (!hasPermission(server, req.user._id, "manageRoles")) throw new AppError("No permission", 403);

    server.roles.push({
      name:        req.body.name,
      color:       req.body.color || "#a855f7",
      position:    server.roles.length,
      permissions: req.body.permissions || {},
    });
    await server.save();
    res.status(201).json({ success: true, roles: server.roles });
  } catch (err) { next(err); }
});

// ─── PUT /:id/members/:uid/roles ──────────────────────────────────────────────
router.put("/:id/members/:uid/roles", async (req, res, next) => {
  try {
    const server = await Server.findById(req.params.id);
    if (!server) throw new AppError("Server not found", 404);
    if (!hasPermission(server, req.user._id, "manageRoles")) throw new AppError("No permission", 403);

    const member = getMember(server, req.params.uid);
    if (!member) throw new AppError("Member not found", 404);

    member.roles = req.body.roleIds || [];
    await server.save();
    res.json({ success: true, member });
  } catch (err) { next(err); }
});

module.exports = router;
