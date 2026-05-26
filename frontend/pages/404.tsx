// pages/404.tsx
import type { NextPage } from "next";
import { useRouter } from "next/router";
import { C, F } from "@/components/ui";

const NotFoundPage: NextPage = () => {
  const router = useRouter();
  return (
    <div style={{ minHeight: "100vh", background: C.bg, display: "flex", alignItems: "center",
      justifyContent: "center", flexDirection: "column", fontFamily: F.body, padding: 20,
      textAlign: "center" }}>
      <div style={{ fontSize: 96, marginBottom: 16, filter: `drop-shadow(0 0 30px ${C.purple}60)` }}>👾</div>
      <div style={{ fontFamily: F.brand, fontSize: 80, fontWeight: 900,
        background: `linear-gradient(135deg,${C.cyan},${C.purple})`,
        WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
        lineHeight: 1, marginBottom: 8 }}>404</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: C.text, marginBottom: 10 }}>
        Page not found
      </div>
      <div style={{ fontSize: 15, color: C.muted, marginBottom: 32, maxWidth: 360 }}>
        Looks like this page glitched out of existence. Let's get you back on track.
      </div>
      <div style={{ display: "flex", gap: 12 }}>
        <button onClick={() => router.back()} style={{
          padding: "11px 22px", borderRadius: 10, border: `1.5px solid ${C.border}`,
          background: C.glass, color: C.muted, cursor: "pointer",
          fontFamily: F.body, fontWeight: 700, fontSize: 14 }}>
          ← Go Back
        </button>
        <button onClick={() => router.push("/feed")} style={{
          padding: "11px 22px", borderRadius: 10, border: "none",
          background: `linear-gradient(135deg,${C.cyan}cc,${C.purple}cc)`,
          color: "#fff", cursor: "pointer", fontFamily: F.body, fontWeight: 700, fontSize: 14 }}>
          Go to Feed ⚡
        </button>
      </div>
    </div>
  );
};

export default NotFoundPage;
