/**
 * GenZPlug — Register Page
 */
import type { NextPage } from "next";
import { useState, FormEvent } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { authApi } from "@/lib/api";
import { useStore } from "@/lib/store";
import { Card, Input, Btn, Spinner, Divider, Toggle, C, F } from "@/components/ui";
import toast from "react-hot-toast";

function PasswordStrength({ password }: { password: string }) {
  const checks = [
    { label: "8+ characters",      ok: password.length >= 8       },
    { label: "Uppercase letter",   ok: /[A-Z]/.test(password)     },
    { label: "Number",             ok: /[0-9]/.test(password)     },
    { label: "Special character",  ok: /[^a-zA-Z0-9]/.test(password) },
  ];
  const strength = checks.filter(c => c.ok).length;
  const colors = ["", C.pink, C.amber, C.cyan, C.green];
  const labels = ["", "Weak", "Fair", "Good", "Strong"];

  return (
    <div>
      <div style={{ display: "flex", gap: 4, marginBottom: 6 }}>
        {[1,2,3,4].map(i => (
          <div key={i} style={{
            flex: 1, height: 3, borderRadius: 99,
            background: i <= strength ? colors[strength] : C.s2,
            transition: "background .2s ease",
          }} />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: C.muted }}>
        <span>Strength</span>
        <span style={{ color: colors[strength], fontWeight: 700 }}>{labels[strength]}</span>
      </div>
    </div>
  );
}

const RegisterPage: NextPage = () => {
  const router  = useRouter();
  const setAuth = useStore(s => s.setAuth);

  const [form, setForm] = useState({
    displayName: "",
    username:    "",
    email:       "",
    password:    "",
    confirmPass: "",
  });
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [loading,    setLoading]    = useState(false);
  const [errors,     setErrors]     = useState<Record<string, string>>({});

  const update = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.displayName.trim())                        e.displayName = "Display name required";
    if (!form.username.trim())                           e.username    = "Username required";
    else if (!/^[a-z0-9_]+$/i.test(form.username))      e.username    = "Letters, numbers, underscores only";
    else if (form.username.length < 3)                   e.username    = "Min 3 characters";
    if (!form.email)                                     e.email       = "Email required";
    else if (!/\S+@\S+\.\S+/.test(form.email))           e.email       = "Invalid email";
    if (form.password.length < 8)                        e.password    = "Min 8 characters";
    if (form.password !== form.confirmPass)              e.confirmPass = "Passwords don't match";
    if (!agreeTerms)                                     e.terms       = "You must agree to the terms";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      const { data } = await authApi.register({
        username:    form.username.toLowerCase(),
        email:       form.email,
        password:    form.password,
        displayName: form.displayName,
      });
      setAuth(data.user, data.accessToken, data.refreshToken);
      toast.success("Welcome to GenZPlug! 🚀");
      router.push("/feed");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Registration failed");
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
      <div style={{ position:"absolute",top:-60,right:-60,width:400,height:400,borderRadius:"50%",background:C.cyan+"07",filter:"blur(70px)" }}/>
      <div style={{ position:"absolute",bottom:-80,left:-80,width:500,height:500,borderRadius:"50%",background:C.purple+"07",filter:"blur(80px)" }}/>

      <div style={{ width: "100%", maxWidth: 460, animation: "fadeUp .35s ease" }}>
        <div style={{ textAlign: "center", marginBottom: 36 }}>
          <div style={{ fontFamily: F.brand, fontSize: 34, fontWeight: 900,
            background: `linear-gradient(135deg,${C.cyan},${C.purple})`,
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            GenZPlug
          </div>
          <div style={{ color: C.muted, fontSize: 14, marginTop: 6 }}>
            Your account. Your world.
          </div>
        </div>

        <Card padding={32}>
          <div style={{ display: "flex", background: C.s2, borderRadius: 12, padding: 4, marginBottom: 28 }}>
            {["Sign In","Sign Up"].map((t, i) => (
              <button key={t}
                onClick={() => i === 0 && router.push("/login")}
                style={{
                  flex: 1, padding: 10, borderRadius: 10, border: "none", cursor: "pointer",
                  background: i === 1 ? C.purple+"33" : "transparent",
                  color:      i === 1 ? C.purple : C.muted,
                  fontFamily: F.body, fontWeight: 700, fontSize: 14, transition: "all .2s ease",
                }}>{t}</button>
            ))}
          </div>

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Input label="DISPLAY NAME" value={form.displayName}
                onChange={update("displayName")} placeholder="Alex Nova"
                error={errors.displayName} />
              <Input label="USERNAME" value={form.username}
                onChange={update("username")} placeholder="alexnova"
                error={errors.username}
                style={{ textTransform: "lowercase" }} />
            </div>

            <Input label="EMAIL" type="email" value={form.email}
              onChange={update("email")} placeholder="you@example.com"
              error={errors.email} autoComplete="email" />

            <div>
              <Input label="PASSWORD" type="password" value={form.password}
                onChange={update("password")} placeholder="••••••••"
                error={errors.password} autoComplete="new-password" />
              {form.password && (
                <div style={{ marginTop: 8 }}>
                  <PasswordStrength password={form.password} />
                </div>
              )}
            </div>

            <Input label="CONFIRM PASSWORD" type="password" value={form.confirmPass}
              onChange={update("confirmPass")} placeholder="••••••••"
              error={errors.confirmPass} autoComplete="new-password" />

            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <Toggle
                checked={agreeTerms}
                onChange={setAgreeTerms}
                label={<span style={{ fontSize: 13 }}>
                  I agree to the{" "}
                  <Link href="/terms"   style={{ color: C.cyan }}>Terms</Link>{" "}
                  and{" "}
                  <Link href="/privacy" style={{ color: C.cyan }}>Privacy Policy</Link>
                </span> as any}
                color={C.cyan}
              />
              {errors.terms && <span style={{ fontSize: 11, color: C.pink }}>{errors.terms}</span>}
            </div>

            <button type="submit" disabled={loading} style={{
              width: "100%", padding: "14px", borderRadius: 12, border: "none",
              background: loading ? C.s2 : `linear-gradient(135deg,${C.cyan}cc,${C.purple}cc)`,
              color: "#fff", fontFamily: F.body, fontWeight: 800, fontSize: 15,
              cursor: loading ? "not-allowed" : "pointer", marginTop: 4,
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            }}>
              {loading ? <><Spinner color="#fff" /> Creating account...</> : "Join GenZPlug 🚀"}
            </button>
          </form>

          <Divider label="OR" />
          {[
            { icon: "🌐", label: "Continue with Google" },
            { icon: "🍎", label: "Continue with Apple"  },
          ].map(b => (
            <button key={b.label} style={{
              width: "100%", padding: "12px", borderRadius: 10, cursor: "pointer", marginBottom: 10,
              background: "transparent", border: `1px solid ${C.border}`, color: C.text,
              fontFamily: F.body, fontWeight: 600, fontSize: 14,
              display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            }}>{b.icon} {b.label}</button>
          ))}
        </Card>
      </div>
    </div>
  );
};

export default RegisterPage;
