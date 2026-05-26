/**
 * GenZPlug — App Shell Layout
 * Sidebar + top bar + notification panel
 */
import { useState, ReactNode } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import {
  Home, Hash, MessageSquare, Tv2, Gamepad2, PenSquare, ShoppingBag,
  User, Search, Bell, Settings, Shield, LogOut, ChevronRight, X, Menu,
} from "lucide-react";
import { Avatar, Card, OnlineDot, NotifItem, XPBar, C, F, fmt } from "@/components/ui";
import { useStore, useUser, useUnreadCount, useNotifications } from "@/lib/store";
import { disconnectAllSockets } from "@/hooks/useSocket";
import { authApi } from "@/lib/api";

const NAV = [
  { href: "/feed",          icon: Home,         label: "Feed"        },
  { href: "/discover",      icon: Search,       label: "Discover"    },
  { href: "/servers",       icon: Hash,         label: "Servers"     },
  { href: "/messages",      icon: MessageSquare,label: "Messages"    },
  { href: "/watch",         icon: Tv2,          label: "Watch Party" },
  { href: "/games",         icon: Gamepad2,     label: "Games"       },
  { href: "/creator",       icon: PenSquare,    label: "Creator"     },
  { href: "/store",         icon: ShoppingBag,  label: "Store"       },
  { href: "/profile",       icon: User,         label: "Profile"     },
];

interface LayoutProps { children: ReactNode }

