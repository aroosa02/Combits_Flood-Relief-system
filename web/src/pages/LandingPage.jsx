import { useRef, useState } from "react";
import { Alert, Badge, Button, Card } from "../components/ui.jsx";

const SIX_AREAS = [
  {
    id: "shelter",
    title: "Shelter",
    tag: "SH",
    rule: "P-01 · V-01, V-02, V-13",
    desc: "Allocates displaced families across camps without exceeding capacity, sizing separate women-and-children sections and flagging overflow.",
  },
  {
    id: "food",
    title: "Food Rations",
    tag: "FD",
    rule: "P-02 · V-08",
    desc: "Computes daily and total ration tonnage from verified family counts and operation duration, checking tranche release dates.",
  },
  {
    id: "transport",
    title: "Transport",
    tag: "TR",
    rule: "P-06 · V-03, V-04, V-05",
    desc: "Assigns fleet vehicles by weight limit and road access rules, keeping powered cold-chain vehicles dedicated for medical cargo.",
  },
  {
    id: "medical",
    title: "Medical",
    tag: "MD",
    rule: "P-04 · V-05, V-11",
    desc: "Tracks per-person medical costs, powered cold-box delivery reachability, and specialist availability windows.",
  },
  {
    id: "budget",
    title: "Restricted Budget",
    tag: "BG",
    rule: "P-03 · V-06, V-07",
    desc: "Enforces strict donor fund isolation so food, medical, and shelter-transport pools never cross-subsidize each other.",
  },
  {
    id: "shifts",
    title: "Volunteer Shifts",
    tag: "VS",
    rule: "P-05 · V-09, V-10, V-11",
    desc: "Builds daily camp rosters respecting maximum work hours, shift minimums, priority balancing, and doctor schedules.",
  },
];

const QUICK_PROMPTS = [
  {
    label: "Family count update",
    template: "Village contact: [number] families have arrived at the camps.",
  },
  {
    label: "Supplier price change",
    template: "Supplier: Ration rate is now Rs [amount] per kg.",
  },
  {
    label: "Road access notice",
    template: "Driver: Route to [camp name] is restricted to [vehicle] only.",
  },
  {
    label: "Volunteer availability",
    template: "Volunteer coordinator: [number] volunteers confirmed available.",
  },
];

