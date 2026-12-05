import { useState, useEffect } from "react";
import {
  ArrowLeft as IconArrowLeft,
  ArrowRight as IconArrowRight,
  ExternalLink as IconExternalLink,
  Eye as IconEye,
  EyeOff as IconEyeOff,
  Mail as IconMail,
} from "lucide-react";
import { authedFetchAsUser } from "../firebase.js";

// Light keyword classifier so the Form tab reads like sections instead of a
// flat list. Deliberately simple -- we only know the ATS's raw field labels
// (from extension/content.js's getAllFormFieldsSnapshot()), not its actual
// DOM section structure, so this is a best-effort grouping, not a parse.
const SECTION_RULES = [
  { section: "Personal Information", pattern: /\b(name|email|phone|address|city|state|zip|postal|country|location)\b/i },
  { section: "Education", pattern: /\b(school|university|college|degree|education|gpa|graduat)\b/i },
  { section: "Work Experience", pattern: /\b(employ|company|title|position|work experience|salary|compensation|currently work)\b/i },
];
const SECTION_ORDER = ["Personal Information", "Work Experience", "Education", "Application Questions"];

function classifySection(label) {
  for (const rule of SECTION_RULES) {
    if (rule.pattern.test(label)) return rule.section;
  }
  return "Application Questions";
}

function fieldValueDisplay(field) {
  if (field.type === "checkboxGroup") {
    return Array.isArray(field.value) && field.value.length ? field.value.join(", ") : "—";
  }
  if (field.value === null || field.value === undefined || field.value === "") return "—";
  return field.value;
}

const TABS = ["Form", "Resume", "Cover", "Job"];

