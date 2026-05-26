/**
 * GenZPlug — Socket.io Real-time Engine
 *
 * Namespaces:
 *   /          - global (presence, notifications, DMs)
 *   /servers   - server channels (messages, voice state)
 *   /watch     - watch party sync
 *   /games     - game sessions
 */

const { Server: IOServer } = require("socket.io");
const { verifySocketToken } = require("../middleware/auth");
const { DirectMessage } = require("../models/Server");
const { Notification, WatchParty, GameSession } = require("../models/Notification");
const User = require("../models/User");

let io;

// Map: userId → Set of socket IDs
const onlineUsers = new Map();

// ─── Helper: emit to a specific user across all their sockets ─────────────────
const emitToUser = (userId, event, data) => {
  const sockets = onlineUsers.get(userId.toString());
  if (sockets && io) {
    sockets.forEach(socketId => io.to(socketId).emit(event, data));
  }
};

// ─── Helper: track online state ───────────────────────────────────────────────
const setUserOnline = async (userId, socketId, online) => {
  const uid = userId.toString();
  if (online) {
    if (!onlineUsers.has(uid)) onlineUsers.set(uid, new Set());
    onlineUsers.get(uid).add(socketId);
  } else {
    const sockets = onlineUsers.get(uid);
    if (sockets) {
      sockets.delete(socketId);
      if (sockets.size === 0) {
        onlineUsers.delete(uid);
        await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen: new Date() });
      }
      return sockets.size > 0; // still has other connections
    }
  }
  return true;
};

// ─── Auth middleware for all namespaces ───────────────────────────────────────
const socketAuth = async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(" ")[1];
    if (!token) return next(new Error("No token"));
    socket.user = await verifySocketToken(token);
    next();
  } catch (err) {
    next(new Error("Unauthorized"));
  }
};

