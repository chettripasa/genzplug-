/**
 * GenZPlug — /servers page (discovery + joined servers)
 */
import type { NextPage } from "next";
import { useState } from "react";
import { useRouter } from "next/router";
import { Plus, Search, Globe, Lock, Users, Hash } from "lucide-react";
import Layout from "@/components/layout/Layout";
import { Card, Btn, Tag, Spinner, Input, EmptyState, C, F, fmt } from "@/components/ui";
import { serversApi } from "@/lib/api";
import useSWR from "swr";
import toast from "react-hot-toast";

const CATEGORIES = ["All","Gaming","Creative","Tech","Music","Entertainment","Sports","Education","Other"];

const ServersPage: NextPage = () => {
  const router   = useRouter();
  const [search, setSearch]   = useState("");
  const [cat,    setCat]      = useState("All");
  const [code,   setCode]     = useState("");
  const [joining,setJoining]  = useState<string|null>(null);

  const { data: mySrvData } = useSWR("/servers/me",
    () => serversApi.getMyServers().then(r=>r.data));
  const { data: discoverData, isLoading } = useSWR(
    ["/servers",search,cat],
    () => serversApi.discover({...(search&&{q:search}),...(cat!=="All"&&{category:cat})}).then(r=>r.data),
    { revalidateOnFocus:false }
  );

  const myServers    = mySrvData?.servers  || [];
  const discServers  = discoverData?.servers || [];

  const joinServer = async (serverId: string) => {
    // Get invite code from server detail first
    const { data } = await serversApi.getServer(serverId);
    const code = data.server?.inviteCode;
    if (!code) return toast.error("No invite code available");
    await joinByCode(code);
  };

  const joinByCode = async (inviteCode?: string) => {
    const c = (inviteCode || code).toUpperCase().trim();
    if (!c) return toast.error("Enter an invite code");
    setJoining(c);
    try {
      await serversApi.join(c);
      toast.success("Joined server! 🎉");
      router.push(`/servers/${c}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Invalid invite code");
    } finally { setJoining(null); }
  };

  return (
    <Layout>
      <div style={{ maxWidth:1000,margin:"0 auto",padding:"24px 20px" }}>
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:24 }}>
          <div>
            <div style={{ fontSize:24,fontWeight:900,fontFamily:F.brand,color:C.text,marginBottom:4 }}>
              🖥️ Servers
            </div>
            <div style={{ fontSize:14,color:C.muted }}>
              Communities built around shared interests
            </div>
          </div>
          <Btn color={C.cyan} icon={<Plus size={14}/>}
            onClick={()=>router.push("/servers/create")}>
            Create Server
          </Btn>
        </div>

        {/* Join by code */}
        <Card style={{ padding:18,marginBottom:24 }}>
          <div style={{ fontSize:13,fontWeight:800,color:C.muted,marginBottom:12,letterSpacing:.5 }}>
            HAVE AN INVITE CODE?
          </div>
          <div style={{ display:"flex",gap:10 }}>
            <input value={code} onChange={e=>setCode(e.target.value.toUpperCase())}
              placeholder="Enter invite code (e.g. ABCD1234)"
              onKeyDown={e=>e.key==="Enter"&&joinByCode()}
              style={{ flex:1,padding:"10px 14px",background:C.s2,border:`1px solid ${C.border}`,
                borderRadius:10,color:C.text,fontFamily:F.brand,fontSize:14,outline:"none",
                letterSpacing:2 }}/>
            <Btn color={C.cyan} loading={!!joining} onClick={()=>joinByCode()}>Join</Btn>
          </div>
        </Card>

        {/* Joined servers */}
        {myServers.length > 0 && (
          <div style={{ marginBottom:28 }}>
            <div style={{ fontSize:14,fontWeight:800,color:C.muted,marginBottom:14,letterSpacing:.5 }}>
              YOUR SERVERS
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))",gap:12 }}>
              {myServers.map((s:any)=>(
                <Card key={s._id} onClick={()=>router.push(`/servers/${s._id}`)}
                  style={{ padding:16,cursor:"pointer" }}>
                  <div style={{ display:"flex",gap:10,alignItems:"center" }}>
                    <div style={{ width:44,height:44,borderRadius:12,background:C.cyan+"18",
                      border:`1px solid ${C.cyan}30`,display:"flex",alignItems:"center",
                      justifyContent:"center",fontSize:22,flexShrink:0 }}>
                      {s.icon||"🖥️"}
                    </div>
                    <div style={{ flex:1,minWidth:0 }}>
                      <div style={{ fontSize:13,fontWeight:700,color:C.text,overflow:"hidden",
                        textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{s.name}</div>
                      <div style={{ fontSize:11,color:C.green }}>
                        ● {fmt(s.onlineCount||0)} online
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Discover */}
        <div>
          <div style={{ fontSize:14,fontWeight:800,color:C.muted,marginBottom:14,letterSpacing:.5 }}>
            DISCOVER SERVERS
          </div>

          {/* Filters */}
          <div style={{ display:"flex",gap:12,marginBottom:16,flexWrap:"wrap" }}>
            <div style={{ flex:"1 1 220px",display:"flex",alignItems:"center",gap:8,background:C.s2,
              border:`1px solid ${C.border}`,borderRadius:10,padding:"8px 14px" }}>
              <Search size={14} color={C.muted}/>
              <input value={search} onChange={e=>setSearch(e.target.value)}
                placeholder="Search servers..." style={{ flex:1,background:"transparent",border:"none",
                  color:C.text,fontFamily:F.body,fontSize:13,outline:"none" }}/>
            </div>
            <div style={{ display:"flex",gap:6,flexWrap:"wrap" }}>
              {CATEGORIES.map(c=>(
                <button key={c} onClick={()=>setCat(c)} style={{
                  padding:"7px 12px",borderRadius:99,
                  background:cat===c?C.purple+"25":C.glass,
                  border:`1px solid ${cat===c?C.purple+"40":C.border}`,
                  color:cat===c?C.purple:C.muted,
                  fontFamily:F.body,fontWeight:700,fontSize:11,cursor:"pointer",
                  transition:"all .15s ease",
                }}>{c}</button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div style={{ display:"flex",justifyContent:"center",padding:40 }}><Spinner size={28}/></div>
          ) : discServers.length===0 ? (
            <EmptyState icon="🔭" title="No servers found" description="Try different search terms"/>
          ) : (
            <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))",gap:14 }}>
              {discServers.map((s:any)=>{
                const isJoined = myServers.some((m:any)=>m._id===s._id);
                return (
                  <Card key={s._id} style={{ padding:18 }}>
                    <div style={{ display:"flex",gap:12,alignItems:"center",marginBottom:12 }}>
                      <div style={{ width:52,height:52,borderRadius:14,background:C.cyan+"18",
                        border:`1px solid ${C.cyan}30`,display:"flex",alignItems:"center",
                        justifyContent:"center",fontSize:26,flexShrink:0 }}>{s.icon||"🖥️"}</div>
                      <div style={{ flex:1,minWidth:0 }}>
                        <div style={{ display:"flex",alignItems:"center",gap:6,marginBottom:2 }}>
                          <span style={{ fontSize:14,fontWeight:800,color:C.text }}>{s.name}</span>
                          {s.isVerified&&<span style={{ color:C.cyan,fontSize:12 }}>✓</span>}
                        </div>
                        <div style={{ fontSize:11,color:C.muted }}>
                          {fmt(s.memberCount||0)} members · {s.category}
                        </div>
                      </div>
                    </div>
                    {s.description&&(
                      <p style={{ fontSize:12,color:C.muted,lineHeight:1.5,marginBottom:12,
                        overflow:"hidden",display:"-webkit-box",
                        WebkitLineClamp:2,WebkitBoxOrient:"vertical" as any }}>
                        {s.description}
                      </p>
                    )}
                    <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center" }}>
                      <div style={{ display:"flex",gap:6 }}>
                        {s.tags?.slice(0,2).map((t:string)=>(
                          <Tag key={t} color={C.purple} size="sm">{t}</Tag>
                        ))}
                      </div>
                      {isJoined ? (
                        <Btn color={C.cyan} size="sm"
                          onClick={()=>router.push(`/servers/${s._id}`)}>
                          Open
                        </Btn>
                      ) : (
                        <Btn color={C.green} size="sm" loading={joining===s._id}
                          onClick={()=>joinServer(s._id)}>
                          Join
                        </Btn>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default ServersPage;
