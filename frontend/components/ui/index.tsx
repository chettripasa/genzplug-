/**
 * GenZPlug — UI Component Library
 * Glassmorphism dark-mode components used across every page
 */

import React, { useState, useRef, useEffect, forwardRef, ReactNode, MouseEvent } from "react";

// ─── Design tokens ────────────────────────────────────────────────────────────
export const C = {
  bg:    "#06060f",
  s1:    "#0d0d1e",
  s2:    "#111128",
  s3:    "#161635",
  glass: "rgba(255,255,255,.045)",
  glassHov: "rgba(255,255,255,.075)",
  border:   "rgba(255,255,255,.08)",
  borderHov:"rgba(255,255,255,.16)",
  cyan:   "#00f5c8",
  purple: "#a855f7",
  pink:   "#f43f5e",
  amber:  "#f59e0b",
  blue:   "#3b82f6",
  green:  "#22c55e",
  text:   "#e2e8f0",
  muted:  "rgba(226,232,240,.55)",
  dim:    "rgba(226,232,240,.25)",
} as const;

export const F = {
  brand: '"Orbitron",monospace',
  body:  '"Nunito",sans-serif',
} as const;

// ─── Utility ──────────────────────────────────────────────────────────────────
export const fmt = (n: number) => n >= 1000 ? (n / 1000).toFixed(1) + "K" : String(n);
export const cx  = (...classes: (string | undefined | false | null)[]) =>
  classes.filter(Boolean).join(" ");

// ─── Avatar ───────────────────────────────────────────────────────────────────
interface AvatarProps {
  name:    string;
  src?:    string | null;
  size?:   number;
  color?:  string;
  online?: boolean;
  level?:  number;
  style?:  React.CSSProperties;
}

export const Avatar: React.FC<AvatarProps> = ({ name, src, size = 36, color = C.purple, online, level, style }) => {
  const init = name?.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase() || "??";
  return (
    <div style={{ position: "relative", display: "inline-flex", flexShrink: 0, ...style }}>
      {src ? (
        <img
          src={src}
          alt={name}
          style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover",
            border: `1.5px solid ${color}44` }}
        />
      ) : (
        <div style={{
          width: size, height: size, borderRadius: "50%",
          background: color + "22", border: `1.5px solid ${color}44`,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: size * 0.36, fontWeight: 800, color, fontFamily: F.body, userSelect: "none",
        }}>{init}</div>
      )}
      {online !== undefined && (
        <div style={{
          position: "absolute", bottom: 0, right: 0,
          width: Math.max(8, size * 0.26), height: Math.max(8, size * 0.26),
          borderRadius: "50%", background: online ? C.green : "#444",
          border: `2px solid ${C.bg}`,
        }} />
      )}
      {level && (
        <div style={{
          position: "absolute", bottom: -4, right: -4,
          background: C.amber, color: C.bg, fontSize: 8, fontWeight: 900,
          padding: "1px 4px", borderRadius: 99, border: `1px solid ${C.bg}`,
          fontFamily: F.brand,
        }}>{level}</div>
      )}
    </div>
  );
};

// ─── Button ───────────────────────────────────────────────────────────────────
interface BtnProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  color?:   string;
  variant?: "solid" | "outline" | "ghost";
  size?:    "xs" | "sm" | "md" | "lg";
  loading?: boolean;
  icon?:    ReactNode;
  full?:    boolean;
}

export const Btn: React.FC<BtnProps> = ({
  children, color = C.cyan, variant = "solid", size = "md",
  loading, icon, full, style, disabled, ...rest
}) => {
  const [hov, setHov] = useState(false);
  const pad = { xs:"4px 10px", sm:"6px 14px", md:"9px 20px", lg:"13px 30px" }[size];
  const fs  = { xs:11, sm:12, md:13, lg:15 }[size];

  const bg =
    variant === "ghost"   ? "transparent" :
    variant === "outline" ? (hov ? color + "22" : "transparent") :
    hov ? color + "40" : color + "22";

  return (
    <button
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      disabled={disabled || loading}
      style={{
        padding: pad, fontSize: fs, fontWeight: 700, fontFamily: F.body,
        borderRadius: 10, cursor: disabled || loading ? "not-allowed" : "pointer",
        border:  `1.5px solid ${variant === "ghost" ? "transparent" : color}`,
        background: bg, color: disabled ? C.dim : color,
        transition: "all .15s ease", width: full ? "100%" : undefined,
        display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
        opacity: disabled ? 0.5 : 1, ...style,
      }}
      {...rest}
    >
      {loading ? <Spinner size={fs} color={color} /> : icon}
      {children}
    </button>
  );
};

