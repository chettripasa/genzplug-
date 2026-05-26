/**
 * GenZPlug — /feed page
 */
import type { NextPage } from "next";
import { useState, useRef } from "react";
import {
  Heart, MessageCircle, Share2, Bookmark, MoreHorizontal,
  Crown, Plus, Video, Image as ImageIcon, Smile, Send, X,
  TrendingUp, Users, Zap,
} from "lucide-react";
import Layout from "@/components/layout/Layout";
import {
  Avatar, Card, Btn, Tag, Spinner, Skeleton, EmptyState,
  Modal, Input, Textarea, C, F, fmt,
} from "@/components/ui";
import { useFeed, useInfiniteScroll, useCreatePost, useUpload } from "@/hooks/useData";
import { useUser } from "@/lib/store";
import { searchApi } from "@/lib/api";
import useSWR from "swr";

// ─── Post Card ────────────────────────────────────────────────────────────────
function PostCard({ post, onLike }: { post: any; onLike: (id: string) => void }) {
  const [expanded,   setExpanded]   = useState(false);
  const [showMenu,   setShowMenu]   = useState(false);
  const [menuPos,    setMenuPos]    = useState({ x: 0, y: 0 });
  const [commenting, setCommenting] = useState(false);
  const [comment,    setComment]    = useState("");

  const colorMap: Record<number, string> = { 0:C.cyan, 1:C.purple, 2:C.pink, 3:C.amber };
  const avatarColor = colorMap[(post.author?.displayName?.charCodeAt(0) || 0) % 4];

  const contentPreview = post.content?.length > 280 && !expanded
    ? post.content.slice(0, 280) + "..."
    : post.content;

  return (
    <Card style={{ marginBottom: 16 }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <Avatar
          name={post.author?.displayName || "?"}
          src={post.author?.avatar}
          size={42}
          color={avatarColor}
          online
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: C.text }}>{post.author?.displayName}</span>
            {post.author?.isVerified && <span style={{ color: C.cyan, fontSize: 13 }}>✓</span>}
            {post.author?.role === "creator" && <Crown size={13} color={C.amber} />}
          </div>
          <div style={{ fontSize: 12, color: C.muted }}>
            @{post.author?.username} · {post.timeAgo || "recently"}
          </div>
        </div>
        <button
          onClick={e => { setMenuPos({ x: e.clientX, y: e.clientY }); setShowMenu(s => !s); }}
          style={{ background: "none", border: "none", cursor: "pointer", color: C.muted, padding: 4 }}>
          <MoreHorizontal size={18} />
        </button>
      </div>

      {/* Content */}
      {post.content && (
        <p style={{ fontSize: 15, color: C.text, lineHeight: 1.65, marginBottom: 12 }}>
          {contentPreview}
          {post.content?.length > 280 && !expanded && (
            <button onClick={() => setExpanded(true)}
              style={{ background: "none", border: "none", cursor: "pointer", color: C.cyan, fontSize: 13, marginLeft: 4 }}>
              See more
            </button>
          )}
        </p>
      )}

      {/* Media */}
      {post.media?.length > 0 && (
        <div style={{ marginBottom: 12, borderRadius: 12, overflow: "hidden" }}>
          {post.media[0].type === "image" && (
            <img src={post.media[0].url} alt="" style={{ width: "100%", maxHeight: 480, objectFit: "cover" }} />
          )}
        </div>
      )}

      {/* Tags */}
      {post.tags?.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
          {post.tags.slice(0, 4).map((t: string, i: number) =>
            <Tag key={t} color={i % 2 ? C.cyan : C.purple}>{t}</Tag>
          )}
        </div>
      )}

      {/* Actions */}
      <div style={{ display: "flex", gap: 2, borderTop: `1px solid ${C.border}`, paddingTop: 12 }}>
        {[
          {
            icon: Heart, count: fmt(post.likeCount ?? post.likes?.length ?? 0),
            active: post.isLiked, color: C.pink, fn: () => onLike(post._id),
          },
          {
            icon: MessageCircle, count: fmt(post.commentCount ?? 0),
            active: false, color: C.cyan, fn: () => setCommenting(c => !c),
          },
          {
            icon: Share2, count: fmt(post.shares ?? 0),
            active: false, color: C.purple, fn: () => {},
          },
          {
            icon: Bookmark, count: "",
            active: post.isSaved, color: C.amber, fn: () => {},
          },
        ].map(({ icon: Icon, count, active, color, fn }, i) => (
          <button key={i} onClick={fn} style={{
            flex: count ? 1 : "none" as any,
            display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
            padding: "8px 4px", borderRadius: 8, border: "none", cursor: "pointer",
            background: active ? color+"15" : "transparent",
            color: active ? color : C.muted,
            fontFamily: F.body, fontWeight: 600, fontSize: 13,
            transition: "all .15s ease",
          }}>
            <Icon size={15} fill={active ? color : "none"} color={active ? color : C.muted} strokeWidth={active ? 2.5 : 1.8} />
            {count}
          </button>
        ))}
      </div>

      {/* Comment box */}
      {commenting && (
        <div style={{ marginTop: 12, display: "flex", gap: 10, alignItems: "center" }}>
          <input
            value={comment}
            onChange={e => setComment(e.target.value)}
            placeholder="Write a comment..."
            style={{ flex: 1, background: C.s2, border: `1px solid ${C.border}`, borderRadius: 99,
              padding: "9px 16px", color: C.text, fontFamily: F.body, fontSize: 13, outline: "none" }}
          />
          <Btn color={C.cyan} size="sm" onClick={() => { setComment(""); setCommenting(false); }}>
            <Send size={13} /> Post
          </Btn>
        </div>
      )}
    </Card>
  );
}

