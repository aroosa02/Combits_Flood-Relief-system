/**
 * Lightweight animated SVG Pie/Donut and Horizontal Bar charts (zero external deps).
 */

const CHART_COLORS = [
  "#0d5c78", // primary flood teal
  "#188596", // coastal aqua
  "#38a3c2", // sky water
  "#8c6d46", // warm sand-beige
  "#115e30", // sage emerald
  "#8e1818", // alert crimson
];

export function AnimatedPieChart({ title, subtitle, slices = [] }) {
  const clean = slices.filter((s) => Number(s.value) > 0);
  const total = clean.reduce((acc, s) => acc + Number(s.value), 0);
  const radius = 56;
  const circumference = 2 * Math.PI * radius;

  let offset = 0;
  const segments = clean.map((s, idx) => {
    const frac = total > 0 ? Number(s.value) / total : 0;
    const len = frac * circumference;
    const seg = {
      ...s,
      color: s.color || CHART_COLORS[idx % CHART_COLORS.length],
      dashArray: `${len} ${circumference - len}`,
      dashOffset: -offset,
      pct: Math.round(frac * 100),
    };
    offset += len;
    return seg;
  });

  return (
    <div className="glass-sub chart-card">
      <div className="chart-head">
        <div>
          <h4 style={{ margin: 0 }}>{title}</h4>
          {subtitle && <p className="muted" style={{ margin: 0 }}>{subtitle}</p>}
        </div>
      </div>

      {total === 0 ? (
        <p className="muted" style={{ marginTop: "12px" }}>No numeric breakdown available yet.</p>
      ) : (
        <div className="pie-layout">
          <svg
            width="152"
            height="152"
            viewBox="0 0 152 152"
            className="pie-svg"
            role="img"
            aria-label={title}
          >
            <circle
              cx="76"
              cy="76"
              r={radius}
              fill="none"
              stroke="var(--meter-track)"
              strokeWidth="22"
            />
            {segments.map((seg, i) => (
              <circle
                key={seg.label + i}
                cx="76"
                cy="76"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="22"
                strokeDasharray={seg.dashArray}
                strokeDashoffset={seg.dashOffset}
                transform="rotate(-90 76 76)"
                className="pie-slice"
              />
            ))}
            <text x="76" y="72" textAnchor="middle" className="pie-center-val">
              {total.toLocaleString()}
            </text>
            <text x="76" y="90" textAnchor="middle" className="pie-center-sub">
              total
            </text>
          </svg>

          <ul className="chart-legend">
            {segments.map((seg) => (
              <li key={seg.label} className="legend-row">
                <span className="legend-swatch" style={{ background: seg.color }} aria-hidden="true" />
                <span className="legend-label">{seg.label}</span>
                <span className="legend-val">
                  {Number(seg.value).toLocaleString()} ({seg.pct}%)
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function AnimatedBarChart({ title, subtitle, bars = [], unit = "" }) {
  const maxVal = Math.max(1, ...bars.map((b) => Math.max(Number(b.value) || 0, Number(b.max) || 0)));

  return (
    <div className="glass-sub chart-card">
      <div className="chart-head">
        <div>
          <h4 style={{ margin: 0 }}>{title}</h4>
          {subtitle && <p className="muted" style={{ margin: 0 }}>{subtitle}</p>}
        </div>
      </div>

      {bars.length === 0 ? (
        <p className="muted" style={{ marginTop: "12px" }}>No bar data available yet.</p>
      ) : (
        <div className="bar-list">
          {bars.map((b, idx) => {
            const val = Number(b.value) || 0;
            const denom = Number(b.max) > 0 ? Number(b.max) : maxVal;
            const pct = Math.min(100, Math.round((val / denom) * 100));
            const color = b.color || CHART_COLORS[idx % CHART_COLORS.length];
            return (
              <div key={b.label} className="bar-item">
                <div className="bar-meta">
                  <span style={{ fontWeight: 600 }}>{b.label}</span>
                  <span className="muted" style={{ fontVariantNumeric: "tabular-nums" }}>
                    {val.toLocaleString()}
                    {b.max ? ` / ${Number(b.max).toLocaleString()}` : ""} {unit} ({pct}%)
                  </span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: `${pct}%`,
                      background: color,
                      animationDelay: `${idx * 70}ms`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