export default function LandingPage({
  data,
  busy,
  error,
  offline,
  onSubmitText,
  onNavigate,
}) {
  const [promptText, setPromptText] = useState("");
  const trackRef = useRef(null);
  const dragState = useRef({ active: false, startX: 0, scrollLeft: 0 });

  const hasPlan = Boolean(data?.plan);
  const runs = data?.runs || [];
  const totalTokens = runs.reduce((n, r) => n + (r.tokens || 0), 0);
  const passCount = (data?.checks || []).filter((c) => c.result === "pass").length;
  const checkTotal = (data?.checks || []).length;

  async function submitPrompt(e) {
    e.preventDefault();
    if (!promptText.trim() || busy || offline) return;
    const res = await onSubmitText(promptText);
    if (res && !res.error) {
      setPromptText("");
      onNavigate("plan");
    }
  }

  function slideTrack(direction) {
    if (!trackRef.current) return;
    trackRef.current.scrollBy({ left: direction * 300, behavior: "smooth" });
  }

  function onTrackPointerDown(e) {
    if (!trackRef.current) return;
    dragState.current = {
      active: true,
      startX: e.pageX - trackRef.current.offsetLeft,
      scrollLeft: trackRef.current.scrollLeft,
    };
  }

  function onTrackPointerMove(e) {
    if (!dragState.current.active || !trackRef.current) return;
    e.preventDefault();
    const x = e.pageX - trackRef.current.offsetLeft;
    const walk = (x - dragState.current.startX) * 1.3;
    trackRef.current.scrollLeft = dragState.current.scrollLeft - walk;
  }

  function onTrackPointerUp() {
    dragState.current.active = false;
  }

  return (
    <div className="page-view">
      {/* Prompter Hero with Calm Flood Artwork */}
      <Card className="prompter-hero">
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div>
            <span className="prompter-eyebrow">Flood Relief Operations Desk</span>
            <h1>Turn Messy Dispatches Into a Verified 5-Day Relief Plan</h1>
            <p className="muted" style={{ fontSize: "15px" }}>
              Paste a full district message pack or launch a live English / Roman Urdu update right
              below. The AI model only reads language into grounded facts; plain Python computes
              all allocations, detects conflicts, and validates every rule.
            </p>
          </div>

          <form onSubmit={submitPrompt} className="prompter-box">
            <label htmlFor="landing-prompter">
              {hasPlan ? "Quick Dispatch Prompter (Update Plan)" : "Quick Dispatch Prompter (Paste Pack or Message)"}
            </label>
            <textarea
              id="landing-prompter"
              rows={3}
              placeholder="Paste raw field messages or pick a prompt template below..."
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
            />

            <div className="prompter-chips" aria-label="Prompt templates">
              {QUICK_PROMPTS.map((q) => (
                <Button
                  key={q.label}
                  size="sm"
                  onClick={() => setPromptText(q.template)}
                >
                  + {q.label}
                </Button>
              ))}
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "12px", alignItems: "center" }}>
              <Button
                type="submit"
                variant="primary"
                disabled={busy || offline || !promptText.trim()}
              >
                {busy ? "Reading & Validating…" : hasPlan ? "Send Live Update" : "Generate Plan"}
              </Button>
              <Button onClick={() => onNavigate("input")}>
                Upload .TXT / Guided Composer
              </Button>
              {hasPlan && (
                <Button onClick={() => onNavigate("plan")}>
                  Open Plan & Sliders
                </Button>
              )}
            </div>

            {busy && <div className="loading-bar" aria-hidden="true" />}
            {error && (
              <div style={{ marginTop: "10px" }}>
                <Alert tone="err" role="alert">{error}</Alert>
              </div>
            )}
          </form>
        </div>

        <div className="hero-visual-frame">
          <img
            src="/hero-relief.jpg"
            alt="Aerial view of calm flood-relief camps on terraced dry ground beside a river and open arched bridge"
          />
          <div className="hero-visual-caption">
            Grounded multi-area planning: Shelter, Food, Transport, Medical, Restricted Funds & Volunteer Shifts
          </div>
        </div>
      </Card>

      {/* Live Snapshot */}
      <Card>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
          <h2 style={{ margin: 0 }}>Operational Status</h2>
          <Badge status={hasPlan ? "ok" : "no-change"} label={hasPlan ? "Active plan loaded" : "Awaiting pack"} />
        </div>
        {!hasPlan ? (
          <div style={{ marginTop: "12px" }}>
            <Alert tone="info" title="Ready for initial message pack.">
              Use the Quick Dispatch Prompter above or open <strong>Data Input</strong> to drop a{" "}
              <code>.txt</code> message pack.
            </Alert>
          </div>
        ) : (
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">Families & People</div>
              <div className="kpi-value">
                {(data.plan.shelter?.key?.families ?? "-").toLocaleString()} /{" "}
                {(data.plan.shelter?.key?.people ?? "-").toLocaleString()}
              </div>
              <div className="kpi-delta">
                Capacity: {(data.plan.shelter?.key?.capacity ?? "-").toLocaleString()}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Total Rations</div>
              <div className="kpi-value">
                {(data.plan.food?.key?.kg_total ?? "-").toLocaleString()} kg
              </div>
              <div className="kpi-delta">{data.plan.food?.key?.days ?? "-"} days planned</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Safety Checks</div>
              <div className="kpi-value">
                {passCount} / {checkTotal}
              </div>
              <div className="kpi-delta">Independent validator checks</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Total API Tokens</div>
              <div className="kpi-value">{totalTokens.toLocaleString()}</div>
              <div className="kpi-delta">{runs.length} recorded run(s)</div>
            </div>
          </div>
        )}
      </Card>

      {/* Mouse-Slide 6 Relief Area Carousel */}
      <Card>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "10px", marginBottom: "10px" }}>
          <div>
            <h2 style={{ margin: 0 }}>Six Relief Areas Covered</h2>
            <p className="muted" style={{ margin: 0 }}>
              Drag or slide across the glass cards to explore each operational module.
            </p>
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            <Button size="sm" onClick={() => slideTrack(-1)} aria-label="Slide areas left">
              ← Slide
            </Button>
            <Button size="sm" onClick={() => slideTrack(1)} aria-label="Slide areas right">
              Slide →
            </Button>
          </div>
        </div>

        <div className="slide-track-wrap">
          <div
            ref={trackRef}
            className="slide-track"
            onPointerDown={onTrackPointerDown}
            onPointerMove={onTrackPointerMove}
            onPointerUp={onTrackPointerUp}
            onPointerLeave={onTrackPointerUp}
          >
            {SIX_AREAS.map((area) => (
              <div key={area.id} className="slide-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                  <Badge status="info" label={area.tag} />
                  <span className="muted" style={{ fontSize: "12px" }}>{area.rule}</span>
                </div>
                <h3>{area.title}</h3>
                <p className="muted" style={{ minHeight: "66px" }}>{area.desc}</p>
                <Button size="sm" onClick={() => onNavigate("plan", area.id)}>
                  Inspect {area.title}
                </Button>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* Related Info Bento Grid */}
      <div className="grid-2">
        <Card>
          <h3>AI + Deterministic Safety Pipeline</h3>
          <p className="muted">
            Built so language understanding never corrupts arithmetic or rules.
          </p>
          <div className="pipeline-flow" aria-label="Processing pipeline">
            <span className="flow-step">1. EN / Roman Urdu Text</span>
            <span className="flow-step">2. AI Reader (Strict JSON)</span>
            <span className="flow-step">3. Quote & Digit Grounding</span>
            <span className="flow-step">4. Rejection & Staleness Gates</span>
            <span className="flow-step">5. Deterministic 6-Area Math</span>
            <span className="flow-step">6. Validator (V-01..V-14)</span>
          </div>
        </Card>

        <Card>
          <h3>Built-In Coordinator Safeguards</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "8px" }}>
            <div className="glass-sub" style={{ padding: "12px" }}>
              <strong>Plausible-but-Wrong Rejection:</strong> Proposals breaking vehicle load, closed
              roads, cold chain, donor pools, or work hours are blocked citing exact rule IDs.
            </div>
            <div className="glass-sub" style={{ padding: "12px" }}>
              <strong>Honest Missing-Fact Reporting:</strong> Unstated inputs show{" "}
              <code>cannot determine</code> instead of hidden defaults; unmapped rules are flagged.
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
