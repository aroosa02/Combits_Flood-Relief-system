import { useEffect, useMemo, useState } from "react";
import { AnimatedBarChart, AnimatedPieChart } from "../components/Charts.jsx";
import { Alert, Badge, Button, Card } from "../components/ui.jsx";
import { STRINGS } from "../i18n.js";
import { downloadAreaCsv } from "../utils/export";
import { baseParamsFromPlan, runSimulation } from "../utils/simulator";

const AREAS = ["shelter", "food", "transport", "medical", "budget", "shifts"];
const label = (k) => k.replaceAll("_", " ");
const show = (v) =>
  Array.isArray(v) ? v.join(" + ") : typeof v === "number" ? v.toLocaleString() : String(v);

function SliderControl({ id, title, value, min, max, step = 1, unit = "", onChange }) {
  const safeMax = Math.max(min + step, max);
  return (
    <div className="slider-row">
      <div className="slider-head">
        <label htmlFor={id} style={{ margin: 0 }}>{title}</label>
        <span className="slider-val">
          {Number(value).toLocaleString()} {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={safeMax}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

export default function PlanPage({
  data,
  activeArea,
  onSelectArea,
  onNavigate,
  onSubmitText,
  busy,
  lang,
}) {
  const t = STRINGS[lang] || STRINGS.en;
  const plan = data?.plan;
  const baseParams = useMemo(() => baseParamsFromPlan(plan), [plan]);
  const [params, setParams] = useState(baseParams);
  const [simOpen, setSimOpen] = useState(true);

  useEffect(() => {
    setParams(baseParams);
  }, [baseParams]);

  const sim = useMemo(() => runSimulation(plan, params), [plan, params]);

  const isModified = useMemo(() => {
    if (!baseParams || !params) return false;
    return Object.keys(baseParams).some((k) => baseParams[k] !== params[k]);
  }, [baseParams, params]);

  if (!plan) {
    return (
      <div className="page-view">
        <Card>
          <h2>Operations Plan & Sliders</h2>
          <Alert tone="info" title="No plan yet.">
            Ingest a district message pack first to populate the six relief areas and enable
            What-If simulation sliders.
          </Alert>
          <Button variant="primary" onClick={() => onNavigate("input")}>
            Go to Data Input
          </Button>
        </Card>
      </div>
    );
  }

  const area = plan[activeArea] || plan.shelter;
  const setParam = (key, val) => setParams((prev) => ({ ...prev, [key]: val }));

  function buildDispatchFromSim() {
    if (!baseParams || !params) return "";
    const parts = [];
    if (params.families !== baseParams.families) {
      parts.push(`Updated count: ${params.families} families arrived.`);
    }
    if (params.rationPrice !== baseParams.rationPrice) {
      parts.push(`Ration price is now Rs ${params.rationPrice} per kg.`);
    }
    if (params.rationPerFamily !== baseParams.rationPerFamily) {
      parts.push(`Family ration is ${params.rationPerFamily} kg per day.`);
    }
    if (params.medPrice !== baseParams.medPrice) {
      parts.push(`Medicine pack price is Rs ${params.medPrice} per person.`);
    }
    if (params.beddingPrice !== baseParams.beddingPrice) {
      parts.push(`Bedding kit price is Rs ${params.beddingPrice} per family.`);
    }
    if (params.volunteers !== baseParams.volunteers) {
      parts.push(`${params.volunteers} volunteers confirmed available.`);
    }
    return parts.length > 0 ? `Coordinator update: ${parts.join(" ")}` : "";
  }

  const dispatchText = buildDispatchFromSim();

  return (
    <div className="page-view">
      <Card>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            gap: "12px",
            alignItems: "center",
            marginBottom: "12px",
          }}
        >
          <div>
            <h2>{t.planTitle}</h2>
            <p className="muted" style={{ margin: 0 }}>
              Verified deterministic plan with source citations, unmet issues, and safety checks.
            </p>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <Button size="sm" onClick={() => setSimOpen((v) => !v)}>
              {simOpen ? "Hide Sliders" : "Show What-If Sliders"}
            </Button>
            {area.rows?.length > 0 && (
              <Button size="sm" onClick={() => downloadAreaCsv(activeArea, area)}>
                Download {activeArea} CSV
              </Button>
            )}
          </div>
        </div>

        <nav className="tab-bar" aria-label="Plan areas">
          {AREAS.map((a) => (
            <button
              key={a}
              type="button"
              className="tab-btn"
              aria-pressed={a === activeArea}
              onClick={() => onSelectArea(a)}
            >
              <span>{t.areas[a] || a}</span>
              {plan[a]?.issues?.length > 0 && (
                <Badge status="held" label={`${plan[a].issues.length}`} />
              )}
              {data.changed?.includes(a) && <Badge status="ok" label="changed" />}
            </button>
          ))}
        </nav>

        {area.status !== "ok" && (
          <Alert tone="err" title="Area status:">
            {area.status}
          </Alert>
        )}

        <div className="kpi-grid">
          {Object.entries(area.key || {}).map(([k, v]) => {
            const simVal =
              activeArea === "shelter"
                ? sim?.shelter?.[k]
                : activeArea === "food"
                ? sim?.food?.[k]
                : activeArea === "medical"
                ? sim?.medical?.[k]
                : activeArea === "budget"
                ? sim?.budget?.[k]
                : activeArea === "shifts"
                ? k === "assignments_needed_per_day"
                  ? sim?.shifts?.assignments_needed
                  : sim?.shifts?.[k]
                : activeArea === "transport"
                ? k === "cost_rs"
                  ? sim?.transport?.cost_rs
                  : k === "truck_trips"
                  ? sim?.transport?.primary_trips
                  : undefined
                : undefined;

            const showSimDelta =
              isModified && simVal !== undefined && Number(simVal) !== Number(v);

            return (
              <div key={k} className="kpi-card">
                <div className="kpi-label">{label(k)}</div>
                <div className="kpi-value">{show(v)}</div>
                {showSimDelta && (
                  <div className="kpi-delta">Simulated: {show(simVal)}</div>
                )}
              </div>
            );
          })}
        </div>

        {activeArea === "shelter" && sim && sim.shelter.capacity > 0 && (
          <div style={{ marginBottom: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
              <span>
                Shelter Occupancy ({isModified ? "Simulated" : "Verified"}):{" "}
                <strong>{sim.shelter.people.toLocaleString()}</strong> /{" "}
                {sim.shelter.capacity.toLocaleString()} people
              </span>
              <span>
                {Math.min(100, Math.round((sim.shelter.people / sim.shelter.capacity) * 100))}%
              </span>
            </div>
            <div className="meter">
              <div
                className={`meter-fill${sim.shelter.unsheltered_families > 0 ? " err" : ""}`}
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((sim.shelter.people / sim.shelter.capacity) * 100)
                  )}%`,
                }}
              />
            </div>
          </div>
        )}

        {activeArea === "shifts" && sim && sim.shifts.assignments_needed > 0 && (
          <div style={{ marginBottom: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px" }}>
              <span>
                Shift Coverage ({isModified ? "Simulated" : "Verified"}):{" "}
                <strong>{sim.shifts.assigned}</strong> / {sim.shifts.assignments_needed} slots
              </span>
              <span>
                {Math.round((sim.shifts.assigned / sim.shifts.assignments_needed) * 100)}%
              </span>
            </div>
            <div className="meter">
              <div
                className={`meter-fill${sim.shifts.short_by > 0 ? " warn" : ""}`}
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((sim.shifts.assigned / sim.shifts.assignments_needed) * 100)
                  )}%`,
                }}
              />
            </div>
          </div>
        )}

        {area.issues?.map((i) => (
          <Alert key={i} tone="warn" title="Coordinator issue:">
            {i}
          </Alert>
        ))}

        {area.rows?.length > 0 && (
          <div className="scroll" style={{ marginBottom: "14px" }}>
            <table>
              <thead>
                <tr>
                  {Object.keys(area.rows[0]).map((k) => (
                    <th key={k} scope="col">{label(k)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {area.rows.map((r, i) => (
                  <tr key={i}>
                    {Object.values(r).map((v, j) => (
                      <td key={j}>{show(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {area.notes?.map((n) => (
          <p key={n} className="muted" style={{ marginBottom: "4px" }}>{n}</p>
        ))}
        <p className="muted">
          <strong>Sources:</strong> {area.sources?.join("; ") || "none"}
        </p>
      </Card>

      {simOpen && params && sim && (
        <Card>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: "12px",
              alignItems: "center",
              marginBottom: "12px",
            }}
          >
            <div>
              <h3>Interactive What-If Sliders ({activeArea})</h3>
              <p className="muted" style={{ margin: 0 }}>
                Explore capacity and shortage sensitivity safely. Official saved plan stays untouched.
              </p>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
              {isModified && <Badge status="sim" label="Simulation preview" />}
              {isModified && (
                <Button size="sm" onClick={() => setParams(baseParams)}>
                  Reset Sliders
                </Button>
              )}
            </div>
          </div>

          <div className="grid-2" style={{ marginBottom: "14px" }}>
            {activeArea === "shelter" && (
              <>
                <SliderControl
                  id="sl-families"
                  title="Displaced Families"
                  value={params.families}
                  min={0}
                  max={Math.max(200, (baseParams?.families || 50) * 2)}
                  unit="families"
                  onChange={(v) => setParam("families", v)}
                />
                <SliderControl
                  id="sl-hh"
                  title="People per Family"
                  value={params.householdSize}
                  min={1}
                  max={12}
                  step={0.5}
                  unit="people"
                  onChange={(v) => setParam("householdSize", v)}
                />
                <SliderControl
                  id="sl-wc"
                  title="Women & Children Share"
                  value={params.wcShare}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(v) => setParam("wcShare", v)}
                />
              </>
            )}

            {activeArea === "food" && (
              <>
                <SliderControl
                  id="sl-fd-fam"
                  title="Displaced Families"
                  value={params.families}
                  min={0}
                  max={Math.max(200, (baseParams?.families || 50) * 2)}
                  unit="families"
                  onChange={(v) => setParam("families", v)}
                />
                <SliderControl
                  id="sl-ration"
                  title="Daily Ration per Family"
                  value={params.rationPerFamily}
                  min={0.5}
                  max={15}
                  step={0.5}
                  unit="kg/day"
                  onChange={(v) => setParam("rationPerFamily", v)}
                />
                <SliderControl
                  id="sl-days"
                  title="Operation Days"
                  value={params.days}
                  min={1}
                  max={14}
                  unit="days"
                  onChange={(v) => setParam("days", v)}
                />
                <SliderControl
                  id="sl-price"
                  title="Ration Price"
                  value={params.rationPrice}
                  min={0}
                  max={Math.max(600, (baseParams?.rationPrice || 200) * 2)}
                  step={10}
                  unit="Rs/kg"
                  onChange={(v) => setParam("rationPrice", v)}
                />
              </>
            )}

            {activeArea === "transport" && (
              <>
                <SliderControl
                  id="sl-tr-fam"
                  title="Displaced Families"
                  value={params.families}
                  min={0}
                  max={Math.max(200, (baseParams?.families || 50) * 2)}
                  unit="families"
                  onChange={(v) => setParam("families", v)}
                />
                <SliderControl
                  id="sl-tr-cap"
                  title="Primary Vehicle Capacity"
                  value={params.primaryCap}
                  min={100}
                  max={Math.max(2000, (baseParams?.primaryCap || 1000) * 2)}
                  step={50}
                  unit="kg"
                  onChange={(v) => setParam("primaryCap", v)}
                />
                <SliderControl
                  id="sl-tr-cost"
                  title="Primary Cost per Trip"
                  value={params.primaryCost}
                  min={0}
                  max={Math.max(40000, (baseParams?.primaryCost || 10000) * 2)}
                  step={500}
                  unit="Rs"
                  onChange={(v) => setParam("primaryCost", v)}
                />
              </>
            )}

            {activeArea === "medical" && (
              <>
                <SliderControl
                  id="sl-md-fam"
                  title="Displaced Families"
                  value={params.families}
                  min={0}
                  max={Math.max(200, (baseParams?.families || 50) * 2)}
                  unit="families"
                  onChange={(v) => setParam("families", v)}
                />
                <SliderControl
                  id="sl-md-price"
                  title="Medicine Cost per Person"
                  value={params.medPrice}
                  min={0}
                  max={Math.max(1000, (baseParams?.medPrice || 300) * 2)}
                  step={10}
                  unit="Rs"
                  onChange={(v) => setParam("medPrice", v)}
                />
                <SliderControl
                  id="sl-md-pool"
                  title="Medical Pool Available"
                  value={params.medPool}
                  min={0}
                  max={Math.max(500000, (baseParams?.medPool || 200000) * 2)}
                  step={5000}
                  unit="Rs"
                  onChange={(v) => setParam("medPool", v)}
                />
              </>
            )}

            {activeArea === "budget" && (
              <>
                <SliderControl
                  id="sl-bg-food"
                  title="Food Pool Available"
                  value={params.foodPool}
                  min={0}
                  max={Math.max(1500000, (baseParams?.foodPool || 500000) * 2)}
                  step={10000}
                  unit="Rs"
                  onChange={(v) => setParam("foodPool", v)}
                />
                <SliderControl
                  id="sl-bg-st"
                  title="Shelter & Transport Pool"
                  value={params.stPool}
                  min={0}
                  max={Math.max(1000000, (baseParams?.stPool || 250000) * 2)}
                  step={10000}
                  unit="Rs"
                  onChange={(v) => setParam("stPool", v)}
                />
                <SliderControl
                  id="sl-bg-bed"
                  title="Bedding Price per Family"
                  value={params.beddingPrice}
                  min={0}
                  max={Math.max(6000, (baseParams?.beddingPrice || 2000) * 2)}
                  step={100}
                  unit="Rs"
                  onChange={(v) => setParam("beddingPrice", v)}
                />
              </>
            )}

            {activeArea === "shifts" && (
              <>
                <SliderControl
                  id="sl-vol"
                  title="Available Volunteers"
                  value={params.volunteers}
                  min={0}
                  max={Math.max(60, (baseParams?.volunteers || 20) * 2)}
                  unit="volunteers"
                  onChange={(v) => setParam("volunteers", v)}
                />
                <SliderControl
                  id="sl-minshift"
                  title="Minimum per Camp per Shift"
                  value={params.minPerShift}
                  min={1}
                  max={12}
                  unit="staff"
                  onChange={(v) => setParam("minPerShift", v)}
                />
                <SliderControl
                  id="sl-mult"
                  title="Shifts Worked per Volunteer"
                  value={params.shiftMultiplier}
                  min={0}
                  max={2}
                  unit="shifts/day"
                  onChange={(v) => setParam("shiftMultiplier", v)}
                />
              </>
            )}
          </div>

          {isModified && (
            <Alert tone="info" title="Live simulation result:">
              <span>
                {sim.shelter.unsheltered_families > 0 &&
                  `P-01: ${sim.shelter.unsheltered_families} unsheltered families. `}
                {sim.food.remaining_rs < 0 &&
                  `P-02: Food pool short by Rs ${Math.abs(sim.food.remaining_rs).toLocaleString()}. `}
                {sim.medical.remaining_rs < 0 &&
                  `P-04: Medical pool short by Rs ${Math.abs(sim.medical.remaining_rs).toLocaleString()}. `}
                {sim.budget.st_overshoot > 0 &&
                  `Shelter+Transport short by Rs ${sim.budget.st_overshoot.toLocaleString()}. `}
                {sim.shifts.short_by > 0 &&
                  `P-05: Short ${sim.shifts.short_by} shift slot(s) per day. `}
                {sim.shelter.unsheltered_families === 0 &&
                  sim.food.remaining_rs >= 0 &&
                  sim.medical.remaining_rs >= 0 &&
                  sim.budget.st_overshoot === 0 &&
                  sim.shifts.short_by === 0 &&
                  "All simulated capacities and pools are balanced."}
              </span>
              {dispatchText && (
                <div style={{ marginTop: "10px", display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busy}
                    onClick={() => onSubmitText(dispatchText)}
                  >
                    {busy ? "Sending via AI Pipeline…" : "Apply as Official Coordinator Message"}
                  </Button>
                  <span className="muted">Sends: &ldquo;{dispatchText}&rdquo;</span>
                </div>
              )}
            </Alert>
          )}
        </Card>
      )}

      <Card>
        <h3>Plan Visual Distribution (Animated Charts)</h3>
        <div className="grid-2" style={{ marginTop: "12px" }}>
          <AnimatedPieChart
            title="Restricted Budget Pool Spend (Rs)"
            subtitle="Planned expenditure across isolated donor pools"
            slices={(plan.budget?.rows || []).map((r) => ({
              label: label(r.pool),
              value: typeof r.planned_rs === "number" ? r.planned_rs : 0,
            }))}
          />
          <AnimatedBarChart
            title="Camp Occupancy vs Capacity"
            subtitle="People sheltered per camp"
            unit="people"
            bars={(plan.shelter?.rows || []).map((r) => ({
              label: r.camp,
              value: typeof r.people === "number" ? r.people : 0,
              max: typeof r.capacity === "number" ? r.capacity : 0,
            }))}
          />
        </div>
      </Card>

      <Card>
        <h3>Independent Safety Checks (V-01 to V-14)</h3>
        <div className="grid-3" style={{ marginTop: "12px" }}>
          {(data.checks || []).map((c) => (
            <div key={c.id} className="glass-sub" style={{ padding: "12px 14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                <strong>{c.id}</strong>
                <Badge status={c.result} />
              </div>
              <div className="muted" style={{ marginTop: "6px" }}>{c.name}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
