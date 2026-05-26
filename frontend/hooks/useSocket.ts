/**
 * GenZPlug — Socket.io Client Hook
 * Manages the global socket connection across namespaces.
 * Re-exports typed emit helpers consumed by feature hooks.
 */

import { useEffect, useRef, useCallback } from "react";
import { io, Socket } from "socket.io-client";
import { useStore } from "@/lib/store";
import toast from "react-hot-toast";

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || "";

// ─── Singleton socket references ──────────────────────────────────────────────
let globalSocket:      Socket | null = null;
let watchSocket:       Socket | null = null;
let gameSocket:        Socket | null = null;

// ─── Main hook ────────────────────────────────────────────────────────────────
export function useSocket() {
  const { accessToken, user, setOnline, setOffline, setOnlineUsers, addNotification } = useStore();
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!accessToken || !user) return;

    // Re-use existing connection if token hasn't changed
    if (globalSocket?.connected) {
      socketRef.current = globalSocket;
      return;
    }

    // ── Connect global namespace ─────────────────────────────────────────────
    const socket = io(SOCKET_URL, {
      auth:       { token: accessToken },
      transports: ["websocket"],
      reconnectionAttempts: 10,
      reconnectionDelay:    2000,
    });

    socket.on("connect", () => {
      console.log("🟢 Socket connected:", socket.id);
      // Fetch initial online users
      socket.emit("get:online_users", null, (ids: string[]) => {
        setOnlineUsers(ids);
      });
    });

    socket.on("disconnect", (reason) => {
      console.log("🔴 Socket disconnected:", reason);
    });

    socket.on("connect_error", (err) => {
      console.warn("Socket error:", err.message);
    });

    // ── Presence ──────────────────────────────────────────────────────────────
    socket.on("user:online",  ({ userId }: { userId: string }) => setOnline(userId));
    socket.on("user:offline", ({ userId }: { userId: string }) => setOffline(userId));

    // ── Real-time notifications ───────────────────────────────────────────────
    socket.on("notification", (notif) => {
      addNotification(notif);
      toast(notif.title, {
        icon:     notif.icon || "🔔",
        duration: 4000,
        style:    { background: "#0d0d1e", color: "#e2e8f0", border: "1px solid rgba(255,255,255,0.08)" },
      });
    });

    // ── Account events ────────────────────────────────────────────────────────
    socket.on("account:banned", ({ reason }: { reason: string }) => {
      toast.error(`Account suspended: ${reason}`, { duration: 10_000 });
      useStore.getState().logout();
    });

    socket.on("announcement", ({ title, body }: { title: string; body: string }) => {
      toast(
        `📢 ${title}\n${body}`,
        { duration: 8000, style: { background: "#161635", color: "#00f5c8" } }
      );
    });

    globalSocket    = socket;
    socketRef.current = socket;

    return () => {
      // Don't disconnect on component unmount — keep alive app-wide
      // Disconnect happens on logout only
    };
  }, [accessToken, user?._id]);

  return socketRef.current ?? globalSocket;
}

// ─── DM helpers ───────────────────────────────────────────────────────────────
export function useDM(conversationId: string | null) {
  const socket = useSocket();

  const joinConvo = useCallback(() => {
    if (!socket || !conversationId) return;
    socket.emit("dm:join", { conversationId });
  }, [socket, conversationId]);

  const sendMessage = useCallback((content: string, attachments: unknown[] = []) => {
    return new Promise((resolve, reject) => {
      if (!socket || !conversationId) return reject("Not connected");
      socket.emit("dm:send", { conversationId, content, attachments }, (res: any) => {
        res?.error ? reject(res.error) : resolve(res.message);
      });
    });
  }, [socket, conversationId]);

  const sendTyping = useCallback((isTyping: boolean) => {
    if (!socket || !conversationId) return;
    socket.emit("dm:typing", { conversationId, isTyping });
  }, [socket, conversationId]);

  const markRead = useCallback((messageIds: string[]) => {
    if (!socket || !conversationId) return;
    socket.emit("dm:read", { conversationId, messageIds });
  }, [socket, conversationId]);

  return { joinConvo, sendMessage, sendTyping, markRead };
}

// ─── Channel message helpers ──────────────────────────────────────────────────
export function useChannel(channelId: string | null) {
  const socket = useSocket();

  const joinChannel = useCallback(() => {
    if (!socket || !channelId) return;
    socket.emit("channel:join", { channelId });
    return () => socket.emit("channel:leave", { channelId });
  }, [socket, channelId]);

  const sendTyping = useCallback((isTyping: boolean) => {
    if (!socket || !channelId) return;
    socket.emit("channel:typing", { channelId, isTyping });
  }, [socket, channelId]);

  return { joinChannel, sendTyping };
}

// ─── Watch Party helpers ──────────────────────────────────────────────────────
export function useWatchPartySocket(partyId: string | null) {
  const { accessToken } = useStore();
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!accessToken || !partyId) return;

    if (!watchSocket || !watchSocket.connected) {
      watchSocket = io(`${SOCKET_URL}/watch`, {
        auth:       { token: accessToken },
        transports: ["websocket"],
      });
    }
    socketRef.current = watchSocket;

    if (partyId) {
      watchSocket.emit("watch:join", { partyId }, (res: any) => {
        if (res?.error) console.error("Watch join error:", res.error);
      });
    }

    return () => {
      // Leave handled by server on disconnect
    };
  }, [accessToken, partyId]);

  const play   = (position: number) => watchSocket?.emit("watch:play",     { partyId, position });
  const pause  = (position: number) => watchSocket?.emit("watch:pause",    { partyId, position });
  const seek   = (position: number) => watchSocket?.emit("watch:seek",     { partyId, position });
  const react  = (emoji: string)    => watchSocket?.emit("watch:reaction", { partyId, emoji });
  const chat   = (message: string)  => watchSocket?.emit("watch:chat",     { partyId, message });

  return { socket: socketRef.current, play, pause, seek, react, chat };
}

// ─── Game Socket helpers ──────────────────────────────────────────────────────
export function useGameSocket(sessionId: string | null) {
  const { accessToken } = useStore();
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!accessToken || !sessionId) return;

    if (!gameSocket || !gameSocket.connected) {
      gameSocket = io(`${SOCKET_URL}/games`, {
        auth:       { token: accessToken },
        transports: ["websocket"],
      });
    }
    socketRef.current = gameSocket;

    gameSocket.emit("game:join", { sessionId }, (res: any) => {
      if (res?.error) console.error("Game join error:", res.error);
    });
  }, [accessToken, sessionId]);

  const setReady    = (ready: boolean)              => gameSocket?.emit("game:ready",       { sessionId, ready });
  const sendAction  = (action: string, data: unknown) => gameSocket?.emit("game:action",  { sessionId, action, data });
  const updateState = (gameState: unknown)            => gameSocket?.emit("game:state_update", { sessionId, gameState });
  const endGame     = (scores: Record<string, number>) => gameSocket?.emit("game:end",    { sessionId, scores });

  return { socket: socketRef.current, setReady, sendAction, updateState, endGame };
}

// ─── Logout cleanup ───────────────────────────────────────────────────────────
export function disconnectAllSockets() {
  globalSocket?.disconnect();
  watchSocket?.disconnect();
  gameSocket?.disconnect();
  globalSocket = null;
  watchSocket  = null;
  gameSocket   = null;
}
