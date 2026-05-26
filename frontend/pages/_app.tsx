/**
 * GenZPlug — Next.js App Root
 * Provides: Auth · Socket · SWR · Stripe · Toast · PWA SW
 */

import type { AppProps } from "next/app";
import { useEffect }     from "react";
import { SWRConfig }     from "swr";
import { Elements }      from "@stripe/react-stripe-js";
import { loadStripe }    from "@stripe/stripe-js";
import { Toaster }       from "react-hot-toast";
import Head              from "next/head";
import { useRouter }     from "next/router";
import { useStore }      from "@/lib/store";
import { useSocket }     from "@/hooks/useSocket";
import { useNotifications } from "@/hooks/useData";
import api, { tokenStore }  from "@/lib/api";

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_KEY!);

// Public routes that don't need auth
const PUBLIC_ROUTES = ["/login", "/register", "/forgot-password", "/reset-password", "/"];

// ─── Inner component (needs router + store) ───────────────────────────────────
function AppInner({ Component, pageProps }: AppProps) {
  const router      = useRouter();
  const { user, isHydrated, logout } = useStore();
  useSocket();           // establish socket connection
  useNotifications();    // sync notifications from API

  // Auth guard
  useEffect(() => {
    if (!isHydrated) return;
    const isPublic = PUBLIC_ROUTES.some(r => router.pathname === r || router.pathname.startsWith("/verify"));
    if (!user && !isPublic) {
      router.replace(`/login?redirect=${encodeURIComponent(router.asPath)}`);
    }
  }, [isHydrated, user, router.pathname]);

  // Register Service Worker
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker
        .register("/sw.js")
        .then(reg => {
          console.log("✅ SW registered:", reg.scope);
          // Request permission for push notifications
          if (Notification.permission === "default") {
            Notification.requestPermission();
          }
        })
        .catch(err => console.warn("SW registration failed:", err));
    }
  }, []);

  // Restore auth from localStorage on first load
  useEffect(() => {
    const token = tokenStore.access;
    if (token && !user) {
      api.get("/auth/me")
        .then(({ data }) => useStore.getState().updateUser(data.user))
        .catch(() => logout());
    }
  }, []);

  if (!isHydrated) {
    return (
      <div style={{
        minHeight: "100vh", background: "#06060f", display: "flex",
        alignItems: "center", justifyContent: "center",
      }}>
        <div style={{
          width: 48, height: 48, borderRadius: "50%",
          border: "3px solid rgba(0,245,200,.3)", borderTopColor: "#00f5c8",
          animation: "spin 0.8s linear infinite",
        }} />
      </div>
    );
  }

  return <Component {...pageProps} />;
}

// ─── SWR global config ────────────────────────────────────────────────────────
const swrConfig = {
  fetcher:          (url: string) => api.get(url).then(r => r.data),
  errorRetryCount:  3,
  errorRetryInterval: 5000,
  revalidateOnFocus: false,
  dedupingInterval:  10_000,
  onError:          (err: any) => {
    if (err?.response?.status === 401) {
      // Handled by axios interceptor
    }
  },
};

// ─── Stripe appearance ────────────────────────────────────────────────────────
const stripeAppearance = {
  theme:    "night" as const,
  variables:{
    colorPrimary:       "#00f5c8",
    colorBackground:    "#0d0d1e",
    colorText:          "#e2e8f0",
    colorDanger:        "#f43f5e",
    fontFamily:         "Nunito, sans-serif",
    borderRadius:       "10px",
    spacingUnit:        "4px",
  },
};

// ─── Root App ─────────────────────────────────────────────────────────────────
export default function App(props: AppProps) {
  return (
    <>
      <Head>
        <title>GenZPlug — Connect · Play · Create · Monetize</title>
        <meta name="description" content="The next-gen social platform combining social networking, gaming, creator tools, and e-commerce in one place." />
        <meta name="viewport"    content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#00f5c8" />
        <link rel="manifest"     href="/manifest.json" />
        <link rel="icon"         href="/icons/icon-32.png" />
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />

        {/* Open Graph */}
        <meta property="og:title"       content="GenZPlug" />
        <meta property="og:description" content="Connect. Play. Create. Monetize." />
        <meta property="og:image"       content="https://genzplug.com/og-image.png" />
        <meta property="og:type"        content="website" />
        <meta property="og:url"         content="https://genzplug.com" />

        {/* Twitter */}
        <meta name="twitter:card"        content="summary_large_image" />
        <meta name="twitter:site"        content="@genzplug" />
        <meta name="twitter:title"       content="GenZPlug" />
        <meta name="twitter:description" content="The platform built for your generation." />
        <meta name="twitter:image"       content="https://genzplug.com/og-image.png" />

        {/* Fonts */}
        <link rel="preconnect"     href="https://fonts.googleapis.com" />
        <link rel="preconnect"     href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet"     href="https://fonts.googleapis.com/css2?family=Orbitron:wght@400;600;700;900&family=Nunito:wght@300;400;500;600;700;800&display=swap" />

        <style>{`
          *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
          html { scroll-behavior: smooth; }
          body {
            background: #06060f;
            color: #e2e8f0;
            font-family: 'Nunito', sans-serif;
            -webkit-font-smoothing: antialiased;
            overflow-x: hidden;
          }
          ::-webkit-scrollbar { width: 4px; height: 4px; }
          ::-webkit-scrollbar-track { background: transparent; }
          ::-webkit-scrollbar-thumb { background: rgba(168,85,247,.35); border-radius: 2px; }
          @keyframes spin { to { transform: rotate(360deg); } }
          @keyframes fadeUp { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
          @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: .4; } }
        `}</style>
      </Head>

      <SWRConfig value={swrConfig}>
        <Elements stripe={stripePromise} options={{ appearance: stripeAppearance }}>
          <AppInner {...props} />
          <Toaster
            position="bottom-right"
            toastOptions={{
              duration: 3500,
              style: { background: "#0d0d1e", color: "#e2e8f0", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "12px", fontFamily: "Nunito, sans-serif", fontSize: "14px" },
              success: { iconTheme: { primary: "#22c55e", secondary: "#06060f" } },
              error:   { iconTheme: { primary: "#f43f5e", secondary: "#06060f" } },
            }}
          />
        </Elements>
      </SWRConfig>
    </>
  );
}
