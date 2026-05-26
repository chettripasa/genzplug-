/**
 * GenZPlug — Landing Page (/)
 * Shown to unauthenticated users
 */
import type { NextPage } from "next";
import { useEffect } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { useUser } from "@/lib/store";
import { C, F } from "@/components/ui";

const FEATURES = [
  { icon:"📱", title:"Social Feed",      desc:"Algorithm-powered posts from creators you follow. Like, comment, share." },
  { icon:"🖥️",  title:"Servers",         desc:"Discord-style communities with text, voice, and video channels." },
  { icon:"💬",  title:"Real-time DMs",   desc:"End-to-end messaging with typing indicators, read receipts, and voice/video calls." },
  { icon:"📺",  title:"Watch Parties",   desc:"Watch YouTube and uploaded videos together — synced for up to 500 people." },
  { icon:"🎮",  title:"In-Browser Games",desc:"Multiplayer mini-games with real-time sessions and global leaderboards." },
  { icon:"🎨",  title:"Creator Studio",  desc:"Analytics, monetization, live streaming, and merch store for creators." },
  { icon:"🛍️",  title:"Merch Store",     desc:"Buy and sell exclusive drops. Integrated Stripe checkout." },
  { icon:"🤖",  title:"AI Feed",         desc:"Hybrid recommendation engine personalised to your interests." },
];

const STATS = [
  { v:"1.2M+",   l:"Registered Users"    },
  { v:"45K+",    l:"Active Servers"       },
  { v:"$2.4M+",  l:"Creator Earnings"     },
  { v:"500K+",   l:"Daily Active Users"   },
];