function relativeTime(iso) {
  if (!iso) return "";
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "a few seconds ago";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

// Post-submit review page: shows exactly what was submitted for one
// application (autoApplyQueue item) -- every captured form field, the
// resume/cover letter on file at the time, and the job's own details.
// `item` is expected to already have gone through a successful
// runAutoApplySubmit() call (App.jsx), which is what populates
// filledFields/coverLetterSnapshot/resumeProfileId/proofScreenshot.
export default function ApplicationReviewPage({
  item,
  profiles,
  apiBaseUrl,
  user,
  onClose,
  // Optional queue-navigation, same pattern as LiveApplyPage's Prev/Next.
  queueIndex,
  queueTotal,
  onPrevInQueue,
  onNextInQueue,
}) {
  const [activeTab, setActiveTab] = useState("Form");
  const [showPassword, setShowPassword] = useState(false);
  const [linkedEmails, setLinkedEmails] = useState([]);

  const resumeProfile = profiles && item && profiles.find((p) => p.id === item.resumeProfileId);

  // Best-effort match against the Tracker inbox: messages don't carry a
  // structured company/application id (see TrackerInbox.jsx), so this is a
  // substring match on the sender/subject rather than a real join -- same
  // "best-effort, not a parse" tradeoff as classifySection above.
  useEffect(() => {
    if (!apiBaseUrl || !user?.uid || !item?.company) {
      setLinkedEmails([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await authedFetchAsUser(user, `${apiBaseUrl}/api/inbox/messages?userId=${encodeURIComponent(user.uid)}`);
        const data = await res.json();
        if (cancelled || !res.ok) return;
        const needle = item.company.toLowerCase();
        const matches = (data.messages || []).filter(
          (m) => (m.from || "").toLowerCase().includes(needle) || (m.subject || "").toLowerCase().includes(needle)
        );
        setLinkedEmails(matches);
      } catch {
        setLinkedEmails([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, user?.uid, item?.company]);

  if (!item) return null;

  const groups = {};
  (item.filledFields || []).forEach((f) => {
    const section = classifySection(f.label || "");
    (groups[section] = groups[section] || []).push(f);
  });
  const sectionsToRender = SECTION_ORDER.filter((s) => groups[s] && groups[s].length > 0);

  const appliedEmail =
    (item.filledFields || []).find((f) => /email/i.test(f.label || "") && f.value)?.value || resumeProfile?.personal?.email || "";
  const atsPassword = resumeProfile?.applicationDefaults?.atsAccountPassword || "";

  return (
    <div style={{ position: "fixed", inset: 0, background: "var(--bg-main, #f8fafc)", zIndex: 200, overflowY: "auto" }}>
      <div style={{ maxWidth: "1100px", margin: "0 auto", padding: "24px 24px 60px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "20px", flexWrap: "wrap" }}>
          <button onClick={onClose} className="btn btn-secondary" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <IconArrowLeft size={16} />
            {"Back"}
          </button>
          <div style={{ flex: 1, minWidth: "200px" }}>
            <div style={{ fontSize: "18px", fontWeight: "700" }}>{item.jobTitle}</div>
            <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>{item.company}</div>
          </div>
          {Number.isInteger(queueIndex) && Number.isInteger(queueTotal) && queueTotal > 1 && (
            <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", color: "var(--text-muted)" }}>
              <button
                onClick={onPrevInQueue}
                disabled={queueIndex <= 0}
                className="btn btn-secondary"
                style={{ padding: "6px 8px", opacity: queueIndex <= 0 ? 0.4 : 1 }}
              >
                <IconArrowLeft size={14} />
              </button>
              <span>{`${queueIndex + 1} of ${queueTotal}`}</span>
              <button
                onClick={onNextInQueue}
                disabled={queueIndex >= queueTotal - 1}
                className="btn btn-secondary"
                style={{ padding: "6px 8px", opacity: queueIndex >= queueTotal - 1 ? 0.4 : 1 }}
              >
                <IconArrowRight size={14} />
              </button>
            </div>
          )}
          {item.url && (
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary"
              style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px" }}
            >
              <IconExternalLink size={14} />
              {"View job posting"}
            </a>
          )}
          <span
            style={{
              fontSize: "11px",
              fontWeight: "700",
              padding: "4px 12px",
              borderRadius: "20px",
              color: item.status === "Failed" ? "var(--danger, #ef4444)" : "var(--success)",
              background: item.status === "Failed" ? "rgba(239,68,68,0.12)" : "rgba(34,197,94,0.12)",
              border: `1px solid ${item.status === "Failed" ? "rgba(239,68,68,0.25)" : "rgba(34,197,94,0.25)"}`,
            }}
          >
            {item.status}
          </span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "300px 1fr", gap: "24px", alignItems: "start" }}>
          <div>
            <div style={{ display: "flex", gap: "4px", borderBottom: "1px solid var(--border-color)", marginBottom: "16px" }}>
              {TABS.map((t) => (
                <button
                  key={t}
                  onClick={() => setActiveTab(t)}
                  style={{
                    padding: "10px 12px",
                    fontSize: "13px",
                    fontWeight: "700",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    borderBottom: activeTab === t ? "2px solid var(--primary)" : "2px solid transparent",
                    color: activeTab === t ? "var(--text-main)" : "var(--text-muted)",
                  }}
                >
                  {t}
                </button>
              ))}
            </div>

            {linkedEmails.length > 0 && (
              <div style={{ border: "1px solid var(--border-color)", borderRadius: "10px", padding: "14px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-muted)", marginBottom: "10px" }}>
                  <IconMail size={13} />
                  {`Emails (${linkedEmails.length})`}
                </div>
                {linkedEmails.slice(0, 3).map((m, i) => (
                  <div key={i} style={{ marginBottom: i < linkedEmails.length - 1 ? "12px" : 0 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10.5px", color: "var(--text-muted)", marginBottom: "2px" }}>
                      <span style={{ fontWeight: "700", textTransform: "uppercase" }}>{"Received"}</span>
                      <span>{relativeTime(m.receivedAt)}</span>
                    </div>
                    <div style={{ fontSize: "13px", fontWeight: "700" }}>{m.subject}</div>
                    <div style={{ fontSize: "11.5px", color: "var(--text-muted)" }}>{m.from}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            {activeTab === "Form" && (
              <div>
                {(appliedEmail || atsPassword) && (
                  <div style={{ border: "1px solid var(--border-color)", borderRadius: "10px", padding: "16px 20px", marginBottom: "16px" }}>
                    {appliedEmail && (
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0" }}>
                        <span style={{ fontSize: "13px", color: "var(--text-muted)" }}>{"Applied using"}</span>
                        <span style={{ fontSize: "14px", fontWeight: "700" }}>{appliedEmail}</span>
                      </div>
                    )}
                    {atsPassword && (
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0", borderTop: appliedEmail ? "1px solid var(--border-color)" : "none" }}>
                        <span style={{ fontSize: "13px", color: "var(--text-muted)" }}>{"Account password"}</span>
                        <button
                          onClick={() => setShowPassword((v) => !v)}
                          style={{ display: "flex", alignItems: "center", gap: "5px", background: "none", border: "none", cursor: "pointer", fontSize: "13px", fontWeight: "700", color: "var(--text-main)" }}
                        >
                          {showPassword ? atsPassword : "••••••••••••"}
                          {showPassword ? <IconEyeOff size={14} /> : <IconEye size={14} />}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {!item.filledFields || item.filledFields.length === 0 ? (
                  <div className="glass-panel" style={{ padding: "24px", color: "var(--text-muted)", textAlign: "center" }}>
                    {"No field-level data was captured for this application (it may have been submitted before this feature was added)."}
                  </div>
                ) : (
                  sectionsToRender.map((section) => (
                    <div key={section} className="glass-panel" style={{ padding: "16px 20px", marginBottom: "16px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
                        <div style={{ fontWeight: "700" }}>{section}</div>
                        <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>{`${groups[section].length} field${groups[section].length === 1 ? "" : "s"}`}</div>
                      </div>
                      {groups[section].map((f, i) => (
                        <div key={i} style={{ marginBottom: "14px" }}>
                          <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.4px", color: "var(--text-muted)", marginBottom: "5px" }}>
                            {f.label}
                          </div>
                          <div
                            style={{
                              fontSize: "14px",
                              color: "var(--text-main)",
                              padding: "10px 12px",
                              borderRadius: "6px",
                              background: "var(--bg-subtle, #f1f5f9)",
                              border: "1px solid var(--border-color)",
                            }}
                          >
                            {fieldValueDisplay(f)}
                          </div>
                          {f.options && f.options.length > 0 && (
                            <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "4px" }}>
                              {`Selected from ${f.options.length} options`}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === "Resume" && (
              <div className="glass-panel" style={{ padding: "24px" }}>
                {resumeProfile ? (
                  <>
                    <div style={{ fontSize: "20px", fontWeight: "700" }}>{resumeProfile.personal?.name || item.resumeUsed}</div>
                    <div style={{ color: "var(--text-muted)", marginBottom: "18px", fontSize: "13px" }}>
                      {[resumeProfile.personal?.email, resumeProfile.personal?.phone, resumeProfile.personal?.location].filter(Boolean).join(" · ")}
                    </div>
                    {resumeProfile.summary && (
                      <div style={{ marginBottom: "18px" }}>
                        <div style={{ fontWeight: "700", fontSize: "12px", textTransform: "uppercase", marginBottom: "6px", color: "var(--text-muted)" }}>{"Summary"}</div>
                        <div style={{ fontSize: "14px", lineHeight: "1.6" }}>{resumeProfile.summary}</div>
                      </div>
                    )}
                    {item.tailoredResumeMarkdown && (
                      <div style={{ marginBottom: "18px" }}>
                        <div style={{ fontWeight: "700", fontSize: "12px", textTransform: "uppercase", marginBottom: "6px", color: "var(--text-muted)" }}>{"AI-tailored version used for this application"}</div>
                        <div style={{ fontSize: "13px", lineHeight: "1.6", whiteSpace: "pre-wrap", background: "var(--bg-subtle, #f1f5f9)", border: "1px solid var(--border-color)", borderRadius: "8px", padding: "14px", maxHeight: "300px", overflowY: "auto" }}>
                          {item.tailoredResumeMarkdown}
                        </div>
                      </div>
                    )}
                    {resumeProfile.work_history && resumeProfile.work_history.length > 0 && (
                      <div style={{ marginBottom: "18px" }}>
                        <div style={{ fontWeight: "700", fontSize: "12px", textTransform: "uppercase", marginBottom: "6px", color: "var(--text-muted)" }}>{"Experience"}</div>
                        {resumeProfile.work_history.map((w, i) => (
                          <div key={i} style={{ fontSize: "14px", marginBottom: "6px" }}>
                            <strong>{w.position}</strong>{w.company ? ` — ${w.company}` : ""}{w.dates ? ` (${w.dates})` : ""}
                          </div>
                        ))}
                      </div>
                    )}
                    {resumeProfile.education && resumeProfile.education.length > 0 && (
                      <div style={{ marginBottom: "18px" }}>
                        <div style={{ fontWeight: "700", fontSize: "12px", textTransform: "uppercase", marginBottom: "6px", color: "var(--text-muted)" }}>{"Education"}</div>
                        {resumeProfile.education.map((e, i) => (
                          <div key={i} style={{ fontSize: "14px", marginBottom: "6px" }}>
                            {e.degree}{e.institution ? ` — ${e.institution}` : ""}{e.dates ? ` (${e.dates})` : ""}
                          </div>
                        ))}
                      </div>
                    )}
                    {resumeProfile.skills && resumeProfile.skills.length > 0 && (
                      <div>
                        <div style={{ fontWeight: "700", fontSize: "12px", textTransform: "uppercase", marginBottom: "6px", color: "var(--text-muted)" }}>{"Skills"}</div>
                        <div style={{ fontSize: "14px" }}>{resumeProfile.skills.join(", ")}</div>
                      </div>
                    )}
                    <div style={{ marginTop: "18px", fontSize: "11px", color: "var(--text-muted)" }}>
                      {"Showing this profile's current details -- not a frozen copy from the moment this application was submitted."}
                    </div>
                  </>
                ) : (
                  <div style={{ color: "var(--text-muted)", textAlign: "center", padding: "20px" }}>
                    {`This application used "${item.resumeUsed || "a saved profile"}", but that profile is no longer available.`}
                  </div>
                )}
              </div>
            )}

            {activeTab === "Cover" && (
              <div className="glass-panel" style={{ padding: "24px" }}>
                {item.coverLetterSnapshot ? (
                  <div style={{ fontSize: "14px", lineHeight: "1.7", whiteSpace: "pre-wrap" }}>{item.coverLetterSnapshot}</div>
                ) : (
                  <div style={{ color: "var(--text-muted)", textAlign: "center", padding: "20px" }}>
                    {"No cover letter was on file for this application."}
                  </div>
                )}
              </div>
            )}

            {activeTab === "Job" && (
              <div className="glass-panel" style={{ padding: "24px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "20px" }}>
                  <div>
                    <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-muted)" }}>{"Company"}</div>
                    <div style={{ fontSize: "14px" }}>{item.company || "—"}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-muted)" }}>{"Title"}</div>
                    <div style={{ fontSize: "14px" }}>{item.jobTitle || "—"}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-muted)" }}>{"ATS"}</div>
                    <div style={{ fontSize: "14px" }}>{item.ats || "—"}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-muted)" }}>{"Match score"}</div>
                    <div style={{ fontSize: "14px" }}>{item.score != null ? `${item.score}%` : "—"}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-muted)" }}>{"Applied"}</div>
                    <div style={{ fontSize: "14px" }}>{item.submittedAt || "—"}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-muted)" }}>{"Resume used"}</div>
                    <div style={{ fontSize: "14px" }}>{item.resumeUsed || "—"}</div>
                  </div>
                </div>
                {item.url && (
                  <a href={item.url} target="_blank" rel="noreferrer" style={{ fontSize: "13px", color: "var(--primary)" }}>
                    {item.url}
                  </a>
                )}
                {item.proofScreenshot && (
                  <div style={{ marginTop: "20px" }}>
                    <div style={{ fontWeight: "700", fontSize: "12px", textTransform: "uppercase", marginBottom: "8px", color: "var(--text-muted)" }}>
                      {"Submission screenshot"}
                    </div>
                    <img
                      src={item.proofScreenshot}
                      alt="Submission proof"
                      style={{ maxWidth: "100%", borderRadius: "8px", border: "1px solid var(--border-color)" }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