// ─── Init ─────────────────────────────────────────────────────────────────────
const initSocket = (server) => {
  io = new IOServer(server, {
    cors: {
      origin:      process.env.CLIENT_URL || "http://localhost:3000",
      credentials: true,
    },
    transports:   ["websocket", "polling"],
    pingTimeout:  30000,
    pingInterval: 25000,
  });

  // ── Global namespace ────────────────────────────────────────────────────────
  io.use(socketAuth);

  io.on("connection", async (socket) => {
    const user = socket.user;
    const uid  = user._id.toString();

    // Track presence
    await setUserOnline(uid, socket.id, true);
    await User.findByIdAndUpdate(uid, { isOnline: true });

    // Join personal room for targeted events
    socket.join(`user:${uid}`);

    // Announce presence to followers
    socket.broadcast.emit("user:online", { userId: uid });
    console.log(`🟢 ${user.displayName} connected (${socket.id})`);

    // ── Direct Messages ───────────────────────────────────────────────────────
    socket.on("dm:send", async ({ conversationId, content, attachments }, ack) => {
      try {
        const convo = await DirectMessage.findById(conversationId);
        if (!convo || !convo.participants.includes(uid)) {
          return ack?.({ error: "Not authorized" });
        }

        const msg = {
          sender:      user._id,
          content:     content?.trim(),
          attachments: attachments || [],
          readBy:      [user._id],
          createdAt:   new Date(),
        };
        convo.messages.push(msg);
        convo.lastMessage = { content: content?.slice(0, 100), sender: user._id, at: new Date() };
        await convo.save();

        const savedMsg = convo.messages[convo.messages.length - 1];
        const payload  = { ...savedMsg.toObject(), conversationId };

        // Emit to all participants
        convo.participants.forEach(pid => {
          if (pid.toString() !== uid) {
            emitToUser(pid.toString(), "dm:message", payload);
          }
        });

        // Notification for offline participants
        const offlineParticipants = convo.participants.filter(p => !onlineUsers.has(p.toString()) && p.toString() !== uid);
        if (offlineParticipants.length > 0) {
          await Notification.insertMany(
            offlineParticipants.map(p => ({
              recipient: p,
              sender:    user._id,
              type:      "system",
              title:     `${user.displayName} sent you a message`,
              body:      content?.slice(0, 100),
            }))
          );
        }

        ack?.({ success: true, message: savedMsg });
      } catch (err) {
        console.error("dm:send error:", err);
        ack?.({ error: "Failed to send message" });
      }
    });

    socket.on("dm:typing", ({ conversationId, isTyping }) => {
      // Broadcast typing state to conversation partners
      socket.to(`convo:${conversationId}`).emit("dm:typing", { userId: uid, isTyping });
    });

    socket.on("dm:join", ({ conversationId }) => {
      socket.join(`convo:${conversationId}`);
    });

    socket.on("dm:read", async ({ conversationId, messageIds }) => {
      try {
        const convo = await DirectMessage.findById(conversationId);
        if (!convo) return;
        convo.messages.forEach(m => {
          if (messageIds.includes(m._id.toString()) && !m.readBy.includes(uid)) {
            m.readBy.push(uid);
          }
        });
        await convo.save();
        socket.to(`convo:${conversationId}`).emit("dm:read_receipt", { userId: uid, messageIds });
      } catch (err) { console.error("dm:read error:", err); }
    });

    // ── Typing in server channels ─────────────────────────────────────────────
    socket.on("channel:typing", ({ channelId, isTyping }) => {
      socket.to(`channel:${channelId}`).emit("channel:typing", {
        userId:      uid,
        displayName: user.displayName,
        avatar:      user.avatar,
        isTyping,
      });
    });

    socket.on("channel:join", ({ channelId }) => socket.join(`channel:${channelId}`));
    socket.on("channel:leave", ({ channelId }) => socket.leave(`channel:${channelId}`));

    // ── Presence ──────────────────────────────────────────────────────────────
    socket.on("get:online_users", (_, ack) => {
      ack?.([...onlineUsers.keys()]);
    });

    // ── Notification ack ─────────────────────────────────────────────────────
    socket.on("notification:read", async ({ notificationIds }) => {
      try {
        await Notification.updateMany(
          { _id: { $in: notificationIds }, recipient: uid },
          { $set: { read: true, readAt: new Date() } }
        );
      } catch (err) { console.error("notification:read error:", err); }
    });

    // ── Disconnect ────────────────────────────────────────────────────────────
    socket.on("disconnect", async () => {
      const stillOnline = await setUserOnline(uid, socket.id, false);
      if (!stillOnline) {
        socket.broadcast.emit("user:offline", { userId: uid, lastSeen: new Date() });
        console.log(`🔴 ${user.displayName} disconnected`);
      }
    });
  });

  // ── /watch namespace ─────────────────────────────────────────────────────────
  const watchNS = io.of("/watch");
  watchNS.use(socketAuth);

  watchNS.on("connection", (socket) => {
    const user = socket.user;
    const uid  = user._id.toString();

    socket.on("watch:join", async ({ partyId }, ack) => {
      try {
        const party = await WatchParty.findById(partyId);
        if (!party) return ack?.({ error: "Party not found" });
        if (!party.isPublic) { /* check invite */ }

        socket.join(`watch:${partyId}`);
        await WatchParty.findByIdAndUpdate(partyId, {
          $addToSet: { viewers: user._id },
          $inc:      { viewerCount: 1 },
        });

        socket.to(`watch:${partyId}`).emit("watch:viewer_joined", {
          userId: uid, displayName: user.displayName, avatar: user.avatar,
        });

        ack?.({ success: true, playback: party.playback });
      } catch (err) { ack?.({ error: err.message }); }
    });

    socket.on("watch:play", async ({ partyId, position }) => {
      const party = await WatchParty.findById(partyId);
      if (!party || party.host.toString() !== uid) return; // host only

      await WatchParty.findByIdAndUpdate(partyId, {
        "playback.isPlaying": true,
        "playback.position":  position,
        "playback.updatedAt": new Date(),
      });
      socket.to(`watch:${partyId}`).emit("watch:play", { position, at: Date.now() });
    });

    socket.on("watch:pause", async ({ partyId, position }) => {
      const party = await WatchParty.findById(partyId);
      if (!party || party.host.toString() !== uid) return;

      await WatchParty.findByIdAndUpdate(partyId, {
        "playback.isPlaying": false,
        "playback.position":  position,
        "playback.updatedAt": new Date(),
      });
      socket.to(`watch:${partyId}`).emit("watch:pause", { position });
    });

    socket.on("watch:seek", async ({ partyId, position }) => {
      const party = await WatchParty.findById(partyId);
      if (!party || party.host.toString() !== uid) return;
      socket.to(`watch:${partyId}`).emit("watch:seek", { position });
    });

    socket.on("watch:reaction", ({ partyId, emoji }) => {
      watchNS.to(`watch:${partyId}`).emit("watch:reaction", { userId: uid, emoji, at: Date.now() });
    });

    socket.on("watch:chat", ({ partyId, message }) => {
      watchNS.to(`watch:${partyId}`).emit("watch:chat", {
        userId:      uid,
        displayName: user.displayName,
        avatar:      user.avatar,
        message:     message.slice(0, 500),
        at:          Date.now(),
      });
    });

    socket.on("disconnect", async () => {
      // Remove from all joined parties (best-effort)
      const partyRooms = [...socket.rooms].filter(r => r.startsWith("watch:"));
      for (const room of partyRooms) {
        const partyId = room.replace("watch:", "");
        await WatchParty.findByIdAndUpdate(partyId, {
          $pull: { viewers: user._id },
          $inc:  { viewerCount: -1 },
        }).catch(() => {});
        socket.to(room).emit("watch:viewer_left", { userId: uid });
      }
    });
  });

  // ── /games namespace ──────────────────────────────────────────────────────
  const gameNS = io.of("/games");
  gameNS.use(socketAuth);

  gameNS.on("connection", (socket) => {
    const user = socket.user;
    const uid  = user._id.toString();

    socket.on("game:join", async ({ sessionId }, ack) => {
      try {
        const session = await GameSession.findById(sessionId);
        if (!session) return ack?.({ error: "Session not found" });
        if (session.players.length >= session.maxPlayers) return ack?.({ error: "Session full" });

        socket.join(`game:${sessionId}`);
        await GameSession.findByIdAndUpdate(sessionId, {
          $addToSet: { players: { user: user._id, score: 0, ready: false } },
        });

        socket.to(`game:${sessionId}`).emit("game:player_joined", {
          userId: uid, displayName: user.displayName, avatar: user.avatar,
        });
        ack?.({ success: true, session });
      } catch (err) { ack?.({ error: err.message }); }
    });

    socket.on("game:ready", ({ sessionId, ready }) => {
      GameSession.findByIdAndUpdate(
        sessionId, { $set: { "players.$[el].ready": ready } },
        { arrayFilters: [{ "el.user": user._id }] }
      ).exec();
      socket.to(`game:${sessionId}`).emit("game:player_ready", { userId: uid, ready });
    });

    socket.on("game:action", ({ sessionId, action, data }) => {
      // Broadcast action to all players in session
      socket.to(`game:${sessionId}`).emit("game:action", {
        userId: uid, action, data, at: Date.now(),
      });
    });

    socket.on("game:state_update", async ({ sessionId, gameState }) => {
      // Only host can push full state
      const session = await GameSession.findById(sessionId);
      if (!session || session.host.toString() !== uid) return;
      await GameSession.findByIdAndUpdate(sessionId, { gameState });
      socket.to(`game:${sessionId}`).emit("game:state", { gameState });
    });

    socket.on("game:end", async ({ sessionId, scores }) => {
      const session = await GameSession.findById(sessionId);
      if (!session || session.host.toString() !== uid) return;

      session.status   = "finished";
      session.endedAt  = new Date();
      session.players  = session.players.map(p => ({
        ...p.toObject(),
        score: scores[p.user.toString()] || p.score,
      }));
      await session.save();

      gameNS.to(`game:${sessionId}`).emit("game:ended", { scores, sessionId });
    });
  });

  console.log("⚡ Socket.io initialized (/, /watch, /games)");
  return io;
};

module.exports = { initSocket, emitToUser, onlineUsers };
