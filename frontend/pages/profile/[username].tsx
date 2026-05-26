/**
 * GenZPlug — /profile/[username] page
 */
import type { NextPage, GetServerSideProps } from "next";
import { useState } from "react";
import { useRouter } from "next/router";
import { Crown, Star, Users, Eye, DollarSign, TrendingUp, Gift, MessageSquare } from "lucide-react";
import Layout from "@/components/layout/Layout";
import {
  Avatar, Card, Btn, Tag, RarityBadge, Skeleton, EmptyState,
  XPBar, ProgressBar, StatTile, C, F, fmt,
} from "@/components/ui";
import { useProfile, useUserPosts, useInfiniteScroll } from "@/hooks/useData";
import { useUser } from "@/lib/store";

const ACHIEVEMENT_LIST = [
  { icon:"👑", title:"Diamond Rank",   desc:"Top 1% on the platform",    col:C.amber  },
  { icon:"🔥", title:"On Fire",        desc:"30-day posting streak",      col:C.pink   },
  { icon:"⚡", title:"Speedster",      desc:"MVP in 10 game sessions",    col:C.cyan   },
  { icon:"🌟", title:"Creator Star",   desc:"10,000 followers reached",   col:C.purple },
  { icon:"💰", title:"High Earner",    desc:"$1,000+ total earnings",     col:C.green  },
  { icon:"🎯", title:"Sharpshooter",   desc:"100 competitive wins",       col:C.blue   },
  { icon:"🌍", title:"Global Reach",   desc:"Followers in 20+ countries", col:C.cyan   },
  { icon:"💎", title:"OG Member",      desc:"Joined in early beta",       col:C.amber  },
];

type Tab = "posts" | "media" | "merch" | "achievements" | "collectibles";