// ─── Create Post Modal ────────────────────────────────────────────────────────
function CreatePostModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const user          = useUser();
  const { create, submitting } = useCreatePost();
  const { upload, progress, uploading } = useUpload();
  const [content,    setContent]    = useState("");
  const [tags,       setTags]       = useState("");
  const [visibility, setVisibility] = useState("public");
  const [mediaUrls,  setMediaUrls]  = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await upload(file, "post");
    if (url) setMediaUrls(m => [...m, url]);
  };

  const handleSubmit = async () => {
    if (!content.trim() && !mediaUrls.length) return;
    const tagList = tags.split(",").map(t => t.trim().replace(/^#/, "")).filter(Boolean);
    await create({
      content: content.trim(),
      tags: tagList,
      visibility,
      media: mediaUrls.map(url => ({ type: "image", url })),
    });
    setContent(""); setTags(""); setMediaUrls([]);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Create Post" width={560}
      footer={
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 12, color: C.muted }}>{content.length}/5000</span>
          <div style={{ display: "flex", gap: 10 }}>
            <Btn color={C.muted} variant="outline" onClick={onClose}>Cancel</Btn>
            <Btn color={C.cyan} loading={submitting} onClick={handleSubmit}>Post ⚡</Btn>
          </div>
        </div>
      }>
      <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
        <Avatar name={user?.displayName || ""} src={user?.avatar} size={40} />
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, color: C.text, fontSize: 14 }}>{user?.displayName}</div>
          <select value={visibility} onChange={e => setVisibility(e.target.value)}
            style={{ background: C.s2, border: `1px solid ${C.border}`, borderRadius: 8,
              padding: "3px 8px", color: C.muted, fontSize: 11, cursor: "pointer", outline: "none" }}>
            <option value="public">🌍 Public</option>
            <option value="followers">👥 Followers</option>
            <option value="private">🔒 Private</option>
          </select>
        </div>
      </div>

      <textarea
        value={content}
        onChange={e => setContent(e.target.value)}
        placeholder="What's on your mind? ⚡"
        maxLength={5000}
        style={{ width: "100%", minHeight: 140, background: "transparent", border: "none",
          color: C.text, fontFamily: F.body, fontSize: 16, resize: "none", outline: "none",
          lineHeight: 1.65 }}
      />

      {mediaUrls.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8, marginBottom: 12 }}>
          {mediaUrls.map((url, i) => (
            <div key={i} style={{ position: "relative", borderRadius: 10, overflow: "hidden", aspectRatio: "1" }}>
              <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              <button onClick={() => setMediaUrls(m => m.filter((_, j) => j !== i))}
                style={{ position: "absolute", top: 4, right: 4, background: "rgba(0,0,0,.7)",
                  border: "none", borderRadius: "50%", width: 20, height: 20,
                  display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
                <X size={10} color="#fff" />
              </button>
            </div>
          ))}
        </div>
      )}

      {uploading && (
        <div style={{ marginBottom: 12 }}>
          <div style={{ height: 3, background: C.s2, borderRadius: 99, overflow: "hidden" }}>
            <div style={{ width: `${progress}%`, height: "100%", background: C.cyan, transition: "width .2s ease" }} />
          </div>
          <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>Uploading... {progress}%</div>
        </div>
      )}

      <input ref={fileRef} type="file" accept="image/*,video/*" style={{ display: "none" }} onChange={handleMedia} />

      <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 14, display: "flex", gap: 8, alignItems: "center" }}>
        <button onClick={() => fileRef.current?.click()}
          style={{ display: "flex", gap: 5, alignItems: "center", padding: "7px 12px", borderRadius: 8,
            background: "transparent", border: `1px solid ${C.border}`, color: C.muted, cursor: "pointer",
            fontSize: 12, fontFamily: F.body }}>
          <ImageIcon size={13} color={C.cyan} /> Media
        </button>
        <input value={tags} onChange={e => setTags(e.target.value)} placeholder="#tags (comma separated)"
          style={{ flex: 1, background: C.s2, border: `1px solid ${C.border}`, borderRadius: 8,
            padding: "7px 12px", color: C.text, fontFamily: F.body, fontSize: 12, outline: "none" }} />
      </div>
    </Modal>
  );
}