const LandingPage: NextPage = () => {
  const router = useRouter();
  const user   = useUser();

  // If already logged in, redirect to feed
  useEffect(() => {
    if (user) router.replace("/feed");
  }, [user]);

  return (
    <div style={{ background: C.bg, minHeight: "100vh", fontFamily: F.body, color: C.text }}>

      {/* Nav */}
      <nav style={{ display:"flex",alignItems:"center",justifyContent:"space-between",
        padding:"16px 40px",borderBottom:`1px solid ${C.border}`,
        position:"sticky",top:0,zIndex:100,background:C.bg+"ee",
        backdropFilter:"blur(12px)" }}>
        <div style={{ fontFamily:F.brand,fontSize:22,fontWeight:900,
          background:`linear-gradient(135deg,${C.cyan},${C.purple})`,
          WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent" }}>
          GenZPlug
        </div>
        <div style={{ display:"flex",gap:20,alignItems:"center" }}>
          {["Features","Community","Creators","Pricing"].map(item=>(
            <a key={item} href={`#${item.toLowerCase()}`}
              style={{ fontSize:13,color:C.muted,textDecoration:"none",
                transition:"color .15s ease" }}
              onMouseEnter={e=>e.currentTarget.style.color=C.text}
              onMouseLeave={e=>e.currentTarget.style.color=C.muted}>
              {item}
            </a>
          ))}
        </div>
        <div style={{ display:"flex",gap:12 }}>
          <Link href="/login" style={{ padding:"9px 18px",borderRadius:10,
            border:`1px solid ${C.border}`,color:C.muted,textDecoration:"none",
            fontSize:13,fontWeight:600,transition:"all .15s ease" }}>
            Sign In
          </Link>
          <Link href="/register" style={{ padding:"9px 18px",borderRadius:10,border:"none",
            background:`linear-gradient(135deg,${C.cyan}cc,${C.purple}cc)`,
            color:"#fff",textDecoration:"none",fontSize:13,fontWeight:800 }}>
            Get Started Free ⚡
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section style={{ textAlign:"center",padding:"100px 20px 80px",position:"relative",
        overflow:"hidden" }}>
        {/* Ambient */}
        <div style={{ position:"absolute",top:-100,left:"25%",width:400,height:400,
          borderRadius:"50%",background:C.purple+"08",filter:"blur(80px)",pointerEvents:"none" }}/>
        <div style={{ position:"absolute",top:50,right:"20%",width:350,height:350,
          borderRadius:"50%",background:C.cyan+"06",filter:"blur(70px)",pointerEvents:"none" }}/>

        <div style={{ display:"inline-block",padding:"5px 14px",borderRadius:99,
          background:C.cyan+"15",border:`1px solid ${C.cyan}30`,fontSize:12,
          color:C.cyan,fontWeight:700,marginBottom:24 }}>
          ⚡ Now in Beta — Join 1.2M+ users
        </div>

        <h1 style={{ fontSize:64,fontWeight:900,fontFamily:F.brand,lineHeight:1.05,
          marginBottom:24,maxWidth:800,margin:"0 auto 24px" }}>
          <span style={{ background:`linear-gradient(135deg,${C.cyan},${C.purple})`,
            WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent" }}>
            Connect. Play.
          </span>
          <br/>
          <span style={{ color:C.text }}>Create. Monetize.</span>
        </h1>

        <p style={{ fontSize:20,color:C.muted,maxWidth:560,margin:"0 auto 40px",lineHeight:1.65 }}>
          The platform that combines social networking, Discord-style servers, gaming,
          watch parties, and creator monetization — all in one place.
        </p>

        <div style={{ display:"flex",gap:16,justifyContent:"center",flexWrap:"wrap" }}>
          <Link href="/register" style={{ padding:"15px 32px",borderRadius:12,border:"none",
            background:`linear-gradient(135deg,${C.cyan}cc,${C.purple}cc)`,
            color:"#fff",textDecoration:"none",fontSize:16,fontWeight:800,
            transition:"all .2s ease" }}>
            Join GenZPlug Free 🚀
          </Link>
          <Link href="/login" style={{ padding:"15px 32px",borderRadius:12,
            border:`1.5px solid ${C.border}`,color:C.text,textDecoration:"none",
            fontSize:16,fontWeight:600,background:C.glass }}>
            Sign In →
          </Link>
        </div>

        {/* Social proof */}
        <div style={{ display:"flex",gap:8,justifyContent:"center",
          alignItems:"center",marginTop:32 }}>
          <div style={{ display:"flex" }}>
            {["A","B","C","D","E"].map((l,i)=>(
              <div key={l} style={{ width:28,height:28,borderRadius:"50%",marginLeft:i?-8:0,
                background:[C.cyan,C.purple,C.pink,C.amber,C.blue][i]+"30",
                border:`2px solid ${C.bg}`,display:"flex",alignItems:"center",
                justifyContent:"center",fontSize:12,fontWeight:800,
                color:[C.cyan,C.purple,C.pink,C.amber,C.blue][i] }}>
                {l}
              </div>
            ))}
          </div>
          <span style={{ fontSize:13,color:C.muted }}>
            <strong style={{ color:C.text }}>50,000+</strong> new users joined this week
          </span>
        </div>
      </section>

      {/* Stats */}
      <section style={{ padding:"40px 40px",borderTop:`1px solid ${C.border}`,
        borderBottom:`1px solid ${C.border}`,background:C.s1 }}>
        <div style={{ display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:20,maxWidth:900,margin:"0 auto" }}>
          {STATS.map(s=>(
            <div key={s.l} style={{ textAlign:"center" }}>
              <div style={{ fontSize:36,fontWeight:900,fontFamily:F.brand,
                background:`linear-gradient(135deg,${C.cyan},${C.purple})`,
                WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent" }}>
                {s.v}
              </div>
              <div style={{ fontSize:13,color:C.muted,marginTop:4 }}>{s.l}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" style={{ padding:"80px 40px" }}>
        <div style={{ maxWidth:1000,margin:"0 auto" }}>
          <div style={{ textAlign:"center",marginBottom:56 }}>
            <h2 style={{ fontSize:40,fontWeight:900,fontFamily:F.brand,color:C.text,marginBottom:12 }}>
              Everything in one place
            </h2>
            <p style={{ fontSize:16,color:C.muted }}>
              No more juggling apps. GenZPlug replaces them all.
            </p>
          </div>
          <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(220px,1fr))",gap:18 }}>
            {FEATURES.map((f,i)=>(
              <div key={f.title} style={{
                padding:24,borderRadius:16,background:C.glass,
                border:`1px solid ${C.border}`,transition:"all .2s ease",
              }}
                onMouseEnter={e=>{
                  e.currentTarget.style.borderColor=C.cyan+"40";
                  e.currentTarget.style.transform="translateY(-4px)";
                  e.currentTarget.style.boxShadow=`0 8px 30px ${C.cyan}10`;
                }}
                onMouseLeave={e=>{
                  e.currentTarget.style.borderColor=C.border;
                  e.currentTarget.style.transform="none";
                  e.currentTarget.style.boxShadow="none";
                }}>
                <div style={{ fontSize:36,marginBottom:14 }}>{f.icon}</div>
                <div style={{ fontSize:15,fontWeight:800,color:C.text,marginBottom:8 }}>{f.title}</div>
                <div style={{ fontSize:13,color:C.muted,lineHeight:1.6 }}>{f.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section style={{ padding:"80px 40px",textAlign:"center",
        background:`linear-gradient(135deg,${C.purple}10,${C.cyan}08)`,
        borderTop:`1px solid ${C.border}` }}>
        <h2 style={{ fontSize:44,fontWeight:900,fontFamily:F.brand,color:C.text,marginBottom:16 }}>
          Ready to plug in?
        </h2>
        <p style={{ fontSize:16,color:C.muted,marginBottom:36 }}>
          Free forever. No credit card required.
        </p>
        <Link href="/register" style={{ padding:"16px 40px",borderRadius:14,border:"none",
          background:`linear-gradient(135deg,${C.cyan}cc,${C.purple}cc)`,
          color:"#fff",textDecoration:"none",fontSize:17,fontWeight:900,
          display:"inline-block" }}>
          Create Your Account ⚡
        </Link>
      </section>

      {/* Footer */}
      <footer style={{ padding:"40px 40px",borderTop:`1px solid ${C.border}`,
        display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:16 }}>
        <div style={{ fontFamily:F.brand,fontSize:18,fontWeight:900,
          background:`linear-gradient(135deg,${C.cyan},${C.purple})`,
          WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent" }}>
          GenZPlug
        </div>
        <div style={{ display:"flex",gap:20 }}>
          {["Terms","Privacy","Support","API Docs","Blog"].map(l=>(
            <a key={l} href="#" style={{ fontSize:12,color:C.muted,textDecoration:"none" }}>{l}</a>
          ))}
        </div>
        <div style={{ fontSize:12,color:C.dim }}>
          © 2025 GenZPlug. All rights reserved.
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
