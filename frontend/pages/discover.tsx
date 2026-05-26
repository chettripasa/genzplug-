/**
 * GenZPlug — /discover page
 */
import type { NextPage } from "next";
import { useState } from "react";
import { useRouter } from "next/router";
import { Search, TrendingUp, Users, Hash, X } from "lucide-react";
import Layout from "@/components/layout/Layout";
import { Avatar, Card, Btn, Tag, Spinner, EmptyState, C, F, fmt } from "@/components/ui";
import { useSearch, useDebounce } from "@/hooks/useData";
import useSWR from "swr";

type SearchTab = "all" | "users" | "posts" | "servers";

const DiscoverPage: NextPage = () => {
  const router    = useRouter();
  const [query,   setQuery]   = useState((router.query.q as string) || "");
  const [tab,     setTab]     = useState<SearchTab>("all");

  const { results, isLoading } = useSearch(query, tab);
  const { data: trendData } = useSWR("/search/trending-tags", null);
  const { data: recData   } = useSWR("/recommendations/users?limit=8",   null);
  const { data: srvData   } = useSWR("/recommendations/servers?limit=6", null);

  const trending = trendData?.tags     || [];
  const recUsers = recData?.users      || [];
  const recSrvs  = srvData?.servers    || [];
  const hasQuery = query.length >= 2;

  return (
    <Layout>
      <div style={{ maxWidth: 900, margin: "0 auto", padding: "24px 20px" }}>
        <div style={{ fontSize: 24, fontWeight: 900, fontFamily: F.brand, color: C.text, marginBottom: 20 }}>
          🔍 Discover
        </div>

        {/* Search bar */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, background: C.s2,
          border: `1px solid ${C.border}`, borderRadius: 14, padding: "12px 18px", marginBottom: 24,
          transition: "border-color .15s ease" }}
          onFocus={e => e.currentTarget.style.borderColor = C.cyan + "60"}
          onBlur={e  => e.currentTarget.style.borderColor = C.border}>
          <Search size={18} color={C.muted} />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search users, servers, posts, tags..."
            style={{ flex: 1, background: "transparent", border: "none", color: C.text,
              fontFamily: F.body, fontSize: 15, outline: "none" }}
            autoFocus
          />
          {query && (
            <button onClick={() => setQuery("")}
              style={{ background: "none", border: "none", cursor: "pointer", color: C.muted }}>
              <X size={16} />
            </button>
          )}
          {isLoading && <Spinner size={16} />}
        </div>

        {/* Search type tabs */}
        {hasQuery && (
          <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
            {(["all","users","posts","servers"] as SearchTab[]).map(t => (
              <button key={t} onClick={() => setTab(t)} style={{
                padding: "7px 16px", borderRadius: 99,
                background:  tab === t ? C.purple + "25" : C.glass,
                border:     `1px solid ${tab === t ? C.purple+"40" : C.border}`,
                color:       tab === t ? C.purple : C.muted,
                fontFamily: F.body, fontWeight: 700, fontSize: 12, cursor: "pointer",
                textTransform: "capitalize", transition: "all .15s ease",
              }}>{t}</button>
            ))}
          </div>
        )}

        {/* Search results */}
        {hasQuery && results && (
          <div style={{ marginBottom: 32 }}>
            {/* Users */}
            {(tab === "all" || tab === "users") && results.users?.length > 0 && (
              <div style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: C.muted, marginBottom: 12,
                  letterSpacing: .5, display: "flex", alignItems: "center", gap: 6 }}>
                  <Users size={14} /> USERS
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {results.users.map((u: any) => (
                    <Card key={u._id} onClick={() => router.push(`/profile/${u.username}`)}
                      style={{ padding: 14, display: "flex", alignItems: "center", gap: 14 }}>
                      <Avatar name={u.displayName} src={u.avatar} size={44} color={C.cyan} />
                      <div style={{ flex: 1 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <span style={{ fontSize: 14, fontWeight: 700, color: C.text }}>{u.displayName}</span>
                          {u.isVerified && <span style={{ color: C.cyan }}>✓</span>}
                        </div>
                        <div style={{ fontSize: 12, color: C.muted }}>@{u.username} · Lv.{u.level}</div>
                      </div>
                      <Btn color={C.cyan} size="sm" onClick={e => { e.stopPropagation(); }}>Follow</Btn>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {/* Posts */}
            {(tab === "all" || tab === "posts") && results.posts?.length > 0 && (
              <div style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: C.muted, marginBottom: 12, letterSpacing: .5 }}>
                  📝 POSTS
                </div>
                {results.posts.map((p: any) => (
                  <Card key={p._id} style={{ padding: 16, marginBottom: 10 }}
                    onClick={() => router.push(`/post/${p._id}`)}>
                    <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 8 }}>
                      <Avatar name={p.author?.displayName} src={p.author?.avatar} size={30} color={C.purple} />
                      <span style={{ fontSize: 13, fontWeight: 700, color: C.text }}>{p.author?.displayName}</span>
                      <span style={{ fontSize: 11, color: C.dim, marginLeft: "auto" }}>
                        {fmt(p.likes?.length || 0)} likes
                      </span>
                    </div>
                    <p style={{ fontSize: 14, color: C.text, lineHeight: 1.6 }}>
                      {p.content?.slice(0, 180)}{p.content?.length > 180 ? "..." : ""}
                    </p>
                    {p.tags?.length > 0 && (
                      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                        {p.tags.slice(0,3).map((t: string) => <Tag key={t} color={C.purple}>{t}</Tag>)}
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            )}

            {/* Servers */}
            {(tab === "all" || tab === "servers") && results.servers?.length > 0 && (
              <div style={{ marginBottom: 24 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: C.muted, marginBottom: 12, letterSpacing: .5 }}>
                  🖥️ SERVERS
                </div>
                {results.servers.map((s: any) => (
                  <Card key={s._id} onClick={() => router.push(`/servers/${s._id}`)}
                    style={{ padding: 16, display: "flex", alignItems: "center", gap: 14, marginBottom: 10 }}>
                    <div style={{ width: 48, height: 48, borderRadius: 12, fontSize: 24,
                      background: C.cyan+"15", border: `1px solid ${C.cyan}30`,
                      display: "flex", alignItems: "center", justifyContent: "center" }}>
                      {s.icon || "🖥️"}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 14, fontWeight: 800, color: C.text }}>{s.name}</div>
                      <div style={{ fontSize: 12, color: C.muted }}>{fmt(s.memberCount)} members · {s.category}</div>
                    </div>
                    <Btn color={C.cyan} size="sm" onClick={e => e.stopPropagation()}>Join</Btn>
                  </Card>
                ))}
              </div>
            )}

            {/* No results */}
            {!results.users?.length && !results.posts?.length && !results.servers?.length && (
              <EmptyState icon="🔭" title="No results found"
                description={`Nothing found for "${query}". Try different keywords.`} />
            )}
          </div>
        )}

        {/* Discovery content (no search) */}
        {!hasQuery && (
          <>
            {/* Trending tags */}
            <div style={{ marginBottom: 32 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                <TrendingUp size={16} color={C.amber} />
                <span style={{ fontSize: 15, fontWeight: 900, color: C.text, fontFamily: F.brand }}>Trending</span>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {(trending.length > 0 ? trending : [
                  {tag:"GamingLife"},{tag:"CreatorEconomy"},{tag:"NeonVibes"},
                  {tag:"WatchParty"},{tag:"TechBuild"},{tag:"DiamondRank"},
                  {tag:"GenZLife"},{tag:"ShipIt"},{tag:"AI"},{tag:"Grind"},
                ]).map((t: any) => (
                  <button key={t.tag} onClick={() => setQuery(t.tag)} style={{
                    padding: "8px 16px", borderRadius: 99, background: C.purple+"15",
                    border: `1px solid ${C.purple}30`, color: C.purple, cursor: "pointer",
                    fontFamily: F.body, fontWeight: 700, fontSize: 13, transition: "all .15s ease",
                  }}
                    onMouseEnter={e => e.currentTarget.style.background = C.purple+"28"}
                    onMouseLeave={e => e.currentTarget.style.background = C.purple+"15"}>
                    #{t.tag}
                    {t.count && <span style={{ fontSize: 10, marginLeft: 5, opacity: .6 }}>{fmt(t.count)}</span>}
                  </button>
                ))}
              </div>
            </div>

            {/* People to follow */}
            <div style={{ marginBottom: 32 }}>
              <div style={{ fontSize: 15, fontWeight: 900, color: C.text, fontFamily: F.brand, marginBottom: 14 }}>
                👥 People You May Know
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))", gap: 12 }}>
                {(recUsers.length > 0 ? recUsers : [
                  {_id:"1",displayName:"ZenithKai",  username:"zenithkai",  followers:["","",""],  isVerified:true },
                  {_id:"2",displayName:"LunaDrift",  username:"lunadrift",  followers:["","","",""],isVerified:true },
                  {_id:"3",displayName:"ByteStorm",  username:"bytestorm",  followers:["",""],      isVerified:false},
                  {_id:"4",displayName:"VelvetPulse",username:"velvetpulse",followers:["","",""],   isVerified:false},
                ]).map((u: any, i: number) => (
                  <Card key={u._id} style={{ padding: 18, textAlign: "center" }}>
                    <div style={{ display: "flex", justifyContent: "center", marginBottom: 10 }}>
                      <Avatar name={u.displayName} src={u.avatar} size={52}
                        color={[C.cyan,C.purple,C.pink,C.amber][i%4]} online />
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: C.text, marginBottom: 2 }}>
                      {u.displayName}
                      {u.isVerified && <span style={{ color: C.cyan, marginLeft: 4 }}>✓</span>}
                    </div>
                    <div style={{ fontSize: 12, color: C.muted, marginBottom: 6 }}>@{u.username}</div>
                    <div style={{ fontSize: 11, color: C.muted, marginBottom: 12 }}>
                      {fmt(u.followers?.length || u.followerCount || 0)} followers
                      {u.mutualConnections > 0 && ` · ${u.mutualConnections} mutual`}
                    </div>
                    <Btn color={C.cyan} full size="sm" onClick={() => {}}>+ Follow</Btn>
                  </Card>
                ))}
              </div>
            </div>

            {/* Popular servers */}
            <div>
              <div style={{ fontSize: 15, fontWeight: 900, color: C.text, fontFamily: F.brand, marginBottom: 14 }}>
                🖥️ Servers For You
              </div>
              {(recSrvs.length > 0 ? recSrvs : [
                {_id:"1",name:"Gaming Hub",icon:"🎮",memberCount:45230,onlineCount:2341,category:"Gaming"},
                {_id:"2",name:"Creator Lounge",icon:"🎨",memberCount:23100,onlineCount:891,category:"Creative"},
                {_id:"3",name:"Tech Builders",icon:"⚡",memberCount:18400,onlineCount:1234,category:"Tech"},
              ]).map((s: any) => (
                <Card key={s._id} onClick={() => router.push(`/servers/${s._id}`)}
                  style={{ padding: 16, display: "flex", alignItems: "center", gap: 14, marginBottom: 10 }}>
                  <div style={{ width: 50, height: 50, borderRadius: 14, fontSize: 26,
                    background: C.cyan+"15", border: `1px solid ${C.cyan}30`,
                    display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {s.icon}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 15, fontWeight: 800, color: C.text }}>{s.name}</div>
                    <div style={{ fontSize: 12, color: C.muted }}>
                      {fmt(s.memberCount)} members
                      {s.onlineCount && ` · ${fmt(s.onlineCount)} online`}
                      {s.category && ` · ${s.category}`}
                    </div>
                  </div>
                  <Btn color={C.cyan} size="sm" onClick={e => e.stopPropagation()}>Join</Btn>
                </Card>
              ))}
            </div>
          </>
        )}
      </div>
    </Layout>
  );
};

export default DiscoverPage;