// ─── Feed skeleton ────────────────────────────────────────────────────────────
function FeedSkeleton() {
  return (
    <>
      {[1,2,3].map(i => (
        <Card key={i} style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
            <Skeleton width={42} height={42} radius={99} />
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
              <Skeleton width={120} height={14} />
              <Skeleton width={80}  height={12} />
            </div>
          </div>
          <Skeleton height={16} style={{ marginBottom: 8 }} />
          <Skeleton height={16} width="80%" style={{ marginBottom: 8 }} />
          <Skeleton height={16} width="60%" />
        </Card>
      ))}
    </>
  );
}

// ─── Feed Page ────────────────────────────────────────────────────────────────
const FeedPage: NextPage = () => {
  const user = useUser();
  const { posts, hasMore, loadMore, isLoading, toggleLike } = useFeed();
  const sentinelRef = useInfiniteScroll(loadMore, hasMore);
  const [createOpen, setCreateOpen] = useState(false);

  const { data: trendingData } = useSWR("/search/trending-tags", null, { revalidateOnFocus: false });
  const trendingTags = trendingData?.tags?.slice(0, 8) || [];

  // Stories mock
  const stories = [
    { name: "Your Story", self: true },
    { name: "ZenithKai",  col: C.cyan },
    { name: "LunaDrift",  col: C.purple },
    { name: "ByteStorm",  col: C.amber },
    { name: "VelvetPulse",col: C.pink },
  ];

  return (
    <Layout>
      <div style={{ maxWidth: 680, margin: "0 auto", padding: "24px 20px" }}>

        {/* Stories row */}
        <div style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 4, marginBottom: 24 }}>
          {stories.map((s: any, i) => (
            <div key={i} style={{ flexShrink: 0, display: "flex", flexDirection: "column",
              alignItems: "center", gap: 5, cursor: "pointer" }}>
              {s.self ? (
                <div style={{ width: 52, height: 52, borderRadius: "50%", background: C.glass,
                  border: `2px dashed ${C.border}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Plus size={18} color={C.muted} />
                </div>
              ) : (
                <div style={{ width: 52, height: 52, padding: 2, borderRadius: "50%",
                  background: `linear-gradient(135deg,${s.col},${C.purple})` }}>
                  <div style={{ width: "100%", height: "100%", borderRadius: "50%", background: C.bg,
                    display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <Avatar name={s.name} size={44} color={s.col} />
                  </div>
                </div>
              )}
              <span style={{ fontSize: 10, color: C.muted, maxWidth: 54, textAlign: "center",
                overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {s.self ? "Add" : s.name.split(" ")[0]}
              </span>
            </div>
          ))}
        </div>

        {/* Create post CTA */}
        <Card style={{ marginBottom: 20 }} onClick={() => setCreateOpen(true)}>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <Avatar name={user?.displayName || ""} src={user?.avatar} size={38} />
            <div style={{ flex: 1, background: C.s2, border: `1px solid ${C.border}`, borderRadius: 99,
              padding: "10px 18px", color: C.muted, fontSize: 14, cursor: "pointer" }}>
              What's on your mind? ⚡
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, paddingLeft: 50, marginTop: 12 }}>
            {[{icon:Video,l:"Video",c:C.purple},{icon:ImageIcon,l:"Photo",c:C.cyan},{icon:Smile,l:"Mood",c:C.amber}]
              .map(({icon:Ic,l,c}) => (
              <div key={l} style={{ display: "flex", alignItems: "center", gap: 5, padding: "6px 10px",
                borderRadius: 8, background: C.glass, border: `1px solid ${C.border}`,
                color: C.muted, fontSize: 12, cursor: "pointer" }}>
                <Ic size={13} color={c} strokeWidth={1.8} /> {l}
              </div>
            ))}
          </div>
        </Card>

        {/* Trending tags strip */}
        {trendingTags.length > 0 && (
          <div style={{ display: "flex", gap: 8, overflowX: "auto", marginBottom: 20, paddingBottom: 4 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0,
              fontSize: 12, color: C.muted }}>
              <TrendingUp size={13} /> Trending
            </div>
            {trendingTags.map((t: any) => (
              <button key={t.tag} style={{ flexShrink: 0, padding: "5px 12px", borderRadius: 99, background: C.purple+"15",
                border: `1px solid ${C.purple}30`, color: C.purple, cursor: "pointer",
                fontFamily: F.body, fontWeight: 700, fontSize: 12 }}>
                #{t.tag}
              </button>
            ))}
          </div>
        )}

        {/* Feed */}
        {isLoading && posts.length === 0 ? (
          <FeedSkeleton />
        ) : posts.length === 0 ? (
          <EmptyState
            icon="🌌"
            title="Your feed is empty"
            description="Follow some creators and join servers to see posts here"
            action={<Btn color={C.cyan} onClick={() => {}}>Discover People</Btn>}
          />
        ) : (
          posts.map(post => (
            <PostCard key={post._id} post={post} onLike={toggleLike} />
          ))
        )}

        {/* Infinite scroll sentinel */}
        {hasMore && (
          <div ref={sentinelRef} style={{ display: "flex", justifyContent: "center", padding: "20px 0" }}>
            <Spinner size={24} />
          </div>
        )}

        {!hasMore && posts.length > 0 && (
          <div style={{ textAlign: "center", padding: "20px 0", color: C.dim, fontSize: 13 }}>
            You've seen it all! 🎉
          </div>
        )}
      </div>

      <CreatePostModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </Layout>
  );
};

export default FeedPage;
