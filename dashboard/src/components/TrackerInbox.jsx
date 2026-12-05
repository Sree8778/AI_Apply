import { useState, useEffect, useCallback } from "react";
import { Copy as IconCopy, RefreshCw as IconRefresh } from "lucide-react";
import TrackerPipeline from "./TrackerPipeline.jsx";
import { authedFetchAsUser } from "../firebase.js";

const CATEGORIES = ["All", "Verification", "Rejection", "Interview", "Assessment", "Reminder", "Offer", "Applied", "Other"];

const CATEGORY_COLORS = {
  Verification: "#38bdf8",
  Rejection: "#f87171",
  Interview: "#4ade80",
  Assessment: "#fb923c",
  Reminder: "#a78bfa",
  Offer: "#facc15",
  Applied: "#2dd4bf",
  Other: "#94a3b8",
};

// Per-user private inbox: a stable alias address the candidate gives to
// recruiters/uses on applications instead of their real email, so replies
// (verification, rejection, interview, offer, etc.) get received and
// auto-categorized server-side (backend/app.py's /api/inbox/receive) without
// exposing their real inbox. Requires an inbound-email provider (SendGrid/
// Mailgun) to actually be configured on the backend to receive real mail --
// the alias/list UI here works regardless, and can be exercised with
// messages posted directly to that webhook for testing before it's set up.
export default function TrackerInbox({ apiBaseUrl, user, activeProfile, applications, setApplications, onAddApplication, onExportCsv }) {
  const [alias, setAlias] = useState("");
  const [aliasError, setAliasError] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeCategory, setActiveCategory] = useState("All");
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [copied, setCopied] = useState(false);
  const [trackerSubTab, setTrackerSubTab] = useState("inbox");

  const uid = user && user.uid;
  const candidateName = (activeProfile && activeProfile.personal && activeProfile.personal.name) || "";

  const loadAlias = useCallback(async () => {
    if (!uid) return;
    try {
      const res = await authedFetchAsUser(user, `${apiBaseUrl}/api/inbox/alias?userId=${encodeURIComponent(uid)}&candidateName=${encodeURIComponent(candidateName)}`);
      const data = await res.json();
      if (res.ok) {
        setAlias(data.alias || "");
        setAliasError("");
      } else {
        setAliasError(data.error || "Could not load your inbox address.");
      }
    } catch (err) {
      setAliasError("Network error loading your inbox address.");
    }
  }, [apiBaseUrl, uid, candidateName]);

  const loadMessages = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    try {
      const categoryParam = activeCategory !== "All" ? `&category=${encodeURIComponent(activeCategory)}` : "";
      const res = await authedFetchAsUser(user, `${apiBaseUrl}/api/inbox/messages?userId=${encodeURIComponent(uid)}${categoryParam}`);
      const data = await res.json();
      if (res.ok) setMessages(data.messages || []);
    } catch (err) {
      // Silent -- an empty list with no messages is a reasonable fallback
      // state, and loadAlias already surfaces the more actionable error.
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl, uid, activeCategory]);

  useEffect(() => { loadAlias(); }, [loadAlias]);
  useEffect(() => { loadMessages(); }, [loadMessages]);

  const copyAlias = () => {
    if (!alias) return;
    navigator.clipboard.writeText(alias);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const categoryCounts = messages.reduce((acc, m) => {
    acc[m.category] = (acc[m.category] || 0) + 1;
    return acc;
  }, {});

  const subTabBar = (
    <div style={{ display: "flex", gap: "4px", marginBottom: "20px" }}>
      {[{ id: "inbox", label: "Inbox" }, { id: "pipeline", label: "Pipeline" }].map((t) => (
        <button
          key={t.id}
          onClick={() => setTrackerSubTab(t.id)}
          style={{
            padding: "8px 18px",
            fontSize: "13px",
            fontWeight: "700",
            background: trackerSubTab === t.id ? "var(--primary)" : "transparent",
            color: trackerSubTab === t.id ? "#fff" : "var(--text-muted)",
            border: trackerSubTab === t.id ? "none" : "1px solid var(--border-color)",
            borderRadius: "8px",
            cursor: "pointer",
          }}
        >
          {t.label}
        </button>
      ))}
    </div>
  );

  if (trackerSubTab === "pipeline") {
    return (
      <div>
        <div className="page-header">
          <div>
            <h1 className="page-title">{"Application Tracker"}</h1>
            <div className="page-subtitle">
              {"Your recruiting pipeline, from applied to offer"}
            </div>
          </div>
        </div>
        {subTabBar}
        <TrackerPipeline
          apiBaseUrl={apiBaseUrl}
          user={user}
          applications={applications || []}
          setApplications={setApplications}
          onAddApplication={onAddApplication}
          onExportCsv={onExportCsv}
        />
      </div>
    );
  }

  if (!uid) {
    return (
      <div>
        <div className="page-header">
          <div>
            <h1 className="page-title">{"Application Tracker"}</h1>
            <div className="page-subtitle">
              {"Recruiter replies to your applications, automatically sorted"}
            </div>
          </div>
        </div>
        {subTabBar}
        <div className="glass-panel" style={{ padding: "32px", textAlign: "center", color: "var(--text-muted)" }}>
          {"Sign in (Settings → Firebase) to use the Tracker inbox."}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{"Application Tracker"}</h1>
          <div className="page-subtitle">
            {"Recruiter replies to your applications, automatically sorted"}
          </div>
        </div>
      </div>
      {subTabBar}

      <div className="glass-panel" style={{ padding: "16px 20px", marginBottom: "20px" }}>
        {aliasError ? (
          <div style={{ color: "#f87171", fontSize: "13px" }}>{aliasError}</div>
        ) : (
          <>
            <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", color: "var(--text-muted)", marginBottom: "6px" }}>
              {"Your Tracker Inbox Address"}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <code style={{ fontSize: "14px", color: "var(--primary)", background: "rgba(59,130,246,0.1)", padding: "6px 12px", borderRadius: "6px" }}>
                {alias || "Loading..."}
              </code>
              <button onClick={copyAlias} className="btn btn-secondary" style={{ padding: "6px 12px", fontSize: "12px", display: "flex", gap: "6px", alignItems: "center" }}>
                <IconCopy size={13} />
                {copied ? "Copied!" : "Copy"}
              </button>
            </div>
            <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "8px" }}>
              {"Use this address on your applications instead of your real email -- replies get received here and sorted automatically."}
            </div>
          </>
        )}
      </div>

      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px", alignItems: "center" }}>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className="btn btn-secondary"
            style={{
              padding: "6px 14px",
              fontSize: "12px",
              fontWeight: "700",
              borderRadius: "20px",
              border: activeCategory === cat ? `1px solid ${CATEGORY_COLORS[cat] || "var(--primary)"}` : "1px solid var(--border-color)",
              color: activeCategory === cat ? (CATEGORY_COLORS[cat] || "var(--primary)") : "var(--text-muted)",
              background: activeCategory === cat ? `${CATEGORY_COLORS[cat] || "var(--primary)"}22` : "transparent",
            }}
          >
            {cat}{cat !== "All" && categoryCounts[cat] ? ` (${categoryCounts[cat]})` : ""}
          </button>
        ))}
        <button onClick={loadMessages} className="btn btn-secondary" style={{ padding: "6px 12px", fontSize: "12px", display: "flex", gap: "6px", alignItems: "center", marginLeft: "auto" }}>
          <IconRefresh size={13} />
          {"Refresh"}
        </button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: "16px", alignItems: "start" }}>
        <div className="glass-panel" style={{ padding: "8px", maxHeight: "60vh", overflowY: "auto" }}>
          {loading ? (
            <div style={{ padding: "20px", textAlign: "center", color: "var(--text-muted)" }}>{"Loading..."}</div>
          ) : messages.length === 0 ? (
            <div style={{ padding: "20px", textAlign: "center", color: "var(--text-muted)" }}>
              {"No messages yet. Messages sent to your inbox address will appear here."}
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                onClick={() => setSelectedMessage(m)}
                style={{
                  padding: "12px",
                  borderRadius: "8px",
                  cursor: "pointer",
                  background: selectedMessage?.id === m.id ? "rgba(59,130,246,0.1)" : "transparent",
                  borderBottom: "1px solid var(--border-color)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                  <span style={{ fontWeight: "700", fontSize: "13px" }}>{m.from}</span>
                  <span style={{ fontSize: "10px", padding: "2px 8px", borderRadius: "10px", color: CATEGORY_COLORS[m.category] || "#94a3b8", background: `${CATEGORY_COLORS[m.category] || "#94a3b8"}22`, fontWeight: "700" }}>
                    {m.category}
                  </span>
                </div>
                <div style={{ fontSize: "12.5px", color: "var(--text-primary)", marginBottom: "2px" }}>{m.subject}</div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                  {m.receivedAt ? new Date(m.receivedAt).toLocaleString() : ""}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="glass-panel" style={{ padding: "20px", minHeight: "200px" }}>
          {selectedMessage ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px" }}>
                <div>
                  <div style={{ fontWeight: "700", fontSize: "15px" }}>{selectedMessage.subject}</div>
                  <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>{"From: " + selectedMessage.from}</div>
                </div>
                <span style={{ fontSize: "11px", padding: "3px 10px", borderRadius: "10px", color: CATEGORY_COLORS[selectedMessage.category] || "#94a3b8", background: `${CATEGORY_COLORS[selectedMessage.category] || "#94a3b8"}22`, fontWeight: "700" }}>
                  {selectedMessage.category}
                </span>
              </div>
              <div style={{ whiteSpace: "pre-wrap", fontSize: "13.5px", lineHeight: 1.6, color: "var(--text-primary)" }}>
                {selectedMessage.bodyText}
              </div>
            </>
          ) : (
            <div style={{ textAlign: "center", color: "var(--text-muted)", padding: "40px" }}>{"Select a message to read"}</div>
          )}
        </div>
      </div>
    </div>
  );
}
