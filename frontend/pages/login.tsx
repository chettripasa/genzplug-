/**
 * GenZPlug — Login Page
 */
import type { NextPage } from "next";
import { useState, FormEvent } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { authApi } from "@/lib/api";
import { useStore } from "@/lib/store";
import { Card, Input, Btn, Spinner, Divider, C, F } from "@/components/ui";
import toast from "react-hot-toast";

const LoginPage: NextPage = () => {
  const router  = useRouter();
  const setAuth = useStore(s => s.setAuth);
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [loading,  setLoading]  = useState(false);
  const [errors,   setErrors]   = useState<Record<string, string>>({});

  const validate = () => {
    const e: Record<string, string> = {};
    if (!email)                                   e.email    = "Email required";
    else if (!/\S+@\S+\.\S+/.test(email))         e.email    = "Invalid email";
    if (!password)                                e.password = "Password required";
    else if (password.length < 8)                 e.password = "Min 8 characters";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      const { data } = await authApi.login(email, password);
      setAuth(data.user, data.accessToken, data.refreshToken);
      const redirect = (router.query.redirect as string) || "/feed";
      router.push(redirect);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: "100vh", background: C.bg,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: F.body, padding: 20, position: "relative", overflow: "hidden",
    }}>
      {/* Ambient blobs */}
      {[["-80px","-80px",C.purple],[null,"-60px",C.cyan,"auto","0"]].map(([t,l,col,r,b]:any,i)=>(
        <div key={i} style={{ position:"absolute",top:t??undefined,bottom:b??undefined,
          left:l??undefined,right:r??undefined,width:400,height:400,borderRadius:"50%",
          background:col+"08",filter:"blur(70px)",pointerEvents:"none" }} />
      ))}

      <div style={{ width: "100%", maxWidth: 420, animation: "fadeUp .35s ease" }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: 40 }}>
          <div style={{ fontFamily: F.brand, fontSize: 36, fontWeight: 900,
            background: `linear-gradient(135deg,${C.cyan},${C.purple})`,
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            GenZPlug
          </div>
          <div style={{ color: C.muted, fontSize: 14, marginTop: 6 }}>
            Connect · Play · Create · Monetize
          </div>
        </div>

        <Card padding={32}>
          {/* Tabs */}
          <div style={{ display: "flex", background: C.s2, borderRadius: 12, padding: 4, marginBottom: 28 }}>
            {["Sign In","Sign Up"].map((t, i) => (
              <button key={t}
                onClick={() => i === 1 && router.push("/register")}
                style={{
                  flex: 1, padding: 10, borderRadius: 10, border: "none", cursor: "pointer",
                  background: i === 0 ? C.purple+"33" : "transparent",
                  color:      i === 0 ? C.purple : C.muted,
                  fontFamily: F.body, fontWeight: 700, fontSize: 14, transition: "all .2s ease",
                }}>{t}</button>
            ))}
          </div>

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Input
              label="EMAIL"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com"
              error={errors.email}
              autoComplete="email"
            />
            <Input
              label="PASSWORD"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              error={errors.password}
              autoComplete="current-password"
            />

            <div style={{ textAlign: "right", marginTop: -8 }}>
              <Link href="/forgot-password"
                style={{ fontSize: 12, color: C.cyan, textDecoration: "none" }}>
                Forgot password?
              </Link>
            </div>

            <Btn
              type="submit"
              full
              loading={loading}
              style={{
                padding: "14px", borderRadius: 12, border: "none",
                background: `linear-gradient(135deg,${C.cyan}cc,${C.purple}cc)`,
                color: "#fff", fontFamily: F.body, fontWeight: 800, fontSize: 15,
                cursor: loading ? "not-allowed" : "pointer",
              }}
            >
              {loading ? <Spinner color="#fff" /> : "Enter the Plug ⚡"}
            </Btn>
          </form>

          <Divider label="OR" />

          {[
            { icon: "🌐", label: "Continue with Google",  action: () => {} },
            { icon: "🍎", label: "Continue with Apple",   action: () => {} },
          ].map(b => (
            <button key={b.label} onClick={b.action} style={{
              width: "100%", padding: "12px", borderRadius: 10, cursor: "pointer",
              marginBottom: 10, background: "transparent", border: `1px solid ${C.border}`,
              color: C.text, fontFamily: F.body, fontWeight: 600, fontSize: 14,
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              transition: "background .15s ease",
            }}
              onMouseEnter={e => (e.currentTarget.style.background = C.glass)}
              onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
            >{b.icon} {b.label}</button>
          ))}
        </Card>

        <p style={{ textAlign: "center", marginTop: 20, color: C.dim, fontSize: 11 }}>
          By signing in you agree to our{" "}
          <Link href="/terms" style={{ color: C.cyan }}>Terms</Link> &amp;{" "}
          <Link href="/privacy" style={{ color: C.cyan }}>Privacy Policy</Link>
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
