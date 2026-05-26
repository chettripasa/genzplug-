/**
 * GenZPlug — Custom Data Hooks (SWR-based)
 * useFeed · usePosts · useUser · useInfiniteScroll
 * useUpload · useNotifications · usePresence
 */

import useSWR,           { mutate } from "swr";
import useSWRInfinite             from "swr/infinite";
import { useRef, useState, useEffect, useCallback } from "react";
import { postsApi, usersApi, notifApi, uploadApi }  from "@/lib/api";
import { useStore } from "@/lib/store";
import toast from "react-hot-toast";

// ─── Generic SWR fetcher ──────────────────────────────────────────────────────
const fetcher = (url: string) =>
  import("@/lib/api").then(({ api }) => api.get(url).then(r => r.data));

// ─── useFeed ──────────────────────────────────────────────────────────────────
export function useFeed() {
  const getKey = (page: number, previous: any) => {
    if (previous && !previous.hasMore) return null;
    return `/posts/feed?page=${page + 1}`;
  };

  const { data, error, size, setSize, isLoading, isValidating } = useSWRInfinite(
    getKey,
    fetcher,
    { revalidateFirstPage: false, revalidateOnFocus: false }
  );

  const posts    = data ? data.flatMap(p => p.posts ?? []) : [];
  const hasMore  = data ? (data[data.length - 1]?.hasMore ?? true) : true;
  const loadMore = () => setSize(s => s + 1);

  // Optimistic like toggle
  const toggleLike = useCallback(async (postId: string) => {
    // Optimistically update all pages containing this post
    mutate(
      (key: string) => typeof key === "string" && key.includes("/posts/feed"),
      (pages: any[]) =>
        pages?.map(page => ({
          ...page,
          posts: page.posts.map((p: any) =>
            p._id === postId
              ? { ...p, isLiked: !p.isLiked, likeCount: p.isLiked ? p.likeCount - 1 : p.likeCount + 1 }
              : p
          ),
        })),
      false
    );
    try {
      await postsApi.like(postId);
    } catch {
      mutate((key: string) => key.includes("/posts/feed")); // revert
    }
  }, []);

  return { posts, hasMore, loadMore, isLoading, isValidating, error, toggleLike };
}

// ─── usePost ──────────────────────────────────────────────────────────────────
export function usePost(id: string | null) {
  const { data, error, isLoading, mutate: revalidate } = useSWR(
    id ? `/posts/${id}` : null,
    fetcher
  );
  return { post: data?.post, error, isLoading, revalidate };
}

// ─── useUserPosts ─────────────────────────────────────────────────────────────
export function useUserPosts(userId: string | null) {
  const getKey = (page: number, prev: any) => {
    if (!userId || (prev && !prev.posts?.length)) return null;
    return `/posts/user/${userId}?page=${page + 1}`;
  };
  const { data, size, setSize, isLoading } = useSWRInfinite(getKey, fetcher);
  const posts   = data ? data.flatMap(p => p.posts ?? []) : [];
  const hasMore = data ? (data[data.length - 1]?.posts?.length >= 20) : true;
  return { posts, hasMore, loadMore: () => setSize(s => s + 1), isLoading };
}

// ─── useProfile ───────────────────────────────────────────────────────────────
export function useProfile(userId: string | null) {
  const { data, error, isLoading, mutate: revalidate } = useSWR(
    userId ? `/users/${userId}` : null,
    fetcher,
    { revalidateOnFocus: false }
  );

  const follow = useCallback(async () => {
    if (!userId) return;
    // Optimistic update
    mutate(`/users/${userId}`, (old: any) => ({
      ...old,
      user: { ...old?.user, isFollowing: !old?.user?.isFollowing },
    }), false);
    try {
      const { data: res } = await usersApi.follow(userId);
      revalidate();
      return res.following;
    } catch {
      revalidate();
    }
  }, [userId, revalidate]);

  return { user: data?.user, error, isLoading, follow };
}

// ─── useInfiniteScroll ────────────────────────────────────────────────────────
export function useInfiniteScroll(onLoadMore: () => void, hasMore: boolean) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!hasMore) return;
    const observer = new IntersectionObserver(
      entries => { if (entries[0].isIntersecting) onLoadMore(); },
      { threshold: 0.1, rootMargin: "200px" }
    );
    if (sentinelRef.current) observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [onLoadMore, hasMore]);

  return sentinelRef;
}

