/**
 * GenZPlug — WebRTC Hook
 * Handles peer-to-peer voice + video calls using:
 *   • Socket.io for signalling (offer/answer/ICE exchange)
 *   • STUN/TURN for NAT traversal
 *   • getUserMedia for camera/mic access
 *   • RTCPeerConnection for data channels + streams
 *
 * Usage:
 *   const call = useWebRTC({ conversationId, isVideo: true });
 *   <video ref={call.localVideoRef}  autoPlay muted />
 *   <video ref={call.remoteVideoRef} autoPlay />
 *   <button onClick={call.startCall}>Call</button>
 *   <button onClick={call.hangUp}>Hang Up</button>
 */

import { useEffect, useRef, useCallback, useState } from "react";
import { useSocket } from "@/hooks/useSocket";

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  // TURN server (replace with your credentials)
  ...(process.env.NEXT_PUBLIC_TURN_URL
    ? [{
        urls:       process.env.NEXT_PUBLIC_TURN_URL,
        username:   process.env.NEXT_PUBLIC_TURN_USER || "",
        credential: process.env.NEXT_PUBLIC_TURN_CRED || "",
      }]
    : []),
];

export type CallStatus = "idle" | "calling" | "ringing" | "connected" | "ended";

interface UseWebRTCOptions {
  conversationId: string;
  isVideo?:       boolean;
  onCallEnded?:   () => void;
}

