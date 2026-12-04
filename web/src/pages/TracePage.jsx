import { useState } from "react";
import { api } from "../api.js";
import { Alert, Badge, Button, Card, Timeline } from "../components/ui.jsx";
import { STRINGS } from "../i18n.js";
import {
  downloadAllAreasCsv,
  downloadHtmlReport,
  downloadPlainTextReport,
  downloadPlanJson,
  downloadTraceJson,
} from "../utils/export";

export default function TracePage({ data, onNavigate, lang }) {
  const t = STRINGS[lang] || STRINGS.en;
  const [copied, setCopied] = useState(false);

  const runs = data?.runs || [];
  const calls = data?.calls || [];
  const totalTokens = runs.reduce((n, r) => n + (r.tokens || 0), 0);

  async function copyExportSummary() {
    try {
      const text = await api.exportText();
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const timelineItems = runs.map((run) => ({
    id: run.n,
    tone: run.error ? "err" : "ok",
    content: (
      <div className="glass-sub">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            gap: "8px",
            marginBottom: "10px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <h3 style={{ margin: 0 }}>
              Run #{run.n} ({run.type})
            </h3>
            <Badge status={run.error ? "fail" : "ok"} label={run.error ? "failed" : "recorded"} />
          </div>
          <span className="muted">
            {run.at} · {run.calls} call(s) · <strong>{(run.tokens || 0).toLocaleString()} tokens</strong> ·{" "}
            {run.seconds}s
          </span>
        </div>

        {run.error && <Alert tone="err">{run.error}</Alert>}

        {calls
          .filter((c) => c.run === run.n)
          .map((c) => (
            <details key={c.n}>
              <summary>
                Call #{c.n} · <code>{c.model}</code> · area=<strong>{c.area}</strong> ·{" "}
                {c.usage
                  ? `in ${c.usage.in.toLocaleString()}, out ${c.usage.out.toLocaleString()}, total ${c.usage.total.toLocaleString()}`
                  : "tokens not reported by model"}
                {c.seconds !== undefined ? ` · ${c.seconds}s` : ""}
                {c.error ? " · FAILED" : ""}
              </summary>
              {c.error && (
                <Alert tone="err" title="Call error:">
                  {c.error}
                </Alert>
              )}
              <h4 style={{ marginTop: "10px" }}>Input Payload</h4>
              <pre>{c.input}</pre>
              <h4>Model Output</h4>
              <pre>{c.output || "(empty)"}</pre>
            </details>
          ))}

        {run.log?.length > 0 && (
          <div style={{ marginTop: "8px" }}>
            {run.log.map((l, i) => (
              <div key={i} className="muted" style={{ marginBottom: "2px" }}>
                • {l}
              </div>
            ))}
          </div>
        )}
      </div>
    ),
  }));

  return (
    <div className="page-view">
      <Card>
        <h2>Export & Download Center</h2>
        <p className="muted">
          Download the official trace and plan artifacts in Markdown, structured JSON, or spreadsheet CSV formats.
        </p>

        <div className="grid-3" style={{ marginTop: "12px" }}>
          <a href="/api/export" download="plan_and_trace.md" className="btn btn-primary">
            Download Markdown (.md)
          </a>
          <Button onClick={() => downloadPlanJson(data)}>Download State JSON (.json)</Button>
          <Button disabled={!data?.plan} onClick={() => downloadAllAreasCsv(data?.plan)}>
            Download All Areas CSV (.csv)
          </Button>
          <Button onClick={() => downloadTraceJson(data)}>Download Trace Audit (.json)</Button>
          <Button onClick={() => downloadPlainTextReport(data)}>Download Plain Text (.txt)</Button>
          <Button onClick={() => downloadHtmlReport(data)}>Download Printable HTML (.html)</Button>
        </div>

        <div style={{ marginTop: "12px", display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <a href="/api/export" target="_blank" rel="noreferrer" className="btn btn-sm">
            Open Markdown in New Tab
          </a>
          <Button size="sm" onClick={copyExportSummary}>
            {copied ? "Copied full export!" : "Copy Full Export to Clipboard"}
          </Button>
        </div>
      </Card>

      <Card>
        <h2>{t.traceTitle}</h2>
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">Active Model</div>
            <div className="kpi-value" style={{ fontSize: "18px" }}>
              {data?.model || "none"}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Total Runs</div>
            <div className="kpi-value">{runs.length}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Total Model Calls</div>
            <div className="kpi-value">{calls.length}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Total API Tokens</div>
            <div className="kpi-value">{totalTokens.toLocaleString()}</div>
          </div>
        </div>

        {runs.length === 0 ? (
          <Alert tone="info" title="No model runs recorded yet.">
            <Button size="sm" onClick={() => onNavigate("input")}>
              Run Initial Pack
            </Button>
          </Alert>
        ) : (
          <Timeline items={timelineItems} />
        )}
      </Card>
    </div>
  );
}
