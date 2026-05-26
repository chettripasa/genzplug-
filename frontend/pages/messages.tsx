/**
 * GenZPlug — /messages page
 * Real-time DMs with typing indicators, read receipts, voice/video call
 */
import type { NextPage } from "next";
import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/router";
import {
  Search, Phone, Video, Plus, Send, Smile, Image as ImageIcon,
  Check, CheckCheck, Circle, X, Mic, MicOff, VideoOff,
  PhoneOff, MoreHorizontal, Users, ChevronLeft,
} from "lucide-react";
import Layout from "@/components/layout/Layout";
import { Avatar, Card, Btn, Spinner, EmptyState, C, F, fmt } from "@/components/ui";
import { dmApi } from "@/lib/api";
import { useSocket, useDM } from "@/hooks/useSocket";
import { useWebRTC } from "@/hooks/useWebRTC";
import { useStore, useUser, useIsOnline } from "@/lib/store";
import useSWR from "swr";
import toast from "react-hot-toast";

// ─── Call overlay ─────────────────────────────────────────────────────────────
function CallOverlay({ call, onEnd }: { call: ReturnType<typeof useWebRTC>; onEnd: () => void }) {
  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 500, background: "rgba(6,6,15,.95)",
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
    }}>
      {/* Remote video */}
      <video ref={call.remoteVideoRef} autoPlay playsInline
        style={{ width: "100%", maxWidth: 800, borderRadius: 20, background: C.s2 }} />

      {/* Local video (PiP) */}
      <video ref={call.localVideoRef} autoPlay muted playsInline
        style={{
          position: "absolute", bottom: 120, right: 24, width: 180,
          borderRadius: 12, border: `2px solid ${C.border}`,
          background: C.s2,
        }} />

      {/* Status */}
      <div style={{ position: "absolute", top: 30, fontSize: 16, fontWeight: 700, color: C.text }}>
        {call.status === "calling"   && "Calling..."}
        {call.status === "ringing"   && "Incoming call..."}
        {call.status === "connected" && "Connected ✓"}
      </div>

      {/* Controls */}
      <div style={{
        position: "absolute", bottom: 40,
        display: "flex", gap: 16, alignItems: "center",
      }}>
        <button onClick={call.toggleMute}
          style={{ width: 56, height: 56, borderRadius: "50%", border: "none", cursor: "pointer",
            background: call.isMuted ? C.pink + "33" : C.glass,
            display: "flex", alignItems: "center", justifyContent: "center",
            border: `1.5px solid ${call.isMuted ? C.pink : C.border}` as any }}>
          {call.isMuted ? <MicOff size={22} color={C.pink} /> : <Mic size={22} color={C.text} />}
        </button>

        <button onClick={() => { call.hangUp(); onEnd(); }}
          style={{ width: 68, height: 68, borderRadius: "50%", border: "none", cursor: "pointer",
            background: C.pink, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <PhoneOff size={26} color="#fff" />
        </button>

        <button onClick={call.toggleVideo}
          style={{ width: 56, height: 56, borderRadius: "50%", border: "none", cursor: "pointer",
            background: call.isVideoOff ? C.pink + "33" : C.glass,
            display: "flex", alignItems: "center", justifyContent: "center",
            border: `1.5px solid ${call.isVideoOff ? C.pink : C.border}` as any }}>
          {call.isVideoOff ? <VideoOff size={22} color={C.pink} /> : <Video size={22} color={C.text} />}
        </button>
      </div>

      {/* Answer / Reject (ringing state) */}
      {call.status === "ringing" && (
        <div style={{ position: "absolute", bottom: 40, display: "flex", gap: 40 }}>
          <button onClick={() => {
            const pending = (window as any).__pendingCallOffer;
            if (pending) call.answerCall(pending.callerId, pending.offer);
          }} style={{ width: 68, height: 68, borderRadius: "50%", border: "none",
            cursor: "pointer", background: C.green,
            display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Phone size={26} color="#fff" />
          </button>
          <button onClick={() => { call.hangUp(); onEnd(); }}
            style={{ width: 68, height: 68, borderRadius: "50%", border: "none",
              cursor: "pointer", background: C.pink,
              display: "flex", alignItems: "center", justifyContent: "center" }}>
            <PhoneOff size={26} color="#fff" />
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Chat message bubble ──────────────────────────────────────────────────────
function MsgBubble({ msg, isMe, prevSameUser }: { msg: any; isMe: boolean; prevSameUser: boolean }) {
  const time = msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour:"2-digit", minute:"2-digit" }) : "";
  return (
    <div style={{
      display: "flex", justifyContent: isMe ? "flex-end" : "flex-start",
      marginBottom: prevSameUser ? 3 : 12,
    }}>
      <div style={{ maxWidth: "68%" }}>
        <div style={{
          padding: "10px 14px",
          borderRadius: isMe ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
          background:  isMe ? C.purple + "30" : C.s2,
          border:      `1px solid ${isMe ? C.purple + "40" : C.border}`,
          fontSize: 14, color: C.text, lineHeight: 1.55,
          wordBreak: "word-break" as any,
        }}>
          {msg.content}
        </div>
        <div style={{
          display: "flex", alignItems: "center", gap: 4, marginTop: 3,
          justifyContent: isMe ? "flex-end" : "flex-start",
        }}>
          <span style={{ fontSize: 10, color: C.dim }}>{time}</span>
          {isMe && (
            msg.readBy?.length > 1
              ? <CheckCheck size={11} color={C.cyan} />
              : <Check size={11} color={C.dim} />
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Conversation list item ───────────────────────────────────────────────────
function ConvoItem({ convo, selected, onSelect, myId }: any) {
  const partner = convo.participants?.find((p: any) => p._id !== myId) || convo.participants?.[0];
  const isOnline = useIsOnline(partner?._id || "");
  const unread   = convo.messages?.filter((m: any) => !m.readBy?.includes(myId)).length || 0;

  return (
    <div onClick={onSelect} style={{
      display: "flex", alignItems: "center", gap: 10, padding: "10px 10px",
      borderRadius: 12, marginBottom: 4, cursor: "pointer",
      background: selected ? C.purple + "18" : "transparent",
      border: `1px solid ${selected ? C.purple + "35" : "transparent"}`,
      transition: "all .14s ease",
    }}
      onMouseEnter={e => !selected && (e.currentTarget.style.background = C.glass)}
      onMouseLeave={e => !selected && (e.currentTarget.style.background = "transparent")}
    >
      <Avatar
        name={convo.isGroup ? (convo.groupName || "Group") : (partner?.displayName || "?")}
        src={partner?.avatar}
        size={44}
        color={C.cyan}
        online={!convo.isGroup && isOnline}
      />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: C.text, overflow: "hidden",
            textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {convo.isGroup ? (convo.groupName || "Group Chat") : partner?.displayName}
          </span>
          <span style={{ fontSize: 10, color: C.dim, flexShrink: 0, marginLeft: 6 }}>
            {convo.lastMessage?.at
              ? new Date(convo.lastMessage.at).toLocaleTimeString([], { hour:"2-digit", minute:"2-digit" })
              : ""}
          </span>
        </div>
        <div style={{ fontSize: 12, color: C.muted, overflow: "hidden",
          textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {convo.lastMessage?.content || "Start a conversation"}
        </div>
      </div>
      {unread > 0 && (
        <span style={{ background: C.cyan, color: C.bg, fontSize: 10, fontWeight: 900,
          padding: "1px 6px", borderRadius: 99, flexShrink: 0 }}>{unread}</span>
      )}
    </div>
  );
}

// ─── Messages Page ────────────────────────────────────────────────────────────
const MessagesPage: NextPage = () => {
  const router = useRouter();
  const me     = useUser()!;
  const socket = useSocket();

  const { data: convosData, mutate: refetchConvos } = useSWR("/messages",
    () => dmApi.list().then(r => r.data), { refreshInterval: 15_000 });
  const convos = convosData?.conversations || [];

  const [selectedId, setSelectedId]   = useState<string | null>(null);
  const [messages,   setMessages]     = useState<any[]>([]);
  const [input,      setInput]        = useState("");
  const [typing,     setTyping]       = useState(false);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [showCall,   setShowCall]     = useState(false);
  const [searchQ,    setSearchQ]      = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<NodeJS.Timeout>();

  const selectedConvo  = convos.find((c: any) => c._id === selectedId);
  const partner        = selectedConvo?.participants?.find((p: any) => p._id !== me._id);
  const partnerOnline  = useIsOnline(partner?._id || "");

  const { joinConvo, sendMessage, sendTyping, markRead } = useDM(selectedId);

  const call = useWebRTC({
    conversationId: selectedId || "",
    isVideo: true,
    onCallEnded: () => setShowCall(false),
  });

  // Load conversation messages
  useEffect(() => {
    if (!selectedId) return;
    joinConvo();
    dmApi.get(selectedId).then(({ data }) => {
      setMessages(data.messages || []);
      const unreadIds = (data.messages || [])
        .filter((m: any) => m.sender !== me._id && !m.readBy?.includes(me._id))
        .map((m: any) => m._id);
      if (unreadIds.length) markRead(unreadIds);
    });
  }, [selectedId]);

  // Auto-scroll to bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Incoming real-time messages
  useEffect(() => {
    if (!socket) return;
    const handler = (msg: any) => {
      if (msg.conversationId === selectedId) {
        setMessages(m => [...m, msg]);
        markRead([msg._id]);
      }
      refetchConvos();
    };
    const typingHandler = ({ userId, isTyping }: any) => {
      if (userId !== me._id) setPartnerTyping(isTyping);
    };
    socket.on("dm:message", handler);
    socket.on("dm:typing",  typingHandler);
    return () => { socket.off("dm:message", handler); socket.off("dm:typing", typingHandler); };
  }, [socket, selectedId, me._id]);

  // Call events
  useEffect(() => {
    if (!socket) return;
    const onOffer = () => setShowCall(true);
    socket.on("call:offer", onOffer);
    return () => socket.off("call:offer", onOffer);
  }, [socket]);

  const handleSend = async () => {
    if (!input.trim() || !selectedId) return;
    const content = input.trim();
    setInput("");
    sendTyping(false);

    // Optimistic
    const tempMsg = { _id: Date.now().toString(), sender: me._id, content, createdAt: new Date(), readBy: [me._id] };
    setMessages(m => [...m, tempMsg]);

    try {
      await sendMessage(content);
      refetchConvos();
    } catch {
      toast.error("Failed to send message");
      setMessages(m => m.filter(msg => msg._id !== tempMsg._id));
    }
  };

  const handleTyping = (val: string) => {
    setInput(val);
    if (!typing) { setTyping(true); sendTyping(true); }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => { setTyping(false); sendTyping(false); }, 1500);
  };

  const filteredConvos = convos.filter((c: any) => {
    if (!searchQ) return true;
    const p = c.participants?.find((p: any) => p._id !== me._id);
    return p?.displayName?.toLowerCase().includes(searchQ.toLowerCase());
  });

  return (
    <Layout>
      {showCall && <CallOverlay call={call} onEnd={() => setShowCall(false)} />}

      <div style={{ display: "flex", height: "100vh", overflow: "hidden" }}>
        {/* Conversation list */}
        <div style={{
          width: 290, flexShrink: 0, borderRight: `1px solid ${C.border}`,
          display: "flex", flexDirection: "column",
        }}>
          <div style={{ padding: "16px 14px 10px" }}>
            <div style={{ fontSize: 18, fontWeight: 900, color: C.text,
              fontFamily: F.brand, marginBottom: 12 }}>Messages</div>
            <div style={{ display: "flex", gap: 10, alignItems: "center", background: C.s2,
              border: `1px solid ${C.border}`, borderRadius: 10, padding: "8px 12px" }}>
              <Search size={14} color={C.muted} />
              <input value={searchQ} onChange={e => setSearchQ(e.target.value)} placeholder="Search..."
                style={{ flex: 1, background: "transparent", border: "none", color: C.text,
                  fontFamily: F.body, fontSize: 13, outline: "none" }} />
            </div>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "0 10px" }}>
            {filteredConvos.length === 0 ? (
              <div style={{ textAlign: "center", padding: "30px 10px", color: C.muted, fontSize: 13 }}>
                No conversations yet
              </div>
            ) : (
              filteredConvos.map((c: any) => (
                <ConvoItem key={c._id} convo={c} selected={selectedId === c._id}
                  onSelect={() => setSelectedId(c._id)} myId={me._id} />
              ))
            )}
          </div>

          <div style={{ padding: "10px 10px", borderTop: `1px solid ${C.border}` }}>
            <Btn color={C.cyan} full size="sm"
              onClick={() => { /* TODO: open new DM modal */ }}>
              <Plus size={13} /> New Message
            </Btn>
          </div>
        </div>

        {/* Chat panel */}
        {selectedId ? (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
            {/* Header */}
            <div style={{ padding: "12px 20px", borderBottom: `1px solid ${C.border}`,
              display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
              <button onClick={() => setSelectedId(null)}
                style={{ background: "none", border: "none", cursor: "pointer",
                  color: C.muted, display: "none" }}>
                <ChevronLeft size={18} />
              </button>
              <Avatar name={partner?.displayName || "?"} src={partner?.avatar}
                size={38} color={C.cyan} online={partnerOnline} />
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: C.text }}>
                  {partner?.displayName}
                </div>
                <div style={{ fontSize: 11, color: partnerOnline ? C.green : C.muted }}>
                  {partnerOnline ? "● Online" : "○ Offline"}
                </div>
              </div>
              <div style={{ marginLeft: "auto", display: "flex", gap: 14, alignItems: "center" }}>
                <button onClick={() => { setShowCall(true); call.startCall(partner?._id); }}
                  style={{ background: "none", border: "none", cursor: "pointer", color: C.muted, padding: 4 }}>
                  <Phone size={18} />
                </button>
                <button onClick={() => { setShowCall(true); call.startCall(partner?._id); }}
                  style={{ background: "none", border: "none", cursor: "pointer", color: C.muted, padding: 4 }}>
                  <Video size={18} />
                </button>
                <button style={{ background: "none", border: "none", cursor: "pointer", color: C.muted, padding: 4 }}>
                  <MoreHorizontal size={18} />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px" }}>
              {messages.map((msg: any, i: number) => {
                const isMe = msg.sender === me._id || msg.sender?._id === me._id;
                const prev = messages[i - 1];
                const prevSame = prev && (prev.sender === msg.sender || prev.sender?._id === msg.sender?._id);
                return <MsgBubble key={msg._id} msg={msg} isMe={isMe} prevSameUser={prevSame} />;
              })}

              {partnerTyping && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                  <Avatar name={partner?.displayName || ""} src={partner?.avatar} size={26} color={C.cyan} />
                  <div style={{ background: C.s2, border: `1px solid ${C.border}`,
                    borderRadius: "18px 18px 18px 4px", padding: "10px 16px" }}>
                    <div style={{ display: "flex", gap: 4 }}>
                      {[0,1,2].map(i => (
                        <div key={i} style={{ width: 6, height: 6, borderRadius: "50%",
                          background: C.muted, animation: `pulse 1.2s ease ${i*0.2}s infinite` }} />
                      ))}
                    </div>
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <div style={{ padding: "12px 20px", borderTop: `1px solid ${C.border}`, flexShrink: 0 }}>
              <div style={{ display: "flex", gap: 10, alignItems: "center", background: C.s2,
                border: `1px solid ${C.border}`, borderRadius: 14, padding: "10px 14px" }}>
                <button style={{ background: "none", border: "none", cursor: "pointer", color: C.muted }}>
                  <Plus size={18} />
                </button>
                <input
                  value={input}
                  onChange={e => handleTyping(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && !e.shiftKey && handleSend()}
                  placeholder="Message..."
                  style={{ flex: 1, background: "transparent", border: "none", color: C.text,
                    fontFamily: F.body, fontSize: 14, outline: "none" }}
                />
                <button style={{ background: "none", border: "none", cursor: "pointer", color: C.muted }}>
                  <Smile size={18} />
                </button>
                <button onClick={handleSend} disabled={!input.trim()}
                  style={{ width: 32, height: 32, borderRadius: "50%", border: "none", cursor: "pointer",
                    background: input.trim() ? C.cyan + "25" : "transparent",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    transition: "all .15s ease" }}>
                  <Send size={14} color={input.trim() ? C.cyan : C.dim} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <EmptyState
              icon="💬"
              title="Select a conversation"
              description="Choose a conversation from the left or start a new one"
              action={<Btn color={C.cyan} onClick={() => {}}>
                <Plus size={14} /> New Message
              </Btn>}
            />
          </div>
        )}
      </div>
    </Layout>
  );
};

export default MessagesPage;