export function useWebRTC({ conversationId, isVideo = false, onCallEnded }: UseWebRTCOptions) {
  const socket = useSocket();

  const pcRef          = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef  = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  const [status,     setStatus]     = useState<CallStatus>("idle");
  const [isMuted,    setIsMuted]    = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [remoteUserId, setRemoteUserId] = useState<string | null>(null);

  // ─── Create RTCPeerConnection ──────────────────────────────────────────────
  const createPC = useCallback(() => {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

    pc.onicecandidate = ({ candidate }) => {
      if (candidate && socket) {
        socket.emit("call:ice-candidate", {
          conversationId,
          candidate: candidate.toJSON(),
        });
      }
    };

    pc.onconnectionstatechange = () => {
      switch (pc.connectionState) {
        case "connected":  setStatus("connected"); break;
        case "failed":
        case "disconnected":
        case "closed":     hangUp(); break;
      }
    };

    pc.ontrack = ({ streams }) => {
      if (remoteVideoRef.current && streams[0]) {
        remoteVideoRef.current.srcObject = streams[0];
      }
    };

    return pc;
  }, [conversationId, socket]);

  // ─── Get local media ──────────────────────────────────────────────────────
  const getLocalStream = useCallback(async (): Promise<MediaStream> => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: isVideo ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" } : false,
    });
    localStreamRef.current = stream;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }
    return stream;
  }, [isVideo]);

  // ─── Start outgoing call ──────────────────────────────────────────────────
  const startCall = useCallback(async (targetUserId: string) => {
    if (!socket) return;
    setStatus("calling");
    setRemoteUserId(targetUserId);

    const stream = await getLocalStream();
    const pc     = createPC();
    pcRef.current = pc;

    stream.getTracks().forEach(track => pc.addTrack(track, stream));

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    socket.emit("call:offer", {
      conversationId,
      targetUserId,
      offer:   { type: offer.type, sdp: offer.sdp },
      isVideo,
    });
  }, [socket, conversationId, isVideo, createPC, getLocalStream]);

  // ─── Answer incoming call ─────────────────────────────────────────────────
  const answerCall = useCallback(async (callerId: string, offer: RTCSessionDescriptionInit) => {
    if (!socket) return;
    setStatus("connected");
    setRemoteUserId(callerId);

    const stream = await getLocalStream();
    const pc     = createPC();
    pcRef.current = pc;

    stream.getTracks().forEach(track => pc.addTrack(track, stream));

    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);

    socket.emit("call:answer", {
      conversationId,
      callerId,
      answer: { type: answer.type, sdp: answer.sdp },
    });
  }, [socket, conversationId, createPC, getLocalStream]);

  // ─── Hang up ──────────────────────────────────────────────────────────────
  const hangUp = useCallback(() => {
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    pcRef.current?.close();
    pcRef.current          = null;
    localStreamRef.current = null;
    if (localVideoRef.current)  localVideoRef.current.srcObject  = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;

    setStatus("ended");
    socket?.emit("call:hang-up", { conversationId });
    onCallEnded?.();
    setTimeout(() => setStatus("idle"), 1000);
  }, [socket, conversationId, onCallEnded]);

  // ─── Toggle mute / video ──────────────────────────────────────────────────
  const toggleMute = useCallback(() => {
    const audioTracks = localStreamRef.current?.getAudioTracks() ?? [];
    audioTracks.forEach(t => { t.enabled = !t.enabled; });
    setIsMuted(m => !m);
  }, []);

  const toggleVideo = useCallback(() => {
    const videoTracks = localStreamRef.current?.getVideoTracks() ?? [];
    videoTracks.forEach(t => { t.enabled = !t.enabled; });
    setIsVideoOff(v => !v);
  }, []);

  // ─── Screen share ─────────────────────────────────────────────────────────
  const shareScreen = useCallback(async () => {
    if (!pcRef.current) return;
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack  = screenStream.getVideoTracks()[0];
      const sender = pcRef.current.getSenders().find(s => s.track?.kind === "video");
      if (sender) await sender.replaceTrack(screenTrack);
      screenTrack.onended = async () => {
        const cameraTrack = localStreamRef.current?.getVideoTracks()[0];
        if (sender && cameraTrack) await sender.replaceTrack(cameraTrack);
      };
    } catch (err) {
      console.error("Screen share failed:", err);
    }
  }, []);

  // ─── Socket event listeners ────────────────────────────────────────────────
  useEffect(() => {
    if (!socket) return;

    // Incoming call
    const onOffer = async ({ callerId, offer, isVideo: vid }: any) => {
      setStatus("ringing");
      setRemoteUserId(callerId);
      // Store offer for answerCall(); expose via ref so UI can read it
      (window as any).__pendingCallOffer = { callerId, offer, isVideo: vid };
    };

    // Call answered
    const onAnswer = async ({ answer }: { answer: RTCSessionDescriptionInit }) => {
      if (!pcRef.current) return;
      await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
      setStatus("connected");
    };

    // ICE candidate from remote
    const onIce = async ({ candidate }: { candidate: RTCIceCandidateInit }) => {
      if (!pcRef.current) return;
      try { await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)); }
      catch (e) { console.warn("ICE candidate error:", e); }
    };

    // Remote hung up
    const onHangUp = () => hangUp();

    // Call rejected
    const onReject = () => {
      setStatus("ended");
      setTimeout(() => setStatus("idle"), 1000);
    };

    socket.on("call:offer",         onOffer);
    socket.on("call:answer",        onAnswer);
    socket.on("call:ice-candidate", onIce);
    socket.on("call:hang-up",       onHangUp);
    socket.on("call:rejected",      onReject);

    return () => {
      socket.off("call:offer",         onOffer);
      socket.off("call:answer",        onAnswer);
      socket.off("call:ice-candidate", onIce);
      socket.off("call:hang-up",       onHangUp);
      socket.off("call:rejected",      onReject);
    };
  }, [socket, hangUp]);

  // ─── Cleanup on unmount ────────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      localStreamRef.current?.getTracks().forEach(t => t.stop());
      pcRef.current?.close();
    };
  }, []);

  return {
    // State
    status,
    isMuted,
    isVideoOff,
    remoteUserId,
    // Refs
    localVideoRef,
    remoteVideoRef,
    // Actions
    startCall,
    answerCall,
    hangUp,
    toggleMute,
    toggleVideo,
    shareScreen,
  };
}

// ─── Backend signalling events to add to socket/index.js ──────────────────────
/**
 * Add these to the global namespace in socket/index.js:
 *
 * socket.on("call:offer", ({ conversationId, targetUserId, offer, isVideo }) => {
 *   emitToUser(targetUserId, "call:offer", { callerId: uid, conversationId, offer, isVideo });
 * });
 *
 * socket.on("call:answer", ({ conversationId, callerId, answer }) => {
 *   emitToUser(callerId, "call:answer", { conversationId, answer });
 * });
 *
 * socket.on("call:ice-candidate", ({ conversationId, candidate }) => {
 *   socket.to(`convo:${conversationId}`).emit("call:ice-candidate", { userId: uid, candidate });
 * });
 *
 * socket.on("call:hang-up", ({ conversationId }) => {
 *   socket.to(`convo:${conversationId}`).emit("call:hang-up", { userId: uid });
 * });
 *
 * socket.on("call:reject", ({ callerId }) => {
 *   emitToUser(callerId, "call:rejected", { userId: uid });
 * });
 */
