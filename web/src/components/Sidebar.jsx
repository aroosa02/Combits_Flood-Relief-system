import { useState } from "react";
import { STRINGS } from "../i18n.js";

const NAV_ITEMS = [
  { id: "overview", icon: "◎" },
  { id: "input", icon: "＋" },
  { id: "plan", icon: "▤" },
  { id: "inbox", icon: "✉" },
  { id: "connect", icon: "⇄" },
  { id: "trace", icon: "⇣" },
];

export default function Sidebar({
  page,
  onNavigate,
  data,
  onReset,
  theme,
  onCycleTheme,
  lang,
  onToggleLang,
  canInstall,
  onInstall,
  installed,
  open,
  onToggleSidebar,
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  const t = STRINGS[lang] || STRINGS.en;

  const flaggedCount = (data?.messages || []).filter((m) =>
    ["rejected", "held"].includes(m.status)
  ).length;
  const issueCount = data?.plan
    ? Object.values(data.plan).reduce((n, a) => n + (a.issues?.length || 0), 0)
    : 0;
  const totalTokens = (data?.runs || []).reduce((n, r) => n + (r.tokens || 0), 0);

  return (
    <aside
      className={`sidebar${open ? " is-open" : " is-collapsed"}`}
      aria-label="Primary navigation"
      aria-hidden={!open}
    >
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">R</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="brand-title">ReliefDesk</p>
          <div className="brand-sub">{t.brandSub}</div>
        </div>
        <button
          type="button"
          className="sidebar-toggle-btn"
          onClick={onToggleSidebar}
          aria-label="Close sidebar"
          title="Collapse sidebar"
        >
          «
        </button>
      </div>

      <nav className="nav-list">
        {NAV_ITEMS.map((item) => {
          let badge = null;
          if (item.id === "plan" && issueCount > 0) {
            badge = <span className="nav-badge warn">{issueCount}</span>;
          } else if (item.id === "inbox" && flaggedCount > 0) {
            badge = <span className="nav-badge err">{flaggedCount}</span>;
          } else if (item.id === "trace" && totalTokens > 0) {
            badge = <span className="nav-badge">{totalTokens.toLocaleString()}</span>;
          }
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-btn${page === item.id ? " active" : ""}`}
              aria-current={page === item.id ? "page" : undefined}
              onClick={() => onNavigate(item.id)}
            >
              <span className="nav-left">
                <span aria-hidden="true">{item.icon}</span>
                <span>{t.nav[item.id]}</span>
              </span>
              {badge}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="model-pill" title="Configured language model (reads text only)">
          <span className="pulse-dot" aria-hidden="true" />
          <span>Model: {data?.model || "unconfigured"}</span>
        </div>
        <div>
          Runs: <strong>{(data?.runs || []).length}</strong> · Tokens:{" "}
          <strong>{totalTokens.toLocaleString()}</strong>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={onToggleLang}>
            {t.langToggle}
          </button>
          <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={onCycleTheme}>
            {theme === "dark" ? "Light" : "Dark"}
          </button>
        </div>

        {canInstall && (
          <button type="button" className="btn btn-primary btn-sm" onClick={onInstall}>
            {t.installApp}
          </button>
        )}
        {installed && !canInstall && (
          <div className="muted" style={{ fontSize: "12px" }}>{t.installedApp}</div>
        )}

        {!confirmReset ? (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setConfirmReset(true)}
          >
            Reset saved state
          </button>
        ) : (
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                setConfirmReset(false);
                onReset();
              }}
            >
              Confirm reset
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setConfirmReset(false)}
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
