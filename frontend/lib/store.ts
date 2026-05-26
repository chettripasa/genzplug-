/**
 * GenZPlug — Global State (Zustand)
 * Slices: auth · notifications · ui · socket
 */

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { tokenStore } from "@/lib/api";

// ─── Types ────────────────────────────────────────────────────────────────────
export interface User {
  _id:         string;
  username:    string;
  displayName: string;
  email:       string;
  avatar?:     string;
  banner?:     string;
  bio?:        string;
  role:        "user" | "creator" | "moderator" | "admin";
  isCreator:   boolean;
  isVerified:  boolean;
  level:       number;
  xp:          number;
  badges:      Array<{ id: string; name: string; icon: string }>;
  followers:   string[];
  following:   string[];
  stats:       { totalPosts: number; totalViews: number; totalLikes: number; totalEarnings: number };
  privacy:     { profilePublic: boolean; showOnlineStatus: boolean; allowDMs: string };
}

export interface Notification {
  _id:       string;
  type:      string;
  title:     string;
  body?:     string;
  link?:     string;
  read:      boolean;
  createdAt: string;
  sender?:   { displayName: string; avatar?: string };
}

// ─── Auth Slice ───────────────────────────────────────────────────────────────
interface AuthSlice {
  user:         User | null;
  accessToken:  string | null;
  refreshToken: string | null;
  isHydrated:   boolean;

  setAuth:     (user: User, access: string, refresh: string) => void;
  updateUser:  (patch: Partial<User>) => void;
  logout:      () => void;
  setHydrated: () => void;
}

// ─── Notification Slice ───────────────────────────────────────────────────────
interface NotifSlice {
  notifications: Notification[];
  unreadCount:   number;

  addNotification:    (n: Notification) => void;
  setNotifications:   (notifs: Notification[]) => void;
  setUnreadCount:     (n: number) => void;
  markRead:           (id: string) => void;
  markAllRead:        () => void;
}

// ─── UI Slice ─────────────────────────────────────────────────────────────────
interface UISlice {
  sidebarOpen:    boolean;
  activeModal:    string | null;
  theme:          "dark" | "light";

  setSidebarOpen: (v: boolean) => void;
  toggleSidebar:  () => void;
  openModal:      (name: string) => void;
  closeModal:     () => void;
  setTheme:       (t: "dark" | "light") => void;
}

// ─── Presence Slice ───────────────────────────────────────────────────────────
interface PresenceSlice {
  onlineUsers:    Set<string>;
  setOnline:      (userId: string) => void;
  setOffline:     (userId: string) => void;
  setOnlineUsers: (ids: string[]) => void;
  isOnline:       (userId: string) => boolean;
}

type Store = AuthSlice & NotifSlice & UISlice & PresenceSlice;

// ─── Store ────────────────────────────────────────────────────────────────────
export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      // ── Auth ────────────────────────────────────────────────────────────────
      user:         null,
      accessToken:  null,
      refreshToken: null,
      isHydrated:   false,

      setAuth: (user, accessToken, refreshToken) => {
        tokenStore.set(accessToken, refreshToken);
        set({ user, accessToken, refreshToken });
      },

      updateUser: (patch) =>
        set(s => ({ user: s.user ? { ...s.user, ...patch } : null })),

      logout: () => {
        tokenStore.clear();
        set({ user: null, accessToken: null, refreshToken: null });
      },

      setHydrated: () => set({ isHydrated: true }),

      // ── Notifications ────────────────────────────────────────────────────────
      notifications: [],
      unreadCount:   0,

      addNotification: (n) =>
        set(s => ({
          notifications: [n, ...s.notifications].slice(0, 100),
          unreadCount:   s.unreadCount + 1,
        })),

      setNotifications: (notifications) => set({ notifications }),

      setUnreadCount: (unreadCount) => set({ unreadCount }),

      markRead: (id) =>
        set(s => ({
          notifications: s.notifications.map(n => n._id === id ? { ...n, read: true } : n),
          unreadCount:   Math.max(0, s.unreadCount - 1),
        })),

      markAllRead: () =>
        set(s => ({
          notifications: s.notifications.map(n => ({ ...n, read: true })),
          unreadCount:   0,
        })),

      // ── UI ───────────────────────────────────────────────────────────────────
      sidebarOpen: true,
      activeModal: null,
      theme:       "dark",

      setSidebarOpen: (v) => set({ sidebarOpen: v }),
      toggleSidebar:  ()  => set(s => ({ sidebarOpen: !s.sidebarOpen })),
      openModal:      (name) => set({ activeModal: name }),
      closeModal:     ()     => set({ activeModal: null }),
      setTheme:       (t)    => set({ theme: t }),

      // ── Presence ─────────────────────────────────────────────────────────────
      onlineUsers: new Set<string>(),

      setOnline: (userId) =>
        set(s => ({ onlineUsers: new Set([...s.onlineUsers, userId]) })),

      setOffline: (userId) =>
        set(s => {
          const next = new Set(s.onlineUsers);
          next.delete(userId);
          return { onlineUsers: next };
        }),

      setOnlineUsers: (ids) => set({ onlineUsers: new Set(ids) }),

      isOnline: (userId) => get().onlineUsers.has(userId),
    }),
    {
      name:    "gz-store",
      storage: createJSONStorage(() =>
        typeof window !== "undefined" ? localStorage : { getItem: () => null, setItem: () => {}, removeItem: () => {} }
      ),
      // Only persist auth + theme; presence is ephemeral
      partialize: (s) => ({
        user:         s.user,
        accessToken:  s.accessToken,
        refreshToken: s.refreshToken,
        theme:        s.theme,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHydrated();
        // Re-sync token store from persisted state
        if (state?.accessToken && state?.refreshToken) {
          tokenStore.set(state.accessToken, state.refreshToken);
        }
      },
    }
  )
);

// ─── Convenience selectors ────────────────────────────────────────────────────
export const useUser          = () => useStore(s => s.user);
export const useIsAuthed      = () => useStore(s => !!s.user);
export const useUnreadCount   = () => useStore(s => s.unreadCount);
export const useNotifications = () => useStore(s => s.notifications);
export const useIsOnline      = (uid: string) => useStore(s => s.isOnline(uid));
