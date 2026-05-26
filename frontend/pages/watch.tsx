/**
 * GenZPlug — /watch page
 * Public watch party lobby + in-party view with sync playback
 */
import type { NextPage } from "next";
import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/router";
import {
  Tv2, Play, Pause, Volume2, VolumeX, Maximize,
  Send, Users, Plus, Globe, Lock, Settings, X,
  SkipForward, ChevronRight, Eye, Radio,
} from "lucide-react";
import Layout from "@/components/layout/Layout";
import { Avatar, Card, Btn, Modal, Input, C, F, fmt, Spinner, EmptyState } from "@/components/ui";
import { watchApi } from "@/lib/api";
import { useWatchPartySocket } from "@/hooks/useSocket";
import { useUser } from "@/lib/store";
import useSWR from "swr";
import toast from "react-hot-toast";

// ─── Floating emoji animation ─────────────────────────────────────────────────
function FloatEmoji({ emoji, x }: { emoji: string; x: number }) {
  return (
    <div style={{
      position: "absolute", bottom: 0, left: `${x}%`,
      fontSize: 28, pointerEvents: "none", zIndex: 10,
      animation: "floatUp 2.5s ease forwards",
    }}>{emoji}</div>
  );
}

// ─── Video player mock ────────────────────────────────────────────────────────
function VideoPlayer({
  party, isHost, socket,
}: {
  party:   any;
  isHost:  boolean;
  socket:  ReturnType<typeof useWatchPartySocket>;
}) {
  const [playing,  setPlaying]  = useState(party?.playback?.isPlaying || false);
  const [muted,    setMuted]    = useState(false);
  const [position, setPosition] = useState(party?.playback?.position  || 0);
  const [floats,   setFloats]   = useState<{ id: number; emoji: string; x: number }[]>([]);
  const intervalRef = useRef<NodeJS.Timeout>();

  // Tick position when playing
  useEffect(() => {
    if (playing) {
      intervalRef.current = setInterval(() => setPosition(p => p + 1), 1000);
    } else {
      clearInterval(intervalRef.current);
    }
    return () => clearInterval(intervalRef.current);
  }, [playing]);

  // Listen for sync events from socket
  useEffect(() => {
    if (!socket.socket) return;
    socket.socket.on("watch:play",     ({ position: pos }: any) => { setPlaying(true);  setPosition(pos); });
    socket.socket.on("watch:pause",    ({ position: pos }: any) => { setPlaying(false); setPosition(pos); });
    socket.socket.on("watch:seek",     ({ position: pos }: any) => setPosition(pos));
    socket.socket.on("watch:reaction", ({ emoji }: any) => addFloat(emoji));
    return () => {
      socket.socket?.off("watch:play");
      socket.socket?.off("watch:pause");
      socket.socket?.off("watch:seek");
      socket.socket?.off("watch:reaction");
    };
  }, [socket.socket]);

  const addFloat = (emoji: string) => {
    const id = Date.now() + Math.random();
    const x  = Math.random() * 70 + 10;
    setFloats(f => [...f, { id, emoji, x }]);
    setTimeout(() => setFloats(f => f.filter(fl => fl.id !== id)), 2500);
  };

  const handlePlay = () => {
    if (!isHost) return toast("Only the host can control playback 🎬");
    const newPlaying = !playing;
    setPlaying(newPlaying);
    if (newPlaying) socket.play(position);
    else socket.pause(position);
  };

  const fmtTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${String(sec).padStart(2, "0")}`;
  };

  return (
    <div style={{ position: "relative", background: "#000", borderRadius: 16, overflow: "hidden" }}>
      {/* Video area */}
      <div style={{
        height: 380, display: "flex", alignItems: "center", justifyContent: "center",
        background: `linear-gradient(135deg, ${C.s2}, #000)`,
        position: "relative",
      }}>
        {party?.videoType === "youtube" && party.videoId ? (
          <iframe
            src={`https://www.youtube.com/embed/${party.videoId}?autoplay=0&controls=0`}
            style={{ width: "100%", height: "100%", border: "none" }}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope"
          />
        ) : (
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 72, marginBottom: 12 }}>🎬</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: C.text, fontFamily: F.brand }}>
              {party?.title || "Watch Party"}
            </div>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 6 }}>
              {fmtTime(position)} elapsed
            </div>
          </div>
        )}

        {/* Floating reactions */}
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
          {floats.map(f => <FloatEmoji key={f.id} emoji={f.emoji} x={f.x} />)}
        </div>

        {/* Host indicator */}
        {isHost && (
          <div style={{ position: "absolute", top: 12, left: 12, background: C.pink+"cc",
            color: "#fff", fontSize: 11, fontWeight: 800, padding: "4px 10px", borderRadius: 99 }}>
            👑 HOST
          </div>
        )}
      </div>

      {/* Controls */}
      <div style={{
        padding: "12px 16px", background: "rgba(6,6,15,.9)",
        display: "flex", alignItems: "center", gap: 12,
      }}>
        <button onClick={handlePlay} style={{
          width: 40, height: 40, borderRadius: "50%", border: "none",
          background: C.cyan + "25", cursor: isHost ? "pointer" : "default",
          display: "flex", alignItems: "center", justifyContent: "center",
          opacity: isHost ? 1 : 0.5,
        }}>
          {playing
            ? <Pause size={18} color={C.cyan} />
            : <Play  size={18} color={C.cyan} />}
        </button>

        {/* Seek bar */}
        <div style={{ flex: 1, height: 4, background: C.s2, borderRadius: 99,
          position: "relative", cursor: isHost ? "pointer" : "default" }}>
          <div style={{ width: `${Math.min((position / 7200) * 100, 100)}%`,
            height: "100%", background: C.cyan, borderRadius: 99 }} />
        </div>

        <span style={{ fontSize: 12, color: C.muted, fontFamily: F.brand, minWidth: 50 }}>
          {fmtTime(position)}
        </span>

        <button onClick={() => setMuted(m => !m)} style={{ background:"none",border:"none",cursor:"pointer" }}>
          {muted ? <VolumeX size={18} color={C.muted} /> : <Volume2 size={18} color={C.muted} />}
        </button>
        <Maximize size={16} color={C.muted} style={{ cursor: "pointer" }} />
      </div>
    </div>
  );
}

