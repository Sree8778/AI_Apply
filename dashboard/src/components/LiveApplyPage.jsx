import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft as IconArrowLeft,
  ArrowRight as IconArrowRight,
  ExternalLink as IconExternalLink,
  Sparkles as IconSparkles,
  Pencil as IconPencil,
  ListChecks as IconList,
  Loader2 as IconLoader,
  Download as IconDownload,
} from "lucide-react";

// Best-effort icon for a real backend log line -- our narration is coarser
// than the reference design's (one line per real event, not one per resume bullet), so
// this just picks a reasonable icon by keyword rather than pretending to
// match their exact granularity.
function iconForLogLine(line) {
  const l = (line || "").toLowerCase();
  if (l.includes("resume") || l.includes("tailor")) return IconSparkles;
  if (l.includes("skill")) return IconList;
  if (l.includes("bullet") || l.includes("strengthen")) return IconPencil;
  return IconSparkles;
}

function statusPillText(execution) {
  if (execution.status === "failed") return "Failed";
  if (execution.status === "completed") return "Submitted";
  if (execution.stage === "tailoring") return "Tailoring resume...";
  if (execution.stage === "applying") return "Submitting";
  return "Starting...";
}

function downloadResumePdf(base64, filename) {
  try {
    const bytes = atob(base64);
    const arr = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
    const blob = new Blob([arr], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || "resume.pdf";
    a.click();
    URL.revokeObjectURL(url);
  } catch {
    // malformed base64 -- nothing to download
  }
}

// Illustrated placeholder card + heading/subtitle/dot-carousel, styled after
// the reference design's "Optimizing Your Resume" / "Submitting web application" panels.
// Purely decorative chrome around a real subtitle (execution.message, an
// actual backend narration string) -- the dots cycle on a timer just to
// signal "still working", not a literal step count we don't have.
function ProgressIllustration({ heading, subtitle, variant }) {
  const [dot, setDot] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setDot((d) => (d + 1) % 4), 700);
    return () => clearInterval(t);
  }, []);
  const bars =
    variant === "form"
      ? [60, 90, 40, 85, 30, 70]
      : [70, 95, 55, 80, 65, 90, 45];
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", padding: "40px 20px" }}>
      <div style={{ position: "relative", width: "220px" }}>
        <div
          style={{
            background: "#fff",
            borderRadius: "14px",
            boxShadow: "0 12px 32px rgba(0,0,0,0.35)",
            padding: "18px",
            display: "flex",
            flexDirection: "column",
            gap: "9px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            <span style={{ width: "26px", height: "26px", borderRadius: "50%", background: "#e2e8f0" }} />
            <span style={{ flex: 1, height: "8px", borderRadius: "4px", background: "#e2e8f0" }} />
          </div>
          {bars.map((w, i) => (
            <span
              key={i}
              style={{
                height: "7px",
                width: `${w}%`,
                borderRadius: "4px",
                background: i % 3 === 0 ? "#c7d2fe" : i % 3 === 1 ? "#e2e8f0" : "#bbf7d0",
              }}
            />
          ))}
        </div>
        <span
          style={{
            position: "absolute",
            top: "-10px",
            right: "-10px",
            width: "34px",
            height: "34px",
            borderRadius: "50%",
            background: "#fff",
            boxShadow: "0 4px 14px rgba(0,0,0,0.25)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <IconSparkles size={16} color="#8b5cf6" />
        </span>
      </div>
      <div style={{ fontSize: "17px", fontWeight: "700", marginTop: "22px", textAlign: "center" }}>{heading}</div>
      <div style={{ fontSize: "13px", color: "var(--text-muted)", marginTop: "4px", textAlign: "center" }}>{subtitle}</div>
      <div style={{ display: "flex", gap: "6px", marginTop: "16px" }}>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            style={{
              width: "6px",
              height: "6px",
              borderRadius: "50%",
              background: i === dot ? "var(--text-main)" : "var(--border-color)",
              transition: "background 0.2s",
            }}
          />
        ))}
      </div>
    </div>
  );
}

