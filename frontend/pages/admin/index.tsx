/**
 * GenZPlug — /admin page
 * Platform management dashboard (admin + moderator access)
 */
import type { NextPage } from "next";
import { useState } from "react";
import { useRouter } from "next/router";
import {
  Shield, Users, FileText, BarChart2, DollarSign, Flag,
  TrendingUp, Eye, AlertTriangle, CheckCircle, X, Ban,
  Bell, Edit, Search, Filter, ChevronRight, RefreshCw,
} from "lucide-react";
import Layout from "@/components/layout/Layout";
import { Avatar, Card, Btn, Tag, StatTile, Spinner, Modal, Input, C, F, fmt } from "@/components/ui";
import { adminApi } from "@/lib/api";
import { useUser } from "@/lib/store";
import useSWR from "swr";
import toast from "react-hot-toast";

type AdminTab = "overview" | "users" | "reports" | "content" | "revenue";

// ─── User row ─────────────────────────────────────────────────────────────────
function UserRow({ user, onRefresh }: { user: any; onRefresh: () => void }) {
  const [loading, setLoading] = useState<string | null>(null);

  const action = async (type: string, fn: () => Promise<any>) => {
    setLoading(type);
    try {
      await fn();
      toast.success(`Done: ${type}`);
      onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Action failed");
    } finally {
      setLoading(null);
    }
  };

  const roleColor = { admin:C.pink, moderator:C.cyan, creator:C.purple, user:C.muted };
  return (
    <tr>
      <td style={{ padding:"12px 14px",borderBottom:`1px solid ${C.border}` }}>
        <div style={{ display:"flex",alignItems:"center",gap:10 }}>
          <Avatar name={user.displayName} src={user.avatar} size={30}
            color={user.isOnline ? C.green : C.muted} online={user.isOnline} />
          <div>
            <div style={{ fontSize:13,fontWeight:700,color:C.text }}>{user.displayName}</div>
            <div style={{ fontSize:11,color:C.muted }}>@{user.username}</div>
          </div>
        </div>
      </td>
      <td style={{ padding:"12px 14px",fontSize:12,color:C.muted,borderBottom:`1px solid ${C.border}` }}>
        {user.email}
      </td>
      <td style={{ padding:"12px 14px",borderBottom:`1px solid ${C.border}` }}>
        <span style={{ fontSize:11,padding:"3px 8px",borderRadius:99,fontWeight:700,
          background:(roleColor[user.role as keyof typeof roleColor]||C.muted)+"20",
          color:roleColor[user.role as keyof typeof roleColor]||C.muted }}>
          {user.role}
        </span>
      </td>
      <td style={{ padding:"12px 14px",borderBottom:`1px solid ${C.border}` }}>
        <span style={{ fontSize:11,padding:"3px 8px",borderRadius:99,fontWeight:700,
          background:user.isBanned ? C.pink+"20" : user.isVerified ? C.green+"20" : C.glass,
          color:user.isBanned ? C.pink : user.isVerified ? C.green : C.muted }}>
          {user.isBanned ? "banned" : user.isVerified ? "verified" : "active"}
        </span>
      </td>
      <td style={{ padding:"12px 14px",fontSize:12,color:C.muted,borderBottom:`1px solid ${C.border}` }}>
        Lv.{user.level}
      </td>
      <td style={{ padding:"12px 14px",borderBottom:`1px solid ${C.border}` }}>
        <div style={{ display:"flex",gap:6 }}>
          {user.isBanned ? (
            <Btn color={C.green} size="sm" loading={loading === "unban"}
              onClick={() => action("unban", () => adminApi.unbanUser(user._id))}>
              Unban
            </Btn>
          ) : (
            <Btn color={C.pink} size="sm" variant="outline" loading={loading === "ban"}
              onClick={() => action("ban", () => adminApi.banUser(user._id, "Admin action"))}>
              Ban
            </Btn>
          )}
          <Btn color={C.amber} size="sm" variant="outline" loading={loading === "warn"}
            onClick={() => action("warn", () => adminApi.warnUser(user._id, "Please review community guidelines"))}>
            Warn
          </Btn>
        </div>
      </td>
    </tr>
  );
}

