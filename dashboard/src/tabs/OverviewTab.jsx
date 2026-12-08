import { API_BASE_URL } from "../lib/api.js";
import { Check as IconCheck, Download as IconDownload, ExternalLink as IconExternalLink, Lock as IconLock, Mail as IconMail, Plus as IconPlus, Zap as IconZap } from "lucide-react";
import React from "react";
import { groupJobResults } from "../lib/jobs.js";

// Split out of App.jsx: its props are the App state and handlers it uses.
export default function OverviewTab({
  apiKey,
  applications,
  applicationsFilterTab,
  autoApplyQueue,
  buildQueueItemFromBoardJob,
  exportApplicationsCsv,
  handleApproveAllNeedsYou,
  handleTriggerAutoApply,
  jobResults,
  navigateToRoute,
  searchingJobs,
  setApplicationsFilterTab,
  setAutoApplyQueue,
  setReviewingApplication,
  setShowAddApplicationModal,
  setViewingProofScreenshot,
  startLiveApply,
  startLiveApplyBoard,
  submittingAutoApplyId,
}) {
  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{"Candidate Hub"}</h1>
          <div className="page-subtitle">
            {"Track your automated applications and configurations"}
          </div>
        </div>
        <a
          href={`${API_BASE_URL}/sandbox.html`}
          target="_blank"
          rel="noreferrer"
          className="btn btn-secondary"
        >
          {"Open Testing Sandbox "}
          <IconExternalLink size={14} />
        </a>
      </div>
      <div
        className="grid-container"
        style={{
          marginBottom: "40px",
        }}
      >
        <div className="glass-panel dashboard-card">
          <div className="form-label">{"Total Applications"}</div>
          <div
            style={{
              fontSize: "36px",
              fontWeight: 800,
              color: "var(--primary)",
              marginTop: "8px",
            }}
          >
            {applications.length}
          </div>
        </div>
        <div className="glass-panel dashboard-card">
          <div className="form-label">{"API Status"}</div>
          <div
            style={{
              fontSize: "20px",
              fontWeight: 700,
              color: apiKey ? "var(--success)" : "var(--error)",
              marginTop: "16px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <IconLock size={16} />
            {apiKey ? "BYOK Configured" : "Needs API Key"}
          </div>
        </div>
        <div className="glass-panel dashboard-card">
          <div className="form-label">{"Extension Pairing"}</div>
          <div
            style={{
              fontSize: "14px",
              color: "var(--text-muted)",
              marginTop: "16px",
            }}
          >
            {
              "Open Extension Popup on any page to start auto-filling. Keep this tab open to sync."
            }
          </div>
        </div>
      </div>

      {/* Condensed "Top job matches" -- the reference design's Dashboard shows a
          quick-glance slice of the same feed the Auto Apply tab
          browses in full; the exhaustive filter bar stays on that tab
          rather than being duplicated here. */}
      <div style={{ marginBottom: "24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <h3 style={{ margin: 0 }}>{"Top job matches"}</h3>
          <div style={{ display: "flex", gap: "8px" }}>
            <button onClick={() => navigateToRoute("/jobs")} className="btn btn-secondary" style={{ padding: "6px 12px", fontSize: "12px" }}>
              {"Browse jobs"}
            </button>
            {jobResults.length > 0 && (
              <button
                onClick={() => {
                  // Same fix as startLiveApplyBoard: add every job to
                  // autoApplyQueue immediately (visible in "All
                  // applications" right away, per the reference design), then
                  // run each through the real reliable pipeline.
                  const queueItems = groupJobResults(jobResults).slice(0, 5).map((g) => buildQueueItemFromBoardJob(g.primary));
                  setAutoApplyQueue((prev) => [...queueItems, ...prev]);
                  queueItems.forEach((qi) => handleTriggerAutoApply(qi));
                }}
                className="btn btn-primary"
                style={{ padding: "6px 14px", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px" }}
              >
                <IconZap size={13} />
                {`Apply to all ${Math.min(5, groupJobResults(jobResults).length)}`}
              </button>
            )}
          </div>
        </div>
        {searchingJobs && jobResults.length === 0 ? (
          <div style={{ padding: "30px", textAlign: "center", color: "var(--text-muted)" }}>{"Finding your best matches..."}</div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "14px" }}>
            {groupJobResults(jobResults).slice(0, 5).map((group, i) => {
              const D = group.primary;
              const bg = ["#fdf2d8", "#dcfce7", "#dbeafe", "#fef3c7", "#e9d5ff"][i % 5];
              return (
                <div key={group.key} className="glass-panel" style={{ padding: "16px", background: bg, display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: "150px" }}>
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                      <span style={{ fontSize: "11px", color: "rgba(15,23,42,0.6)" }}>{D.location}</span>
                      {D.matchScore && (
                        <span style={{ fontSize: "11px", fontWeight: "700", color: "rgba(15,23,42,0.75)" }}>{`${D.matchScore}% match`}</span>
                      )}
                    </div>
                    <div style={{ fontSize: "15px", fontWeight: "700", marginTop: "8px", color: "#0f172a" }}>{D.title}</div>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "12px" }}>
                    <span style={{ fontSize: "12px", fontWeight: "600", color: "rgba(15,23,42,0.7)" }}>{D.company}</span>
                    <button onClick={() => startLiveApplyBoard(D)} className="btn btn-primary" style={{ padding: "4px 12px", fontSize: "11.5px" }}>
                      {"Apply"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div
        className="glass-panel"
        style={{
          padding: "24px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderBottom: "1px solid var(--border-color)",
            paddingBottom: "12px",
            marginBottom: "16px",
          }}
        >
          <h3
            style={{
              margin: 0,
            }}
          >
            {"All applications"}
          </h3>
          <div
            style={{
              display: "flex",
              gap: "8px",
            }}
          >
            <button
              onClick={() => navigateToRoute("/tracker")}
              className="btn btn-secondary"
              style={{ padding: "6px 12px", fontSize: "12px", display: "flex", gap: "6px", alignItems: "center" }}
            >
              <IconMail size={14} />
              {" Open tracker"}
            </button>
            <button
              onClick={handleApproveAllNeedsYou}
              disabled={!autoApplyQueue.some((q) => q.status === "Needs You")}
              className="btn btn-secondary"
              style={{ padding: "6px 12px", fontSize: "12px", display: "flex", gap: "6px", alignItems: "center" }}
              title="Retries every application currently waiting on you, up to today's remaining cap"
            >
              <IconCheck size={14} />
              {" Approve all"}
            </button>
            <button
              onClick={() => setShowAddApplicationModal(!0)}
              className="btn btn-primary"
              style={{
                padding: "6px 12px",
                fontSize: "12px",
                display: "flex",
                gap: "6px",
                alignItems: "center",
              }}
            >
              <IconPlus size={14} />
              {" Add Application"}
            </button>
            <button
              onClick={exportApplicationsCsv}
              className="btn btn-secondary"
              style={{
                padding: "6px 12px",
                fontSize: "12px",
                display: "flex",
                gap: "6px",
                alignItems: "center",
              }}
            >
              <IconDownload size={14} />
              {" Export CSV"}
            </button>
          </div>
        </div>
        {(() => {
          // Attaches a display-only status that overlays "In flight"
          // for whichever item is actively submitting right now --
          // submittingAutoApplyId is transient UI state, not something
          // persisted onto the item itself.
          const withDisplayStatus = autoApplyQueue.map((item) => ({
            ...item,
            displayStatus: submittingAutoApplyId === item.id ? "In flight" : (item.status === "Needs You" ? "Needs you" : (item.status || "Ready")),
          }));
          const TABS = ["All", "Submitted", "In flight", "Needs you", "Failed", "Skipped"];
          const counts = TABS.reduce((acc, tab) => {
            acc[tab] = tab === "All" ? withDisplayStatus.length : withDisplayStatus.filter((i) => i.displayStatus === tab).length;
            return acc;
          }, {});
          const filtered = applicationsFilterTab === "All" ? withDisplayStatus : withDisplayStatus.filter((i) => i.displayStatus === applicationsFilterTab);

          return (
            <>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "16px" }}>
                {TABS.map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setApplicationsFilterTab(tab)}
                    style={{
                      padding: "6px 14px",
                      fontSize: "12px",
                      fontWeight: "700",
                      borderRadius: "20px",
                      border: applicationsFilterTab === tab ? "1px solid var(--primary)" : "1px solid var(--border-color)",
                      color: applicationsFilterTab === tab ? "var(--primary)" : "var(--text-muted)",
                      background: applicationsFilterTab === tab ? "rgba(99,102,241,0.12)" : "transparent",
                      cursor: "pointer",
                    }}
                  >
                    {`${tab} ${counts[tab]}`}
                  </button>
                ))}
              </div>
              {filtered.length === 0 ? (
                <div
                  style={{
                    padding: "20px",
                    textAlign: "center",
                    color: "var(--text-muted)",
                  }}
                >
                  {applicationsFilterTab === "All"
                    ? "No applications tracked yet. Autofill applications via the extension or manually log them above."
                    : `No applications in "${applicationsFilterTab}" right now.`}
                </div>
              ) : (
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    textAlign: "left",
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        borderBottom: "1px solid var(--border-color)",
                        color: "var(--text-muted)",
                      }}
                    >
                      <th style={{ padding: "12px" }}>{"Company"}</th>
                      <th style={{ padding: "12px" }}>{"Resume"}</th>
                      <th style={{ padding: "12px" }}>{"Status"}</th>
                      <th style={{ padding: "12px" }}>{"Applied"}</th>
                      <th style={{ padding: "12px", textAlign: "right" }}>{"Actions"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((item) => (
                      <React.Fragment key={item.id}>
                        <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                          <td style={{ padding: "12px 10px" }}>
                            <div style={{ fontWeight: "600", color: "var(--text-main)" }}>{item.company}</div>
                            <div style={{ fontSize: "11.5px", color: "var(--text-muted)" }}>{item.jobTitle}</div>
                          </td>
                          <td style={{ padding: "10px" }}>
                            <span style={{ fontSize: "11px", display: "flex", alignItems: "center", gap: "5px", color: item.resumeUsed ? "#4ade80" : "var(--text-muted)" }}>
                              <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: item.resumeUsed ? "#4ade80" : "var(--text-muted)" }} />
                              {item.resumeUsed ? "Ready" : "Pending"}
                            </span>
                          </td>
                          <td style={{ padding: "10px" }}>
                            {item.displayStatus === "Submitted" ? (
                              <span style={{ color: "#4ade80", fontSize: "12px", display: "flex", alignItems: "center", gap: "4px" }}>{"● Submitted"}</span>
                            ) : item.displayStatus === "In flight" ? (
                              <span style={{ color: "#38bdf8", fontSize: "12px", display: "flex", alignItems: "center", gap: "4px" }}>{"● In flight"}</span>
                            ) : item.displayStatus === "Needs you" ? (
                              <span style={{ color: "#fb923c", fontSize: "12px", display: "flex", alignItems: "center", gap: "4px" }}>{"● Needs you"}</span>
                            ) : item.displayStatus === "Failed" ? (
                              <span style={{ color: "#f87171", fontSize: "12px", display: "flex", alignItems: "center", gap: "4px" }}>{"● Failed"}</span>
                            ) : item.displayStatus === "Skipped" ? (
                              <span style={{ color: "var(--text-muted)", fontSize: "12px", display: "flex", alignItems: "center", gap: "4px" }}>{"● Skipped"}</span>
                            ) : (
                              <span style={{ color: "#fde047", fontSize: "12px" }}>{"● Ready to Apply"}</span>
                            )}
                          </td>
                          <td style={{ padding: "10px", fontSize: "12px", color: "var(--text-muted)" }}>
                            {item.submittedAt || "—"}
                          </td>
                          <td style={{ padding: "10px", textAlign: "right" }}>
                            <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end", alignItems: "center" }}>
                              {item.status === "Submitted" && (
                                <button
                                  onClick={() => setReviewingApplication(item)}
                                  className="btn btn-secondary"
                                  style={{ padding: "6px 12px", fontSize: "11.5px", border: "1px solid #a78bfa", color: "#a78bfa", background: "rgba(167,139,250,0.15)", fontWeight: "700" }}
                                >
                                  {" Review"}
                                </button>
                              )}
                              {(item.status === "Submitted" || item.proofScreenshot) && (
                                <button
                                  onClick={() => setViewingProofScreenshot(item)}
                                  className="btn btn-secondary"
                                  style={{ padding: "6px 12px", fontSize: "11.5px", border: "1px solid #38bdf8", color: "#38bdf8", background: "rgba(56,189,248,0.2)", fontWeight: "700" }}
                                >
                                  {" View Proof"}
                                </button>
                              )}
                              {item.status !== "Submitted" && item.status !== "Skipped" && (
                                <button
                                  onClick={() => setAutoApplyQueue((prev) => prev.map((q) => q.id === item.id ? { ...q, status: "Skipped" } : q))}
                                  className="btn btn-secondary"
                                  style={{ padding: "6px 12px", fontSize: "11.5px" }}
                                >
                                  {"Skip"}
                                </button>
                              )}
                              <a
                                href={item.url}
                                target="_blank"
                                rel="noreferrer"
                                className="btn btn-secondary"
                                style={{ padding: "6px 12px", fontSize: "11.5px" }}
                              >
                                {"View Job"}
                              </a>
                              <button
                                onClick={() => startLiveApply(item)}
                                className="btn btn-primary"
                                style={{ padding: "6px 14px", fontSize: "11.5px", background: "linear-gradient(135deg, #10b981 0%, #059669 100%)", fontWeight: "700" }}
                              >
                                {"⚡ Apply"}
                              </button>
                            </div>
                          </td>
                        </tr>
                        {item.proofScreenshot ? (
                          <tr style={{ background: "rgba(2, 6, 23, 0.6)", borderBottom: "1px solid rgba(56,189,248,0.2)" }}>
                            <td colSpan={5} style={{ padding: "12px 16px" }}>
                              <div style={{ display: "flex", gap: "16px", alignItems: "center", justifyContent: "space-between" }}>
                                <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                                  <span style={{ fontSize: "12px", fontWeight: "700", color: "#38bdf8" }}>{"📷 Verification Proof Screenshot:"}</span>
                                  <span style={{ fontSize: "11.5px", color: "#94a3b8" }}>{"Candidate: " + (item.resumeUsed || "Active Resume Profile")}</span>
                                </div>
                                <button onClick={() => setViewingProofScreenshot(item)} className="btn btn-secondary" style={{ padding: "4px 10px", fontSize: "11px", color: "#38bdf8" }}>
                                  {"🔍 Expand Fullscreen"}
                                </button>
                              </div>
                              <div style={{ marginTop: "10px", borderRadius: "8px", overflow: "hidden", border: "1px solid rgba(255,255,255,0.1)", maxHeight: "200px" }}>
                                <img
                                  src={item.proofScreenshot}
                                  alt="Inline Proof"
                                  style={{ width: "100%", height: "auto", maxHeight: "200px", objectFit: "cover", objectPosition: "top", display: "block", cursor: "pointer" }}
                                  onClick={() => setViewingProofScreenshot(item)}
                                />
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          );
        })()}
      </div>
    </div>
  );
}
