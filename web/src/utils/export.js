export function downloadBlob(filename, content, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadPlanJson(data) {
  downloadBlob("relief_plan_state.json", JSON.stringify(data, null, 2), "application/json;charset=utf-8");
}

export function downloadTraceJson(data) {
  const payload = {
    model: data.model,
    status: data.status,
    total_tokens: (data.runs || []).reduce((n, r) => n + (r.tokens || 0), 0),
    runs: data.runs || [],
    calls: data.calls || [],
  };
  downloadBlob("relief_trace_audit.json", JSON.stringify(payload, null, 2), "application/json;charset=utf-8");
}

function csvEscape(v) {
  const s = Array.isArray(v) ? v.join(" + ") : v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function downloadAreaCsv(areaName, area) {
  if (!area || !area.rows || area.rows.length === 0) return;
  const cols = Object.keys(area.rows[0]);
  const lines = [
    cols.join(","),
    ...area.rows.map((r) => cols.map((c) => csvEscape(r[c])).join(",")),
  ];
  downloadBlob(`relief_${areaName}.csv`, lines.join("\n"), "text/csv;charset=utf-8");
}

export function downloadAllAreasCsv(plan) {
  if (!plan) return;
  const sections = [];
  for (const [name, area] of Object.entries(plan)) {
    sections.push(`# ${name.toUpperCase()} (${area.status})`);
    if (area.rows && area.rows.length > 0) {
      const cols = Object.keys(area.rows[0]);
      sections.push(cols.join(","));
      for (const r of area.rows) {
        sections.push(cols.map((c) => csvEscape(r[c])).join(","));
      }
    } else {
      sections.push("(no rows)");
    }
    sections.push("");
  }
  downloadBlob("relief_all_areas.csv", sections.join("\n"), "text/csv;charset=utf-8");
}
