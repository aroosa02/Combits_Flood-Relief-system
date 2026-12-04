/**
 * Reusable accessible UI primitives for ReliefDesk (Direction 1 + Glassmorphism).
 * Icons are paired with text so status never relies on color alone.
 */

const STATUS_META = {
  ok: { icon: "✓", tone: "ok" },
  pass: { icon: "✓", tone: "ok" },
  applied: { icon: "✓", tone: "ok" },
  held: { icon: "!", tone: "warn" },
  stale: { icon: "↺", tone: "warn" },
  unknown: { icon: "?", tone: "warn" },
  sim: { icon: "◈", tone: "warn" },
  warn: { icon: "!", tone: "warn" },
  rejected: { icon: "✕", tone: "err" },
  fail: { icon: "✕", tone: "err" },
  err: { icon: "✕", tone: "err" },
  irrelevant: { icon: "–", tone: "neutral" },
  "no-change": { icon: "•", tone: "neutral" },
  info: { icon: "i", tone: "info" },
};

export function Button({
  variant = "default",
  size = "md",
  className = "",
  type = "button",
  children,
  ...rest
}) {
  const cls = [
    "btn",
    variant !== "default" ? `btn-${variant}` : "",
    size === "sm" ? "btn-sm" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button type={type} className={cls} {...rest}>
      {children}
    </button>
  );
}

export function Card({ className = "", as: Tag = "section", children, ...rest }) {
  return (
    <Tag className={`glass-card ${className}`.trim()} {...rest}>
      {children}
    </Tag>
  );
}

export function Badge({ status = "info", label, children }) {
  const key = String(status).toLowerCase().replace(/\s+/g, "-");
  const meta = STATUS_META[key] || STATUS_META.info;
  return (
    <span className={`badge badge-${meta.tone}`}>
      <span className="badge-icon" aria-hidden="true">{meta.icon}</span>
      <span>{label ?? children ?? status}</span>
    </span>
  );
}

export function Alert({ tone = "info", title, role, children }) {
  const meta = STATUS_META[tone] || STATUS_META.info;
  return (
    <div className={`alert alert-${meta.tone}`} role={role}>
      <span className="alert-icon" aria-hidden="true">{meta.icon}</span>
      <div className="alert-body">
        {title && <strong className="alert-title">{title} </strong>}
        <span>{children}</span>
      </div>
    </div>
  );
}

export function Skeleton({ rows = 3 }) {
  return (
    <div className="skeleton-wrap" aria-busy="true" aria-label="Loading content">
      <div className="skeleton skeleton-title" />
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="skeleton skeleton-line"
          style={{ width: `${92 - i * 11}%` }}
        />
      ))}
    </div>
  );
}

export function Timeline({ items }) {
  return (
    <ol className="timeline">
      {items.map((item) => (
        <li key={item.id} className="timeline-item">
          <div className="timeline-rail" aria-hidden="true">
            <span className={`timeline-dot tone-${item.tone || "info"}`} />
          </div>
          <div className="timeline-content">{item.content}</div>
        </li>
      ))}
    </ol>
  );
}