// ─── useUpload ────────────────────────────────────────────────────────────────
export function useUpload() {
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);

  const upload = useCallback(async (file: File, context: string): Promise<string | null> => {
    setUploading(true);
    setProgress(0);
    try {
      const url = await uploadApi.upload(file, context, pct => setProgress(pct));
      setProgress(100);
      return url;
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Upload failed");
      return null;
    } finally {
      setUploading(false);
    }
  }, []);

  return { upload, progress, uploading };
}

// ─── useNotifications ─────────────────────────────────────────────────────────
export function useNotifications() {
  const { setNotifications, setUnreadCount, markRead, markAllRead } = useStore();

  const { data, isLoading } = useSWR(
    "/notifications",
    () => notifApi.list().then(r => r.data),
    { refreshInterval: 30_000, revalidateOnFocus: true }
  );

  useEffect(() => {
    if (data) {
      setNotifications(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    }
  }, [data]);

  const readAll = useCallback(async () => {
    markAllRead();
    await notifApi.readAll();
  }, []);

  const readOne = useCallback(async (id: string) => {
    markRead(id);
    await notifApi.read(id);
  }, []);

  return { isLoading, readAll, readOne };
}

// ─── useCreatePost ────────────────────────────────────────────────────────────
export function useCreatePost() {
  const [submitting, setSubmitting] = useState(false);

  const create = useCallback(async (data: {
    content?:    string;
    media?:      unknown[];
    tags?:       string[];
    visibility?: string;
  }) => {
    if (!data.content && !data.media?.length) {
      toast.error("Post needs content or media");
      return null;
    }
    setSubmitting(true);
    try {
      const { data: res } = await postsApi.create(data);
      toast.success("Posted! 🔥");
      mutate((key: string) => typeof key === "string" && key.includes("/posts/feed"));
      return res.post;
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to post");
      return null;
    } finally {
      setSubmitting(false);
    }
  }, []);

  return { create, submitting };
}

// ─── useDebounce ──────────────────────────────────────────────────────────────
export function useDebounce<T>(value: T, delay = 400): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

// ─── useSearch ────────────────────────────────────────────────────────────────
export function useSearch(query: string, type = "all") {
  const debouncedQ = useDebounce(query, 400);
  const { data, isLoading } = useSWR(
    debouncedQ.length >= 2 ? `/search?q=${encodeURIComponent(debouncedQ)}&type=${type}` : null,
    fetcher,
    { revalidateOnFocus: false }
  );
  return { results: data?.results, isLoading };
}

// ─── useServerMessages ────────────────────────────────────────────────────────
export function useServerMessages(serverId: string | null, channelId: string | null) {
  const getKey = (page: number, prev: any) => {
    if (!serverId || !channelId) return null;
    if (prev && !prev.messages?.length) return null;
    const before = prev?.messages?.[0]?.createdAt;
    return `/servers/${serverId}/channels/${channelId}/messages${before ? `?before=${before}` : ""}`;
  };

  const { data, size, setSize, isLoading } = useSWRInfinite(getKey, fetcher, { revalidateFirstPage: true });
  const messages  = data ? data.flatMap(p => p.messages ?? []).reverse() : [];
  const loadOlder = () => setSize(s => s + 1);

  // Append new message optimistically
  const appendMessage = useCallback((msg: any) => {
    mutate(
      (key: string) => typeof key === "string" && key.includes(`/servers/${serverId}/channels/${channelId}/messages`),
      (pages: any[]) => pages?.map((page, i) => i === 0
        ? { ...page, messages: [...(page.messages ?? []), msg] }
        : page
      ),
      false
    );
  }, [serverId, channelId]);

  return { messages, loadOlder, isLoading, appendMessage };
}

// ─── usePresenceSync ──────────────────────────────────────────────────────────
export function usePresenceSync(userIds: string[]) {
  const { onlineUsers } = useStore();
  const presence = userIds.reduce((acc, id) => {
    acc[id] = onlineUsers.has(id);
    return acc;
  }, {} as Record<string, boolean>);
  return presence;
}

// ─── useGameState ─────────────────────────────────────────────────────────────
export function useGameState(sessionId: string | null) {
  const [gameState,  setGameState]  = useState<any>(null);
  const [players,    setPlayers]    = useState<any[]>([]);
  const [status,     setStatus]     = useState<"lobby"|"active"|"finished">("lobby");

  const { data } = useSWR(
    sessionId ? `/games/sessions/${sessionId}` : null,
    fetcher,
    { refreshInterval: 0 }
  );

  useEffect(() => {
    if (data?.session) {
      setPlayers(data.session.players ?? []);
      setStatus(data.session.status ?? "lobby");
    }
  }, [data]);

  return { gameState, setGameState, players, setPlayers, status, setStatus };
}
