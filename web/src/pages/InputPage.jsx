import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatedBarChart, AnimatedPieChart } from "../components/Charts.jsx";
import ModelSelectorCard from "../components/ModelSelectorCard.jsx";
import { Alert, Button, Card } from "../components/ui.jsx";
import { STRINGS } from "../i18n.js";

const SENDER_ROLES = [
  "District Office",
  "NGO Director",
  "Donor",
  "Finance",
  "Supplier",
  "Transport Coordinator",
  "Driver",
  "Medical Coordinator",
  "Volunteer Lead",
  "Village Contact",
];

const MAX_CHARS = 10000;

export default function InputPage({
  data,
  busy,
  error,
  offline,
  onSubmitText,
  onReset,
  onNavigate,
  lang,
}) {
  const t = STRINGS[lang] || STRINGS.en;
  const [mode, setMode] = useState("paste");
  const [pasteText, setPasteText] = useState("");
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const [fileText, setFileText] = useState("");

  const [role, setRole] = useState("Supplier");
  const [msgDate, setMsgDate] = useState("");
  const [composerBody, setComposerBody] = useState("");

  const [elapsed, setElapsed] = useState(0);
  const [lastResult, setLastResult] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetNotice, setResetNotice] = useState("");
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!busy) {
      setElapsed(0);
      return undefined;
    }
    const start = Date.now();
    const id = setInterval(() => {
      setElapsed(((Date.now() - start) / 1000).toFixed(1));
    }, 100);
    return () => clearInterval(id);
  }, [busy]);

  const formattedDate = msgDate
    ? new Date(`${msgDate}T00:00:00`).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      })
    : "";

  const composedMessage = composerBody.trim()
    ? `${role}${formattedDate ? `, ${formattedDate}` : ""}: ${composerBody.trim()}`
    : "";

  const activeText =
    mode === "paste" ? pasteText : mode === "file" ? fileText : composedMessage;

  const charCount = activeText.length;
  const charPct = Math.min(100, Math.round((charCount / MAX_CHARS) * 100));

  const messageStats = useMemo(() => {
    const msgs = data?.messages || [];
    const byStatus = { applied: 0, stale: 0, held: 0, rejected: 0, irrelevant: 0 };
    const byClass = { info: 0, proposal: 0, request: 0, irrelevant: 0 };
    for (const m of msgs) {
      if (byStatus[m.status] !== undefined) byStatus[m.status] += 1;
      if (byClass[m.cls] !== undefined) byClass[m.cls] += 1;
    }
    const lineCount = activeText.trim() ? activeText.trim().split(/\r?\n/).length : 0;
    return { msgs, byStatus, byClass, lineCount };
  }, [data?.messages, activeText]);

  const disabledReason = offline
    ? "Cannot submit while offline."
    : busy
    ? "Processing current message…"
    : !activeText.trim()
    ? "Enter message text or load a file first."
    : charCount > MAX_CHARS
    ? `Input exceeds the ${MAX_CHARS.toLocaleString()} character limit.`
    : "";

  async function handleFile(file) {
    if (!file) return;
    setFileName(file.name);
    const content = await file.text();
    setFileText(content);
  }

  async function handleResetClick() {
    if (!onReset) return;
    await onReset(true);
    setConfirmReset(false);
    setPasteText("");
    setFileName("");
    setFileText("");
    setComposerBody("");
    setLastResult(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setResetNotice("Uploaded data and saved plan have been reset. You can now upload new messages.");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (disabledReason) return;
    setResetNotice("");
    const res = await onSubmitText(activeText);
    if (res && !res.error) {
      const latestRun = res.runs?.[res.runs.length - 1];
      setLastResult({
        run: latestRun,
        changed: res.changed || [],
      });
      if (mode === "paste") setPasteText("");
      if (mode === "file") {
        setFileName("");
        setFileText("");
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
      if (mode === "compose") setComposerBody("");
    }
  }

  return (
    <div className="page-view">
      <Card>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
          <h2 style={{ margin: 0 }}>{t.inputTitle}</h2>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
            {!confirmReset ? (
              <Button
                size="sm"
                disabled={busy || (!data?.plan && (data?.messages?.length || 0) === 0)}
                onClick={() => setConfirmReset(true)}
              >
                Reset Uploaded Data
              </Button>
            ) : (
              <>
                <Button size="sm" variant="danger" disabled={busy} onClick={handleResetClick}>
                  Confirm Reset
                </Button>
                <Button size="sm" onClick={() => setConfirmReset(false)}>
                  Cancel
                </Button>
              </>
            )}
          </div>
        </div>
        {resetNotice && (
          <Alert tone="ok" title="Reset complete.">
            {resetNotice}
          </Alert>
        )}
        <p className="muted">
          Paste emails, WhatsApp dispatches, or notices in English or Roman Urdu. Every mode submits
          to the same <code>POST /api/messages</code> pipeline and records full API token usage.
        </p>

        <div className="tab-bar" role="tablist" aria-label="Input methods">
          <button
            type="button"
            className="tab-btn"
            aria-pressed={mode === "paste"}
            onClick={() => setMode("paste")}
          >
            1. Paste Text / Pack
          </button>
          <button
            type="button"
            className="tab-btn"
            aria-pressed={mode === "file"}
            onClick={() => setMode("file")}
          >
            2. Upload .TXT File
          </button>
          <button
            type="button"
            className="tab-btn"
            aria-pressed={mode === "compose"}
            onClick={() => setMode("compose")}
          >
            3. Guided Composer
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {mode === "paste" && (
            <div>
              <label htmlFor="paste-input">
                {data?.plan
                  ? "Paste new message(s) to update the existing plan"
                  : "Paste the message pack to generate the initial plan"}
              </label>
              <p className="muted">
                Include sender, date (if stated), and exact message text without manual edits.
              </p>
              <textarea
                id="paste-input"
                rows={8}
                placeholder="Paste raw messages here..."
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
              />
            </div>
          )}

          {mode === "file" && (
            <div>
              <div
                className={`dropzone${dragging ? " dragging" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) handleFile(f);
                }}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,.csv,text/plain"
                  style={{ display: "none" }}
                  onChange={(e) => handleFile(e.target.files?.[0])}
                />
                <strong>{fileName ? `Loaded file: ${fileName}` : "Drop a .txt message file here"}</strong>
                <p className="muted" style={{ marginTop: "6px" }}>
                  or click to choose a UTF-8 file from your computer
                </p>
              </div>
              {fileText && (
                <div style={{ marginTop: "14px" }}>
                  <label htmlFor="file-preview">File content preview</label>
                  <textarea
                    id="file-preview"
                    rows={6}
                    value={fileText}
                    onChange={(e) => setFileText(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          {mode === "compose" && (
            <div>
              <label>Sender role</label>
              <div className="tab-bar" style={{ marginBottom: "12px" }}>
                {SENDER_ROLES.map((r) => (
                  <Button
                    key={r}
                    size="sm"
                    variant={role === r ? "primary" : "default"}
                    onClick={() => setRole(r)}
                  >
                    {r}
                  </Button>
                ))}
              </div>

              <div className="grid-2" style={{ marginBottom: "12px" }}>
                <div>
                  <label htmlFor="custom-role">Sender label</label>
                  <input
                    id="custom-role"
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="msg-date">Date (optional)</label>
                  <input
                    id="msg-date"
                    type="date"
                    value={msgDate}
                    onChange={(e) => setMsgDate(e.target.value)}
                  />
                </div>
              </div>

              <label htmlFor="compose-body">Message text (English or Roman Urdu)</label>
              <textarea
                id="compose-body"
                rows={4}
                placeholder="Write the field dispatch or coordinator update..."
                value={composerBody}
                onChange={(e) => setComposerBody(e.target.value)}
              />

              {composedMessage && (
                <Alert tone="info" title="Formatted dispatch:">
                  {composedMessage}
                </Alert>
              )}
            </div>
          )}

          <div style={{ marginTop: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
              <span className="muted">
                Input size: {charCount.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters
              </span>
              {charCount > MAX_CHARS && (
                <span style={{ color: "var(--err-text)", fontWeight: 700 }}>
                  Exceeds limit
                </span>
              )}
            </div>
            <div className="meter" style={{ marginBottom: "14px" }}>
              <div
                className={`meter-fill${charCount > MAX_CHARS ? " err" : charPct > 80 ? " warn" : ""}`}
                style={{ width: `${charPct}%` }}
              />
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
              <Button
                type="submit"
                variant="primary"
                disabled={Boolean(disabledReason)}
              >
                {busy
                  ? `Reading & Validating (${elapsed}s)…`
                  : data?.plan
                  ? "Update Existing Plan"
                  : "Generate Relief Plan"}
              </Button>

              {activeText && !busy && (
                <Button
                  onClick={() => {
                    if (mode === "paste") setPasteText("");
                    if (mode === "file") {
                      setFileName("");
                      setFileText("");
                    }
                    if (mode === "compose") setComposerBody("");
                  }}
                >
                  Clear Input
                </Button>
              )}

              {disabledReason && !busy && (
                <span className="muted">{disabledReason}</span>
              )}
            </div>

            {busy && <div className="loading-bar" aria-hidden="true" />}
          </div>
        </form>

        <div aria-live="polite" style={{ marginTop: "14px" }}>
          {error && <Alert tone="err" role="alert" title="Could not apply input:">{error}</Alert>}
          {lastResult && !error && (
            <Alert tone="ok" title={`Run #${lastResult.run?.n} (${lastResult.run?.type}) complete.`}>
              {lastResult.run?.calls} call(s), {(lastResult.run?.tokens || 0).toLocaleString()} tokens in{" "}
              {lastResult.run?.seconds}s.{" "}
              {lastResult.changed.length > 0
                ? `Updated areas: ${lastResult.changed.join(", ")}.`
                : "No plan figures changed."}{" "}
              <span style={{ display: "inline-flex", gap: "8px", marginLeft: "8px", flexWrap: "wrap" }}>
                <Button size="sm" onClick={() => onNavigate("plan")}>View Plan</Button>
                <Button size="sm" onClick={() => onNavigate("inbox")}>Review Messages</Button>
              </span>
            </Alert>
          )}
        </div>
      </Card>

      <ModelSelectorCard activeBackendModel={data?.model} title={t.modelSwitchTitle} />

      <Card>
        <h3>Data Input Analytics (Animated Charts)</h3>
        <p className="muted">
          Live breakdown of ingested messages, decision statuses, and draft payload volume.
        </p>
        <div className="grid-2" style={{ marginTop: "12px" }}>
          <AnimatedPieChart
            title="Ingested Messages by Decision Status"
            subtitle="Verified vs. stale, held, rejected, and irrelevant"
            slices={[
              { label: "Applied", value: messageStats.byStatus.applied, color: "#115e30" },
              { label: "Stale", value: messageStats.byStatus.stale, color: "#8c6d46" },
              { label: "Held", value: messageStats.byStatus.held, color: "#b78b56" },
              { label: "Rejected", value: messageStats.byStatus.rejected, color: "#8e1818" },
              { label: "Irrelevant", value: messageStats.byStatus.irrelevant, color: "#39586a" },
            ]}
          />
          <AnimatedBarChart
            title="Message Classification & Draft Metrics"
            subtitle="Current pack classes + active editor load"
            bars={[
              { label: "Info Facts", value: messageStats.byClass.info, max: Math.max(1, messageStats.msgs.length), color: "#0d5c78" },
              { label: "Proposals", value: messageStats.byClass.proposal, max: Math.max(1, messageStats.msgs.length), color: "#188596" },
              { label: "Requests", value: messageStats.byClass.request, max: Math.max(1, messageStats.msgs.length), color: "#8c6d46" },
              { label: "Irrelevant", value: messageStats.byClass.irrelevant, max: Math.max(1, messageStats.msgs.length), color: "#39586a" },
              { label: "Draft Characters", value: charCount, max: MAX_CHARS, color: "#38a3c2" },
            ]}
          />
        </div>
      </Card>
    </div>
  );
}
