import { useRef, useState } from "react";
import { Alert, Badge, Button } from "../components/ui.jsx";
import { STRINGS } from "../i18n.js";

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

const DISPATCH_PREVIEW = [
  { sender: "District Office", msg: "Camp capacity and separate section notice...", time: "just now" },
  { sender: "Supplier", msg: "Updated ration rate per kg from tomorrow...", time: "2m ago" },
  { sender: "Driver", msg: "Road condition update and vehicle route check...", time: "5m ago" },
  { sender: "Volunteer Lead", msg: "Confirmed shift roster and daily hour cap...", time: "9m ago" },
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

const STEPS = [
  {
    num: "1",
    tab: "STEP 1",
    title: "Capture & Read",
    desc: "Ingest messy English and Roman Urdu dispatches from one command or the prompter. The language model extracts typed JSON facts with exact source quotes.",
    accent: false,
  },
  {
    num: "2",
    tab: "STEP 2",
    title: "Ground & Gate",
    desc: "Deterministic Python checks that quotes and key numbers exist in the text, resolves stale or conflicting counts, and rejects rule-breaking proposals.",
    accent: false,
  },
  {
    num: "3",
    tab: "STEP 3",
    title: "Plan & Audit",
    desc: "Computes all six relief areas with priority rules (P-01 to P-05), verifies V-01 to V-14 checks, and logs exact API-reported tokens in the trace.",
    accent: true,
  },
];

export default function LandingPage({
  data,
  busy,
  error,
  offline,
  onSubmitText,
  onNavigate,
  theme,
  onCycleTheme,
  lang,
  onToggleLang,
  canInstall,
  onInstall,
}) {
  const [promptText, setPromptText] = useState("");
  const trackRef = useRef(null);
  const dragState = useRef({ active: false, startX: 0, scrollLeft: 0 });
  const t = STRINGS[lang] || STRINGS.en;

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

  function scrollToId(id) {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  }

  function slideTrack(direction) {
    trackRef.current?.scrollBy({ left: direction * 300, behavior: "smooth" });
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
    trackRef.current.scrollLeft = dragState.current.scrollLeft - (x - dragState.current.startX) * 1.3;
  }

  function onTrackPointerUp() {
    dragState.current.active = false;
  }

  return (
    <div className="landing-wrap page-view">
      {/* Floating Frosted Glass Navbar (cloned from reference layout) */}
      <header className="land-nav">
        <div className="land-nav-inner">
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span className="brand-mark" style={{ width: "36px", height: "36px", fontSize: "16px" }} aria-hidden="true">R</span>
            <span className="land-logo">ReliefDesk</span>
          </div>

          <nav className="land-links" aria-label="Landing sections">
            <button type="button" className="land-link-btn" onClick={() => scrollToId("land-problem")}>
              The Problem
            </button>
            <button type="button" className="land-link-btn" onClick={() => scrollToId("land-areas")}>
              Six Areas
            </button>
            <button type="button" className="land-link-btn" onClick={() => scrollToId("land-how")}>
              How It Works
            </button>
            <button type="button" className="land-link-btn" onClick={() => onNavigate("connect")}>
              {t.nav.connect}
            </button>
            <button type="button" className="land-link-btn" onClick={() => onNavigate("trace")}>
              {t.nav.trace}
            </button>
          </nav>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            <Button size="sm" onClick={onToggleLang}>
              {t.langToggle}
            </Button>
            {canInstall && (
              <Button size="sm" onClick={onInstall}>
                {t.installApp}
              </Button>
            )}
            <Button size="sm" onClick={onCycleTheme}>
              {theme === "dark" ? "Light" : "Dark"}
            </Button>
            <Button size="sm" variant="primary" onClick={() => onNavigate(hasPlan ? "plan" : "input")}>
              {hasPlan ? t.openPlan : t.openInput}
            </Button>
          </div>
        </div>
      </header>

      {/* Advisory Strip */}
      <div className="land-container" style={{ paddingTop: "88px" }}>
        <Alert tone="warn" title="Advisory notice:">
          {data?.disclaimer}
        </Alert>
      </div>

      {/* Centered Hero with 24px Grid Backdrop + Ocean Waves Video + Prompter + Flood Relief Artwork */}
      <section className="land-hero">
        <video
          className="hero-video-bg"
          src="/ocean_waves_9d5b4601.mp4"
          autoPlay
          loop
          muted
          playsInline
          aria-hidden="true"
        />
        <div className="hero-video-veil" aria-hidden="true" />
        <div className="land-grid-bg" aria-hidden="true" />
        <div className="land-container">
          <div className="land-eyebrow">{t.heroEyebrow}</div>
          <h1 className="land-h1">
            {t.heroTitle1}
            <br />
            {t.heroTitle2}
          </h1>
          <p className="land-subtitle">{t.heroSubtitle}</p>

          <div className="land-hero-actions">
            <Button variant="primary" onClick={() => onNavigate("input")}>
              {t.openInputStudio}
            </Button>
            <Button onClick={() => scrollToId("land-areas")}>
              {t.exploreSixAreas}
            </Button>
          </div>

          {/* Prompter + Hero Illustration Split Glass Card */}
          <div className="glass-card prompter-hero" style={{ marginTop: "32px", textAlign: "left" }}>
            <form onSubmit={submitPrompt} style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "8px" }}>
                  <Badge status={hasPlan ? "ok" : "info"} label={hasPlan ? "Active plan ready" : "Quick Prompter"} />
                  <span className="muted">Model: {data?.model || "configured"}</span>
                </div>
                <label htmlFor="landing-prompter">
                  {hasPlan
                    ? "Send a live coordinator message to update the plan"
                    : "Paste a message pack or try a quick dispatch prompt"}
                </label>
                <textarea
                  id="landing-prompter"
                  rows={4}
                  placeholder="Paste raw field messages or select a template below..."
                  value={promptText}
                  onChange={(e) => setPromptText(e.target.value)}
                />
                <div className="prompter-chips" aria-label="Prompt templates">
                  {QUICK_PROMPTS.map((q) => (
                    <Button key={q.label} size="sm" onClick={() => setPromptText(q.template)}>
                      + {q.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div style={{ marginTop: "12px" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
                  <Button type="submit" variant="primary" disabled={busy || offline || !promptText.trim()}>
                    {busy ? "Reading & Validating…" : hasPlan ? "Submit Live Update" : "Generate Relief Plan"}
                  </Button>
                  <Button onClick={() => onNavigate("inbox")}>
                    Inbox ({data?.messages?.length || 0})
                  </Button>
                  {hasPlan && (
                    <Button onClick={() => onNavigate("plan")}>
                      Plan & Sliders
                    </Button>
                  )}
                </div>
                {busy && <div className="loading-bar" aria-hidden="true" />}
                {error && (
                  <div style={{ marginTop: "10px" }}>
                    <Alert tone="err" role="alert">{error}</Alert>
                  </div>
                )}
              </div>
            </form>

            <div className="hero-visual-frame">
              <img
                src="/hero-relief.jpg"
                alt="Aerial illustration of flood-relief camps on terraced dry ground beside a river and open arched bridge"
              />
              <div className="hero-visual-caption">
                Deterministic flood-relief coordination: verified capacities, isolated donor pools & full token trace
              </div>
            </div>
          </div>

          {/* Live Operational KPI Strip */}
          {hasPlan && (
            <div className="kpi-grid" style={{ textAlign: "left", marginTop: "18px" }}>
              <div className="kpi-card">
                <div className="kpi-label">Families & People</div>
                <div className="kpi-value">
                  {(data.plan.shelter?.key?.families ?? "-").toLocaleString()} /{" "}
                  {(data.plan.shelter?.key?.people ?? "-").toLocaleString()}
                </div>
                <div className="kpi-delta">Capacity: {(data.plan.shelter?.key?.capacity ?? "-").toLocaleString()}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Total Rations</div>
                <div className="kpi-value">{(data.plan.food?.key?.kg_total ?? "-").toLocaleString()} kg</div>
                <div className="kpi-delta">{data.plan.food?.key?.days ?? "-"} days planned</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Safety Checks</div>
                <div className="kpi-value">{passCount} / {checkTotal}</div>
                <div className="kpi-delta">Validator checks passed</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Total API Tokens</div>
                <div className="kpi-value">{totalTokens.toLocaleString()}</div>
                <div className="kpi-delta">{runs.length} recorded run(s)</div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Problem Section (3 Animated Glass Cards cloned from reference) */}
      <section className="land-section" id="land-problem">
        <div className="land-container">
          <div className="land-section-head">
            <span className="land-eyebrow-sm">• THE PROBLEM</span>
            <h2 className="land-h2">
              Coordinators aren&apos;t the bottleneck. <em>Scattered dispatches are.</em>
            </h2>
            <p className="land-desc">
              Field updates arrive across emails, WhatsApp, and notices in English and Roman Urdu.
              Counts conflict, rates go stale, and one bad instruction can overload a truck or
              violate a donor restriction. ReliefDesk brings every rule into one auditable plan.
            </p>
          </div>

          <div className="grid-3">
            {/* Card 1: Animated Inbox Stream */}
            <article className="glass-card prob-card">
              <div className="prob-visual prob-visual-inbox">
                <div className="prob-inbox-bar">
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span className="clock-icon" aria-hidden="true"><span className="clock-hand" /></span>
                    <span>Dispatches</span>
                  </div>
                  <span className="unread-pill">Live</span>
                </div>
                <div className="prob-feed">
                  {DISPATCH_PREVIEW.map((d, i) => (
                    <div key={i} className="prob-feed-row">
                      <span className="prob-avatar" aria-hidden="true">{d.sender[0]}</span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", fontWeight: 700 }}>
                          <span>{d.sender}</span>
                          <span className="muted">{d.time}</span>
                        </div>
                        <div className="muted" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {d.msg}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <h3>Every update needs grounding.</h3>
              <p className="muted">
                Messy bilingual messages are turned into typed facts only when the exact quote and
                numbers are verified in the source text.
              </p>
            </article>

            {/* Card 2: Flying Data Transfer + Animated Cursor */}
            <article className="glass-card prob-card">
              <div className="prob-visual prob-visual-admin">
                <div className="flying-block" aria-hidden="true" />
                <div className="cursor-svg" aria-hidden="true">
                  <svg width="22" height="22" viewBox="0 0 32 32" fill="none">
                    <path
                      d="M10.158 5.617C9.569 5.093 8.5 5.512 8.5 6.301V25.326C8.5 26.069 9.387 26.438 9.9 25.9L16.273 19.33H24.32C25.04 19.33 25.438 18.455 24.937 17.95L10.158 5.617Z"
                      fill="var(--primary)"
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                  </svg>
                </div>
                <div className="mini-win mini-win-left">
                  <div className="mini-win-head">
                    <span className="dot-r" /><span className="dot-y" /><span className="dot-g" />
                    <span>Messages</span>
                  </div>
                  <div className="mini-skel highlight" />
                  <div className="mini-skel" />
                  <div className="mini-skel" />
                </div>
                <div className="mini-win mini-win-right">
                  <div className="mini-win-head">
                    <span className="dot-r" /><span className="dot-y" /><span className="dot-g" />
                    <span>6-Area Plan</span>
                  </div>
                  <div className="mini-skel" />
                  <div className="mini-skel paste" />
                  <div className="mini-skel" />
                </div>
              </div>
              <h3>Stop recalculating by hand.</h3>
              <p className="muted">
                When a valid update arrives, only changed figures recalculate in deterministic
                Python — keeping unaffected areas stable and saving API tokens.
              </p>
            </article>

            {/* Card 3: Sync Pipeline Wire + Spark */}
            <article className="glass-card prob-card">
              <div className="prob-visual prob-visual-sync">
                <div className="sync-box">
                  <div className="muted" style={{ fontSize: "11px", fontWeight: 700 }}>AI READER</div>
                  <Badge status="info" label="JSON" />
                </div>
                <div className="sync-wire-wrap" aria-hidden="true">
                  <div className="sync-wire" />
                  <div className="sync-spark" />
                </div>
                <div className="sync-box">
                  <div className="muted" style={{ fontSize: "11px", fontWeight: 700 }}>VALIDATOR</div>
                  <div style={{ display: "flex", gap: "4px", flexWrap: "wrap", justifyContent: "center" }}>
                    <Badge status="ok" label="Pass" />
                    <Badge status="rejected" label="Block" />
                  </div>
                </div>
              </div>
              <h3>Block wrong instructions early.</h3>
              <p className="muted">
                Overloaded vehicles, banned roads, cold-chain violations, and cross-pool fund
                transfers are rejected citing exact rule IDs before touching the plan.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* Mouse-Slide 6 Relief Areas Carousel */}
      <section className="land-section" id="land-areas">
        <div className="land-container">
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: "12px", marginBottom: "20px" }}>
            <div>
              <span className="land-eyebrow-sm">• COVERAGE ARSENAL</span>
              <h2 className="land-h2" style={{ marginBottom: 0 }}>
                Six areas, <em>one verified ledger.</em>
              </h2>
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
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
                  <Badge status="info" label={area.tag} />
                  <span className="muted" style={{ fontSize: "12px" }}>{area.rule}</span>
                </div>
                <h3>{area.title}</h3>
                <p className="muted" style={{ minHeight: "68px" }}>{area.desc}</p>
                <Button size="sm" onClick={() => onNavigate("plan", area.id)}>
                  Inspect {area.title} →
                </Button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Zig-Zag How It Works Section (cloned from reference) */}
      <section className="land-section" id="land-how">
        <div className="land-container">
          <span className="land-eyebrow-sm">• HOW RELIEFDESK WORKS</span>
          <h2 className="land-h2" style={{ marginBottom: "36px" }}>
            From messy dispatches <em>to clear action.</em>
          </h2>

          <div className="zig-list">
            {STEPS.map((s, idx) => (
              <div key={s.num} className={`zig-row zig-row-${idx + 1}`}>
                <div className={`glass-card zig-card${s.accent ? " zig-accent" : ""}`}>
                  <div className="zig-tab">{s.tab}</div>
                  <div className="zig-num">{s.num}</div>
                  <div>
                    <h3 style={{ marginBottom: "6px" }}>{s.title}</h3>
                    <p style={{ margin: 0, opacity: s.accent ? 0.92 : 0.78 }}>{s.desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Editorial 2-Column Glass Footer with Ocean Waves Video */}
      <footer className="land-footer">
        <video
          className="footer-video-bg"
          src="/ocean_waves_9d5b4601.mp4"
          autoPlay
          loop
          muted
          playsInline
          aria-hidden="true"
        />
        <div className="footer-video-veil" aria-hidden="true" />
        <div className="land-container" style={{ position: "relative", zIndex: 1 }}>
          <div className="footer-grid">
            <button
              type="button"
              className="footer-big-cta"
              onClick={() => onNavigate(hasPlan ? "plan" : "input")}
            >
              <span>OPEN</span>
              <span>THE RELIEF</span>
              <span>PLANNER →</span>
            </button>
            <div className="footer-brand-display">ReliefDesk</div>
          </div>

          <div className="footer-bottom">
            <button type="button" className="footer-nav-link" onClick={() => onNavigate("input")}>
              {t.nav.input}
            </button>
            <button type="button" className="footer-nav-link" onClick={() => onNavigate("plan")}>
              {t.nav.plan}
            </button>
            <button type="button" className="footer-nav-link" onClick={() => onNavigate("inbox")}>
              {t.nav.inbox}
            </button>
            <button type="button" className="footer-nav-link" onClick={() => onNavigate("connect")}>
              {t.nav.connect}
            </button>
            <button type="button" className="footer-nav-link" onClick={() => onNavigate("trace")}>
              {t.nav.trace}
            </button>
            <a className="footer-nav-link" href="/api/export" download="plan_and_trace.md">
              DOWNLOAD .MD
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