// ─── Report row ───────────────────────────────────────────────────────────────
function ReportRow({ report, onRefresh }: { report: any; onRefresh: () => void }) {
  const [loading, setLoading] = useState<string | null>(null);

  const action = async (type: "actioned" | "dismissed") => {
    setLoading(type);
    try {
      await adminApi.actionReport(report._id, type);
      toast.success(type === "actioned" ? "Content actioned ✓" : "Report dismissed");
      onRefresh();
    } catch { toast.error("Failed"); }
    finally { setLoading(null); }
  };

  const reasonColor = { spam:C.muted, harassment:C.pink, nsfw:C.pink, hate:C.pink, misinformation:C.amber };

  return (
    <div style={{ display:"flex",alignItems:"center",gap:14,padding:"14px 0",
      borderBottom:`1px solid ${C.border}` }}>
      <div style={{ width:32,height:32,borderRadius:"50%",background:C.pink+"15",
        display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
        <Flag size={14} color={C.pink} />
      </div>
      <div style={{ flex:1,minWidth:0 }}>
        <div style={{ fontSize:13,color:C.text,marginBottom:3 }}>
          <span style={{ fontWeight:700,color:C.cyan }}>
            {report.reporter?.displayName || "Anonymous"}
          </span>
          {" reported a "}
          <span style={{ color:C.muted }}>{report.targetType}</span>
        </div>
        <div style={{ display:"flex",gap:8,alignItems:"center" }}>
          <span style={{ fontSize:11,padding:"2px 7px",borderRadius:99,fontWeight:700,
            background:(reasonColor[report.reason as keyof typeof reasonColor]||C.muted)+"20",
            color:reasonColor[report.reason as keyof typeof reasonColor]||C.muted }}>
            {report.reason}
          </span>
          <span style={{ fontSize:11,color:C.dim }}>
            {new Date(report.createdAt).toLocaleDateString()}
          </span>
        </div>
        {report.details && (
          <div style={{ fontSize:12,color:C.muted,marginTop:4 }}>{report.details.slice(0,100)}</div>
        )}
      </div>
      <div style={{ display:"flex",gap:6,flexShrink:0 }}>
        <Btn color={C.green} size="sm" loading={loading==="actioned"}
          onClick={() => action("actioned")}>
          <CheckCircle size={12} /> Action
        </Btn>
        <Btn color={C.muted} size="sm" variant="outline" loading={loading==="dismissed"}
          onClick={() => action("dismissed")}>
          <X size={12} /> Dismiss
        </Btn>
      </div>
    </div>
  );
}

// ─── Admin Page ───────────────────────────────────────────────────────────────
const AdminPage: NextPage = () => {
  const router  = useRouter();
  const me      = useUser();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [userQ, setUserQ] = useState("");
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState("");
  const [annBody,  setAnnBody]  = useState("");

  // Guard
  if (me && !["admin","moderator"].includes(me.role)) {
    return <Layout><div style={{ textAlign:"center",padding:80,color:C.muted }}>Access denied 🔒</div></Layout>;
  }

  const { data: dashData, mutate: refreshDash } = useSWR("/admin/dashboard", null, { refreshInterval: 30_000 });
  const { data: usersData,mutate: refreshUsers } = useSWR(
    tab === "users" ? `/admin/users?q=${userQ}&limit=20` : null, null
  );
  const { data: reportsData,mutate: refreshReports } = useSWR(
    tab === "reports" ? "/admin/reports?status=pending" : null, null
  );
  const { data: contentData } = useSWR(tab === "content" ? "/admin/content-stats" : null, null);
  const { data: revenueData } = useSWR(tab === "revenue" && me?.role === "admin" ? "/admin/revenue-stats" : null, null);

  const stats = dashData?.stats;

  const TABS: { id: AdminTab; label: string; icon: React.ReactNode; adminOnly?: boolean }[] = [
    { id:"overview", label:"Overview",  icon:<BarChart2 size={14} /> },
    { id:"users",    label:"Users",     icon:<Users size={14} /> },
    { id:"reports",  label:"Reports",   icon:<Flag size={14} />, },
    { id:"content",  label:"Content",   icon:<FileText size={14} /> },
    { id:"revenue",  label:"Revenue",   icon:<DollarSign size={14} />, adminOnly:true },
  ].filter(t => !t.adminOnly || me?.role === "admin");

  const sendAnnouncement = async () => {
    if (!annTitle.trim() || !annBody.trim()) return;
    try {
      await adminApi.announce(annTitle, annBody);
      toast.success("Announcement sent to all users!");
      setAnnounceOpen(false);
      setAnnTitle(""); setAnnBody("");
    } catch { toast.error("Failed to send"); }
  };

  return (
    <Layout>
      <div style={{ padding:"24px 24px",overflowY:"auto",height:"100vh" }}>
        {/* Header */}
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:24 }}>
          <div style={{ display:"flex",alignItems:"center",gap:10 }}>
            <Shield size={22} color={C.cyan} />
            <div style={{ fontSize:24,fontWeight:900,fontFamily:F.brand,color:C.text }}>Admin Panel</div>
          </div>
          <div style={{ display:"flex",gap:10 }}>
            <Btn color={C.purple} size="sm" variant="outline" onClick={() => setAnnounceOpen(true)}>
              <Bell size={13} /> Announce
            </Btn>
            <Btn color={C.muted} size="sm" variant="outline" onClick={() => refreshDash()}>
              <RefreshCw size={13} /> Refresh
            </Btn>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display:"flex",borderBottom:`1px solid ${C.border}`,marginBottom:24 }}>
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              display:"flex",alignItems:"center",gap:6,padding:"10px 18px",
              border:"none",borderBottom:`2px solid ${tab===t.id?C.cyan:"transparent"}`,
              color:tab===t.id?C.cyan:C.muted,background:"transparent",cursor:"pointer",
              fontFamily:F.body,fontWeight:700,fontSize:13,transition:"all .15s ease",
            }}>
              {t.icon} {t.label}
              {t.id==="reports" && reportsData?.total > 0 && (
                <span style={{ background:C.pink,color:"#fff",fontSize:9,fontWeight:900,
                  padding:"1px 5px",borderRadius:99 }}>{reportsData.total}</span>
              )}
            </button>
          ))}
        </div>

        {/* OVERVIEW */}
        {tab === "overview" && (
          <div>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:14,marginBottom:24 }}>
              {[
                { l:"Total Users",   v:fmt(stats?.totalUsers   || 0), icon:<Users size={18}/>,     col:C.cyan,  chg:"+12.4%", pos:true },
                { l:"Active Today",  v:fmt(stats?.activeToday  || 0), icon:<Eye size={18}/>,        col:C.purple,chg:"+8.1%",  pos:true },
                { l:"Online Now",    v:fmt(stats?.onlineNow    || 0), icon:<TrendingUp size={18}/>, col:C.green, chg:"live",   pos:true },
                { l:"Pending Reports",v:fmt(stats?.pendingReports||0),icon:<Flag size={18}/>,       col:C.pink,  chg:stats?.pendingReports>10?"⚠️":"✓", pos:false },
              ].map(s => <StatTile key={s.l} {...s} value={s.v} label={s.l} change={s.chg} positive={s.pos} />)}
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:14,marginBottom:24 }}>
              {[
                { l:"Total Posts",  v:fmt(stats?.totalPosts    || 0), icon:<FileText size={18}/>,  col:C.amber },
                { l:"Servers",      v:fmt(stats?.totalServers  || 0), icon:<Shield size={18}/>,    col:C.blue },
                { l:"Banned Users", v:fmt(stats?.bannedUsers   || 0), icon:<Ban size={18}/>,       col:C.pink },
                { l:"MRR",          v:`$${fmt(stats?.mrr       || 0)}`,icon:<DollarSign size={18}/>,col:C.green },
              ].map(s => <StatTile key={s.l} {...s} value={s.v} label={s.l} />)}
            </div>

            {/* Quick actions */}
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:16 }}>
              <Card style={{ padding:20 }}>
                <div style={{ fontSize:14,fontWeight:800,color:C.text,marginBottom:14 }}>⚡ Quick Actions</div>
                {[
                  { l:"📢 Send Announcement", fn:()=>setAnnounceOpen(true) },
                  { l:"👥 Manage Users",       fn:()=>setTab("users") },
                  { l:"🚩 Review Reports",     fn:()=>setTab("reports") },
                  { l:"💰 Revenue Report",     fn:()=>setTab("revenue") },
                ].map(a => (
                  <div key={a.l} onClick={a.fn} style={{ display:"flex",justifyContent:"space-between",
                    alignItems:"center",padding:"11px 14px",borderRadius:8,marginBottom:6,
                    background:C.glass,border:`1px solid ${C.border}`,cursor:"pointer",
                    fontSize:13,color:C.text,transition:"all .15s ease" }}
                    onMouseEnter={e=>e.currentTarget.style.background=C.glassHov}
                    onMouseLeave={e=>e.currentTarget.style.background=C.glass}>
                    {a.l} <ChevronRight size={13} color={C.muted}/>
                  </div>
                ))}
              </Card>
              <Card style={{ padding:20 }}>
                <div style={{ fontSize:14,fontWeight:800,color:C.text,marginBottom:14 }}>📊 Platform Health</div>
                {[
                  { l:"API Response",  v:"98ms avg",  col:C.green },
                  { l:"DB Latency",    v:"12ms avg",  col:C.green },
                  { l:"Socket Conns",  v:fmt(stats?.onlineNow || 0)+" active", col:C.cyan },
                  { l:"Storage Used",  v:"42.1 GB",   col:C.amber },
                ].map(s => (
                  <div key={s.l} style={{ display:"flex",justifyContent:"space-between",
                    padding:"9px 0",borderBottom:`1px solid ${C.border}`,fontSize:13 }}>
                    <span style={{ color:C.muted }}>{s.l}</span>
                    <span style={{ color:s.col,fontWeight:700,fontFamily:F.brand }}>{s.v}</span>
                  </div>
                ))}
              </Card>
            </div>
          </div>
        )}

        {/* USERS */}
        {tab === "users" && (
          <div>
            <div style={{ display:"flex",gap:12,marginBottom:16 }}>
              <div style={{ flex:1,display:"flex",alignItems:"center",gap:8,background:C.s2,
                border:`1px solid ${C.border}`,borderRadius:10,padding:"8px 14px" }}>
                <Search size={14} color={C.muted}/>
                <input value={userQ} onChange={e=>setUserQ(e.target.value)}
                  placeholder="Search by name, email, or username..."
                  style={{ flex:1,background:"transparent",border:"none",color:C.text,
                    fontFamily:F.body,fontSize:13,outline:"none" }}/>
              </div>
            </div>
            <Card style={{ padding:0,overflow:"hidden" }}>
              <div style={{ overflowX:"auto" }}>
                <table style={{ width:"100%",borderCollapse:"collapse",fontFamily:F.body }}>
                  <thead>
                    <tr style={{ background:C.s2 }}>
                      {["User","Email","Role","Status","Level","Actions"].map(h=>(
                        <th key={h} style={{ textAlign:"left",padding:"10px 14px",fontSize:10,
                          color:C.muted,fontWeight:800,letterSpacing:.8 }}>{h.toUpperCase()}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(usersData?.users || []).map((u: any) => (
                      <UserRow key={u._id} user={u} onRefresh={refreshUsers} />
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
            {!usersData && <div style={{ textAlign:"center",padding:40 }}><Spinner size={28}/></div>}
          </div>
        )}

        {/* REPORTS */}
        {tab === "reports" && (
          <div>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16 }}>
              <div style={{ fontSize:15,fontWeight:800,color:C.text }}>
                Pending Reports ({reportsData?.total || 0})
              </div>
            </div>
            <Card style={{ padding:"0 20px" }}>
              {!reportsData ? (
                <div style={{ textAlign:"center",padding:40 }}><Spinner size={28}/></div>
              ) : reportsData.reports?.length === 0 ? (
                <div style={{ textAlign:"center",padding:"40px 0",color:C.muted }}>
                  No pending reports 🎉
                </div>
              ) : (
                reportsData.reports.map((r: any) => (
                  <ReportRow key={r._id} report={r} onRefresh={refreshReports} />
                ))
              )}
            </Card>
          </div>
        )}

        {/* CONTENT */}
        {tab === "content" && contentData && (
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:20 }}>
            <Card style={{ padding:20 }}>
              <div style={{ fontSize:14,fontWeight:800,color:C.text,marginBottom:16 }}>📝 Post Volume</div>
              {[
                { l:"Last 24 hours",  v:fmt(contentData.posts?.day||0),  col:C.cyan   },
                { l:"Last 7 days",    v:fmt(contentData.posts?.week||0), col:C.purple },
                { l:"Last 30 days",   v:fmt(contentData.posts?.month||0),col:C.amber  },
              ].map(s=>(
                <div key={s.l} style={{ display:"flex",justifyContent:"space-between",
                  padding:"10px 0",borderBottom:`1px solid ${C.border}`,fontSize:13 }}>
                  <span style={{ color:C.muted }}>{s.l}</span>
                  <span style={{ color:s.col,fontWeight:800,fontFamily:F.brand }}>{s.v}</span>
                </div>
              ))}
            </Card>
            <Card style={{ padding:20 }}>
              <div style={{ fontSize:14,fontWeight:800,color:C.text,marginBottom:16 }}>🔥 Trending Tags</div>
              {(contentData.trendingTags||[]).slice(0,8).map((t:any,i:number)=>(
                <div key={t.tag} style={{ display:"flex",justifyContent:"space-between",
                  alignItems:"center",padding:"8px 0",borderBottom:`1px solid ${C.border}` }}>
                  <div style={{ display:"flex",alignItems:"center",gap:8 }}>
                    <span style={{ fontSize:12,color:C.dim,fontFamily:F.brand,width:18 }}>#{i+1}</span>
                    <span style={{ fontSize:13,color:C.purple,fontWeight:700 }}>#{t.tag}</span>
                  </div>
                  <span style={{ fontSize:12,color:C.muted }}>{fmt(t.count)} posts</span>
                </div>
              ))}
            </Card>
          </div>
        )}

        {/* REVENUE */}
        {tab === "revenue" && revenueData && (
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:20 }}>
            <Card style={{ padding:20 }}>
              <div style={{ fontSize:14,fontWeight:800,color:C.text,marginBottom:16 }}>💰 Revenue (30d)</div>
              {(revenueData.revenueByDay||[]).slice(-7).map((d:any)=>(
                <div key={d._id} style={{ display:"flex",justifyContent:"space-between",
                  padding:"8px 0",borderBottom:`1px solid ${C.border}`,fontSize:12 }}>
                  <span style={{ color:C.muted }}>{d._id}</span>
                  <span style={{ color:C.green,fontWeight:700 }}>${d.revenue?.toFixed(2)} ({d.orders} orders)</span>
                </div>
              ))}
            </Card>
            <Card style={{ padding:20 }}>
              <div style={{ fontSize:14,fontWeight:800,color:C.text,marginBottom:16 }}>🏆 Top Sellers</div>
              {(revenueData.topSellers||[]).map((s:any,i:number)=>(
                <div key={s._id} style={{ display:"flex",alignItems:"center",gap:10,
                  padding:"10px 0",borderBottom:`1px solid ${C.border}` }}>
                  <span style={{ fontSize:13,fontWeight:900,color:[C.amber,C.muted,C.muted][i]||C.dim,width:20 }}>
                    {i+1}
                  </span>
                  <Avatar name={s.displayName} src={s.avatar} size={30} color={C.purple}/>
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:13,fontWeight:700,color:C.text }}>{s.displayName}</div>
                  </div>
                  <span style={{ fontSize:13,fontWeight:800,color:C.green,fontFamily:F.brand }}>
                    ${fmt(s.stats?.totalEarnings||0)}
                  </span>
                </div>
              ))}
            </Card>
          </div>
        )}
      </div>

      {/* Announcement Modal */}
      <Modal open={announceOpen} onClose={()=>setAnnounceOpen(false)} title="📢 Send Announcement"
        footer={
          <div style={{ display:"flex",gap:10,justifyContent:"flex-end" }}>
            <Btn color={C.muted} variant="outline" onClick={()=>setAnnounceOpen(false)}>Cancel</Btn>
            <Btn color={C.purple} onClick={sendAnnouncement}>Send to All Users</Btn>
          </div>
        }>
        <div style={{ display:"flex",flexDirection:"column",gap:14 }}>
          <Input label="TITLE" value={annTitle} onChange={e=>setAnnTitle(e.target.value)}
            placeholder="Platform update, new feature..." />
          <div style={{ display:"flex",flexDirection:"column",gap:5 }}>
            <label style={{ fontSize:11,fontWeight:800,color:C.muted,letterSpacing:.8 }}>MESSAGE</label>
            <textarea value={annBody} onChange={e=>setAnnBody(e.target.value)}
              placeholder="Announcement body..."
              style={{ padding:"12px 14px",background:C.s2,border:`1px solid ${C.border}`,
                borderRadius:10,color:C.text,fontFamily:F.body,fontSize:14,
                outline:"none",resize:"vertical",minHeight:100 }} />
          </div>
          <div style={{ padding:"12px 14px",borderRadius:10,background:C.amber+"10",
            border:`1px solid ${C.amber}30`,fontSize:12,color:C.amber }}>
            ⚠️ This will send a notification to ALL platform users
          </div>
        </div>
      </Modal>
    </Layout>
  );
};

export default AdminPage;