// ─── Glass Card ───────────────────────────────────────────────────────────────
interface CardProps {
  children:  ReactNode;
  style?:    React.CSSProperties;
  onClick?:  (e: MouseEvent<HTMLDivElement>) => void;
  glow?:     string;
  padding?:  number | string;
  className?: string;
}

export const Card: React.FC<CardProps> = ({ children, style, onClick, glow, padding = 20, className }) => {
  const [hov, setHov] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      className={className}
      style={{
        background: hov && onClick ? C.glassHov : C.glass,
        border:     `1px solid ${glow ? glow + "40" : hov && onClick ? C.borderHov : C.border}`,
        borderRadius: 16, backdropFilter: "blur(12px)",
        transition: "all .18s ease",
        cursor:     onClick ? "pointer" : "default",
        padding,
        transform:  hov && onClick ? "translateY(-2px)" : "none",
        boxShadow:  glow ? `0 0 24px ${glow}12` : "none",
        ...style,
      }}
    >{children}</div>
  );
};

// ─── Input ────────────────────────────────────────────────────────────────────
interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?:    string;
  error?:    string;
  icon?:     ReactNode;
  rightIcon?:ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, icon, rightIcon, style, ...rest }, ref) => {
    const [focused, setFocused] = useState(false);
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        {label && (
          <label style={{ fontSize: 11, fontWeight: 800, color: C.muted,
            letterSpacing: 0.8, fontFamily: F.body }}>{label}</label>
        )}
        <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
          {icon && (
            <div style={{ position: "absolute", left: 12, color: C.muted, display: "flex" }}>{icon}</div>
          )}
          <input
            ref={ref}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={{
              width: "100%",
              padding: `12px ${rightIcon ? "40px" : "16px"} 12px ${icon ? "40px" : "16px"}`,
              background: C.s2, border: `1px solid ${focused ? C.cyan + "60" : error ? C.pink + "60" : C.border}`,
              borderRadius: 10, color: C.text, fontFamily: F.body, fontSize: 14,
              outline: "none", transition: "border-color .15s ease",
              boxShadow: focused ? `0 0 0 3px ${C.cyan}10` : "none",
              ...style,
            }}
            {...rest}
          />
          {rightIcon && (
            <div style={{ position: "absolute", right: 12, color: C.muted, display: "flex" }}>{rightIcon}</div>
          )}
        </div>
        {error && <span style={{ fontSize: 11, color: C.pink, fontFamily: F.body }}>{error}</span>}
      </div>
    );
  }
);
Input.displayName = "Input";

// ─── Textarea ─────────────────────────────────────────────────────────────────
interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, style, ...rest }, ref) => {
    const [focused, setFocused] = useState(false);
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        {label && <label style={{ fontSize: 11, fontWeight: 800, color: C.muted, letterSpacing: 0.8 }}>{label}</label>}
        <textarea
          ref={ref}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            width: "100%", padding: "12px 16px", resize: "vertical", minHeight: 100,
            background: C.s2, border: `1px solid ${focused ? C.cyan + "60" : error ? C.pink + "60" : C.border}`,
            borderRadius: 10, color: C.text, fontFamily: F.body, fontSize: 14, outline: "none",
            transition: "border-color .15s ease", ...style,
          }}
          {...rest}
        />
        {error && <span style={{ fontSize: 11, color: C.pink }}>{error}</span>}
      </div>
    );
  }
);
Textarea.displayName = "Textarea";

// ─── Modal ────────────────────────────────────────────────────────────────────
interface ModalProps {
  open:      boolean;
  onClose:   () => void;
  title?:    string;
  children:  ReactNode;
  width?:    number;
  footer?:   ReactNode;
}