export default function Layout({ children }: LayoutProps) {
  const router       = useRouter();
  const user         = useUser();
  const unread       = useUnreadCount();
  const notifs       = useNotifications();
  const { logout, refreshToken } = useStore(s => ({ logout: s.logout, refreshToken: s.refreshToken }));

  const [notifOpen,  setNotifOpen]  = useState(false);
  const [sidebarOpen,setSidebarOpen]= useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    try { await authApi.logout(refreshToken!); } catch {}
    disconnectAllSockets();
    logout();
    router.push("/login");
  };

  if (!user) return <>{children}</>;

  const isAdmin = ["admin","moderator"].includes(user.role);

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: C.bg, fontFamily: F.body }}>
      {/* Mobile overlay */}
      {mobileOpen && (
        <div onClick={() => setMobileOpen(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", zIndex: 200 }} />
      )}

      {/* Sidebar */}
      <aside style={{
        width: sidebarOpen ? 220 : 64, flexShrink: 0, height: "100vh",
        background: C.s1, borderRight: `1px solid ${C.border}`,
        display: "flex", flexDirection: "column", position: "sticky", top: 0,
        transition: "width .25s ease", overflow: "hidden",
        zIndex: 100,
        // Mobile
        ...(typeof window !== "undefined" && window.innerWidth < 768
          ? { position: "fixed", left: mobileOpen ? 0 : "-100%", transition: "left .25s ease", zIndex: 300, width: 220 }
          : {}),
      }}>
        {/* Logo + collapse */}
        <div style={{ padding: "18px 16px 14px", borderBottom: `1px solid ${C.border}`,
          display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {sidebarOpen && (
            <div style={{ fontFamily: F.brand, fontSize: 18, fontWeight: 900, letterSpacing: 1,
              background: `linear-gradient(135deg,${C.cyan},${C.purple})`,
              WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
              whiteSpace: "nowrap" }}>GenZPlug</div>
          )}
          <button onClick={() => setSidebarOpen(s => !s)}
            style={{ background: "none", border: "none", cursor: "pointer", color: C.muted,
              padding: 4, borderRadius: 6, display: "flex", marginLeft: sidebarOpen ? 0 : "auto" }}>
            <Menu size={16} />
          </button>
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, overflowY: "auto", overflowX: "hidden", padding: "10px 8px" }}>
          {NAV.map(({ href, icon: Icon, label }) => {
            const active = router.pathname.startsWith(href);
            const isMsg  = href === "/messages";
            return (
              <Link key={href} href={href} style={{ textDecoration: "none" }}>
                <div style={{
                  display: "flex", alignItems: "center", gap: 10,
                  padding: sidebarOpen ? "9px 12px" : "9px", borderRadius: 10, marginBottom: 2,
                  background: active ? C.purple+"20" : "transparent",
                  border:    `1px solid ${active ? C.purple+"40" : "transparent"}`,
                  color:      active ? C.purple : C.muted,
                  transition: "all .15s ease", position: "relative", justifyContent: sidebarOpen ? "flex-start" : "center",
                }}
                  onMouseEnter={e => !active && (e.currentTarget.style.background = C.glass)}
                  onMouseLeave={e => !active && (e.currentTarget.style.background = "transparent")}
                >
                  <Icon size={16} strokeWidth={active ? 2.5 : 1.8} style={{ flexShrink: 0 }} />
                  {sidebarOpen && <span style={{ fontSize: 13, fontWeight: active ? 700 : 500, whiteSpace: "nowrap" }}>{label}</span>}
                  {isMsg && unread > 0 && (
                    <span style={{
                      background: C.pink, color: "#fff", fontSize: 9, fontWeight: 900,
                      padding: "1px 5px", borderRadius: 99,
                      position: sidebarOpen ? "relative" : "absolute",
                      top: sidebarOpen ? undefined : -4, right: sidebarOpen ? undefined : -4,
                      marginLeft: sidebarOpen ? "auto" : undefined,
                    }}>{unread}</span>
                  )}
                </div>
              </Link>
            );
          })}

          {/* Notifications shortcut */}
          <div onClick={() => setNotifOpen(o => !o)} style={{
            display: "flex", alignItems: "center", gap: 10,
            padding: sidebarOpen ? "9px 12px" : "9px", borderRadius: 10, marginBottom: 2,
            background: notifOpen ? C.cyan+"15" : "transparent",
            color: notifOpen ? C.cyan : C.muted, cursor: "pointer",
            border: `1px solid ${notifOpen ? C.cyan+"30" : "transparent"}`,
            transition: "all .15s ease", justifyContent: sidebarOpen ? "flex-start" : "center",
          }}>
            <Bell size={16} strokeWidth={notifOpen ? 2.5 : 1.8} style={{ flexShrink: 0 }} />
            {sidebarOpen && <span style={{ fontSize: 13, fontWeight: notifOpen ? 700 : 500 }}>Alerts</span>}
            {unread > 0 && (
              <span style={{
                background: C.pink, color: "#fff", fontSize: 9, fontWeight: 900, padding: "1px 5px", borderRadius: 99,
                marginLeft: sidebarOpen ? "auto" : undefined,
                position: sidebarOpen ? "relative" : "absolute", top: sidebarOpen ? undefined : -4, right: sidebarOpen ? undefined : -4,
              }}>{unread}</span>
            )}
          </div>

          {isAdmin && (
            <Link href="/admin" style={{ textDecoration: "none" }}>
              <div style={{
                display: "flex", alignItems: "center", gap: 10,
                padding: sidebarOpen ? "9px 12px" : "9px", borderRadius: 10, marginBottom: 2,
                background: router.pathname.startsWith("/admin") ? C.pink+"15" : "transparent",
                color:     router.pathname.startsWith("/admin") ? C.pink : C.muted,
                cursor: "pointer", transition: "all .15s ease",
                justifyContent: sidebarOpen ? "flex-start" : "center",
              }}>
                <Shield size={16} style={{ flexShrink: 0 }} />
                {sidebarOpen && <span style={{ fontSize: 13, fontWeight: 500 }}>Admin</span>}
              </div>
            </Link>
          )}
        </nav>

        {/* User tile */}
        <div style={{ padding: 10, borderTop: `1px solid ${C.border}` }}>
          {sidebarOpen ? (
            <div style={{ background: C.glass, borderRadius: 12, padding: "10px 12px" }}>
              <Link href="/profile" style={{ textDecoration: "none" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                  <Avatar name={user.displayName} src={user.avatar} size={34} online={true} level={user.level} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: C.text, overflow: "hidden",
                      textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user.displayName}</div>
                    <div style={{ fontSize: 10, color: C.cyan }}>
                      {user.badges?.slice(0,3).map((b:any) => b.icon || b).join("")}
                    </div>
                  </div>
                </div>
              </Link>
              <XPBar xp={user.xp} level={user.level} />
              <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
                <Link href="/settings" style={{ flex: 1, textDecoration: "none" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 4,
                    padding: "6px", borderRadius: 8, background: C.glass, cursor: "pointer",
                    fontSize: 11, color: C.muted }}>
                    <Settings size={12} /> Settings
                  </div>
                </Link>
                <div onClick={handleLogout} style={{
                  display: "flex", alignItems: "center", justifyContent: "center", gap: 4,
                  padding: "6px", borderRadius: 8, background: C.glass, cursor: "pointer",
                  fontSize: 11, color: C.pink,
                }}>
                  <LogOut size={12} /> Logout
                </div>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "center" }}>
              <Link href="/profile">
                <Avatar name={user.displayName} src={user.avatar} size={36} online={true} />
              </Link>
              <div onClick={handleLogout} style={{ cursor: "pointer", padding: 4 }}>
                <LogOut size={14} color={C.pink} />
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main content */}
      <main style={{ flex: 1, overflowY: "auto", minHeight: "100vh", position: "relative" }}>
        {/* Mobile top bar */}
        <div style={{ display: "none", padding: "12px 16px", borderBottom: `1px solid ${C.border}`,
          alignItems: "center", justifyContent: "space-between",
          background: C.s1, position: "sticky", top: 0, zIndex: 50 }}>
          <button onClick={() => setMobileOpen(true)}
            style={{ background: "none", border: "none", cursor: "pointer", color: C.text }}>
            <Menu size={20} />
          </button>
          <div style={{ fontFamily: F.brand, fontSize: 16, fontWeight: 900,
            background: `linear-gradient(135deg,${C.cyan},${C.purple})`,
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>GenZPlug</div>
          <div style={{ position: "relative" }} onClick={() => setNotifOpen(o => !o)}>
            <Bell size={20} color={C.muted} style={{ cursor: "pointer" }} />
            {unread > 0 && <span style={{ position: "absolute", top: -4, right: -4,
              background: C.pink, color: "#fff", fontSize: 8, fontWeight: 900,
              padding: "1px 4px", borderRadius: 99 }}>{unread}</span>}
          </div>
        </div>

        <div key={router.pathname} style={{ animation: "fadeUp .3s ease" }}>
          {children}
        </div>
      </main>

      {/* Notifications slide-over panel */}
      {notifOpen && (
        <>
          <div onClick={() => setNotifOpen(false)}
            style={{ position: "fixed", inset: 0, zIndex: 150 }} />
          <div style={{
            position: "fixed", top: 0, right: 0, width: 340, height: "100vh",
            background: C.s1, borderLeft: `1px solid ${C.border}`, zIndex: 200,
            display: "flex", flexDirection: "column", animation: "slideRight .25s ease",
          }}>
            <div style={{ padding: "16px 20px", borderBottom: `1px solid ${C.border}`,
              display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontSize: 15, fontWeight: 900, color: C.text, fontFamily: F.brand }}>
                🔔 Alerts
              </div>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <button onClick={() => useStore.getState().markAllRead()}
                  style={{ fontSize: 11, color: C.cyan, background: "none", border: "none", cursor: "pointer" }}>
                  Mark all read
                </button>
                <X size={16} color={C.muted} style={{ cursor: "pointer" }} onClick={() => setNotifOpen(false)} />
              </div>
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: 16 }}>
              {notifs.length === 0 ? (
                <div style={{ textAlign: "center", padding: "40px 0", color: C.muted, fontSize: 14 }}>
                  All caught up! 🎉
                </div>
              ) : (
                notifs.map((n: any) => (
                  <NotifItem key={n._id}
                    icon={n.icon || "🔔"}
                    title={n.title}
                    time={n.time || "just now"}
                    read={n.read}
                    onClick={() => {
                      useStore.getState().markRead(n._id);
                      if (n.link) router.push(n.link);
                    }}
                  />
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
