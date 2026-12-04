import { useState } from "react";

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: "◎" },
  { id: "input", label: "Data Input", icon: "＋" },
  { id: "plan", label: "Plan & Sliders", icon: "▤" },
  { id: "inbox", label: "Message Inbox", icon: "✉" },
  { id: "trace", label: "Trace & Export", icon: "⇣" },
];

export default function Sidebar({ page, onNavigate, data, onReset, theme, onCycleTheme }) {
  const [confirmReset, setConfirmReset] = useState(false);

  const flaggedCount = (data?.messages || []).filter((m) =>
    ["rejected", "held"].includes(m.status)
  ).length;
  const issueCount = data?.plan
    ? Object.values(data.plan).reduce((n, a) => n + (a.issues?.length || 0), 0)
    : 0;
  const totalTokens = (data?.runs || []).reduce((n, r) => n + (r.tokens || 0), 0);

  return (
    <aside className="sidebar" aria-label="Primary navigation">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">R</div>
        <div>
          <p className="brand-title">ReliefDesk</p>
          <div className="brand-sub">Flood Operations Console</div>
        </div>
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
                <span>{item.label}</span>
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

        <button
          type="button"
          className="btn btn-sm"
          onClick={onCycleTheme}
        >
          Theme: {theme === "dark" ? "Dark" : "Light"}
        </button>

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
