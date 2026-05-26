/**
 * GenZPlug — WebRTC Signaling Patch
 *
 * Add these events to the global namespace in backend/socket/index.js
 * inside the `io.on("connection", (socket) => { ... })` block.
 *
 * These relay SDP offer/answer and ICE candidates between peers
 * without touching media streams (server is just a relay).
 */

// ─── Paste this block into socket/index.js inside the connection handler ─────

const WEBRTC_SIGNALING_EVENTS = `

    // ── WebRTC Signaling ───────────────────────────────────────────────────────

    // Caller → Callee: send offer
    socket.on("call:offer", ({ conversationId, targetUserId, offer, isVideo }) => {
      if (!targetUserId || !offer) return;
      emitToUser(targetUserId.toString(), "call:offer", {
        callerId:       uid,
        conversationId,
        offer,
        isVideo: !!isVideo,
        caller: {
          _id:         user._id,
          displayName: user.displayName,
          avatar:      user.avatar,
        },
      });
    });

    // Callee → Caller: send answer
    socket.on("call:answer", ({ conversationId, callerId, answer }) => {
      if (!callerId || !answer) return;
      emitToUser(callerId.toString(), "call:answer", {
        responderId: uid,
        conversationId,
        answer,
      });
    });

    // Both: relay ICE candidates
    socket.on("call:ice-candidate", ({ conversationId, targetUserId, candidate }) => {
      if (!candidate) return;
      const target = targetUserId || conversationId;
      if (!target) return;

      // Try direct user emit first, fall back to conversation room
      const targetStr = typeof target === "string" ? target : target.toString();
      if (onlineUsers.has(targetStr)) {
        emitToUser(targetStr, "call:ice-candidate", {
          senderId:       uid,
          conversationId,
          candidate,
        });
      } else {
        socket.to(\`convo:\${conversationId}\`).emit("call:ice-candidate", {
          senderId:       uid,
          conversationId,
          candidate,
        });
      }
    });

    // Hang up
    socket.on("call:hang-up", ({ conversationId, targetUserId }) => {
      const target = targetUserId;
      if (target) {
        emitToUser(target.toString(), "call:hang-up", {
          userId:         uid,
          conversationId,
        });
      } else {
        socket.to(\`convo:\${conversationId}\`).emit("call:hang-up", {
          userId:         uid,
          conversationId,
        });
      }
    });

    // Reject incoming call
    socket.on("call:reject", ({ callerId, conversationId }) => {
      if (!callerId) return;
      emitToUser(callerId.toString(), "call:rejected", {
        userId:         uid,
        conversationId,
      });
    });

    // Busy signal (already in a call)
    socket.on("call:busy", ({ callerId }) => {
      if (!callerId) return;
      emitToUser(callerId.toString(), "call:busy", { userId: uid });
    });
`;

module.exports = { WEBRTC_SIGNALING_EVENTS };

/*
 * ── HOW TO APPLY ─────────────────────────────────────────────────────────────
 *
 * In backend/socket/index.js, find the line:
 *
 *   socket.on("disconnect", async () => {
 *
 * And paste the WEBRTC_SIGNALING_EVENTS block BEFORE it.
 *
 * The complete call flow:
 *
 *   1. Caller emits  "call:offer"         → server relays to Callee
 *   2. Callee emits  "call:answer"        → server relays to Caller
 *   3. Both emit     "call:ice-candidate" → server relays to peer
 *   4. Either emits  "call:hang-up"       → server relays to peer
 *   5. Callee emits  "call:reject"        → server relays to Caller
 *
 * Frontend hook (useWebRTC.ts) handles the client side.
 *
 * For TURN server setup (required for peers behind strict NAT):
 *   1. Deploy coturn: https://github.com/coturn/coturn
 *   2. Set TURN_SERVER_URL, TURN_USERNAME, TURN_CREDENTIAL in .env
 *   3. These are passed to frontend via NEXT_PUBLIC_TURN_* env vars
 *
 * ─────────────────────────────────────────────────────────────────────────────
 */