export const Modal: React.FC<ModalProps> = ({ open, onClose, title, children, width = 520, footer }) => {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    if (open) document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, zIndex: 1000,
        background: "rgba(0,0,0,.7)", backdropFilter: "blur(6px)",
        display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
        animation: "fadeIn .2s ease",
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          width: "100%", maxWidth: width, background: C.s1,
          border: `1px solid ${C.border}`, borderRadius: 20,
          animation: "fadeUp .25s ease",
          boxShadow: "0 24px 80px rgba(0,0,0,.6)",
          maxHeight: "90vh", display: "flex", flexDirection: "column",
        }}
      >
        {title && (
          <div style={{ padding: "18px 24px", borderBottom: `1px solid ${C.border}`,
            display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 16, fontWeight: 900, color: C.text, fontFamily: F.brand }}>{title}</span>
            <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer",
              color: C.muted, fontSize: 20, padding: 4, borderRadius: 6 }}>✕</button>
          </div>
        )}
        <div style={{ padding: 24, overflowY: "auto", flex: 1 }}>{children}</div>
        {footer && (
          <div style={{ padding: "16px 24px", borderTop: `1px solid ${C.border}` }}>{footer}</div>
        )}
      </div>
    </div>
  );
};

// ─── Badge / Tag ──────────────────────────────────────────────────────────────
export const Tag: React.FC<{ children: ReactNode; color?: string; size?: "sm" | "md" }> = ({
  children, color = C.purple, size = "sm",
}) => (
  <span style={{
    padding:    size === "sm" ? "3px 10px" : "5px 14px",
    borderRadius: 99,
    background:   color + "18",
    border:       `1px solid ${color}30`,
    color, fontSize: size === "sm" ? 11 : 13, fontWeight: 700, fontFamily: F.body,
    whiteSpace: "nowrap",
  }}>
    {typeof children === "string" && !children.startsWith("#") ? `#${children}` : children}
  </span>
);

export const RarityBadge: React.FC<{ rarity: string }> = ({ rarity }) => {
  const col = { common: C.purple, rare: C.blue, epic: C.amber, legendary: C.pink }[rarity] || C.muted;
  const emoji = { common: "◆", rare: "◈", epic: "⬟", legendary: "✦" }[rarity] || "";
  return (
    <span style={{
      padding: "3px 10px", borderRadius: 99, background: col + "20",
      border: `1px solid ${col}40`, color: col, fontSize: 11, fontWeight: 800,
      fontFamily: F.brand, letterSpacing: 0.5, textTransform: "uppercase",
    }}>{emoji} {rarity}</span>
  );
};

// ─── Spinner ──────────────────────────────────────────────────────────────────
export const Spinner: React.FC<{ size?: number; color?: string }> = ({ size = 20, color = C.cyan }) => (
  <div style={{
    width: size, height: size, borderRadius: "50%", flexShrink: 0,
    border: `${Math.max(2, size * 0.12)}px solid ${color}30`,
    borderTopColor: color,
    animation: "spin .7s linear infinite",
    display: "inline-block",
  }} />
);

// ─── Skeleton loader ──────────────────────────────────────────────────────────
export const Skeleton: React.FC<{ width?: string | number; height?: number; radius?: number; style?: React.CSSProperties }> = ({
  width = "100%", height = 16, radius = 8, style
}) => (
  <div style={{
    width, height, borderRadius: radius, background: C.s2,
    backgroundImage: `linear-gradient(90deg, ${C.s2} 25%, ${C.s3} 50%, ${C.s2} 75%)`,
    backgroundSize: "200% 100%",
    animation: "shimmer 1.4s ease infinite",
    ...style,
  }} />
);

// ─── Empty state ──────────────────────────────────────────────────────────────
export const EmptyState: React.FC<{ icon?: string; title: string; description?: string; action?: ReactNode }> = ({
  icon = "🌌", title, description, action
}) => (
  <div style={{ textAlign: "center", padding: "60px 20px" }}>
    <div style={{ fontSize: 56, marginBottom: 16 }}>{icon}</div>
    <div style={{ fontSize: 18, fontWeight: 800, color: C.text, fontFamily: F.brand, marginBottom: 8 }}>{title}</div>
    {description && <div style={{ fontSize: 14, color: C.muted, marginBottom: 24 }}>{description}</div>}
    {action}
  </div>
);

