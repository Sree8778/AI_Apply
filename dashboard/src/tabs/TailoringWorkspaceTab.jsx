import { FileText as IconFileText, Sparkles as IconSparkles, Zap as IconZap } from "lucide-react";
import ProfileEditor from "../components/ProfileEditor.jsx";
import React from "react";
import { buildLatexResumeSource } from "../lib/latexResume.js";
import { buildQueueItemFromUrl } from "../lib/jobs.js";
import { getSkillsList } from "../lib/resumeData.js";
import { renderVisualResumeSheet } from "../lib/resumeSheet.jsx";
import { toast } from "sonner";

// Split out of App.jsx: its props are the App state and handlers it uses.
export default function TailoringWorkspaceTab({
  activeProfile,
  activeProfileId,
  analyzingAts,
  atsScoreData,
  autoApplyLogs,
  autoApplyMode,
  autoApplyQueue,
  handleAnalyzeAtsScore,
  handleDownloadPdf,
  handleEnhanceSection,
  handleGenerateTailoredResume,
  handleParsePdfUpload,
  parsingResume,
  profiles,
  setActiveProfileId,
  setAutoApplyMode,
  setAutoApplyQueue,
  setProfiles,
  setReviewingApplication,
  setShowExtensionModal,
  setShowLatexSource,
  setTailoringWorkspaceMode,
  setTargetJdText,
  setViewingProofScreenshot,
  setWatchLiveWindow,
  showLatexSource,
  tailoringResume,
  tailoringWorkspaceMode,
  targetJdText,
  triggerSyncToast,
  watchLiveWindow,
}) {
  return (
    <div>
      <div className="page-header" style={{ marginBottom: "24px" }}>
        <div>
          <h1 className="page-title">{"Tailoring Workspace"}</h1>
          <div className="page-subtitle">
            {"Choose to build a fresh resume or tailor an existing resume for a specific Job Description"}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {tailoringWorkspaceMode !== "select" && (
            <button
              onClick={() => setTailoringWorkspaceMode("select")}
              className="btn btn-secondary"
              style={{ fontSize: '12px', padding: '6px 14px' }}
            >
              {"← Back to Workspace Options"}
            </button>
          )}
          <div className="glass-panel" style={{ display: "flex", gap: "4px", padding: "4px", background: "rgba(255,255,255,0.02)", borderRadius: "8px" }}>
            <button
              onClick={() => setTailoringWorkspaceMode("fresh")}
              className={`btn ${tailoringWorkspaceMode === "fresh" ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "6px 14px", fontSize: "12px", border: "none" }}
            >
              {"📁 Option A: Fresh Resume"}
            </button>
            <button
              onClick={() => setTailoringWorkspaceMode("jd")}
              className={`btn ${tailoringWorkspaceMode === "jd" ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "6px 14px", fontSize: "12px", border: "none" }}
            >
              {"🎯 Option B: Tailor for JD"}
            </button>
            <button
              onClick={() => setTailoringWorkspaceMode("auto_apply")}
              className={`btn ${tailoringWorkspaceMode === "auto_apply" ? "btn-primary" : "btn-secondary"}`}
              style={{ padding: "6px 14px", fontSize: "12px", border: "none" }}
            >
              {"⚡ Option C: Auto-Apply Agent"}
            </button>
            <button
              onClick={() => setShowExtensionModal(true)}
              className="btn btn-secondary"
              style={{ padding: "6px 14px", fontSize: "12px", border: "1px solid rgba(168, 85, 247, 0.4)", color: "#c084fc", background: "rgba(168, 85, 247, 0.1)" }}
            >
              {"🧩 Extension Instructions"}
            </button>
          </div>
        </div>
      </div>

      {/* 1. SELECTION LANDING MODE */}
      {tailoringWorkspaceMode === "select" && (
        <div style={{ padding: '20px 0' }}>
          <div style={{ textAlign: 'center', marginBottom: '36px' }}>
            <h2 style={{ fontSize: '24px', fontWeight: '800', color: 'white', margin: '0 0 8px 0' }}>
              Select Your Resume Objective
            </h2>
            <p style={{ color: 'var(--text-muted)', fontSize: '14px', maxWidth: '600px', margin: '0 auto' }}>
              Create a general baseline profile from scratch or optimize your resume for a target job listing.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '20px', maxWidth: '1200px', margin: '0 auto' }}>
            {/* Option A Card */}
            <div className="glass-panel" style={{
              padding: '32px',
              borderRadius: '16px',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.05) 0%, rgba(15, 23, 42, 0.7) 100%)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between'
            }}>
              <div>
                <div style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', padding: '12px', borderRadius: '12px', width: 'fit-content', marginBottom: '16px' }}>
                  <IconFileText size={28} />
                </div>
                <h3 style={{ fontSize: '20px', fontWeight: '700', color: 'white', margin: '0 0 10px 0' }}>
                  Option A: Build a Fresh Resume
                </h3>
                <p style={{ fontSize: '13.5px', color: '#94a3b8', lineHeight: '1.6', marginBottom: '20px' }}>
                  Build a new professional baseline resume. Import an existing resume file or fill in details manually.
                </p>
                <ul style={{ paddingLeft: '18px', color: '#cbd5e1', fontSize: '13px', lineHeight: '1.8', marginBottom: '28px' }}>
                  <li>Upload PDF / DOCX file with instant AI extraction</li>
                  <li>Fill personal info, work history, projects, skills & education</li>
                  <li>Section-by-section multi-version AI Enhancement</li>
                </ul>
              </div>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <label className="btn btn-primary" style={{ flex: 1, justifyContent: 'center', cursor: 'pointer', padding: '12px', fontSize: '13px' }}>
                  <input type="file" accept=".pdf,.docx" onChange={handleParsePdfUpload} style={{ display: 'none' }} />
                  📁 Upload Resume File
                </label>
                <button onClick={() => setTailoringWorkspaceMode("fresh")} className="btn btn-secondary" style={{ flex: 1, justifyContent: 'center', padding: '12px', fontSize: '13px' }}>
                  ✍️ Manual Entry
                </button>
              </div>
            </div>

            {/* Option B Card */}
            <div className="glass-panel" style={{
              padding: '32px',
              borderRadius: '16px',
              border: '1px solid rgba(168, 85, 247, 0.3)',
              background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.05) 0%, rgba(15, 23, 42, 0.7) 100%)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between'
            }}>
              <div>
                <div style={{ background: 'rgba(168, 85, 247, 0.15)', color: '#c084fc', padding: '12px', borderRadius: '12px', width: 'fit-content', marginBottom: '16px' }}>
                  <IconSparkles size={28} />
                </div>
                <h3 style={{ fontSize: '20px', fontWeight: '700', color: 'white', margin: '0 0 10px 0' }}>
                  Option B: Tailor Resume for JD
                </h3>
                <p style={{ fontSize: '13.5px', color: '#94a3b8', lineHeight: '1.6', marginBottom: '20px' }}>
                  Optimize an existing resume specifically for a target Job Description to maximize ATS match score.
                </p>
                <ul style={{ paddingLeft: '18px', color: '#cbd5e1', fontSize: '13px', lineHeight: '1.8', marginBottom: '28px' }}>
                  <li>Paste Job Description & select candidate profile</li>
                  <li>Split-screen editor with section-by-section AI rewrites</li>
                  <li>Raw LaTeX code viewer, `.tex` export, & PDF download</li>
                </ul>
              </div>
              <button
                onClick={() => setTailoringWorkspaceMode("jd")}
                className="btn btn-primary"
                style={{ width: '100%', justifyContent: 'center', padding: '12px', fontSize: '13.5px', background: 'linear-gradient(135deg, #7c3aed 0%, #3b82f6 100%)' }}
              >
                🎯 Start JD Tailoring Workspace
              </button>
            </div>

            {/* Option C Card */}
            <div className="glass-panel" style={{
              padding: '32px',
              borderRadius: '16px',
              border: '1px solid rgba(34, 197, 94, 0.3)',
              background: 'linear-gradient(135deg, rgba(34, 197, 94, 0.05) 0%, rgba(15, 23, 42, 0.7) 100%)',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between'
            }}>
              <div>
                <div style={{ background: 'rgba(34, 197, 94, 0.15)', color: '#4ade80', padding: '12px', borderRadius: '12px', width: 'fit-content', marginBottom: '16px' }}>
                  <IconZap size={28} />
                </div>
                <h3 style={{ fontSize: '20px', fontWeight: '700', color: 'white', margin: '0 0 10px 0' }}>
                  Option C: Auto-Apply Agent
                </h3>
                <p style={{ fontSize: '13.5px', color: '#94a3b8', lineHeight: '1.6', marginBottom: '20px' }}>
                  Autonomous multi-ATS form submission suite.
                </p>
                <ul style={{ paddingLeft: '18px', color: '#cbd5e1', fontSize: '13px', lineHeight: '1.8', marginBottom: '28px' }}>
                  <li>Headless Playwright for Workday, Workable, Greenhouse & Lever</li>
                  <li>Automated PDF resume attachment & custom Q&A solver</li>
                  <li>Interactive application queue & live execution logs</li>
                </ul>
              </div>
              <button
                onClick={() => setTailoringWorkspaceMode("auto_apply")}
                className="btn btn-primary"
                style={{ width: '100%', justifyContent: 'center', padding: '12px', fontSize: '13.5px', background: 'linear-gradient(135deg, #16a34a 0%, #0d9488 100%)' }}
              >
                ⚡ Launch Auto-Apply Suite
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. OPTION A: FRESH RESUME BUILDER MODE */}
      {tailoringWorkspaceMode === "fresh" && (
        <div>
          <div className="glass-panel" style={{ padding: "16px", marginBottom: "24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: "700" }}>{"Option A: Fresh Resume Builder"}</h3>
              <p style={{ margin: "4px 0 0 0", fontSize: "13px", color: "var(--text-muted)" }}>
                {"Upload a resume file to auto-fill or enter your credentials directly below."}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <label className="btn btn-primary" style={{ display: "inline-flex", cursor: "pointer", padding: "8px 16px", fontSize: "12px" }}>
                <input type="file" accept=".pdf,.docx" onChange={handleParsePdfUpload} style={{ display: "none" }} />
                {parsingResume ? "Parsing File..." : "📁 Upload Resume File"}
              </label>
              <button
                onClick={() => {
                  localStorage.setItem("ai_apply_profiles", JSON.stringify(profiles));
                  localStorage.setItem("ai_apply_profile", JSON.stringify(activeProfile));
                  triggerSyncToast();
                }}
                className="btn btn-secondary"
                style={{ padding: "8px 16px", fontSize: "12px" }}
              >
                {"💾 Save Resume Profile"}
              </button>
            </div>
          </div>

          <div className="grid-container" style={{ gridTemplateColumns: "1.2fr 1fr", gap: "24px", alignItems: "start" }}>
            <div>
              <ProfileEditor
                profile={activeProfile || {}}
                onEnhanceSection={handleEnhanceSection}
                onProfileUpdate={(updatedData) => {
                  setProfiles((prev) =>
                    prev.map((p) => {
                      if (p.id === activeProfileId) {
                        const resumes = p.resumes || [];
                        const activeResId = p.activeResumeId || "default_resume";
                        const updatedResumes = resumes.map((r) => r.id === activeResId ? { ...r, ...updatedData } : r);
                        return { ...p, ...updatedData, resumes: updatedResumes };
                      }
                      return p;
                    })
                  );
                }}
              />
            </div>

            {/* Right Pane Document / LaTeX Studio */}
            <div>
              <div className="glass-panel" style={{ padding: "16px", marginBottom: "16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ fontSize: "13px", fontWeight: "700" }}>Document Output & LaTeX</div>
                <div style={{ display: "flex", gap: "6px" }}>
                  <button
                    onClick={() => setShowLatexSource(false)}
                    className={`btn ${!showLatexSource ? "btn-primary" : "btn-secondary"}`}
                    style={{ padding: "4px 10px", fontSize: "11px" }}
                  >
                    {"📄 Visual Preview"}
                  </button>
                  <button
                    onClick={() => setShowLatexSource(true)}
                    className={`btn ${showLatexSource ? "btn-primary" : "btn-secondary"}`}
                    style={{ padding: "4px 10px", fontSize: "11px" }}
                  >
                    {"💻 Raw LaTeX (.tex)"}
                  </button>
                </div>
              </div>

              {!showLatexSource ? (renderVisualResumeSheet(activeProfile)) : (
                <div className="glass-panel" style={{ padding: "16px" }}>
                  <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "8px" }}>Raw LaTeX Source Code (`.tex`):</div>
                  <textarea
                    className="form-control"
                    readOnly
                    style={{ minHeight: "450px", fontFamily: "monospace", fontSize: "12px", background: "#020617", color: "#38bdf8", lineHeight: "1.4" }}
                    value={buildLatexResumeSource(activeProfile)}
                  />
                </div>
              )}

              <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
                <button
                  onClick={() => {
                    const blob = new Blob([buildLatexResumeSource(activeProfile)], { type: "text/plain;charset=utf-8" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `${(activeProfile?.personal?.name || "resume").toLowerCase().replace(/\s+/g, "_")}.tex`;
                    a.click();
                  }}
                  className="btn btn-secondary"
                  style={{ flex: 1, justifyContent: "center", fontSize: "12px" }}
                >
                  📥 Download .tex
                </button>
                <button
                  onClick={() => handleDownloadPdf()}
                  className="btn btn-primary"
                  style={{ flex: 1, justifyContent: "center", fontSize: "12px" }}
                >
                  📥 Download PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. OPTION B: JD RESUME TAILORING WORKSPACE MODE */}
                  {/* 4. OPTION C: AUTO-APPLY AGENT WORKSPACE */}
      {tailoringWorkspaceMode === "auto_apply" && (
        <div>
          <div className="glass-panel" style={{ padding: "20px", marginBottom: "24px", borderLeft: "4px solid #22c55e" }}>
            <div style={{ display: "flex", gap: "10px", marginBottom: "16px" }}>
              <input
                type="url"
                className="form-control"
                placeholder="Enter custom Job URL to add to Auto-Apply Queue (e.g. Greenhouse / Lever / Workday / Workable link)..."
                style={{ fontSize: "12px" }}
                id="customAutoApplyUrlInput"
              />
              <button
                type="button"
                onClick={() => {
                  const inputEl = document.getElementById("customAutoApplyUrlInput");
                  const val = inputEl ? inputEl.value.trim() : "";
                  if (!val) { toast.error("Please enter a valid job URL."); return; }
                  const newItem = buildQueueItemFromUrl(val);
                  setAutoApplyQueue((prev) => [newItem, ...prev]);
                  toast.success(`✓ Added ${newItem.ats} job link to Auto-Apply Queue!`);
                  if (inputEl) inputEl.value = "";
                }}
                className="btn btn-secondary"
                style={{ whiteSpace: "nowrap", fontSize: "12px", padding: "6px 14px" }}
              >
                {"➕ Add URL to Queue"}
              </button>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "16px", fontWeight: "700" }}>{"⚡ Autonomous Auto-Apply Agent Suite"}</h3>
                <p style={{ margin: "4px 0 0 0", fontSize: "13px", color: "var(--text-muted)" }}>
                  {"Configure your automation strategy and trigger hands-free submissions across Greenhouse, Lever, Workday, Workable, and Ashby."}
                </p>
              </div>
              <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                <label style={{ fontSize: "12px", color: "var(--text-muted)" }}>Automation Mode:</label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "#38bdf8", cursor: "pointer", background: "rgba(56,189,248,0.1)", padding: "4px 10px", borderRadius: "6px", border: "1px solid rgba(56,189,248,0.3)" }}>
                  <input
                    type="checkbox"
                    checked={watchLiveWindow}
                    onChange={(e) => setWatchLiveWindow(e.target.checked)}
                  />
                  {"🖥️ Watch Live Window"}
                </label>
                <select
                  value={autoApplyMode}
                  onChange={(e) => setAutoApplyMode(e.target.value)}
                  className="form-control"
                  style={{ fontSize: "12px", width: "160px" }}
                >
                  <option value="live">{"🖥️ Watch Live (On-Screen Window)"}</option>
                  <option value="hybrid">{"Hybrid (AI Review)"}</option>
                  <option value="auto">{"Auto-Pilot (Instant)"}</option>
                  <option value="manual">{"Manual Test"}</option>
                </select>
              </div>
            </div>

            {/* Application Queue Table */}
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px", textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.1)", color: "var(--text-muted)" }}>
                    <th style={{ padding: "10px" }}>{"Target Role & Company"}</th>
                    <th style={{ padding: "10px" }}>{"ATS Engine"}</th>
                    <th style={{ padding: "10px" }}>{"Fit Score"}</th>
                    <th style={{ padding: "10px" }}>{"Status"}</th>
                    <th style={{ padding: "10px", textAlign: "right" }}>{"Action"}</th>
                  </tr>
                </thead>
                <tbody>
                  {autoApplyQueue.map((item) => (
                    <React.Fragment key={item.id}>
                      <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                      <td style={{ padding: "12px 10px" }}>
                        <div style={{ fontWeight: "600", color: "#f8fafc" }}>{item.jobTitle}</div>
                        <div style={{ fontSize: "11.5px", color: "var(--text-muted)" }}>{item.company}</div>
                      </td>
                      <td style={{ padding: "10px" }}>
                        <span style={{ fontSize: "11px", padding: "3px 8px", borderRadius: "6px", background: "rgba(59,130,246,0.15)", color: "#60a5fa", border: "1px solid rgba(59,130,246,0.3)" }}>
                          {item.ats}
                        </span>
                      </td>
                      <td style={{ padding: "10px" }}>
                        <span style={{ fontWeight: "700", color: "#4ade80" }}>{item.score}%</span>
                      </td>
                      <td style={{ padding: "10px" }}>
                        {item.status === "Submitted" ? (
                          <span style={{ color: "#4ade80", fontSize: "12px", display: "flex", alignItems: "center", gap: "4px" }}>
                            {"✓ Submitted (" + (item.submittedAt || "Just now") + ")"}
                          </span>
                        ) : (
                          <span style={{ color: "#fde047", fontSize: "12px" }}>{" Ready to Apply"}</span>
                        )}
                      </td>
                      <td style={{ padding: "10px", textAlign: "right" }}>
                        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end", alignItems: "center" }}>
                          {item.status === "Submitted" && (
                            <button
                              onClick={() => setReviewingApplication(item)}
                              className="btn btn-secondary"
                              style={{ padding: "6px 12px", fontSize: "11.5px", border: "1px solid #a78bfa", color: "#a78bfa", background: "rgba(167,139,250,0.15)", fontWeight: "700" }}
                            >
                              {"📋 Review"}
                            </button>
                          )}
                          {(item.status === "Submitted" || item.proofScreenshot) && (
                            <button
                              onClick={() => setViewingProofScreenshot(item)}
                              className="btn btn-secondary"
                              style={{ padding: "6px 12px", fontSize: "11.5px", border: "1px solid #38bdf8", color: "#38bdf8", background: "rgba(56,189,248,0.2)", fontWeight: "700" }}
                            >
                              {"🖼️ View Proof"}
                            </button>
                          )}
                          <button
                            onClick={() => window.open(item.url, '_blank')}
                            className="btn btn-secondary"
                            style={{ padding: "6px 12px", fontSize: "11.5px", border: "1px solid rgba(255,255,255,0.2)", color: "#e2e8f0" }}
                          >
                            {"🌐 Open Job in Edge"}
                          </button>
                          <button
                            onClick={() => window.open('/workspace?url=' + encodeURIComponent(item.url) + '&title=' + encodeURIComponent(item.jobTitle || 'Job Application') + '&company=' + encodeURIComponent(item.company || 'Company'), '_blank')}
                            className="btn btn-primary"
                            style={{ padding: "6px 14px", fontSize: "11.5px", background: "linear-gradient(135deg, #0284c7 0%, #2563eb 100%)", fontWeight: "700" }}
                          >
                            {"⚡ Live Side-by-Side Workspace"}
                          </button>
                        </div>
                      </td>
                    </tr>
                    {item.proofScreenshot && (
                      <tr key={item.id + '-proof'} style={{ background: "rgba(2, 6, 23, 0.6)", borderBottom: "1px solid rgba(56,189,248,0.2)" }}>
                        <td colSpan={5} style={{ padding: "12px 16px" }}>
                          <div style={{ display: "flex", gap: "16px", alignItems: "center", justifyContent: "space-between" }}>
                            <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                              <span style={{ fontSize: "12px", fontWeight: "700", color: "#38bdf8" }}>{"📷 Verification Proof Screenshot:"}</span>
                              <span style={{ fontSize: "11.5px", color: "#94a3b8" }}>{"Resume: " + (item.resumeUsed || "Active Profile")}</span>
                            </div>
                            <button onClick={() => setViewingProofScreenshot(item)} className="btn btn-secondary" style={{ padding: "4px 10px", fontSize: "11px", color: "#38bdf8" }}>
                              {"🔍 Expand Fullscreen"}
                            </button>
                          </div>
                          <div style={{ marginTop: "10px", borderRadius: "8px", overflow: "hidden", border: "1px solid rgba(255,255,255,0.1)", maxHeight: "180px" }}>
                            <img
                              src={item.proofScreenshot}
                              alt="Inline Proof"
                              style={{ width: "100%", height: "auto", maxHeight: "180px", objectFit: "cover", objectPosition: "top", display: "block", cursor: "pointer" }}
                              onClick={() => setViewingProofScreenshot(item)}
                            />
                          </div>
                        </td>
                      </tr>
                    )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Execution Logs Drawer */}
          {autoApplyLogs.length > 0 && (
            <div className="glass-panel" style={{ padding: "16px", background: "#020617", border: "1px solid rgba(56,189,248,0.2)" }}>
              <div style={{ fontSize: "12px", fontWeight: "700", color: "#38bdf8", marginBottom: "8px" }}>{"📋 Live Playwright Headless Agent Execution Logs:"}</div>
              <pre style={{ margin: 0, fontSize: "11.5px", fontFamily: "monospace", color: "#cbd5e1", maxHeight: "180px", overflowY: "auto", lineHeight: "1.5" }}>
                {autoApplyLogs.join("\n")}
              </pre>
            </div>
          )}
        </div>
      )}

      {tailoringWorkspaceMode === "jd" && (
        <div>
          {/* Target JD Bar */}
          <div className="glass-panel" style={{ padding: "20px", marginBottom: "24px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <h3 style={{ margin: 0, fontSize: "15px", fontWeight: "700" }}>{"Target Job Description & Base Profile"}</h3>
              <button
                onClick={handleGenerateTailoredResume}
                disabled={tailoringResume || !targetJdText}
                className="btn btn-primary"
                style={{ padding: "8px 18px", fontSize: "13px", display: "flex", gap: "6px", alignItems: "center", background: "linear-gradient(135deg, #7c3aed 0%, #3b82f6 100%)" }}
              >
                <IconSparkles size={15} />
                {tailoringResume ? "AI Tailoring Resume..." : "⚡ AI Tailor Resume"}
              </button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: "16px" }}>
              <div>
                <textarea
                  className="form-control"
                  placeholder="Paste the target job description here..."
                  style={{ minHeight: "100px", fontSize: "12.5px" }}
                  value={targetJdText || ""}
                  onChange={(e) => setTargetJdText(e.target.value)}
                />
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <div>
                  <label className="form-label" style={{ fontSize: "11px" }}>Base Profile for Tailoring:</label>
                  <select
                    value={activeProfileId || "default"}
                    onChange={(e) => setActiveProfileId(e.target.value)}
                    className="form-control"
                    style={{ fontSize: "13px" }}
                  >
                    {(profiles || []).map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                  {"AI will match skills, rewrite bullet points with active metrics, and optimize for ATS scanning."}
                </div>
              </div>
            </div>
          </div>

          {/* ATS Score & Keyword Optimization Bar */}
          <div className="glass-panel" style={{ padding: "20px", marginBottom: "24px", borderLeft: "4px solid #3b82f6" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <h3 style={{ margin: 0, fontSize: "15px", fontWeight: "700" }}>{"📊 ATS Match Score & Keyword Optimization"}</h3>
                {atsScoreData && (
                  <span style={{ fontSize: "14px", fontWeight: "bold", padding: "3px 12px", borderRadius: "12px", background: atsScoreData.score >= 80 ? "rgba(34,197,94,0.2)" : atsScoreData.score >= 60 ? "rgba(234,179,8,0.2)" : "rgba(239,68,68,0.2)", color: atsScoreData.score >= 80 ? "#4ade80" : atsScoreData.score >= 60 ? "#fde047" : "#f87171", border: `1px solid ${atsScoreData.score >= 80 ? "#22c55e" : atsScoreData.score >= 60 ? "#eab308" : "#ef4444"}` }}>
                    {atsScoreData.score}% Match
                  </span>
                )}
              </div>
              <button
                onClick={() => {
                  if (!targetJdText || !targetJdText.trim()) {
                    toast.error("Please paste a target job description in the box above first!");
                    return;
                  }
                  handleAnalyzeAtsScore();
                }}
                disabled={analyzingAts}
                className="btn btn-primary"
                style={{ padding: "7px 16px", fontSize: "12.5px", display: "flex", gap: "6px", alignItems: "center", background: "linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)" }}
              >
                <IconSparkles size={14} />
                {analyzingAts ? "Analyzing ATS Match..." : "⚡ Calculate ATS Match"}
              </button>
            </div>

            {/* Progress Bar */}
            <div style={{ width: "100%", height: "8px", background: "rgba(255,255,255,0.06)", borderRadius: "4px", overflow: "hidden", marginBottom: "14px" }}>
              <div style={{ width: `${atsScoreData?.score || 0}%`, height: "100%", background: atsScoreData?.score >= 80 ? "linear-gradient(90deg, #22c55e, #10b981)" : atsScoreData?.score >= 60 ? "linear-gradient(90deg, #eab308, #f59e0b)" : "linear-gradient(90deg, #ef4444, #dc2626)", transition: "width 0.6s ease" }} />
            </div>

            {/* Keywords Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
              {/* Matching Keywords */}
              <div>
                <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "#4ade80", marginBottom: "6px" }}>
                  {`✓ Matching Keywords (${(atsScoreData?.matchingKeywords || []).length})`}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                  {(atsScoreData?.matchingKeywords || []).length === 0 ? (
                    <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{"Paste JD and click Calculate ATS Match"}</span>
                  ) : (
                    atsScoreData.matchingKeywords.map((kw, idx) => (
                      <span key={idx} style={{ background: "rgba(34,197,94,0.15)", color: "#4ade80", border: "1px solid rgba(34,197,94,0.3)", borderRadius: "10px", padding: "2px 8px", fontSize: "11px" }}>
                        {kw}
                      </span>
                    ))
                  )}
                </div>
              </div>

              {/* Missing Keywords */}
              <div>
                <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "#f87171", marginBottom: "6px" }}>
                  {`⚠ Missing Target Keywords (${(atsScoreData?.missingKeywords || []).length})`}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                  {(atsScoreData?.missingKeywords || []).length === 0 ? (
                    <span style={{ fontSize: "12px", color: "#4ade80" }}>{atsScoreData ? "Great match! No critical missing keywords." : "Click Calculate ATS Match above"}</span>
                  ) : (
                    atsScoreData.missingKeywords.map((kw, idx) => (
                      <span key={idx} style={{ background: "rgba(239,68,68,0.15)", color: "#f87171", border: "1px solid rgba(239,68,68,0.3)", borderRadius: "10px", padding: "2px 8px", fontSize: "11px", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                        {kw}
                        <button
                          type="button"
                          title="Add to Skills"
                          onClick={() => {
                            setProfiles((prev) => prev.map((p) => {
                              if (p.id === activeProfileId) {
                                const currentSkills = getSkillsList(p.skills);
                                if (!currentSkills.includes(kw)) {
                                  return { ...p, skills: [...currentSkills, kw] };
                                }
                              }
                              return p;
                            }));
                            toast.success(`Added "${kw}" to skills!`);
                          }}
                          style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer", fontSize: "11px", padding: 0 }}
                        >
                          +
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Split Screen Workspace */}
          <div className="grid-container" style={{ gridTemplateColumns: "1.2fr 1fr", gap: "24px", alignItems: "start" }}>
            {/* Left Pane: Full 7-Section Modular Profile Editor & AI Rewriter */}
            <div>
              <ProfileEditor
                profile={activeProfile || {}}
                onEnhanceSection={handleEnhanceSection}
                onProfileUpdate={(updatedData) => {
                  setProfiles((prev) =>
                    prev.map((p) => {
                      if (p.id === activeProfileId) {
                        const resumes = p.resumes || [];
                        const activeResId = p.activeResumeId || "default_resume";
                        const updatedResumes = resumes.map((r) => r.id === activeResId ? { ...r, ...updatedData } : r);
                        return { ...p, ...updatedData, resumes: updatedResumes };
                      }
                      return p;
                    })
                  );
                }}
              />
            </div>

            {/* Right Pane: Live Preview / Raw LaTeX Code Viewer Toggle */}
            <div>
              <div className="glass-panel" style={{ padding: "16px", marginBottom: "16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={{ fontSize: "13px", fontWeight: "700" }}>Document Output & Exports</div>
                <div style={{ display: "flex", gap: "6px" }}>
                  <button
                    onClick={() => setShowLatexSource(false)}
                    className={`btn ${!showLatexSource ? "btn-primary" : "btn-secondary"}`}
                    style={{ padding: "4px 10px", fontSize: "11px" }}
                  >
                    {"📄 Live Preview"}
                  </button>
                  <button
                    onClick={() => setShowLatexSource(true)}
                    className={`btn ${showLatexSource ? "btn-primary" : "btn-secondary"}`}
                    style={{ padding: "4px 10px", fontSize: "11px" }}
                  >
                    {"💻 Raw LaTeX (.tex)"}
                  </button>
                </div>
              </div>

              {!showLatexSource ? (renderVisualResumeSheet(activeProfile)) : (
                <div className="glass-panel" style={{ padding: "16px" }}>
                  <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "8px" }}>Raw LaTeX Source Code (`.tex`):</div>
                  <textarea
                    className="form-control"
                    readOnly
                    style={{ minHeight: "450px", fontFamily: "monospace", fontSize: "12px", background: "#020617", color: "#38bdf8", lineHeight: "1.4" }}
                    value={buildLatexResumeSource(activeProfile)}
                  />
                </div>
              )}

              <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
                <button
                  onClick={() => {
                    const blob = new Blob([buildLatexResumeSource(activeProfile)], { type: "text/plain;charset=utf-8" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `${(activeProfile?.personal?.name || "tailored_resume").toLowerCase().replace(/\s+/g, "_")}.tex`;
                    a.click();
                  }}
                  className="btn btn-secondary"
                  style={{ flex: 1, justifyContent: "center", fontSize: "12px" }}
                >
                  📥 Download .tex
                </button>
                <button
                  onClick={() => handleDownloadPdf()}
                  className="btn btn-primary"
                  style={{ flex: 1, justifyContent: "center", fontSize: "12px" }}
                >
                  📥 Download PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
