import { useState, useEffect, useMemo } from "react";
import { Search as IconSearch, Plus as IconPlus, Upload as IconUpload, Download as IconDownload } from "lucide-react";
import { authedFetchAsUser } from "../firebase.js";

const STAGES = ["Applied", "Ghosted", "Interviewing", "Rejected", "Offer"];
const STAGE_COLORS = { Applied: "#38bdf8", Ghosted: "#94a3b8", Interviewing: "#4ade80", Rejected: "#f87171", Offer: "#facc15" };

// Recruiting-pipeline kanban for the `applications` array (company/title/
// status/date) -- the same array the "Add Application" modal and
// exportApplicationsCsv already use in App.jsx, just never rendered as a
// board before. `status` already carries the 5 stage values (Applied/
// Ghosted/Interviewing/Rejected/Offer), so no separate "stage" field is
// needed. Email counts are a best-effort annotation: a case-insensitive
// substring match of each application's company name against the Tracker
// inbox's existing messages, not a real link between the two data models.
export default function TrackerPipeline({ apiBaseUrl, user, applications, setApplications, onAddApplication, onExportCsv }) {
  const [emailCounts, setEmailCounts] = useState({});
  const [searchQuery, setSearchQuery] = useState("");
  const uid = user && user.uid;

  useEffect(() => {
    if (!uid) return;
    (async () => {
      try {
        const res = await authedFetchAsUser(user, `${apiBaseUrl}/api/inbox/messages?userId=${encodeURIComponent(uid)}`);
        const data = await res.json();
        const messages = data.messages || [];
        const counts = {};
        applications.forEach((app) => {
          const companyLower = (app.company || "").toLowerCase().trim();
          if (!companyLower) return;
          counts[app.id] = messages.filter((m) =>
            (m.from || "").toLowerCase().includes(companyLower) || (m.subject || "").toLowerCase().includes(companyLower)
          ).length;
        });
        setEmailCounts(counts);
      } catch (err) {
        // Silent -- email counts are a nice-to-have annotation, not core data.
      }
    })();
  }, [apiBaseUrl, uid, applications]);

  const filteredApplications = useMemo(() => {
    if (!searchQuery.trim()) return applications;
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((a) => (a.company || "").toLowerCase().includes(q) || (a.title || "").toLowerCase().includes(q));
  }, [applications, searchQuery]);

  const byStage = useMemo(() => {
    const grouped = {};
    STAGES.forEach((s) => (grouped[s] = []));
    filteredApplications.forEach((a) => {
      const stage = STAGES.includes(a.status) ? a.status : "Applied";
      grouped[stage].push(a);
    });
    return grouped;
  }, [filteredApplications]);

  const totalCount = STAGES.reduce((sum, s) => sum + byStage[s].length, 0);

  const handleImportCsv = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const lines = text.split(/\r?\n/).filter(Boolean);
      const rows = lines.slice(1); // skip header row
      const parsed = rows.map((line) => {
        const matches = line.match(/"([^"]*(?:""[^"]*)*)"/g) || [];
        const fields = matches.map((m) => m.slice(1, -1).replace(/""/g, '"'));
        const [company, title, status, date] = fields;
        return {
          id: Date.now() + Math.random(),
          company: company || "Unknown Company",
          title: title || "Unknown Title",
          status: STAGES.includes(status) ? status : "Applied",
          date: date || new Date().toISOString().split("T")[0],
        };
      });
      setApplications((prev) => [...parsed, ...prev]);
      e.target.value = "";
    };
    reader.readAsText(file);
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", gap: "12px", flexWrap: "wrap" }}>
        <div style={{ position: "relative", flex: 1, minWidth: "220px" }}>
          <IconSearch size={14} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
          <input
            className="form-control"
            placeholder="Search companies..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingLeft: "34px" }}
          />
        </div>
        <div style={{ display: "flex", gap: "8px" }}>
          <label className="btn btn-secondary" style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", margin: 0 }}>
            <IconUpload size={14} />
            {"Import CSV"}
            <input type="file" accept=".csv" onChange={handleImportCsv} style={{ display: "none" }} />
          </label>
          <button onClick={onExportCsv} className="btn btn-secondary" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <IconDownload size={14} />
            {"Export CSV"}
          </button>
          <button onClick={onAddApplication} className="btn btn-primary" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <IconPlus size={14} />
            {"Add application"}
          </button>
        </div>
      </div>

      {totalCount > 0 && (
        <div className="glass-panel" style={{ padding: "20px", marginBottom: "20px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div style={{ fontSize: "12px", color: "var(--text-muted)", width: "90px", flexShrink: 0 }}>{`Total (${totalCount})`}</div>
            <div style={{ flex: 1, display: "flex", height: "10px", borderRadius: "6px", overflow: "hidden", background: "rgba(255,255,255,0.05)" }}>
              {STAGES.map((s) => byStage[s].length > 0 && (
                <div key={s} style={{ width: `${(byStage[s].length / totalCount) * 100}%`, background: STAGE_COLORS[s] }} title={`${s}: ${byStage[s].length}`} />
              ))}
            </div>
          </div>
          <div style={{ display: "flex", gap: "16px", marginTop: "10px", fontSize: "11px", color: "var(--text-muted)", flexWrap: "wrap" }}>
            {STAGES.map((s) => (
              <span key={s} style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: STAGE_COLORS[s] }} />
                {`${s} (${byStage[s].length})`}
              </span>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "12px", alignItems: "start" }}>
        {STAGES.map((stage) => (
          <div key={stage}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: "11px",
                fontWeight: "700",
                textTransform: "uppercase",
                color: "var(--text-muted)",
                marginBottom: "8px",
                paddingBottom: "6px",
                borderBottom: `2px solid ${STAGE_COLORS[stage]}`,
              }}
            >
              <span>{stage}</span>
              <span>{byStage[stage].length}</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px", minHeight: "60px" }}>
              {byStage[stage].length === 0 ? (
                <div style={{ fontSize: "12px", color: "var(--text-muted)", padding: "8px 0" }}>{"No applications"}</div>
              ) : (
                byStage[stage].map((app) => (
                  <div key={app.id} className="glass-panel" style={{ padding: "10px 12px" }}>
                    <div style={{ fontWeight: "700", fontSize: "13px" }}>{app.company}</div>
                    <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "4px" }}>{app.title}</div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--text-muted)" }}>
                      <span>{app.date}</span>
                      {emailCounts[app.id] > 0 && <span>{`✉ ${emailCounts[app.id]} email${emailCounts[app.id] > 1 ? "s" : ""}`}</span>}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