// Full-screen "watch it happen" page shown the moment Apply is clicked --
// follows the flow (tailor -> fill -> submit ->
// review), backed by a real polling loop against /api/auto-apply/start +
// /api/auto-apply/status/<id>. Every narration line and status message here
// is real data from automation_engine.py's on_progress hook, not a
// simulation -- only the illustration/dot-carousel chrome is decorative.
//
// Opens on a short "confirm" screen rather than auto-starting -- the
// account-level resumeOptimizationLevel (set once, during onboarding) isn't
// a choice most people remember they made, so every application gets an
// explicit, visible tailor-or-not decision instead of a buried default.
export default function LiveApplyPage({
  item,
  apiBaseUrl,
  apiKey,
  resumeData,
  resumePdfBase64,
  mode,
  resumeOptimizationLevel,
  onClose,
  onComplete,
  // Optional queue-navigation: paging through autoApplyQueue the way
  // the reference design's "Prev | 1 of N | Next" does. Omitted entirely (job-board
  // items have no equivalent list) when queueIndex/queueTotal aren't given.
  queueIndex,
  queueTotal,
  onPrevInQueue,
  onNextInQueue,
}) {
  const [phase, setPhase] = useState("confirm"); // confirm | running
  const [tailorChoice, setTailorChoice] = useState(Boolean(resumeOptimizationLevel) && resumeOptimizationLevel !== "off");
  const [leftTab, setLeftTab] = useState("resume"); // resume | jd
  const [execution, setExecution] = useState({ status: "starting", stage: "starting", message: "Starting...", log: [] });
  const [executionId, setExecutionId] = useState(null);
  const pollRef = useRef(null);
  const feedEndRef = useRef(null);
  const startedRef = useRef(false);

  const jobTitle = item?.jobTitle || item?.title || "";
  const company = item?.company || item?.companyName || "";
  // "off" is a valid account default (send the resume exactly as uploaded);
  // turning tailoring ON for a run that started from that default still
  // needs an actual level to send, so it falls back to "honest".
  const effectiveLevel = tailorChoice ? (resumeOptimizationLevel && resumeOptimizationLevel !== "off" ? resumeOptimizationLevel : "honest") : "off";

  useEffect(() => {
    setPhase("confirm");
    setLeftTab("resume");
    setExecution({ status: "starting", stage: "starting", message: "Starting...", log: [] });
    setExecutionId(null);
    startedRef.current = false;
  }, [item?.id]);

  useEffect(() => {
    if (phase !== "running" || !item?.url || startedRef.current) return;
    startedRef.current = true;
    (async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/api/auto-apply/start`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Gemini-Key": apiKey || "" },
          body: JSON.stringify({
            jobUrl: item.url,
            mode,
            watchLive: true,
            resumeData,
            resumePdfBase64,
            resumeOptimizationLevel: effectiveLevel,
            apiKey: apiKey || "",
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.executionId) {
          setExecution({ status: "failed", stage: "failed", message: data.error || "Couldn't start the application.", log: [] });
          return;
        }
        setExecutionId(data.executionId);
      } catch {
        setExecution({ status: "failed", stage: "failed", message: "Network error starting the application.", log: [] });
      }
    })();
  }, [phase, item, apiBaseUrl, apiKey, mode, resumeData, resumePdfBase64, effectiveLevel]);

  useEffect(() => {
    if (!executionId) return;
    const poll = async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/api/auto-apply/status/${executionId}`);
        const data = await res.json();
        setExecution(data);
        if (data.status === "completed" || data.status === "failed") {
          clearInterval(pollRef.current);
          if (data.status === "completed") onComplete(data.result || {});
        }
      } catch {
        // transient network hiccup -- next tick retries
      }
    };
    poll();
    pollRef.current = setInterval(poll, 1200);
    return () => clearInterval(pollRef.current);
  }, [executionId, apiBaseUrl, onComplete]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [execution.log?.length]);

  const failed = execution.status === "failed";
  const running = execution.status !== "completed" && execution.status !== "failed";
  const submitting = execution.stage === "applying" || execution.status === "completed";

  const header = (
    <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "24px", flexWrap: "wrap" }}>
      <button onClick={onClose} className="btn btn-secondary" style={{ display: "flex", alignItems: "center", gap: "6px" }}>
        <IconArrowLeft size={16} />
        {"Back"}
      </button>
      <div style={{ flex: 1, minWidth: "200px" }}>
        <div style={{ fontSize: "18px", fontWeight: "700" }}>{jobTitle}</div>
        <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>{company}</div>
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
      {item?.url && (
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
      {phase === "running" && (
        <span
          style={{
            fontSize: "12px",
            fontWeight: "700",
            padding: "6px 14px",
            borderRadius: "20px",
            color: failed ? "var(--danger, #ef4444)" : execution.status === "completed" ? "var(--success)" : "var(--text-main)",
            background: failed ? "rgba(239,68,68,0.12)" : execution.status === "completed" ? "rgba(34,197,94,0.12)" : "var(--bg-subtle, #f1f5f9)",
            border: `1px solid ${failed ? "rgba(239,68,68,0.25)" : execution.status === "completed" ? "rgba(34,197,94,0.25)" : "var(--border-color)"}`,
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          {running && <IconLoader size={12} className="spin" />}
          {statusPillText(execution)}
        </span>
      )}
    </div>
  );

  if (phase === "confirm") {
    return (
      <div style={{ position: "fixed", inset: 0, background: "var(--bg-main, #f8fafc)", zIndex: 220, overflowY: "auto" }}>
        <div style={{ maxWidth: "760px", margin: "0 auto", padding: "24px 24px 60px" }}>
          {header}
          <div style={{ border: "1px solid var(--border-color)", borderRadius: "10px", padding: "20px", marginBottom: "20px" }}>
            <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-muted)", marginBottom: "14px" }}>
              {"Resume for this application"}
            </div>

            <label
              style={{
                display: "flex",
                gap: "12px",
                padding: "14px",
                borderRadius: "8px",
                border: `1px solid ${tailorChoice ? "var(--primary)" : "var(--border-color)"}`,
                background: tailorChoice ? "var(--bg-subtle, #111827)" : "transparent",
                cursor: "pointer",
                marginBottom: "10px",
              }}
            >
              <input type="radio" checked={tailorChoice} onChange={() => setTailorChoice(true)} style={{ marginTop: "3px" }} />
              <div>
                <div style={{ fontWeight: "700", fontSize: "14px" }}>{"Tailor my resume for this role"}</div>
                <div style={{ fontSize: "12.5px", color: "var(--text-muted)" }}>
                  {"AI rewrites your summary and emphasis to match this job description before applying."}
                </div>
              </div>
            </label>

            <label
              style={{
                display: "flex",
                gap: "12px",
                padding: "14px",
                borderRadius: "8px",
                border: `1px solid ${!tailorChoice ? "var(--primary)" : "var(--border-color)"}`,
                background: !tailorChoice ? "var(--bg-subtle, #111827)" : "transparent",
                cursor: "pointer",
              }}
            >
              <input type="radio" checked={!tailorChoice} onChange={() => setTailorChoice(false)} style={{ marginTop: "3px" }} />
              <div>
                <div style={{ fontWeight: "700", fontSize: "14px" }}>{"Don't tailor -- use my resume as uploaded"}</div>
                <div style={{ fontSize: "12.5px", color: "var(--text-muted)" }}>
                  {"Applies with exactly the resume from your Personal Details, unchanged. No AI rewrite."}
                </div>
              </div>
            </label>
          </div>

          <button onClick={() => setPhase("running")} className="btn btn-primary" style={{ padding: "12px 24px" }}>
            {"Start application"}
          </button>
        </div>
      </div>
    );
  }

  const illustration = submitting
    ? { heading: "Submitting Your Application", subtitle: execution.message || "Filling out the application...", variant: "form" }
    : { heading: "Optimizing Your Resume", subtitle: execution.message || "Matching your experience...", variant: "resume" };

  return (
    <div style={{ position: "fixed", inset: 0, background: "var(--bg-main, #f8fafc)", zIndex: 220, overflowY: "auto" }}>
      <div style={{ maxWidth: "1100px", margin: "0 auto", padding: "24px 24px 60px" }}>
        {header}

        {failed ? (
          <>
            <div
              style={{
                padding: "14px",
                border: "1px solid rgba(239,68,68,0.3)",
                borderRadius: "8px",
                background: "rgba(239,68,68,0.08)",
                color: "var(--danger, #ef4444)",
                fontSize: "13px",
                marginBottom: "16px",
              }}
            >
              {execution.message || execution.error || "Something went wrong."}
            </div>
            {execution.log?.length > 0 && (
              <div style={{ border: "1px solid var(--border-color)", borderRadius: "10px", padding: "14px", fontSize: "12.5px", color: "var(--text-muted)" }}>
                {execution.log.map((line, i) => (
                  <div key={i} style={{ marginBottom: "4px" }}>
                    {line}
                  </div>
                ))}
              </div>
            )}
            <button onClick={onClose} className="btn btn-secondary" style={{ marginTop: "16px" }}>
              {"Close"}
            </button>
          </>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "340px 1fr", gap: "0", border: "1px solid var(--border-color)", borderRadius: "12px", overflow: "hidden", minHeight: "460px" }}>
            <div style={{ borderRight: "1px solid var(--border-color)", display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", borderBottom: "1px solid var(--border-color)" }}>
                <button
                  onClick={() => setLeftTab("resume")}
                  style={{
                    flex: 1,
                    padding: "12px",
                    fontSize: "13px",
                    fontWeight: "700",
                    background: "none",
                    border: "none",
                    borderBottom: leftTab === "resume" ? "2px solid var(--text-main)" : "2px solid transparent",
                    color: leftTab === "resume" ? "var(--text-main)" : "var(--text-muted)",
                    cursor: "pointer",
                  }}
                >
                  {"Resume"}
                </button>
                <button
                  onClick={() => setLeftTab("jd")}
                  style={{
                    flex: 1,
                    padding: "12px",
                    fontSize: "13px",
                    fontWeight: "700",
                    background: "none",
                    border: "none",
                    borderBottom: leftTab === "jd" ? "2px solid var(--text-main)" : "2px solid transparent",
                    color: leftTab === "jd" ? "var(--text-main)" : "var(--text-muted)",
                    cursor: "pointer",
                  }}
                >
                  {"JD"}
                </button>
              </div>

              <div style={{ flex: 1, overflowY: "auto", padding: "16px" }}>
                {leftTab === "resume" ? (
                  <>
                    {effectiveLevel === "off" && (
                      <div style={{ fontSize: "12.5px", color: "var(--text-muted)", marginBottom: "12px" }}>
                        {"Applying with your resume exactly as uploaded -- no AI tailoring for this application."}
                      </div>
                    )}
                    {(execution.log || []).map((line, i, arr) => {
                      const Icon = iconForLogLine(line);
                      const isLast = i === arr.length - 1;
                      const stillGoing = isLast && running;
                      return (
                        <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: "8px", marginBottom: "10px" }}>
                          {stillGoing ? <IconLoader size={13} className="spin" style={{ marginTop: "2px", flexShrink: 0 }} /> : <Icon size={13} style={{ marginTop: "2px", flexShrink: 0, color: "var(--text-muted)" }} />}
                          <span style={{ fontSize: "12.5px", fontWeight: stillGoing ? "700" : "500", color: stillGoing ? "var(--text-main)" : "var(--text-muted)" }}>
                            {line}
                          </span>
                        </div>
                      );
                    })}
                    <div ref={feedEndRef} />

                    {execution.tailoredResumeMarkdown && (
                      <div style={{ marginTop: "16px", paddingTop: "16px", borderTop: "1px solid var(--border-color)" }}>
                        <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-muted)", marginBottom: "8px" }}>
                          {"Tailored resume"}
                        </div>
                        <div style={{ fontSize: "12px", color: "var(--text-muted)", maxHeight: "160px", overflowY: "auto", whiteSpace: "pre-wrap", fontFamily: "monospace" }}>
                          {execution.tailoredResumeMarkdown.slice(0, 1200)}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ fontSize: "13px", color: "var(--text-main)", lineHeight: "1.6", whiteSpace: "pre-wrap" }}>
                    {execution.jobDescription || item?.jobDescription || (running
                      ? "Reading the job posting..."
                      : "Couldn't read the job posting page for this application (many ATS pages render client-side and block plain GETs) -- use \"View job posting\" above to read it on the original site.")}
                  </div>
                )}
              </div>

              {resumePdfBase64 && (
                <div style={{ padding: "14px 16px", borderTop: "1px solid var(--border-color)" }}>
                  <button
                    onClick={() => downloadResumePdf(resumePdfBase64, `${(resumeData?.personal?.name || "resume").replace(/\s+/g, "_")}.pdf`)}
                    className="btn btn-secondary"
                    style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", fontSize: "12.5px" }}
                  >
                    <IconDownload size={13} />
                    {"Download Resume"}
                  </button>
                </div>
              )}
            </div>

            <ProgressIllustration heading={illustration.heading} subtitle={illustration.subtitle} variant={illustration.variant} />
          </div>
        )}
      </div>
    </div>
  );
}
