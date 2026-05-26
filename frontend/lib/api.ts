/**
 * GenZPlug — API Client
 * Axios instance with:
 *  - Auth token injection from Zustand store
 *  - Silent access-token refresh on 401
 *  - Request deduplication on refresh
 *  - Typed helper methods for every endpoint group
 */

import axios, { AxiosError, AxiosRequestConfig, InternalAxiosRequestConfig } from "axios";

const BASE_URL =
  process.env.NEXT_PUBLIC_API_URL
    ? `${process.env.NEXT_PUBLIC_API_URL}/api`
    : "/api";

// ─── Core instance ────────────────────────────────────────────────────────────
export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 30_000,
  headers: { "Content-Type": "application/json" },
});

// ─── Token storage (SSR-safe) ─────────────────────────────────────────────────
const tokenStore = {
  get access()  { return typeof window !== "undefined" ? localStorage.getItem("gz_access")  : null; },
  get refresh() { return typeof window !== "undefined" ? localStorage.getItem("gz_refresh") : null; },
  set(access: string, refresh: string) {
    localStorage.setItem("gz_access",  access);
    localStorage.setItem("gz_refresh", refresh);
  },
  clear() {
    localStorage.removeItem("gz_access");
    localStorage.removeItem("gz_refresh");
  },
};

export { tokenStore };

// ─── Request interceptor — attach Bearer token ────────────────────────────────
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = tokenStore.access;
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ─── Response interceptor — handle 401 + silent refresh ──────────────────────
let isRefreshing   = false;
let refreshQueue: Array<(token: string) => void> = [];

const processQueue = (token: string) => {
  refreshQueue.forEach(resolve => resolve(token));
  refreshQueue = [];
};

