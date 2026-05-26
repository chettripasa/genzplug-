/**
 * GenZPlug — /creator page (Creator Studio)
 */
import type { NextPage } from "next";
import { useState } from "react";
import { useRouter } from "next/router";
import {
  TrendingUp, Eye, DollarSign, Users, Upload, Play, BarChart2,
  Package, Star, Zap, ChevronRight, Radio, Edit, Trash2, Crown,
} from "lucide-react";
import Layout from "@/components/layout/Layout";
import { Avatar, Card, Btn, Tag, StatTile, Spinner, ProgressBar, XPBar, C, F, fmt } from "@/components/ui";
import { creatorApi, storeApi } from "@/lib/api";
import { useUser } from "@/lib/store";
import useSWR from "swr";
import toast from "react-hot-toast";

type CreatorTab = "overview" | "content" | "earnings" | "merch" | "live";

const CreatorPage: NextPage = () => {
  const router = useRouter();
  const me     = useUser();
  const [tab,  setTab] = useState<CreatorTab>("overview");
  const [period, setPeriod] = useState("30d");

  const { data: analyticsData, isLoading: analyticsLoading } = useSWR(
    `/creator/analytics?period=${period}`,
    () => creatorApi.analytics(period).then(r => r.data),
    { revalidateOnFocus: false }
  );
  const { data: earningsData } = useSWR(
    tab === "earnings" ? "/store/earnings" : null,
    () => storeApi.getEarnings().then(r => r.data)
  );
  const { data: productsData } = useSWR(
    tab === "merch" ? `/store/products?seller=${me?._id}` : null,
    () => storeApi.getProducts({ seller: me?._id! }).then(r => r.data)
  );

  // Apply to become creator
  const applyCreator = async () => {
    try {
      await creatorApi.apply();
      toast.success("Creator status activated! 🎉");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed");
    }
  };

  // Not a creator yet
  if (!me?.isCreator) {
    return (
      <Layout>
        <div style={{ maxWidth: 600, margin: "80px auto", padding: "0 20px", textAlign: "center" }}>
          <div style={{ fontSize: 72, marginBottom: 20 }}>🎨</div>
          <div style={{ fontSize: 28, fontWeight: 900, fontFamily: F.brand, color: C.text, marginBottom: 12 }}>
            Become a Creator
          </div>
          <div style={{ fontSize: 15, color: C.muted, lineHeight: 1.7, marginBottom: 32 }}>
            Unlock monetization, advanced analytics, merch store access, and live streaming.
            Requirements: 100+ followers.
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 14, marginBottom: 32 }}>
            {[
              { icon:"💰", title:"Earn Money",   desc:"Tips, subs & merch sales" },
              { icon:"📊", title:"Analytics",    desc:"Deep post & audience data" },
              { icon:"🔴", title:"Go Live",      desc:"Stream to your followers"  },
            ].map(f => (
              <Card key={f.title} style={{ padding:18, textAlign:"center" }}>
                <div style={{ fontSize:34, marginBottom:8 }}>{f.icon}</div>
                <div style={{ fontSize:13, fontWeight:700, color:C.text, marginBottom:4 }}>{f.title}</div>
                <div style={{ fontSize:12, color:C.muted }}>{f.desc}</div>
              </Card>
            ))}
          </div>
          <Btn color={C.cyan} size="lg" onClick={applyCreator}>
            <Crown size={16} /> Apply for Creator Status
          </Btn>
          <div style={{ fontSize:12, color:C.dim, marginTop:12 }}>
            You have {fmt(me?.followers?.length || 0)} followers. Need 100 to apply.
          </div>
        </div>
      </Layout>
    );
  }

  const overview = analyticsData?.overview;
  const TABS: { id:CreatorTab; label:string; icon:React.ReactNode }[] = [
    { id:"overview", label:"Overview",  icon:<BarChart2 size={14}/> },
    { id:"content",  label:"Content",   icon:<Play size={14}/>      },
    { id:"earnings", label:"Earnings",  icon:<DollarSign size={14}/> },
    { id:"merch",    label:"Merch",     icon:<Package size={14}/>   },
    { id:"live",     label:"Go Live",   icon:<Radio size={14}/>     },
  ];

  return (
    <Layout>
      <div style={{ padding:"24px 24px", overflowY:"auto", height:"100vh" }}>
        {/* Header */}
        <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:24 }}>
          <div>
            <div style={{ fontSize:24,fontWeight:900,fontFamily:F.brand,color:C.text,marginBottom:4 }}>
              Creator Studio
            </div>
            <div style={{ fontSize:14,color:C.muted }}>
              Hey {me?.displayName} 👋 — here's your performance
            </div>
          </div>
          <div style={{ display:"flex",gap:10 }}>
            <select value={period} onChange={e=>setPeriod(e.target.value)}
              style={{ padding:"8px 14px",background:C.s2,border:`1px solid ${C.border}`,
                borderRadius:10,color:C.text,fontFamily:F.body,fontSize:12,outline:"none",cursor:"pointer" }}>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
            </select>
            <Btn color={C.pink} size="sm" icon={<Radio size={13}/>}
              onClick={()=>setTab("live")}>
              Go Live
            </Btn>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display:"flex",borderBottom:`1px solid ${C.border}`,marginBottom:24 }}>
          {TABS.map(t=>(
            <button key={t.id} onClick={()=>setTab(t.id)} style={{
              display:"flex",alignItems:"center",gap:6,padding:"10px 18px",border:"none",
              borderBottom:`2px solid ${tab===t.id?C.cyan:"transparent"}`,
              color:tab===t.id?C.cyan:C.muted,background:"transparent",cursor:"pointer",
              fontFamily:F.body,fontWeight:700,fontSize:13,transition:"all .15s ease",
            }}>{t.icon} {t.label}</button>
          ))}
        </div>

        {/* OVERVIEW */}
        {tab==="overview" && (
          <div>
            {analyticsLoading ? (
              <div style={{ display:"flex",justifyContent:"center",padding:40 }}><Spinner size={30}/></div>
            ) : (
              <>
                <div style={{ display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:14,marginBottom:24 }}>
                  <StatTile label="Followers"  value={fmt(overview?.followers||0)}  icon={<Users size={18}/>}    color={C.cyan}   change="+12%" positive />
                  <StatTile label="Total Views" value={fmt(overview?.totalViews||0)} icon={<Eye size={18}/>}      color={C.purple} change="+28%" positive />
                  <StatTile label="Total Likes" value={fmt(overview?.totalLikes||0)} icon={<Star size={18}/>}     color={C.pink}   change="+18%" positive />
                  <StatTile label="Earnings"    value={`$${fmt(overview?.earnings||0)}`} icon={<DollarSign size={18}/>} color={C.green} change="+32%" positive />
                </div>

                {/* Posts performance */}
                <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:18 }}>
                  <Card style={{ padding:20 }}>
                    <div style={{ fontSize:14,fontWeight:800,color:C.text,marginBottom:16 }}>
                      📈 Engagement Rate
                    </div>
                    <div style={{ fontSize:42,fontWeight:900,color:C.cyan,fontFamily:F.brand,marginBottom:8 }}>
                      {overview?.totalViews > 0
                        ? ((overview.totalLikes / overview.totalViews) * 100).toFixed(1)
                        : "0.0"}%
                    </div>
                    <div style={{ fontSize:12,color:C.muted,marginBottom:16 }}>Likes per view ratio</div>
                    <ProgressBar
                      value={(overview?.totalLikes||0) / Math.max(overview?.totalViews||1, 1) * 100}
                      max={20}
                      color={C.cyan}
                      label="vs 5% industry avg"
                    />
                  </Card>
                  <Card style={{ padding:20 }}>
                    <div style={{ fontSize:14,fontWeight:800,color:C.text,marginBottom:16 }}>
                      💡 Creator Tips
                    </div>
                    {[
                      "Post consistently — 3-5x per week gets best reach",
                      "Use 3-5 relevant hashtags per post",
                      "Engage with comments in the first hour",
                      "Cross-promote to your servers",
                    ].map((tip,i)=>(
                      <div key={i} style={{ display:"flex",gap:10,padding:"10px 0",
                        borderBottom:`1px solid ${C.border}`,fontSize:12,color:C.text }}>
                        <span style={{ color:C.cyan,flexShrink:0 }}>→</span> {tip}
                      </div>
                    ))}
                  </Card>
                </div>
              </>
            )}
          </div>
        )}

        {/* CONTENT */}
        {tab==="content" && (
          <Card style={{ padding:20 }}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16 }}>
              <div style={{ fontSize:15,fontWeight:800,color:C.text }}>Your Content</div>
              <div style={{ display:"flex",gap:8 }}>
                <Btn color={C.purple} size="sm" icon={<Upload size={13}/>}
                  onClick={()=>{}}>Upload Video</Btn>
                <Btn color={C.cyan}   size="sm" icon={<Edit size={13}/>}
                  onClick={()=>router.push("/feed")}>Create Post</Btn>
              </div>
            </div>
            {[
              { t:"Diamond Rank Grind VOD", type:"Video", views:"48.2K", likes:"2.1K", earn:"$84",  icon:"🎬" },
              { t:"My Gaming Setup 2025",   type:"Post",  views:"23.1K", likes:"1.8K", earn:"$31",  icon:"📝" },
              { t:"Stream Highlight #12",   type:"Clip",  views:"91.4K", likes:"5.2K", earn:"$182", icon:"✂️" },
              { t:"Creator Tips Thread",    type:"Post",  views:"12.8K", likes:"943",  earn:"$24",  icon:"📖" },
            ].map((c,i)=>(
              <div key={i} style={{ display:"flex",alignItems:"center",gap:14,padding:"14px 0",
                borderBottom:`1px solid ${C.border}` }}>
                <div style={{ width:50,height:50,borderRadius:10,background:C.purple+"15",
                  border:`1px solid ${C.purple}20`,display:"flex",alignItems:"center",
                  justifyContent:"center",fontSize:22,flexShrink:0 }}>{c.icon}</div>
                <div style={{ flex:1,minWidth:0 }}>
                  <div style={{ fontSize:14,fontWeight:700,color:C.text,marginBottom:4 }}>{c.t}</div>
                  <div style={{ display:"flex",gap:12,fontSize:12,color:C.muted }}>
                    <span>👁 {c.views}</span><span>❤️ {c.likes}</span>
                    <span style={{ color:C.green }}>💰 {c.earn}</span>
                  </div>
                </div>
                <Tag color={C.cyan} size="sm">{c.type}</Tag>
                <div style={{ display:"flex",gap:6 }}>
                  <Btn color={C.muted} size="sm" variant="ghost"><Edit size={13}/></Btn>
                  <Btn color={C.pink}  size="sm" variant="ghost"><Trash2 size={13}/></Btn>
                </div>
              </div>
            ))}
          </Card>
        )}

        {/* EARNINGS */}
        {tab==="earnings" && (
          <div style={{ display:"grid",gridTemplateColumns:"1fr 320px",gap:20 }}>
            <Card style={{ padding:20 }}>
              <div style={{ fontSize:15,fontWeight:800,color:C.text,marginBottom:16 }}>💰 Earnings Breakdown</div>
              {earningsData ? (
                <>
                  {[
                    { l:"Tips",          v:`$${earningsData.summary?.tips?.toFixed(2)||"0.00"}`,    col:C.cyan   },
                    { l:"Subscriptions", v:`$${earningsData.summary?.subscriptions?.toFixed(2)||"0.00"}`,col:C.purple },
                    { l:"Merch Sales",   v:`$${earningsData.summary?.merch?.toFixed(2)||"0.00"}`,   col:C.amber  },
                  ].map(e=>(
                    <div key={e.l} style={{ display:"flex",justifyContent:"space-between",
                      padding:"14px 0",borderBottom:`1px solid ${C.border}` }}>
                      <span style={{ fontSize:14,color:C.muted }}>{e.l}</span>
                      <span style={{ fontSize:18,fontWeight:900,color:e.col,fontFamily:F.brand }}>{e.v}</span>
                    </div>
                  ))}
                  <div style={{ display:"flex",justifyContent:"space-between",marginTop:16,
                    fontSize:20,fontWeight:900,color:C.green,fontFamily:F.brand }}>
                    <span>Total</span>
                    <span>${earningsData.summary?.total?.toFixed(2)||"0.00"}</span>
                  </div>
                  <Btn color={C.green} full size="lg" style={{ marginTop:20 }}
                    onClick={()=>{}}>
                    💳 Withdraw Funds
                  </Btn>

                  {/* Recent tips */}
                  {earningsData.recentTips?.length > 0 && (
                    <div style={{ marginTop:24 }}>
                      <div style={{ fontSize:13,fontWeight:800,color:C.muted,marginBottom:12,letterSpacing:.5 }}>
                        RECENT TIPS
                      </div>
                      {earningsData.recentTips.slice(0,5).map((t:any)=>(
                        <div key={t._id} style={{ display:"flex",alignItems:"center",gap:10,
                          padding:"10px 0",borderBottom:`1px solid ${C.border}` }}>
                          <Avatar name={t.from?.displayName||"?"} src={t.from?.avatar}
                            size={30} color={C.cyan}/>
                          <div style={{ flex:1 }}>
                            <div style={{ fontSize:13,fontWeight:600,color:C.text }}>
                              {t.from?.displayName}
                            </div>
                            {t.message && <div style={{ fontSize:11,color:C.muted }}>{t.message}</div>}
                          </div>
                          <span style={{ fontSize:14,fontWeight:800,color:C.green,fontFamily:F.brand }}>
                            +${t.creatorEarning?.toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : <div style={{ textAlign:"center",padding:30 }}><Spinner/></div>}
            </Card>

            <div style={{ display:"flex",flexDirection:"column",gap:14 }}>
              <Card style={{ padding:20 }}>
                <div style={{ fontSize:13,fontWeight:800,color:C.text,marginBottom:14 }}>
                  ⚡ Monetization Tips
                </div>
                {[
                  "Enable Subscriptions from your tiers page",
                  "Add merch to your store with clear imagery",
                  "Pin your tip link to your profile bio",
                  "Offer exclusive content for subscribers",
                ].map((t,i)=>(
                  <div key={i} style={{ fontSize:12,color:C.muted,padding:"8px 0",
                    borderBottom:`1px solid ${C.border}` }}>
                    <span style={{ color:C.cyan }}>→ </span>{t}
                  </div>
                ))}
              </Card>
              <Card style={{ padding:20 }}>
                <div style={{ fontSize:13,fontWeight:800,color:C.text,marginBottom:14 }}>
                  📋 Payout Info
                </div>
                <div style={{ fontSize:12,color:C.muted,lineHeight:1.7 }}>
                  Payouts processed weekly on Fridays via Stripe Connect.
                  Minimum withdrawal: $25.
                  GenZPlug fee: 10% platform fee on all earnings.
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* MERCH */}
        {tab==="merch" && (
          <div>
            <div style={{ display:"flex",justifyContent:"space-between",marginBottom:16 }}>
              <div style={{ fontSize:15,fontWeight:800,color:C.text }}>Your Products</div>
              <Btn color={C.cyan} size="sm" icon={<Package size={13}/>}
                onClick={()=>router.push("/store/new")}>+ Add Product</Btn>
            </div>
            <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))",gap:14 }}>
              {(productsData?.products||[]).map((p:any)=>(
                <Card key={p._id} style={{ padding:16 }}>
                  <div style={{ fontSize:40,textAlign:"center",marginBottom:10 }}>
                    {p.images?.[0]
                      ? <img src={p.images[0]} alt="" style={{ width:"100%",height:80,objectFit:"cover",borderRadius:8 }}/>
                      : "📦"}
                  </div>
                  <div style={{ fontSize:13,fontWeight:700,color:C.text,marginBottom:4 }}>{p.name}</div>
                  <div style={{ fontSize:11,color:C.muted,marginBottom:8 }}>
                    {fmt(p.totalSold||0)} sold · ⭐{p.rating||0}
                  </div>
                  <div style={{ display:"flex",justifyContent:"space-between",alignItems:"center" }}>
                    <span style={{ fontSize:17,fontWeight:900,color:C.cyan,fontFamily:F.brand }}>
                      ${p.price}
                    </span>
                    <Tag color={p.status==="active"?C.green:C.pink} size="sm">{p.status}</Tag>
                  </div>
                </Card>
              ))}
              {!productsData?.products?.length && (
                <div style={{ gridColumn:"1/-1",textAlign:"center",padding:"40px 0",color:C.muted }}>
                  No products yet. Add your first product!
                </div>
              )}
            </div>
          </div>
        )}

        {/* LIVE */}
        {tab==="live" && (
          <div style={{ maxWidth:560,margin:"0 auto",textAlign:"center",paddingTop:20 }}>
            <div style={{ fontSize:64,marginBottom:16 }}>🔴</div>
            <div style={{ fontSize:22,fontWeight:900,fontFamily:F.brand,color:C.text,marginBottom:10 }}>
              Go Live
            </div>
            <div style={{ fontSize:14,color:C.muted,marginBottom:28 }}>
              Stream directly to your followers with no third-party software needed.
            </div>
            <div style={{ display:"flex",flexDirection:"column",gap:14,marginBottom:28 }}>
              <input placeholder="Stream title..." style={{ padding:"12px 16px",background:C.s2,
                border:`1px solid ${C.border}`,borderRadius:10,color:C.text,
                fontFamily:F.body,fontSize:14,outline:"none" }}/>
              <select style={{ padding:"12px 14px",background:C.s2,border:`1px solid ${C.border}`,
                borderRadius:10,color:C.text,fontFamily:F.body,fontSize:14,outline:"none" }}>
                <option>🌍 Public stream</option>
                <option>👥 Followers only</option>
                <option>💎 Subscribers only</option>
              </select>
            </div>
            <Btn color={C.pink} size="lg" full icon={<Radio size={16}/>}
              onClick={()=>toast.success("Stream starting... (WebRTC coming in v2.1!)")}>
              Start Streaming
            </Btn>
            <div style={{ fontSize:12,color:C.dim,marginTop:12 }}>
              Live streaming via WebRTC — up to 10,000 concurrent viewers
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default CreatorPage;
