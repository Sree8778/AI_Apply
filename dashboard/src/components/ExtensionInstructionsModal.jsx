import { CheckCircle2 as IconCheckCircle, Puzzle as IconPuzzle, RefreshCw as IconRefresh, X as IconX } from "lucide-react";
import { useExtensionStatus } from "../useExtensionStatus.js";

// Wired to the "Extension Instructions" button in the Tailoring Workspace,
// which previously called setShowExtensionModal(true) with no modal ever
// rendered for it -- a dead button. Shares its live-detection logic with
// OnboardingWizard's ExtensionConnectStep (both watch the DOM marker
// extension/content.js sets on load).
export default function ExtensionInstructionsModal({ onClose }) {
  const { status, recheck } = useExtensionStatus();

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "20px" }}>
      <div style={{ background: "#fff", borderRadius: "12px", padding: "28px", width: "520px", maxWidth: "100%", maxHeight: "85vh", overflowY: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.3)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "20px" }}>{"🧩"}</span>
            <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>{"Browser Extension"}</h2>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", cursor: "pointer", color: "#94a3b8", padding: "4px" }}>
            <IconX size={18} />
          </button>
        </div>
        <p style={{ color: "#64748b", fontSize: "13px", marginBottom: "18px", lineHeight: 1.5 }}>
          {"The extension is what actually fills forms on job sites. This dashboard only prepares your profile and applications -- autofill itself happens in the extension."}
        </p>

        <div
          style={{
            border: `1px solid ${status === "installed" ? "#22c55e" : "#e2e8f0"}`,
            borderRadius: "10px",
            padding: "18px",
            display: "flex",
            alignItems: "center",
            gap: "14px",
            background: status === "installed" ? "#ecfdf5" : "#f8fafc",
            marginBottom: "20px",
          }}
        >
          {status === "installed" ? <IconCheckCircle size={24} color="#22c55e" /> : <IconPuzzle size={24} color="#94a3b8" />}
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: "14px", color: "#0f172a" }}>
              {status === "checking" && "Checking for the extension..."}
              {status === "installed" && "Extension connected"}
              {status === "not-installed" && "Extension not detected on this tab"}
            </div>
            <div style={{ fontSize: "12px", color: "#64748b", marginTop: "3px" }}>
              {status === "installed"
                ? "You're ready to autofill real applications."
                : "If you just installed it, reload this page -- extensions only activate on tabs opened after install."}
            </div>
          </div>
          {status === "not-installed" && (
            <button onClick={recheck} className="btn btn-secondary" style={{ display: "flex", alignItems: "center", gap: "6px", padding: "7px 12px", fontSize: "12px" }}>
              <IconRefresh size={12} />
              {"Recheck"}
            </button>
          )}
        </div>

        <div style={{ fontSize: "12px", fontWeight: 700, color: "#334155", textTransform: "uppercase", letterSpacing: "0.4px", marginBottom: "8px" }}>
          {"Don't have it installed yet?"}
        </div>
        <ol style={{ fontSize: "13px", color: "#334155", lineHeight: 1.8, paddingLeft: "20px", margin: 0 }}>
          <li>{"Get the extension package from your team (it's not on the Chrome Web Store yet)."}</li>
          <li>{"Open chrome://extensions in a new tab."}</li>
          <li>{"Turn on Developer mode (top right)."}</li>
          <li>{'Click "Load unpacked" and select the extension folder.'}</li>
          <li>{"Come back to this tab and click Recheck above."}</li>
        </ol>

        <button onClick={onClose} className="btn btn-primary" style={{ marginTop: "22px", width: "100%", padding: "11px" }}>
          {"Done"}
        </button>
      </div>
    </div>
  );
}
