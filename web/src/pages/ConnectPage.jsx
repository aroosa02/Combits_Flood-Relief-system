import { useEffect, useMemo, useState } from "react";
import { Alert, Badge, Button, Card } from "../components/ui.jsx";
import { downloadBlob } from "../utils/export";

const PARTNER_PRESETS = [
  {
    id: "medical-partner",
    name: "Regional Medical & Cold-Chain Partner",
    role: "Cold-chain & mobile clinic support",
    email: "relief-medical@example.org",
    phone: "923000000001",
  },
  {
    id: "logistics-partner",
    name: "District Transport & Fleet Network",
    role: "4x4 pickup, route clearance & ration haulage",
    email: "fleet-dispatch@example.org",
    phone: "923000000002",
  },
  {
    id: "volunteer-partner",
    name: "Provincial Volunteer & Shelter Coalition",
    role: "Shift coverage, tents & family shelter",
    email: "volunteers-aid@example.org",
    phone: "923000000003",
  },
];

function buildHelpMessage(plan, status, lang) {
  if (!plan) {
    return lang === "ur"
      ? "السلام علیکم، ہمیں سیلاب سے متاثرہ اضلاع میں فوری امدادی رابطے اور رسد کی فراہمی کے لیے تعاون درکار ہے۔ برائے مہربانی دستیاب وسائل اور رضاکاروں کی تفصیل شیئر کریں۔"
      : "Urgent Mutual-Aid Coordination Request: Our district relief desk is coordinating emergency shelter, food rations, cold-chain medical support, and volunteer shifts. Please share available transport, medical units, or volunteer capacity you can deploy.";
  }

  const issues = [];
  for (const [areaName, area] of Object.entries(plan)) {
    for (const iss of area.issues || []) {
      issues.push(`- [${areaName.toUpperCase()}] ${iss}`);
    }
  }

  const fam = plan.shelter?.key?.families ?? "unknown";
  const ppl = plan.shelter?.key?.people ?? "unknown";
  const kg = plan.food?.key?.kg_total ?? "unknown";
  const days = plan.food?.key?.days ?? "unknown";

  if (lang === "ur") {
    const issueLines = issues.length
      ? issues.join("\n")
      : "- فی الحال کوئی فوری رکاوٹ درج نہیں، تاہم بیک اپ امداد کے لیے رابطہ جاری ہے۔";
    return [
      `فوری امدادی درخواست (ReliefDesk رابطہ)`,
      `موجودہ صورتحال: ${status}`,
      `متاثرہ خاندان / افراد: ${fam} خاندان (${ppl} افراد) | راشن ضرورت: ${kg} کلو (${days} دن)`,
      ``,
      `جن شعبوں میں فوری مدد درکار ہے:`,
      issueLines,
      ``,
      `برائے مہربانی مطلع کریں کہ آپ کی این جی او کن اشیاء یا رضاکاروں کے ساتھ فوری تعاون کر سکتی ہے۔ شکریہ۔`,
    ].join("\n");
  }

  const issueLines = issues.length
    ? issues.join("\n")
    : "- No active blockers flagged; requesting standby mutual-aid readiness.";

  return [
    `URGENT MUTUAL-AID & RELIEF REQUEST (ReliefDesk)`,
    `Plan Status: ${status}`,
    `Displaced Population: ${fam} families (${ppl} people) | Ration Need: ${kg} kg over ${days} days`,
    ``,
    `Open Needs & Blockers Requiring Partner NGO Support:`,
    issueLines,
    ``,
    `Please reply with available vehicles, cold-chain support, funds, or shift volunteers you can contribute.`,
  ].join("\n");
}

