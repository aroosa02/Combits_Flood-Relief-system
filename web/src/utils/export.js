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

export function downloadPlainTextReport(data) {
  const lines = [
    "RELIEFDESK OPERATIONS REPORT",
    `Status: ${data?.status || "unknown"}`,
    `Model: ${data?.model || "unknown"}`,
    `Disclaimer: ${data?.disclaimer || ""}`,
    "",
  ];
  if (data?.plan) {
    for (const [name, area] of Object.entries(data.plan)) {
      lines.push(`=== ${name.toUpperCase()} [${area.status}] ===`);
      for (const [k, v] of Object.entries(area.key || {})) {
        lines.push(`  ${k}: ${Array.isArray(v) ? v.join(" + ") : v}`);
      }
      for (const r of area.rows || []) {
        lines.push("  - " + Object.entries(r).map(([k, v]) => `${k}=${Array.isArray(v) ? v.join("+") : v}`).join(", "));
      }
      for (const i of area.issues || []) lines.push(`  ISSUE: ${i}`);
      lines.push("");
    }
  }
  lines.push("=== CHECKS ===");
  for (const c of data?.checks || []) lines.push(`  ${c.id} [${c.result.toUpperCase()}] ${c.name}`);
  lines.push("");
  lines.push(`Total Tokens: ${(data?.runs || []).reduce((n, r) => n + (r.tokens || 0), 0)}`);
  downloadBlob("relief_plan_report.txt", lines.join("\n"), "text/plain;charset=utf-8");
}

function escHtml(v) {
  return String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function downloadHtmlReport(data) {
  const totalTokens = (data?.runs || []).reduce((n, r) => n + (r.tokens || 0), 0);
  const areasHtml = data?.plan
    ? Object.entries(data.plan)
        .map(([name, area]) => {
          const kpis = Object.entries(area.key || {})
            .map(([k, v]) => `<li><strong>${escHtml(k)}:</strong> ${escHtml(Array.isArray(v) ? v.join(" + ") : v)}</li>`)
            .join("");
          const rows =
            area.rows && area.rows.length
              ? `<table><thead><tr>${Object.keys(area.rows[0])
                  .map((c) => `<th>${escHtml(c)}</th>`)
                  .join("")}</tr></thead><tbody>${area.rows
                  .map(
                    (r) =>
                      `<tr>${Object.values(r)
                        .map((v) => `<td>${escHtml(Array.isArray(v) ? v.join(" + ") : v)}</td>`)
                        .join("")}</tr>`
                  )
                  .join("")}</tbody></table>`
              : "";
          const issues = (area.issues || []).map((i) => `<p class="warn">${escHtml(i)}</p>`).join("");
          return `<section><h2>${escHtml(name.toUpperCase())} (${escHtml(area.status)})</h2><ul>${kpis}</ul>${issues}${rows}</section>`;
        })
        .join("")
    : "<p>No plan generated yet.</p>";

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>ReliefDesk Report</title>
<style>body{font-family:system-ui,sans-serif;max-width:960px;margin:24px auto;padding:0 16px;color:#102836}
h1,h2{color:#0d5c78}section{border:1px solid #cfe0e8;border-radius:10px;padding:16px;margin:16px 0}
table{border-collapse:collapse;width:100%;margin-top:8px}th,td{border:1px solid #d7e4ea;padding:6px 10px;text-align:left}
.warn{background:#f5ecde;border-left:4px solid #8c6d46;padding:8px}</style></head>
<body><h1>ReliefDesk Operations Report</h1>
<p><strong>Status:</strong> ${escHtml(data?.status)} | <strong>Model:</strong> ${escHtml(data?.model)} | <strong>Total Tokens:</strong> ${totalTokens}</p>
<p class="warn">${escHtml(data?.disclaimer)}</p>${areasHtml}</body></html>`;

  downloadBlob("relief_plan_report.html", html, "text/html;charset=utf-8");
}