// ─── Create Watch Party Modal ─────────────────────────────────────────────────
function CreatePartyModal({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (p: any) => void }) {
  const [title,     setTitle]     = useState("");
  const [url,       setUrl]       = useState("");
  const [isPublic,  setIsPublic]  = useState(true);
  const [loading,   setLoading]   = useState(false);

  const videoTypeFromUrl = (u: string) => {
    if (/youtube\.com|youtu\.be/.test(u)) return "youtube";
    return "external";
  };

  const extractYouTubeId = (u: string) => {
    const m = u.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    return m ? m[1] : null;
  };

  const handleCreate = async () => {
    if (!title.trim() || !url.trim()) return toast.error("Title and URL required");
    setLoading(true);
    try {
      const videoType = videoTypeFromUrl(url);
      const videoId   = videoType === "youtube" ? extractYouTubeId(url) || undefined : undefined;
      const { data }  = await watchApi.create({ title, videoUrl: url, videoType, videoId, isPublic });
      await watchApi.start(data.party._id);
      toast.success("Watch party started! 🎬");
      onCreate(data.party);
      onClose();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to create party");
    } finally { setLoading(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="🎬 Start a Watch Party" width={480}
      footer={
        <div style={{ display:"flex",gap:10,justifyContent:"flex-end" }}>
          <Btn color={C.muted} variant="outline" onClick={onClose}>Cancel</Btn>
          <Btn color={C.cyan} loading={loading} onClick={handleCreate}>Start Party 🍿</Btn>
        </div>
      }>
      <div style={{ display:"flex",flexDirection:"column",gap:16 }}>
        <Input label="PARTY TITLE" value={title} onChange={e=>setTitle(e.target.value)}
          placeholder="Movie Night, Study Stream, etc." />
        <Input label="VIDEO URL" value={url} onChange={e=>setUrl(e.target.value)}
          placeholder="https://youtube.com/watch?v=... or direct video URL" />
        <div style={{ display:"flex",gap:12 }}>
          {[
            { v:true,  l:"🌍 Public",  d:"Anyone can join" },
            { v:false, l:"🔒 Private", d:"Invite only"     },
          ].map(opt => (
            <div key={String(opt.v)} onClick={() => setIsPublic(opt.v)}
              style={{ flex:1,padding:"12px",borderRadius:12,cursor:"pointer",
                background:isPublic===opt.v?C.cyan+"15":C.glass,
                border:`1.5px solid ${isPublic===opt.v?C.cyan+"50":C.border}`,
                textAlign:"center",transition:"all .15s ease" }}>
              <div style={{ fontSize:14,fontWeight:700,color:isPublic===opt.v?C.cyan:C.text }}>{opt.l}</div>
              <div style={{ fontSize:11,color:C.muted }}>{opt.d}</div>
            </div>
          ))}
        </div>
        <div style={{ padding:"10px 14px",borderRadius:10,background:C.purple+"10",
          border:`1px solid ${C.purple}25`,fontSize:12,color:C.muted }}>
          💡 YouTube links will embed directly. All viewers' playback is synced to the host.
        </div>
      </div>
    </Modal>
  );
}

// ─── Party lobby card ─────────────────────────────────────────────────────────
function PartyCard({ party, onJoin }: { party: any; onJoin: (p: any) => void }) {
  return (
    <Card onClick={() => onJoin(party)} style={{ padding: 18 }}>
      <div style={{ display:"flex",alignItems:"center",gap:12,marginBottom:12 }}>
        <div style={{ width:48,height:48,borderRadius:12,background:C.purple+"20",
          display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,flexShrink:0 }}>
          🎬
        </div>
        <div style={{ flex:1,minWidth:0 }}>
          <div style={{ fontSize:14,fontWeight:800,color:C.text,overflow:"hidden",
            textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{party.title}</div>
          <div style={{ fontSize:12,color:C.muted }}>
            Hosted by {party.host?.displayName}
            {party.host?.isVerified && <span style={{ color:C.cyan }}> ✓</span>}
          </div>
        </div>
        {party.status === "live" && (
          <span style={{ padding:"3px 8px",borderRadius:99,background:C.pink+"25",
            color:C.pink,fontSize:10,fontWeight:900,flexShrink:0 }}>
            🔴 LIVE
          </span>
        )}
      </div>
      <div style={{ display:"flex",alignItems:"center",gap:16,fontSize:12,color:C.muted }}>
        <span><Eye size={12} style={{ marginRight:4 }}/>{fmt(party.viewerCount || 0)} watching</span>
        <span>{party.isPublic ? <Globe size={12}/> : <Lock size={12}/>} {party.isPublic ? "Public" : "Private"}</span>
        <span style={{ marginLeft:"auto" }}>
          <Btn color={C.cyan} size="sm" onClick={e=>{e.stopPropagation();onJoin(party);}}>Join</Btn>
        </span>
      </div>
    </Card>
  );
}

// ─── Watch Page ───────────────────────────────────────────────────────────────
const WatchPage: NextPage = () => {
  const router = useRouter();
  const me     = useUser();
  const [activeParty, setActiveParty] = useState<any>(null);
  const [createOpen,  setCreateOpen]  = useState(false);
  const [chatLog,     setChatLog]     = useState<any[]>([]);
  const [chatMsg,     setChatMsg]     = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: partiesData, isLoading } = useSWR("/watch",
    () => watchApi.list().then(r => r.data), { refreshInterval: 10_000 });
  const parties = partiesData?.parties || [];

  const socket = useWatchPartySocket(activeParty?._id || null);
  const isHost = activeParty?.host?._id === me?._id || activeParty?.host === me?._id;

  // Socket listeners for active party
  useEffect(() => {
    if (!socket.socket || !activeParty) return;
    socket.socket.on("watch:chat", (msg: any) => {
      setChatLog(l => [...l.slice(-99), msg]);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior:"smooth" }), 50);
    });
    socket.socket.on("watch:viewer_joined", ({ displayName }: any) => {
      setChatLog(l => [...l, { system: true, text: `${displayName} joined the party 🎉` }]);
    });
    socket.socket.on("watch:viewer_left", ({ userId }: any) => {});
    return () => {
      socket.socket?.off("watch:chat");
      socket.socket?.off("watch:viewer_joined");
    };
  }, [socket.socket, activeParty]);

  const sendChat = () => {
    if (!chatMsg.trim()) return;
    socket.chat(chatMsg);
    setChatLog(l => [...l, { userId: me?._id, displayName: "You", message: chatMsg, at: Date.now() }]);
    setChatMsg("");
    setTimeout(() => bottomRef.current?.scrollIntoView({ behavior:"smooth" }), 50);
  };

  const handleReact = (emoji: string) => {
    socket.react(emoji);
  };

  const joinParty = async (party: any) => {
    try {
      const { data } = await watchApi.get(party._id);
      setActiveParty(data.party);
    } catch { toast.error("Failed to join party"); }
  };

  const leaveParty = async () => {
    if (isHost && activeParty) {
      await watchApi.end(activeParty._id).catch(() => {});
    }
    setActiveParty(null);
    setChatLog([]);
  };

  if (activeParty) {
    return (
      <Layout>
        <div style={{ display:"flex",height:"100vh",overflow:"hidden" }}>
          {/* Main area */}
          <div style={{ flex:1,display:"flex",flexDirection:"column",padding:20,gap:14,overflow:"hidden" }}>
            <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between" }}>
              <div>
                <div style={{ fontSize:18,fontWeight:900,color:C.text,fontFamily:F.brand }}>
                  {activeParty.title}
                </div>
                <div style={{ fontSize:12,color:C.muted }}>
                  Hosted by {activeParty.host?.displayName} · {fmt(activeParty.viewerCount||0)} watching
                </div>
              </div>
              <div style={{ display:"flex",gap:10 }}>
                {isHost && (
                  <Btn color={C.pink} size="sm" variant="outline" onClick={leaveParty}>
                    End Party
                  </Btn>
                )}
                <Btn color={C.muted} size="sm" variant="outline" onClick={leaveParty}>
                  <X size={13}/> Leave
                </Btn>
              </div>
            </div>

            {/* Video player */}
            <VideoPlayer party={activeParty} isHost={isHost} socket={socket} />

            {/* Reactions */}
            <div style={{ display:"flex",gap:10,alignItems:"center" }}>
              {["😂","🔥","😱","❤️","👏","💀","🚀","✨","🎉","😭"].map(e => (
                <button key={e} onClick={()=>handleReact(e)} style={{
                  fontSize:22,background:C.glass,border:`1px solid ${C.border}`,
                  borderRadius:10,padding:"8px 10px",cursor:"pointer",
                  transition:"all .15s ease",flexShrink:0,
                }}
                  onMouseEnter={e2=>{e2.currentTarget.style.transform="scale(1.2)";}}
                  onMouseLeave={e2=>{e2.currentTarget.style.transform="scale(1)";}}
                >{e}</button>
              ))}
              {isHost && (
                <Btn color={C.pink} size="sm" style={{ marginLeft:"auto" }}
                  onClick={()=>{}}>
                  🎉 Party Mode
                </Btn>
              )}
            </div>

            {/* Viewers row */}
            <div style={{ display:"flex",alignItems:"center",gap:10 }}>
              <span style={{ fontSize:12,color:C.muted }}>Watching with:</span>
              <div style={{ display:"flex" }}>
                {[...Array(5)].map((_,i)=>(
                  <div key={i} style={{ marginLeft:i?-10:0,zIndex:5-i }}>
                    <Avatar name={["A","B","C","D","E"][i]} size={26}
                      color={[C.cyan,C.purple,C.pink,C.amber,C.blue][i]}/>
                  </div>
                ))}
              </div>
              <span style={{ fontSize:12,color:C.cyan }}>
                +{Math.max(0,(activeParty.viewerCount||0)-5)} more
              </span>
            </div>
          </div>

          {/* Chat panel */}
          <div style={{ width:280,borderLeft:`1px solid ${C.border}`,
            display:"flex",flexDirection:"column",flexShrink:0 }}>
            <div style={{ padding:"12px 14px",borderBottom:`1px solid ${C.border}`,
              display:"flex",justifyContent:"space-between",alignItems:"center" }}>
              <span style={{ fontSize:13,fontWeight:800,color:C.text }}>Live Chat</span>
              <span style={{ fontSize:11,color:C.green }}>
                ● {fmt(activeParty.viewerCount||1)} live
              </span>
            </div>
            <div style={{ flex:1,overflowY:"auto",padding:"12px 12px",
              display:"flex",flexDirection:"column",gap:8 }}>
              {chatLog.length === 0 && (
                <div style={{ textAlign:"center",color:C.dim,fontSize:12,padding:"20px 0" }}>
                  Be the first to say something! 👋
                </div>
              )}
              {chatLog.map((m,i)=>(
                m.system ? (
                  <div key={i} style={{ fontSize:11,color:C.dim,textAlign:"center",
                    fontStyle:"italic" }}>{m.text}</div>
                ) : (
                  <div key={i} style={{ display:"flex",gap:6,alignItems:"flex-start" }}>
                    <Avatar name={m.displayName||"?"} size={22}
                      color={m.userId===me?._id?C.purple:C.cyan}/>
                    <div style={{ fontSize:12,color:C.text,lineHeight:1.4 }}>
                      <span style={{ fontWeight:700,
                        color:m.userId===me?._id?C.purple:C.cyan }}>
                        {m.displayName?.split(" ")[0] || "User"}
                      </span>{" "}{m.message}
                    </div>
                  </div>
                )
              ))}
              <div ref={bottomRef}/>
            </div>
            <div style={{ padding:"10px 12px",borderTop:`1px solid ${C.border}` }}>
              <div style={{ display:"flex",gap:8,background:C.s2,
                borderRadius:10,padding:"8px 12px",border:`1px solid ${C.border}` }}>
                <input value={chatMsg} onChange={e=>setChatMsg(e.target.value)}
                  onKeyDown={e=>e.key==="Enter"&&sendChat()} placeholder="Say something..."
                  style={{ flex:1,background:"transparent",border:"none",color:C.text,
                    fontFamily:F.body,fontSize:12,outline:"none" }}/>
                <Send size={14} color={C.cyan} style={{ cursor:"pointer" }} onClick={sendChat}/>
              </div>
            </div>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div style={{ maxWidth:900,margin:"0 auto",padding:"24px 20px" }}>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:24 }}>
          <div>
            <div style={{ fontSize:24,fontWeight:900,fontFamily:F.brand,color:C.text,marginBottom:4 }}>
              📺 Watch Party
            </div>
            <div style={{ fontSize:14,color:C.muted }}>
              Watch videos together — synced in real-time with up to 500 people
            </div>
          </div>
          <Btn color={C.cyan} size="md" icon={<Plus size={14}/>}
            onClick={()=>setCreateOpen(true)}>
            Start a Party
          </Btn>
        </div>

        {/* Live parties */}
        <div style={{ marginBottom:28 }}>
          <div style={{ fontSize:14,fontWeight:800,color:C.muted,marginBottom:14,
            display:"flex",alignItems:"center",gap:6,letterSpacing:.5 }}>
            <span style={{ width:8,height:8,borderRadius:"50%",background:C.pink,
              display:"inline-block",animation:"pulse 1.5s ease infinite" }}/>
            LIVE NOW
          </div>
          {isLoading ? (
            <div style={{ display:"flex",justifyContent:"center",padding:40 }}><Spinner size={28}/></div>
          ) : parties.filter((p:any)=>p.status==="live").length === 0 ? (
            <EmptyState icon="📺" title="No live parties right now"
              description="Be the first to start one!"
              action={<Btn color={C.cyan} onClick={()=>setCreateOpen(true)}>
                <Plus size={13}/> Start Party
              </Btn>}/>
          ) : (
            <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))",gap:14 }}>
              {parties.filter((p:any)=>p.status==="live").map((p:any)=>(
                <PartyCard key={p._id} party={p} onJoin={joinParty}/>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming / Waiting */}
        {parties.filter((p:any)=>p.status==="waiting").length > 0 && (
          <div>
            <div style={{ fontSize:14,fontWeight:800,color:C.muted,marginBottom:14,letterSpacing:.5 }}>
              STARTING SOON
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))",gap:14 }}>
              {parties.filter((p:any)=>p.status==="waiting").map((p:any)=>(
                <PartyCard key={p._id} party={p} onJoin={joinParty}/>
              ))}
            </div>
          </div>
        )}

        {/* How it works */}
        <div style={{ marginTop:40 }}>
          <div style={{ fontSize:15,fontWeight:900,color:C.text,fontFamily:F.brand,marginBottom:20 }}>
            How Watch Party Works
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:16 }}>
            {[
              { icon:"🎬",step:"1",title:"Start or Join",desc:"Create a party with any YouTube link or join a live one" },
              { icon:"🔄",step:"2",title:"Sync Playback",desc:"Everyone's video syncs to the host — play, pause, seek together" },
              { icon:"💬",step:"3",title:"React Live",desc:"Chat, send emoji reactions, and vibe together in real-time" },
            ].map(s=>(
              <Card key={s.step} style={{ padding:20,textAlign:"center" }}>
                <div style={{ fontSize:40,marginBottom:10 }}>{s.icon}</div>
                <div style={{ fontSize:11,color:C.cyan,fontWeight:800,marginBottom:6,
                  fontFamily:F.brand }}>STEP {s.step}</div>
                <div style={{ fontSize:14,fontWeight:800,color:C.text,marginBottom:6 }}>{s.title}</div>
                <div style={{ fontSize:12,color:C.muted }}>{s.desc}</div>
              </Card>
            ))}
          </div>
        </div>
      </div>

      <CreatePartyModal open={createOpen} onClose={()=>setCreateOpen(false)}
        onCreate={party=>{joinParty(party);}}/>
    </Layout>
  );
};

export default WatchPage;