export default function ConnectPage({ data, lang, onNavigate }) {
  const [selectedPreset, setSelectedPreset] = useState(PARTNER_PRESETS[0].id);
  const [ngoName, setNgoName] = useState(PARTNER_PRESETS[0].name);
  const [email, setEmail] = useState(PARTNER_PRESETS[0].email);
  const [phone, setPhone] = useState(PARTNER_PRESETS[0].phone);
  const [subject, setSubject] = useState("Urgent Flood Relief Mutual-Aid Request — ReliefDesk");
  const [message, setMessage] = useState(() =>
    buildHelpMessage(data?.plan, data?.status, lang)
  );
  const [copied, setCopied] = useState(false);

  const issueCount = useMemo(() => {
    if (!data?.plan) return 0;
    return Object.values(data.plan).reduce((n, a) => n + (a.issues?.length || 0), 0);
  }, [data?.plan]);

  useEffect(() => {
    setMessage(buildHelpMessage(data?.plan, data?.status, lang));
  }, [data?.plan, data?.status, lang]);

  function applyPreset(preset) {
    setSelectedPreset(preset.id);
    setNgoName(preset.name);
    setEmail(preset.email);
    setPhone(preset.phone);
  }

  const cleanPhone = phone.replace(/[^\d]/g, "");
  const waHref = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
  const mailHref = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(message)}`;

  async function copyMsg() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="page-view">
      <Card>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
          <div>
            <h2>{lang === "ur" ? "متعلقہ این جی اوز سے رابطہ" : "NGO Mutual-Aid Connect"}</h2>
            <p className="muted" style={{ margin: 0 }}>
              Pre-drafted assistance request generated automatically from live plan bottlenecks and open coordinator issues.
            </p>
          </div>
          <Badge
            status={issueCount > 0 ? "held" : data?.plan ? "ok" : "info"}
            label={
              issueCount > 0
                ? `${issueCount} open issue(s) included`
                : data?.plan
                ? "Standby coordination"
                : "General template"
            }
          />
        </div>

        <label style={{ marginTop: "12px" }}>Select Partner NGO Network</label>
        <div className="grid-3" style={{ marginBottom: "16px" }}>
          {PARTNER_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="glass-sub"
              style={{
                textAlign: "left",
                cursor: "pointer",
                borderColor: selectedPreset === p.id ? "var(--primary)" : undefined,
                background: selectedPreset === p.id ? "var(--primary-soft)" : undefined,
              }}
              onClick={() => applyPreset(p)}
            >
              <strong style={{ display: "block", marginBottom: "4px" }}>{p.name}</strong>
              <span className="muted">{p.role}</span>
            </button>
          ))}
        </div>

        <div className="grid-3" style={{ marginBottom: "14px" }}>
          <div>
            <label htmlFor="ngo-name">Partner Organization</label>
            <input
              id="ngo-name"
              type="text"
              value={ngoName}
              onChange={(e) => setNgoName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="ngo-wa">WhatsApp Number (with country code)</label>
            <input
              id="ngo-wa"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="ngo-email">Partner Email</label>
            <input
              id="ngo-email"
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>

        <div style={{ marginBottom: "12px" }}>
          <label htmlFor="ngo-subject">Email Subject</label>
          <input
            id="ngo-subject"
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </div>

        <div style={{ marginBottom: "14px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "6px" }}>
            <label htmlFor="ngo-message" style={{ margin: 0 }}>
              Pre-typed Need / Help Message (editable)
            </label>
            <Button
              size="sm"
              onClick={() => setMessage(buildHelpMessage(data?.plan, data?.status, lang))}
            >
              Refresh from Current Plan
            </Button>
          </div>
          <textarea
            id="ngo-message"
            rows={8}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
          <a
            href={waHref}
            target="_blank"
            rel="noreferrer"
            className="btn btn-primary"
          >
            Send via WhatsApp
          </a>
          <a href={mailHref} className="btn">
            Send via Email
          </a>
          <Button onClick={copyMsg}>
            {copied ? "Copied Message!" : "Copy Message"}
          </Button>
          <Button
            onClick={() =>
              downloadBlob("ngo_help_dispatch.txt", `${ngoName}\n${subject}\n\n${message}`)
            }
          >
            Download .txt
          </Button>
          {!data?.plan && (
            <Button size="sm" onClick={() => onNavigate("input")}>
              Load Plan to Auto-Fill Issues
            </Button>
          )}
        </div>

        <div style={{ marginTop: "14px" }}>
          <Alert tone="info" title="Coordinator review:">
            Verify partner contact details before sending external WhatsApp or email dispatches.
          </Alert>
        </div>
      </Card>
    </div>
  );
}
