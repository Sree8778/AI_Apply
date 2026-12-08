import { Globe as IconGlobe, Lock as IconLock } from "lucide-react";
import { toast } from "sonner";

// Split out of App.jsx: its props are the App state and handlers it uses.
export default function SettingsTab({
  aiProvider,
  apiKey,
  apiKeyVerified,
  automationMode,
  cloudSyncing,
  handleVerifyApiKey,
  handleVerifyHfApiKey,
  hfApiKey,
  hfKeyVerified,
  setAiProvider,
  setApiKey,
  setApiKeyVerified,
  setAutomationMode,
  setHfApiKey,
  setHfKeyVerified,
  user,
  verifyingApiKey,
  verifyingHfKey,
}) {
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{"AI Settings (BYOK)"}</h1>
          <div className="page-subtitle">
            {"Manage Gemini & Hugging Face API keys for intelligent ATS scoring & resume tailoring"}
          </div>
        </div>
      </div>
      <div className="glass-panel" style={{ padding: "32px" }}>
        <div
          style={{
            display: "flex",
            gap: "16px",
            alignItems: "flex-start",
            background: "rgba(56, 189, 248, 0.05)",
            border: "1px solid rgba(56, 189, 248, 0.1)",
            padding: "16px",
            borderRadius: "8px",
            marginBottom: "24px",
          }}
        >
          <IconLock style={{ color: "var(--primary)", flexShrink: 0, marginTop: "2px" }} />
          <div>
            <div style={{ fontSize: "14px", fontWeight: 600, color: "var(--text-main)" }}>
              {"Bring Your Own Key (BYOK)"}
            </div>
            <div style={{ fontSize: "13px", color: "var(--text-muted)", marginTop: "4px", lineHeight: "1.4" }}>
              {"Your API keys are stored purely in your browser's local storage and are never sent to external servers other than directly to the AI APIs during query resolutions."}
            </div>
          </div>
        </div>

        {/* AI Model Provider Selector */}
        <div className="form-group" style={{ marginBottom: "24px" }}>
          <label className="form-label">{"Active AI Intelligence Engine"}</label>
          <select
            className="form-control"
            value={aiProvider}
            onChange={(e) => {
              setAiProvider(e.target.value);
              localStorage.setItem("ai_apply_ai_provider", e.target.value);
              toast.success(`Active AI Provider set to ${e.target.value === 'huggingface' ? 'Hugging Face Inference API' : 'Google Gemini API'}`);
            }}
          >
            <option value="gemini">✨ Google Gemini 2.5/3.5 Flash API</option>
            <option value="huggingface">🤗 Hugging Face Serverless API (Llama 3.2 & Mistral 7B)</option>
            <option value="hybrid">⚡ Hybrid Auto-Fallback (Gemini + Hugging Face)</option>
          </select>
        </div>

        {/* Hugging Face API Token Input */}
        <div className="form-group" style={{ marginBottom: "24px" }}>
          <label className="form-label">{"Hugging Face API Token (HF Token)"}</label>
          <div style={{ display: "flex", gap: "12px" }}>
            <input
              type="password"
              className="form-control"
              placeholder="Enter your Hugging Face User Access Token (hf_...)"
              value={hfApiKey}
              onChange={(e) => {
                setHfApiKey(e.target.value);
                localStorage.setItem("ai_apply_hf_api_key", e.target.value);
                setHfKeyVerified(false);
              }}
            />
            <button
              onClick={handleVerifyHfApiKey}
              className="btn btn-secondary"
              disabled={!hfApiKey || verifyingHfKey}
              style={{ whiteSpace: "nowrap" }}
            >
              {verifyingHfKey ? "Verifying Token..." : "Verify HF Token"}
            </button>
          </div>
          {hfKeyVerified && (
            <div style={{ color: "var(--success)", fontSize: "12px", marginTop: "6px", fontWeight: 500 }}>
              {"✔ Hugging Face API Token is valid and ready for Llama 3 & Mistral inference!"}
            </div>
          )}
        </div>

        {/* Gemini API Key Input */}
        <div className="form-group" style={{ marginBottom: "24px" }}>
          <label className="form-label">{"Gemini API Key"}</label>
          <div style={{ display: "flex", gap: "12px" }}>
            <input
              type="password"
              className="form-control"
              placeholder="Enter your Gemini API key (AIzaSy...)"
              value={apiKey}
              onChange={(D) => {
                setApiKey(D.target.value);
                setApiKeyVerified(false);
              }}
            />
            <button
              onClick={handleVerifyApiKey}
              className="btn btn-secondary"
              disabled={!apiKey || verifyingApiKey}
              style={{ whiteSpace: "nowrap" }}
            >
              {verifyingApiKey ? "Verifying..." : "Verify Connection"}
            </button>
          </div>
          {apiKeyVerified && (
            <div style={{ color: "var(--success)", fontSize: "12px", marginTop: "6px", fontWeight: 500 }}>
              {"✔ API Key is valid and successfully connected to the Gemini API!"}
            </div>
          )}
        </div>
        <div
          className="form-group"
          style={{
            marginTop: "24px",
          }}
        >
          <label className="form-label">
            {"Default Automation Mode"}
          </label>
          <select
            className="form-control"
            value={automationMode}
            onChange={(D) => setAutomationMode(D.target.value)}
            style={{
              maxWidth: "400px",
              cursor: "pointer",
            }}
          >
            <option value="manual">
              {"Manual (Basic contact details + Resume only)"}
            </option>
            <option value="hybrid">
              {
                "Hybrid (Autofill everything, manual review before submit)"
              }
            </option>
            <option value="auto">
              {"Auto (Full auto-fill & auto-submit)"}
            </option>
          </select>
          <div
            style={{
              color: "var(--text-muted)",
              fontSize: "12px",
              marginTop: "6px",
              lineHeight: "1.4",
            }}
          >
            {
              "Choose how automated your job applications should be. This preference synchronizes automatically with your Chrome Extension popup settings."
            }
          </div>
        </div>
        <div
          className="form-group"
          style={{
            marginTop: "32px",
            paddingTop: "24px",
            borderTop: "1px solid var(--border-color)",
          }}
        >
          <label
            className="form-label"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <IconGlobe size={14} />
            {" Cloud Sync"}
          </label>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 14px",
              borderRadius: "8px",
              background: "rgba(34,197,94,0.08)",
              border: "1px solid rgba(34,197,94,0.2)",
            }}
          >
            <span
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                background: "var(--success)",
                flexShrink: 0,
              }}
            />
            <span style={{ fontSize: "13px", color: "var(--text-primary)", fontWeight: "600" }}>
              {user ? "Connected" : "Sign in to enable sync"}
            </span>
          </div>
          <div
            style={{
              color: "var(--text-muted)",
              fontSize: "12px",
              marginTop: "6px",
              lineHeight: "1.4",
            }}
          >
            {cloudSyncing ? (
              <span
                style={{
                  color: "var(--success)",
                  fontWeight: "bold",
                }}
              >
                {"⚡ Synchronizing updates to cloud Firestore..."}
              </span>
            ) : (
              <span>
                {
                  "Your candidate profiles, applications log, and active configurations sync automatically across your devices once you're signed in."
                }
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