api.interceptors.response.use(
  res => res,
  async (error: AxiosError) => {
    const original = error.config as AxiosRequestConfig & { _retry?: boolean };

    if (
      error.response?.status === 401 &&
      !original._retry &&
      !original.url?.includes("/auth/refresh") &&
      tokenStore.refresh
    ) {
      if (isRefreshing) {
        return new Promise(resolve => {
          refreshQueue.push((token: string) => {
            if (original.headers) original.headers.Authorization = `Bearer ${token}`;
            resolve(api(original));
          });
        });
      }

      original._retry = true;
      isRefreshing    = true;

      try {
        const { data } = await axios.post(`${BASE_URL}/auth/refresh`, {
          refreshToken: tokenStore.refresh,
        });
        tokenStore.set(data.accessToken, data.refreshToken);
        processQueue(data.accessToken);
        if (original.headers) original.headers.Authorization = `Bearer ${data.accessToken}`;
        return api(original);
      } catch {
        tokenStore.clear();
        processQueue("");
        if (typeof window !== "undefined") window.location.href = "/login";
        return Promise.reject(error);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

// ─── Typed API helpers ────────────────────────────────────────────────────────

// Auth
export const authApi = {
  register: (data: { username: string; email: string; password: string; displayName: string }) =>
    api.post("/auth/register", data),
  login: (email: string, password: string) =>
    api.post("/auth/login", { email, password }),
  loginGoogle: (idToken: string) =>
    api.post("/auth/google", { idToken }),
  logout: (refreshToken: string) =>
    api.post("/auth/logout", { refreshToken }),
  me: () =>
    api.get("/auth/me"),
  forgotPassword: (email: string) =>
    api.post("/auth/forgot-password", { email }),
  resetPassword: (token: string, password: string) =>
    api.post("/auth/reset-password", { token, password }),
};

// Users
export const usersApi = {
  getMe: () => api.get("/users/me"),
  updateMe: (data: Record<string, unknown>) => api.put("/users/me", data),
  getUser: (id: string) => api.get(`/users/${id}`),
  follow: (id: string) => api.post(`/users/${id}/follow`),
  block: (id: string) => api.post(`/users/${id}/block`),
  getFollowers: (id: string, page = 1) => api.get(`/users/${id}/followers?page=${page}`),
  getFollowing: (id: string, page = 1) => api.get(`/users/${id}/following?page=${page}`),
};

// Posts
export const postsApi = {
  getFeed: (page = 1) => api.get(`/posts/feed?page=${page}`),
  getTrending: (since = 24) => api.get(`/posts/trending?since=${since}`),
  getUserPosts: (userId: string, page = 1) => api.get(`/posts/user/${userId}?page=${page}`),
  getPost: (id: string) => api.get(`/posts/${id}`),
  create: (data: Record<string, unknown>) => api.post("/posts", data),
  update: (id: string, data: Record<string, unknown>) => api.put(`/posts/${id}`, data),
  delete: (id: string) => api.delete(`/posts/${id}`),
  like: (id: string) => api.post(`/posts/${id}/like`),
  save: (id: string) => api.post(`/posts/${id}/save`),
  share: (id: string) => api.post(`/posts/${id}/share`),
  report: (id: string, reason: string, details?: string) =>
    api.post(`/posts/${id}/report`, { reason, details }),
  getComments: (id: string, page = 1) => api.get(`/posts/${id}/comments?page=${page}`),
  addComment: (id: string, content: string, parentId?: string) =>
    api.post(`/posts/${id}/comments`, { content, parentId }),
};

// Servers
export const serversApi = {
  discover: (params: Record<string, string>) => api.get("/servers", { params }),
  getMyServers: () => api.get("/servers/me"),
  getServer: (id: string) => api.get(`/servers/${id}`),
  create: (data: Record<string, unknown>) => api.post("/servers", data),
  update: (id: string, data: Record<string, unknown>) => api.put(`/servers/${id}`, data),
  delete: (id: string) => api.delete(`/servers/${id}`),
  join: (inviteCode: string) => api.post(`/servers/join/${inviteCode}`),
  leave: (id: string) => api.post(`/servers/${id}/leave`),
  getMembers: (id: string, page = 1) => api.get(`/servers/${id}/members?page=${page}`),
  kick: (serverId: string, userId: string) => api.post(`/servers/${serverId}/kick/${userId}`),
  ban: (serverId: string, userId: string, reason?: string) =>
    api.post(`/servers/${serverId}/ban/${userId}`, { reason }),
  getChannels: (id: string) => api.get(`/servers/${id}/channels`),
  createChannel: (id: string, data: Record<string, unknown>) =>
    api.post(`/servers/${id}/channels`, data),
  getMessages: (serverId: string, channelId: string, before?: string) =>
    api.get(`/servers/${serverId}/channels/${channelId}/messages${before ? `?before=${before}` : ""}`),
  sendMessage: (serverId: string, channelId: string, data: Record<string, unknown>) =>
    api.post(`/servers/${serverId}/channels/${channelId}/messages`, data),
  deleteMessage: (sId: string, cId: string, mId: string) =>
    api.delete(`/servers/${sId}/channels/${cId}/messages/${mId}`),
};

// Direct Messages
export const dmApi = {
  list: () => api.get("/messages"),
  start: (recipientId: string) => api.post("/messages", { recipientId }),
  startGroup: (participantIds: string[], groupName: string) =>
    api.post("/messages", { isGroup: true, participantIds, groupName }),
  get: (id: string, before?: string) =>
    api.get(`/messages/${id}${before ? `?before=${before}` : ""}`),
};

// Watch Party
export const watchApi = {
  list: () => api.get("/watch"),
  create: (data: Record<string, unknown>) => api.post("/watch", data),
  get: (id: string) => api.get(`/watch/${id}`),
  start: (id: string) => api.post(`/watch/${id}/start`),
  end: (id: string) => api.post(`/watch/${id}/end`),
};

// Games
export const gamesApi = {
  catalog: () => api.get("/games/catalog"),
  sessions: (game?: string) => api.get(`/games/sessions${game ? `?game=${game}` : ""}`),
  createSession: (game: string, isPublic = true) =>
    api.post("/games/sessions", { game, isPublic }),
  leaderboard: (game: string, season?: string) =>
    api.get(`/games/leaderboard/${game}${season ? `?season=${season}` : ""}`),
  submitScore: (sessionId: string, score: number) =>
    api.post(`/games/sessions/${sessionId}/score`, { score }),
};

// Store
export const storeApi = {
  getProducts: (params?: Record<string, string>) => api.get("/store/products", { params }),
  getProduct: (id: string) => api.get(`/store/products/${id}`),
  createProduct: (data: Record<string, unknown>) => api.post("/store/products", data),
  updateProduct: (id: string, data: Record<string, unknown>) =>
    api.put(`/store/products/${id}`, data),
  deleteProduct: (id: string) => api.delete(`/store/products/${id}`),
  checkout: (items: unknown[], shippingAddress?: unknown) =>
    api.post("/store/checkout", { items, shippingAddress }),
  getOrders: (page = 1) => api.get(`/store/orders?page=${page}`),
  getSales: (page = 1) => api.get(`/store/sales?page=${page}`),
  tip: (toUserId: string, amount: number, message?: string) =>
    api.post("/store/tip", { toUserId, amount, message }),
  getEarnings: () => api.get("/store/earnings"),
};

// Notifications
export const notifApi = {
  list: (page = 1, unreadOnly = false) =>
    api.get(`/notifications?page=${page}&unreadOnly=${unreadOnly}`),
  readAll: () => api.put("/notifications/read-all"),
  read: (id: string) => api.put(`/notifications/${id}/read`),
  clear: () => api.delete("/notifications/clear"),
};

// Search
export const searchApi = {
  search: (q: string, type = "all", page = 1) =>
    api.get(`/search?q=${encodeURIComponent(q)}&type=${type}&page=${page}`),
  trendingTags: () => api.get("/search/trending-tags"),
};

// Creator
export const creatorApi = {
  apply: () => api.post("/creator/apply"),
  analytics: (period = "30d") => api.get(`/creator/analytics?period=${period}`),
  tiers: () => api.get("/creator/subscription-tiers"),
};

// Uploads
export const uploadApi = {
  presign: (filename: string, contentType: string, fileSize: number, context: string) =>
    api.post("/upload/presign", { filename, contentType, fileSize, context }),
  confirm: (key: string, context: string) =>
    api.post("/upload/confirm", { key, context }),

  // Full upload helper: presign → PUT to S3 → confirm
  async upload(file: File, context: string, onProgress?: (pct: number) => void): Promise<string> {
    const { data } = await uploadApi.presign(file.name, file.type, file.size, context);

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.upload.onprogress = e => {
        if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload  = () => (xhr.status < 300 ? resolve() : reject(new Error("S3 upload failed")));
      xhr.onerror = () => reject(new Error("Network error"));
      xhr.open("PUT", data.uploadUrl);
      xhr.setRequestHeader("Content-Type", file.type);
      xhr.send(file);
    });

    await uploadApi.confirm(data.key, context);
    return data.publicUrl as string;
  },
};

// Admin
export const adminApi = {
  dashboard:     () => api.get("/admin/dashboard"),
  users:         (params?: Record<string, string>) => api.get("/admin/users", { params }),
  getUser:       (id: string) => api.get(`/admin/users/${id}`),
  updateUser:    (id: string, data: Record<string, unknown>) => api.put(`/admin/users/${id}`, data),
  banUser:       (id: string, reason: string) => api.post(`/admin/users/${id}/ban`, { reason }),
  unbanUser:     (id: string) => api.post(`/admin/users/${id}/unban`),
  warnUser:      (id: string, message: string) => api.post(`/admin/users/${id}/warn`, { message }),
  reports:       (params?: Record<string, string>) => api.get("/admin/reports", { params }),
  actionReport:  (id: string, action: string) => api.put(`/admin/reports/${id}`, { action }),
  hidePost:      (id: string) => api.post(`/admin/posts/${id}/hide`),
  announce:      (title: string, body: string, link?: string) =>
    api.post("/admin/announce", { title, body, link }),
  contentStats:  () => api.get("/admin/content-stats"),
  revenueStats:  () => api.get("/admin/revenue-stats"),
};

export default api;
