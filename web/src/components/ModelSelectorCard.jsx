import { useState } from "react";
import { Alert, Badge, Button, Card } from "./ui.jsx";

const MODEL_OPTIONS = [
  { id: "openai/gpt-oss-20b", label: "openai/gpt-oss-20b (Default · Groq Active)" },
  { id: "llama-3.1-8b-instant", label: "llama-3.1-8b-instant (Groq)" },
  { id: "llama-3.3-70b-versatile", label: "llama-3.3-70b-versatile (Groq)" },
  { id: "qwen/qwen3-32b", label: "qwen/qwen3-32b (Groq)" },
  { id: "gpt-4o-mini", label: "gpt-4o-mini (OpenAI)" },
  { id: "custom", label: "Custom Model / Endpoint" },
];

export default function ModelSelectorCard({ activeBackendModel, title }) {
  const defaultModel = activeBackendModel || "openai/gpt-oss-20b";
  const [selected, setSelected] = useState(defaultModel);
  const [customName, setCustomName] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");

  const isDefault = selected === defaultModel;

  function handleSave(e) {
    e.preventDefault();
    const chosen = selected === "custom" ? customName.trim() || "custom-model" : selected;
    if (!isDefault && !apiKey.trim()) {
      setSavedNotice("Please enter an API key in the frontend field to preview this model.");
      return;
    }
    setSavedNotice(
      isDefault
        ? `Active default model confirmed: ${defaultModel}`
        : `Frontend preview saved for "${chosen}" (key stored in browser memory only; backend trace remains on ${defaultModel}).`
    );
  }

  return (
    <Card>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
        <h3 style={{ margin: 0 }}>{title || "AI Reader Model Selector (UI Preview)"}</h3>
        <Badge status={isDefault ? "ok" : "sim"} label={isDefault ? "Active Default" : "UI Preview"} />
      </div>
      <p className="muted">
        Default reader model is <code>{defaultModel}</code>. Switching models here prompts for a
        frontend API key as a preview control without modifying server credentials or trace integrity.
      </p>

      <form onSubmit={handleSave} style={{ marginTop: "10px" }}>
        <div className="grid-2" style={{ alignItems: "end" }}>
          <div>
            <label htmlFor="model-select">Select AI Language Model</label>
            <select
              id="model-select"
              className="glass-select"
              value={selected}
              onChange={(e) => {
                setSelected(e.target.value);
                setSavedNotice("");
              }}
            >
              {MODEL_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {selected === "custom" && (
            <div>
              <label htmlFor="custom-model-name">Custom Model ID</label>
              <input
                id="custom-model-name"
                type="text"
                placeholder="e.g. provider/model-name"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
              />
            </div>
          )}
        </div>

        {!isDefault && (
          <div style={{ marginTop: "12px" }}>
            <label htmlFor="frontend-api-key">Frontend API Key (required to switch model)</label>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <input
                id="frontend-api-key"
                type={showKey ? "text" : "password"}
                placeholder="Paste provider API key (e.g. gsk_... or sk-...)"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                style={{ flex: "1 1 240px" }}
              />
              <Button size="sm" onClick={() => setShowKey((s) => !s)}>
                {showKey ? "Hide Key" : "Show Key"}
              </Button>
            </div>
          </div>
        )}

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "12px", alignItems: "center" }}>
          <Button type="submit" variant="primary" size="sm">
            {isDefault ? "Use Active Default" : "Save Preview Model"}
          </Button>
          {!isDefault && (
            <Button
              size="sm"
              onClick={() => {
                setSelected(defaultModel);
                setApiKey("");
                setSavedNotice("");
              }}
            >
              Revert to {defaultModel}
            </Button>
          )}
        </div>
      </form>

      {savedNotice && (
        <div style={{ marginTop: "12px" }}>
          <Alert tone={isDefault ? "ok" : "info"}>{savedNotice}</Alert>
        </div>
      )}
    </Card>
  );
}