// ─── Neon divider ─────────────────────────────────────────────────────────────
export const Divider: React.FC<{ label?: string; color?: string }> = ({ label, color = C.border }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "16px 0" }}>
    <div style={{ flex: 1, height: 1, background: color }} />
    {label && <span style={{ fontSize: 11, color: C.dim, fontFamily: F.body }}>{label}</span>}
    {label && <div style={{ flex: 1, height: 1, background: color }} />}
  </div>
);

// ─── Stat tile ────────────────────────────────────────────────────────────────
export const StatTile: React.FC<{
  label: string; value: string | number; icon?: ReactNode;
  color?: string; change?: string; positive?: boolean;
}> = ({ label, value, icon, color = C.cyan, change, positive }) => (
  <Card padding={20}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
      {icon && <div style={{ color }}>{icon}</div>}
      {change && (
        <span style={{ fontSize: 11, fontWeight: 700, color: positive ? C.green : C.pink }}>
          {change}
        </span>
      )}
    </div>
    <div style={{ fontSize: 28, fontWeight: 900, color, fontFamily: F.brand }}>{value}</div>
    <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>{label}</div>
  </Card>
);

// ─── Progress bar ─────────────────────────────────────────────────────────────
export const ProgressBar: React.FC<{
  value: number; max?: number; color?: string; label?: string; showPercent?: boolean;
}> = ({ value, max = 100, color = C.cyan, label, showPercent }) => {
  const pct = Math.min(100, (value / max) * 100);
  return (
    <div>
      {(label || showPercent) && (
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6, fontSize: 12, color: C.muted }}>
          {label && <span>{label}</span>}
          {showPercent && <span>{pct.toFixed(0)}%</span>}
        </div>
      )}
      <div style={{ height: 6, borderRadius: 99, background: C.s2, overflow: "hidden" }}>
        <div style={{
          width: `${pct}%`, height: "100%", borderRadius: 99,
          background: `linear-gradient(90deg, ${color}, ${color}bb)`,
          transition: "width .4s ease",
        }} />
      </div>
    </div>
  );
};

// ─── Online dot ───────────────────────────────────────────────────────────────
export const OnlineDot: React.FC<{ online: boolean; size?: number }> = ({ online, size = 8 }) => (
  <div style={{
    width: size, height: size, borderRadius: "50%",
    background: online ? C.green : "#555",
    animation: online ? "pulse 2s ease infinite" : "none",
  }} />
);

// ─── Context menu ─────────────────────────────────────────────────────────────
interface MenuItem { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean; }

export const ContextMenu: React.FC<{
  open: boolean; onClose: () => void; items: MenuItem[];
  x?: number; y?: number;
}> = ({ open, onClose, items, x = 0, y = 0 }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handler = () => onClose();
    if (open) document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div ref={ref} style={{
      position: "fixed", top: y, left: x, zIndex: 500, minWidth: 180,
      background: C.s1, border: `1px solid ${C.border}`, borderRadius: 12,
      padding: 6, boxShadow: "0 8px 32px rgba(0,0,0,.5)",
      animation: "fadeUp .15s ease",
    }}>
      {items.map((item, i) => (
        <div key={i} onClick={() => { item.onClick(); onClose(); }}
          style={{
            display: "flex", alignItems: "center", gap: 10, padding: "9px 14px",
            borderRadius: 8, cursor: "pointer", fontSize: 13, fontFamily: F.body,
            color: item.danger ? C.pink : C.text, transition: "background .12s ease",
          }}
          onMouseEnter={e => (e.currentTarget.style.background = C.glass)}
          onMouseLeave={e => (e.currentTarget.style.background = "transparent")}>
          {item.icon && <span style={{ color: item.danger ? C.pink : C.muted }}>{item.icon}</span>}
          {item.label}
        </div>
      ))}
    </div>
  );
};

