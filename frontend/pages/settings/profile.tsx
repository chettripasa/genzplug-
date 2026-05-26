/**
 * GenZPlug — Settings, 404, 500, _document
 * All in one file for brevity — split to separate files in production
 */

// ──────────────────────────────────────────────────────────────────────────────
// settings/profile.tsx
// ──────────────────────────────────────────────────────────────────────────────
import type { NextPage } from "next";
import { useState, useRef } from "react";
import { Camera, Save, Eye, EyeOff, Bell, Shield, Palette, User } from "lucide-react";
import Layout from "@/components/layout/Layout";
import { Card, Btn, Input, Textarea, Toggle, Select, Avatar, C, F } from "@/components/ui";
import { usersApi } from "@/lib/api";
import { useStore, useUser } from "@/lib/store";
import { useUpload } from "@/hooks/useData";
import toast from "react-hot-toast";

type SettingsTab = "profile" | "account" | "notifications" | "privacy" | "appearance";

const SettingsPage: NextPage = () => {
  const me        = useUser()!;
  const updateUser= useStore(s => s.updateUser);
  const { upload, uploading } = useUpload();

  const [tab,     setTab]     = useState<SettingsTab>("profile");
  const [saving,  setSaving]  = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  const [profile, setProfile] = useState({
    displayName: me?.displayName || "",
    username:    me?.username    || "",
    bio:         me?.bio         || "",
    location:    me?.location    || "",
    website:     me?.website     || "",
  });

  const [privacy, setPrivacy] = useState({
    profilePublic:    me?.privacy?.profilePublic    ?? true,
    showOnlineStatus: me?.privacy?.showOnlineStatus ?? true,
    allowDMs:         me?.privacy?.allowDMs         || "everyone",
  });

  const [notifs, setNotifs] = useState({
    likes:     true, comments: true, follows: true,
    messages:  true, sales:    true, system:  true,
    emailDigest: me?.preferences?.emailDigest ?? true,
  });

  const avatarRef = useRef<HTMLInputElement>(null);
  const bannerRef = useRef<HTMLInputElement>(null);

  const handleAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await upload(file, "avatar");
    if (url) updateUser({ avatar: url });
  };

  const handleBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await upload(file, "banner");
    if (url) updateUser({ banner: url });
  };

  const saveProfile = async () => {
    setSaving(true);
    try {
      const { data } = await usersApi.updateMe({ ...profile, privacy, preferences: { emailDigest: notifs.emailDigest } });
      updateUser(data.user);
      toast.success("Settings saved ✓");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Save failed");
    } finally { setSaving(false); }
  };

  const TABS: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id:"profile",       label:"Profile",       icon:<User size={14}/>       },
    { id:"notifications", label:"Notifications", icon:<Bell size={14}/>       },
    { id:"privacy",       label:"Privacy",       icon:<Shield size={14}/>     },
    { id:"appearance",    label:"Appearance",    icon:<Palette size={14}/>    },
  ];

  return (
    <Layout>
      <div style={{ maxWidth: 760, margin: "0 auto", padding: "24px 20px" }}>
        <div style={{ fontSize: 24, fontWeight: 900, fontFamily: F.brand, color: C.text, marginBottom: 24 }}>
          ⚙️ Settings
        </div>

        <div style={{ display: "flex", gap: 24 }}>
          {/* Sidebar */}
          <div style={{ width: 180, flexShrink: 0 }}>
            {TABS.map(t => (
              <div key={t.id} onClick={() => setTab(t.id)} style={{
                display: "flex", alignItems: "center", gap: 10, padding: "10px 14px",
                borderRadius: 10, cursor: "pointer", marginBottom: 4,
                background: tab === t.id ? C.purple+"20" : "transparent",
                color: tab === t.id ? C.purple : C.muted, fontSize: 13, fontWeight: tab === t.id ? 700 : 500,
                transition: "all .15s ease",
                border: `1px solid ${tab === t.id ? C.purple+"35" : "transparent"}`,
              }}>
                {t.icon} {t.label}
              </div>
            ))}
          </div>

          {/* Content */}
          <div style={{ flex: 1 }}>
            {tab === "profile" && (
              <Card style={{ padding: 24 }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: C.text, marginBottom: 20 }}>
                  Profile Settings
                </div>

                {/* Avatar & Banner */}
                <div style={{ marginBottom: 24 }}>
                  <div style={{ height: 100, background: me?.banner
                    ? `url(${me.banner}) center/cover`
                    : `linear-gradient(135deg,${C.purple}30,${C.cyan}15)`,
                    borderRadius: 12, position: "relative", marginBottom: -30, cursor: "pointer" }}
                    onClick={() => bannerRef.current?.click()}>
                    <div style={{ position: "absolute", top: "50%", left: "50%",
                      transform: "translate(-50%,-50%)", background: "rgba(0,0,0,.5)",
                      borderRadius: 8, padding: "6px 12px", fontSize: 11, color: C.text,
                      display: "flex", alignItems: "center", gap: 5 }}>
                      <Camera size={12} /> Change Banner
                    </div>
                  </div>
                  <div style={{ position: "relative", display: "inline-block", marginLeft: 20 }}>
                    <Avatar name={me?.displayName || ""} src={me?.avatar} size={68} color={C.purple} />
                    <div onClick={() => avatarRef.current?.click()} style={{
                      position: "absolute", inset: 0, borderRadius: "50%",
                      background: "rgba(0,0,0,.5)", cursor: "pointer",
                      display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Camera size={16} color="#fff" />
                    </div>
                  </div>
                </div>

                <input ref={avatarRef} type="file" accept="image/*" style={{ display:"none" }} onChange={handleAvatar} />
                <input ref={bannerRef} type="file" accept="image/*" style={{ display:"none" }} onChange={handleBanner} />

                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                    <Input label="DISPLAY NAME" value={profile.displayName}
                      onChange={e => setProfile(p => ({ ...p, displayName: e.target.value }))} />
                    <Input label="USERNAME" value={profile.username}
                      onChange={e => setProfile(p => ({ ...p, username: e.target.value.toLowerCase() }))} />
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                    <label style={{ fontSize: 11, fontWeight: 800, color: C.muted, letterSpacing: .8 }}>BIO</label>
                    <textarea value={profile.bio}
                      onChange={e => setProfile(p => ({ ...p, bio: e.target.value }))}
                      maxLength={300} placeholder="Tell people about yourself..."
                      style={{ padding: "12px 14px", background: C.s2, border: `1px solid ${C.border}`,
                        borderRadius: 10, color: C.text, fontFamily: F.body, fontSize: 14,
                        outline: "none", resize: "vertical", minHeight: 80 }} />
                    <div style={{ fontSize: 11, color: C.dim, textAlign: "right" }}>{profile.bio.length}/300</div>
                  </div>
                  <Input label="LOCATION" value={profile.location}
                    onChange={e => setProfile(p => ({ ...p, location: e.target.value }))}
                    placeholder="San Francisco, CA" />
                  <Input label="WEBSITE" value={profile.website}
                    onChange={e => setProfile(p => ({ ...p, website: e.target.value }))}
                    placeholder="https://yoursite.com" />
                </div>
              </Card>
            )}

            {tab === "notifications" && (
              <Card style={{ padding: 24 }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: C.text, marginBottom: 20 }}>
                  Notification Preferences
                </div>
                {[
                  { key:"likes",    l:"Likes on your posts" },
                  { key:"comments", l:"Comments & replies"  },
                  { key:"follows",  l:"New followers"       },
                  { key:"messages", l:"Direct messages"     },
                  { key:"sales",    l:"Store sales & tips"  },
                  { key:"system",   l:"Platform updates"    },
                  { key:"emailDigest", l:"Weekly email digest" },
                ].map(({ key, l }) => (
                  <div key={key} style={{ display:"flex",justifyContent:"space-between",
                    alignItems:"center",padding:"14px 0",borderBottom:`1px solid ${C.border}` }}>
                    <span style={{ fontSize:14,color:C.text }}>{l}</span>
                    <Toggle checked={notifs[key as keyof typeof notifs]}
                      onChange={v => setNotifs(n => ({ ...n, [key]: v }))} color={C.cyan} />
                  </div>
                ))}
              </Card>
            )}

            {tab === "privacy" && (
              <Card style={{ padding: 24 }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: C.text, marginBottom: 20 }}>Privacy</div>
                {[
                  { key:"profilePublic",    l:"Public profile", d:"Anyone can see your posts and info" },
                  { key:"showOnlineStatus", l:"Show online status", d:"Others can see when you're online" },
                ].map(({ key, l, d }) => (
                  <div key={key} style={{ display:"flex",justifyContent:"space-between",
                    alignItems:"center",padding:"14px 0",borderBottom:`1px solid ${C.border}` }}>
                    <div>
                      <div style={{ fontSize:14,color:C.text,fontWeight:600 }}>{l}</div>
                      <div style={{ fontSize:12,color:C.muted }}>{d}</div>
                    </div>
                    <Toggle checked={privacy[key as keyof typeof privacy] as boolean}
                      onChange={v => setPrivacy(p => ({ ...p, [key]: v }))} color={C.cyan} />
                  </div>
                ))}
                <div style={{ padding:"14px 0",borderBottom:`1px solid ${C.border}` }}>
                  <div style={{ fontSize:14,color:C.text,fontWeight:600,marginBottom:8 }}>Who can DM you</div>
                  <Select
                    value={privacy.allowDMs}
                    onChange={v => setPrivacy(p => ({ ...p, allowDMs: v }))}
                    options={[
                      { value:"everyone",  label:"Everyone"             },
                      { value:"following", label:"People you follow"    },
                      { value:"none",      label:"Nobody (DMs disabled)"},
                    ]}
                  />
                </div>
              </Card>
            )}

            {tab === "appearance" && (
              <Card style={{ padding: 24 }}>
                <div style={{ fontSize: 15, fontWeight: 800, color: C.text, marginBottom: 20 }}>Appearance</div>
                <div style={{ fontSize: 14, color: C.muted }}>
                  Theme customization coming soon — dark mode is the only correct choice anyway 😌
                </div>
              </Card>
            )}

            <div style={{ marginTop: 20, display: "flex", justifyContent: "flex-end" }}>
              <Btn color={C.cyan} size="lg" loading={saving} onClick={saveProfile}
                icon={<Save size={15} />}>
                Save Changes
              </Btn>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default SettingsPage;