const ProfilePage: NextPage = () => {
  const router   = useRouter();
  const username = router.query.username as string;
  const me       = useUser();

  const [tab, setTab] = useState<Tab>("posts");

  // Fetch profile by username (route returns user obj)
  const { user, isLoading, follow } = useProfile(username ? `by-username/${username}` : null);
  const { posts, hasMore, loadMore } = useUserPosts(user?._id || null);
  const sentinelRef = useInfiniteScroll(loadMore, hasMore);

  const isMe   = me?._id === user?._id;
  const tabs: Tab[] = ["posts","media","merch","achievements","collectibles"];

  if (isLoading) return (
    <Layout>
      <div style={{ maxWidth: 800, margin: "0 auto", padding: 24 }}>
        <Skeleton height={180} radius={0} style={{ marginBottom: 0 }} />
        <div style={{ padding: "0 24px", marginTop: -46 }}>
          <div style={{ display: "flex", gap: 16, marginBottom: 20 }}>
            <Skeleton width={88} height={88} radius={99} />
            <div style={{ paddingTop: 50, flex: 1 }}>
              <Skeleton width={180} height={22} style={{ marginBottom: 8 }} />
              <Skeleton width={100} height={14} />
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );

  if (!user) return (
    <Layout>
      <EmptyState icon="👻" title="User not found" description="This profile doesn't exist or was deleted" />
    </Layout>
  );

  return (
    <Layout>
      <div style={{ maxWidth: 800, margin: "0 auto" }}>
        {/* Banner */}
        <div style={{
          height: 200, position: "relative", overflow: "hidden",
          borderBottom: `1px solid ${C.border}`,
          background: user.banner
            ? `url(${user.banner}) center/cover`
            : `linear-gradient(135deg, ${C.purple}30, ${C.cyan}18)`,
        }}>
          {!user.banner && (
            <div style={{ position: "absolute", inset: 0, display: "flex",
              alignItems: "center", justifyContent: "center", fontSize: 100, opacity: .06 }}>
              🎮
            </div>
          )}
        </div>

        <div style={{ padding: "0 28px 32px", marginTop: -50 }}>
          {/* Header row */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 20 }}>
            <div style={{ display: "flex", gap: 16 }}>
              <div style={{ width: 96, height: 96, borderRadius: "50%", flexShrink: 0,
                border: `3px solid ${C.bg}`, overflow: "hidden",
                background: C.purple + "22", display: "flex", alignItems: "center", justifyContent: "center" }}>
                {user.avatar
                  ? <img src={user.avatar} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  : <span style={{ fontSize: 40 }}>🎮</span>}
              </div>
              <div style={{ paddingTop: 56 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 22, fontWeight: 900, color: C.text, fontFamily: F.brand }}>
                    {user.displayName}
                  </span>
                  {user.isVerified && <span style={{ color: C.cyan, fontSize: 16 }}>✓</span>}
                  {user.role === "creator" && <Crown size={16} color={C.amber} />}
                </div>
                <div style={{ fontSize: 13, color: C.muted }}>
                  @{user.username} · Lv.{user.level}
                </div>
              </div>
            </div>

            {/* Action buttons */}
            <div style={{ display: "flex", gap: 10, paddingTop: 58 }}>
              {isMe ? (
                <>
                  <Btn color={C.cyan} size="sm" onClick={() => router.push("/settings/profile")}>
                    Edit Profile
                  </Btn>
                  <Btn color={C.muted} size="sm" variant="outline" onClick={() => router.push("/creator")}>
                    Studio
                  </Btn>
                </>
              ) : (
                <>
                  <Btn color={C.cyan} size="sm" onClick={follow}>
                    {user.isFollowing ? "Unfollow" : "+ Follow"}
                  </Btn>
                  <Btn color={C.muted} size="sm" variant="outline"
                    onClick={() => router.push(`/messages?user=${user._id}`)}>
                    <MessageSquare size={13} /> Message
                  </Btn>
                  <Btn color={C.green} size="sm" variant="outline" onClick={() => {}}>
                    <Gift size={13} /> Tip
                  </Btn>
                </>
              )}
            </div>
          </div>

          {/* Bio */}
          {user.bio && (
            <p style={{ fontSize: 14, color: C.text, lineHeight: 1.65, marginBottom: 14 }}>{user.bio}</p>
          )}

          {/* Badges */}
          {user.badges?.length > 0 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 18 }}>
              {user.badges.map((b: any, i: number) => (
                <span key={i} style={{ fontSize: 22, background: C.glass,
                  border: `1px solid ${C.border}`, borderRadius: 8, padding: "4px 8px" }}>
                  {b.icon || b}
                </span>
              ))}
            </div>
          )}

          {/* Stats row */}
          <div style={{ display: "flex", gap: 32, marginBottom: 22 }}>
            {[
              { l:"Followers",  v: fmt(user.followerCount  ?? user.followers?.length ?? 0), col: C.cyan   },
              { l:"Following",  v: fmt(user.followingCount ?? user.following?.length  ?? 0), col: C.purple },
              { l:"Posts",      v: fmt(user.stats?.totalPosts ?? 0),                         col: C.pink   },
              { l:"Views",      v: fmt(user.stats?.totalViews ?? 0),                         col: C.amber  },
              ...(user.isCreator ? [{ l:"Earned", v:`$${((user.stats?.totalEarnings || 0)/1000).toFixed(1)}K`, col:C.green }] : []),
            ].map(s => (
              <div key={s.l} style={{ textAlign: "center", cursor: "pointer" }}>
                <div style={{ fontSize: 22, fontWeight: 900, color: s.col, fontFamily: F.brand }}>{s.v}</div>
                <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>{s.l}</div>
              </div>
            ))}
          </div>

          {/* XP bar */}
          <div style={{ marginBottom: 24 }}>
            <XPBar xp={user.xp || 0} level={user.level || 1} />
          </div>

          {/* Tabs */}
          <div style={{ display: "flex", borderBottom: `1px solid ${C.border}`, marginBottom: 24 }}>
            {tabs.map(t => (
              <button key={t} onClick={() => setTab(t)} style={{
                padding: "10px 18px", border: "none",
                borderBottom: `2px solid ${tab === t ? C.cyan : "transparent"}`,
                color: tab === t ? C.cyan : C.muted, background: "transparent",
                cursor: "pointer", fontFamily: F.body, fontWeight: 700,
                fontSize: 13, textTransform: "capitalize", transition: "all .15s ease",
              }}>{t}</button>
            ))}
          </div>

          {/* Tab content */}
          {tab === "posts" && (
            <div>
              {posts.length === 0 && (
                <EmptyState icon="📝" title="No posts yet"
                  description={isMe ? "Share your first post!" : `${user.displayName} hasn't posted yet`} />
              )}
              {posts.map((post: any) => (
                <Card key={post._id} style={{ marginBottom: 14 }}>
                  <p style={{ fontSize: 14, color: C.text, lineHeight: 1.65, marginBottom: 10 }}>{post.content}</p>
                  <div style={{ display: "flex", gap: 14, fontSize: 12, color: C.muted }}>
                    <span>❤️ {fmt(post.likeCount ?? post.likes?.length ?? 0)}</span>
                    <span>💬 {fmt(post.commentCount ?? 0)}</span>
                    <span>🔁 {fmt(post.shares ?? 0)}</span>
                    <span>👁 {fmt(post.views ?? 0)}</span>
                  </div>
                </Card>
              ))}
              {hasMore && <div ref={sentinelRef} style={{ display:"flex",justifyContent:"center",padding:20 }}/>}
            </div>
          )}

          {tab === "media" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8 }}>
              {posts.filter((p: any) => p.media?.length > 0).length === 0 ? (
                <div style={{ gridColumn: "1/-1" }}>
                  <EmptyState icon="🖼️" title="No media yet" />
                </div>
              ) : (
                posts.filter((p: any) => p.media?.length > 0).map((post: any) => (
                  post.media.map((m: any, i: number) => (
                    <div key={`${post._id}-${i}`} style={{ aspectRatio: "1", borderRadius: 10,
                      overflow: "hidden", cursor: "pointer" }}>
                      <img src={m.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    </div>
                  ))
                ))
              )}
            </div>
          )}

          {tab === "achievements" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(160px,1fr))", gap: 12 }}>
              {ACHIEVEMENT_LIST.map((a, i) => (
                <Card key={i} style={{ padding: 18, textAlign: "center",
                  opacity: i < (user.level || 1) / 5 ? 1 : 0.4,
                  borderColor: i < (user.level || 1) / 5 ? a.col + "40" : C.border }}>
                  <div style={{ fontSize: 38, marginBottom: 10 }}>{a.icon}</div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: a.col, marginBottom: 4 }}>{a.title}</div>
                  <div style={{ fontSize: 11, color: C.muted }}>{a.desc}</div>
                </Card>
              ))}
            </div>
          )}

          {tab === "collectibles" && (
            <div style={{ textAlign: "center", padding: "40px 0", color: C.muted }}>
              <div style={{ fontSize: 48, marginBottom: 12 }}>🎨</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: C.text, marginBottom: 8 }}>Collectibles</div>
              <div style={{ fontSize: 14 }}>Check out the store to start collecting!</div>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default ProfilePage;
