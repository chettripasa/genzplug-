/**
 * GenZPlug — Error Boundary
 * Catches React render errors and shows a recovery UI
 */
import React, { Component, ErrorInfo, ReactNode } from "react";
import { C, F } from "@/components/ui";

interface Props  { children: ReactNode; fallback?: ReactNode; }
interface State  { hasError: boolean; error?: Error; errorInfo?: ErrorInfo; }

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({ errorInfo });
    // Log to Sentry / analytics in production
    if (process.env.NODE_ENV === "production") {
      console.error("[ErrorBoundary]", error, errorInfo);
      // Sentry.captureException(error, { extra: errorInfo });
    }
  }

  reset = () => this.setState({ hasError: false, error: undefined, errorInfo: undefined });

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;

      return (
        <div style={{
          minHeight: "100%", background: C.bg,
          display: "flex", alignItems: "center", justifyContent: "center",
          flexDirection: "column", padding: 40, textAlign: "center",
          fontFamily: F.body,
        }}>
          <div style={{ fontSize: 64, marginBottom: 16 }}>💥</div>
          <div style={{ fontSize: 20, fontWeight: 900, color: C.text, fontFamily: F.brand, marginBottom: 8 }}>
            Something crashed
          </div>
          <div style={{ fontSize: 14, color: C.muted, marginBottom: 8, maxWidth: 400 }}>
            A component encountered an unexpected error. Our team has been notified.
          </div>
          {process.env.NODE_ENV !== "production" && this.state.error && (
            <pre style={{
              fontSize: 11, color: C.pink, background: C.s2,
              border: `1px solid ${C.pink}30`, borderRadius: 10,
              padding: 16, maxWidth: 600, overflow: "auto", textAlign: "left",
              marginBottom: 20, lineHeight: 1.5,
            }}>
              {this.state.error.toString()}{"\n\n"}
              {this.state.errorInfo?.componentStack}
            </pre>
          )}
          <div style={{ display: "flex", gap: 12 }}>
            <button onClick={this.reset} style={{
              padding: "10px 20px", borderRadius: 10, cursor: "pointer",
              background: C.cyan+"22", border: `1.5px solid ${C.cyan}`,
              color: C.cyan, fontFamily: F.body, fontWeight: 700, fontSize: 14,
            }}>Try Again</button>
            <button onClick={() => window.location.href = "/feed"} style={{
              padding: "10px 20px", borderRadius: 10, cursor: "pointer",
              background: "transparent", border: `1px solid ${C.border}`,
              color: C.muted, fontFamily: F.body, fontWeight: 700, fontSize: 14,
            }}>Go to Feed</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ─── Async error handler (for unhandled promise rejections) ───────────────────
if (typeof window !== "undefined") {
  window.addEventListener("unhandledrejection", (event) => {
    console.error("Unhandled promise rejection:", event.reason);
    if (process.env.NODE_ENV === "production") {
      // Sentry.captureException(event.reason);
    }
  });
}

export default ErrorBoundary;
