import { useMemo, useState } from "react";
import { Alert, Badge, Button, Card } from "../components/ui.jsx";
import { STRINGS } from "../i18n.js";

const FILTERS = ["all", "rejected", "held", "stale", "applied", "irrelevant"];

export default function InboxPage({ data, onNavigate, lang }) {
  const t = STRINGS[lang] || STRINGS.en;
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");

  const messages = data?.messages || [];

  const counts = useMemo(() => {
    const map = { all: messages.length, rejected: 0, held: 0, stale: 0, applied: 0, irrelevant: 0 };
    for (const m of messages) {
      if (map[m.status] !== undefined) map[m.status] += 1;
    }
    return map;
  }, [messages]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...messages]
      .sort(
        (a, b) =>
          ["rejected", "held", "stale"].includes(b.status) -
          ["rejected", "held", "stale"].includes(a.status)
      )
      .filter((m) => filter === "all" || m.status === filter)
      .filter((m) => {
        if (!q) return true;
        return (
          String(m.id).includes(q) ||
          (m.sender || "").toLowerCase().includes(q) ||
          (m.reasons || []).join(" ").toLowerCase().includes(q) ||
          (m.quotes || []).join(" ").toLowerCase().includes(q)
        );
      });
  }, [messages, filter, query]);

  return (
    <div className="page-view">
      <Card>
        <h2>{t.inboxTitle}</h2>
        <p className="muted">
          Every message is classified and verified. Conflicting proposals are rejected with the exact
          rule ID; ungrounded or high-impact updates are held for confirmation.
        </p>

        {messages.length === 0 ? (
          <Alert tone="info" title="No messages ingested yet.">
            <Button size="sm" onClick={() => onNavigate("input")}>
              Load Messages
            </Button>
          </Alert>
        ) : (
          <>
            <div className="tab-bar" role="tablist" aria-label="Filter messages by status">
              {FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  className="tab-btn"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                >
                  <span>{f}</span>
                  <Badge status={f === "all" ? "no-change" : f} label={String(counts[f])} />
                </button>
              ))}
            </div>

            <div style={{ marginBottom: "14px" }}>
              <label htmlFor="inbox-search">Search sender, rule reason, or extracted quote</label>
              <input
                id="inbox-search"
                type="text"
                placeholder="Filter by sender, rule ID (e.g. V-03), or quote..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            {filtered.length === 0 ? (
              <p className="muted">No messages match this filter.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {filtered.map((m) => {
                  const borderVar =
                    m.status === "rejected"
                      ? "var(--err-border)"
                      : m.status === "held" || m.status === "stale"
                      ? "var(--warn-border)"
                      : m.status === "applied"
                      ? "var(--ok-border)"
                      : "var(--glass-border)";

                  return (
                    <article
                      key={m.id}
                      className="glass-sub"
                      style={{ borderLeft: `4px solid ${borderVar}` }}
                    >
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          justifyContent: "space-between",
                          gap: "8px",
                          alignItems: "center",
                        }}
                      >
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                          <Badge status={m.status} />
                          <strong>msg {m.id}</strong>
                          <span>{m.sender}</span>
                          {m.date && <span className="muted">({m.date})</span>}
                        </div>
                        <span className="muted">
                          Run #{m.run} · class: <code>{m.cls}</code>
                        </span>
                      </div>

                      {m.reasons?.length > 0 && (
                        <p style={{ marginTop: "8px", marginBottom: "6px", fontWeight: 600 }}>
                          {m.reasons.join("; ")}
                        </p>
                      )}

                      {m.quotes?.length > 0 && (
                        <div className="muted">
                          Evidence quotes: {m.quotes.map((q) => `“${q}”`).join(" · ")}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