// ─── Tooltip ──────────────────────────────────────────────────────────────────
export const Tooltip: React.FC<{ text: string; children: ReactNode }> = ({ text, children }) => {
  const [show, setShow] = useState(false);
  return (
    <div
      style={{ position: "relative", display: "inline-flex" }}
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
    >
      {children}
      {show && (
        <div style={{
          position: "absolute", bottom: "calc(100% + 6px)", left: "50%",
          transform: "translateX(-50%)", whiteSpace: "nowrap",
          background: C.s1, border: `1px solid ${C.border}`, borderRadius: 8,
          padding: "5px 10px", fontSize: 12, color: C.text, fontFamily: F.body,
          pointerEvents: "none", zIndex: 100, animation: "fadeIn .1s ease",
          boxShadow: "0 4px 16px rgba(0,0,0,.4)",
        }}>{text}</div>
      )}
    </div>
  );
};

// ─── Dropdown select ──────────────────────────────────────────────────────────
interface SelectOption { value: string; label: string }
interface SelectProps {
  options:  SelectOption[];
  value:    string;
  onChange: (v: string) => void;
  label?:   string;
  style?:   React.CSSProperties;
}
export const Select: React.FC<SelectProps> = ({ options, value, onChange, label, style }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
    {label && <label style={{ fontSize: 11, fontWeight: 800, color: C.muted, letterSpacing: .8 }}>{label}</label>}
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      style={{
        padding: "11px 14px", background: C.s2, border: `1px solid ${C.border}`,
        borderRadius: 10, color: C.text, fontFamily: F.body, fontSize: 14,
        outline: "none", cursor: "pointer", appearance: "none", ...style,
      }}
    >
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  </div>
);

// ─── Toggle switch ────────────────────────────────────────────────────────────
export const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label?: string; color?: string }> = ({
  checked, onChange, label, color = C.cyan,
}) => (
  <div style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}
    onClick={() => onChange(!checked)}>
    <div style={{
      width: 40, height: 22, borderRadius: 99, position: "relative",
      background: checked ? color + "40" : C.s2,
      border: `1.5px solid ${checked ? color : C.border}`,
      transition: "all .2s ease",
    }}>
      <div style={{
        position: "absolute", top: 2, left: checked ? 18 : 2,
        width: 14, height: 14, borderRadius: "50%",
        background: checked ? color : C.muted,
        transition: "all .2s ease",
      }} />
    </div>
    {label && <span style={{ fontSize: 13, color: C.text, fontFamily: F.body }}>{label}</span>}
  </div>
);

// ─── Notification toast item ──────────────────────────────────────────────────
export const NotifItem: React.FC<{
  icon: string; title: string; time: string;
  read: boolean; onClick?: () => void;
}> = ({ icon, title, time, read, onClick }) => (
  <Card
    onClick={onClick}
    padding="14px 18px"
    style={{ display: "flex", gap: 14, alignItems: "center", marginBottom: 8,
      borderColor: read ? C.border : C.cyan + "35",
      background: read ? C.glass : C.cyan + "07",
      cursor: onClick ? "pointer" : "default" }}
  >
    <span style={{ fontSize: 24 }}>{icon}</span>
    <div style={{ flex: 1 }}>
      <div style={{ fontSize: 13, color: C.text }}>{title}</div>
      <div style={{ fontSize: 11, color: C.dim, marginTop: 3 }}>{time}</div>
    </div>
    {!read && <div style={{ width: 8, height: 8, borderRadius: "50%", background: C.cyan, flexShrink: 0 }} />}
  </Card>
);

// ─── XP / level bar ───────────────────────────────────────────────────────────
export const XPBar: React.FC<{ xp: number; level: number; maxXP?: number }> = ({
  xp, level, maxXP = 10000,
}) => (
  <div>
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: C.muted, marginBottom: 5 }}>
      <span style={{ fontFamily: F.brand, color: C.amber }}>Lv.{level}</span>
      <span>{xp.toLocaleString()} / {maxXP.toLocaleString()} XP</span>
    </div>
    <ProgressBar value={xp} max={maxXP} color={C.amber} />
  </div>
);

// Inject shimmer animation
if (typeof document !== "undefined") {
  const s = document.createElement("style");
  s.textContent = "@keyframes shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}";
  document.head.appendChild(s);
}
