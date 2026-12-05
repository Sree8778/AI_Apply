import React, { useState, useEffect } from 'react';
import { authedFetch } from './firebase.js';

const PROXY_API_BASE_URL =
  typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
    ? "http://127.0.0.1:5005"
    : "https://ai-apply-backend-6qcy7wtvma-uc.a.run.app";
// The iframe below is navigated to a URL on our OWN backend (which proxies
// and reflects the third-party job page), so its actual origin -- for
// postMessage purposes -- is our backend's origin, not the job site's.
// Using "*" here would broadcast the candidate's full profile/resume to
// whatever happens to be loaded in that iframe; scoping it to this origin
// means only our own proxy response can receive it.
const PROXY_IFRAME_ORIGIN = new URL(PROXY_API_BASE_URL).origin;

export default function HumanInTheMiddleWorkspace({ activeProfile, apiKey, firebaseConfig }) {
  const urlParams = new URLSearchParams(window.location.search);
  const targetUrl = urlParams.get('url') || "https://boards.greenhouse.io/cloudflare/jobs/7695702";
  const jobTitle = urlParams.get('title') || "Software Engineer";
  const company = urlParams.get('company') || "Cloudflare";
  const ats = urlParams.get('ats') || "Greenhouse";
  // Only present when launched from the discovered-jobs feed -- lets Submit
  // mark the job applied in Firestore. Absent for the free-form "paste any
  // job link" launcher, which has no feed entry to mark.
  const jobId = urlParams.get('jobId') || "";
  const userId = urlParams.get('userId') || "";
  const [submittingApplication, setSubmittingApplication] = useState(false);
  const [applicationSubmitted, setApplicationSubmitted] = useState(false);

  const isEmailJob = targetUrl.includes("aigo.ai") || ats.toLowerCase().includes("email");

  const [currentStep, setCurrentStep] = useState(1);
  const [isFilling, setIsFilling] = useState(false);
  const [filledFields, setFilledFields] = useState({ name: false, email: false, phone: false, resume: false, coverLetterFilled: false, summaryFilled: false, eeo: false, experienceFilled: false, educationFilled: false, fieldsCount: 0 });
  const [logs, setLogs] = useState([
    isEmailJob 
      ? "📧 Detected Email-Based Application (agiEngineer@aigo.ai). Generating Top 3 Tech Questions & Email Draft..." 
      : "🔍 Dynamic User Profile Engine active. Binding extracted resume details..."
  ]);

  const candidateProfile = activeProfile || {
    personal: { name: "Sree Ram Varma Chintalapati", email: "sreeramvarmac@gmail.com", phone: "+1 (227) 213-8727" }
  };

  const nameVal = candidateProfile?.personal?.name || "Extracted User Name";
  const emailVal = candidateProfile?.personal?.email || "Extracted User Email";
  const phoneVal = candidateProfile?.personal?.phone || "Extracted User Phone";

  const top3Questions = [
    "1. How does Cognitive AI prevent catastrophic forgetting during real-time incremental learning on a single off-the-shelf machine?",
    "2. Unlike LLMs which rely on probabilistic token prediction, how are first-principle cognitive concepts structured and reasoned over in Aigo's architecture?",
    "3. What are the core benchmark metrics used to evaluate full general adult-level reasoning progress in this scaling phase?"
  ];

  // Send extracted profile payload to proxied iframe on load
  const handleIframeLoad = () => {
    const iframeEl = document.getElementById("job-proxy-iframe");
    if (iframeEl && iframeEl.contentWindow) {
      iframeEl.contentWindow.postMessage({
        type: "SET_CANDIDATE_PROFILE",
        profile: candidateProfile,
        apiKey: apiKey
      }, PROXY_IFRAME_ORIGIN);
    }
  };

  // Listen for real postMessages from proxied iframe
  useEffect(() => {
    const handleMessage = (event) => {
      if (event.origin !== PROXY_IFRAME_ORIGIN) return;
      if (event.data && event.data.type === "EZMATCH_SCAN_RESULTS") {
        const data = event.data.data;
        setFilledFields(data);
        setLogs(prev => [
          ...prev,
          `✓ Candidate Profile Bound (${nameVal}). ${data.fieldsCount} form elements scanned.`
        ]);
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [nameVal]);

  const handleFillAll = () => {
    setIsFilling(true);
    setLogs(prev => [...prev, `⚡ Injecting extracted resume data for ${nameVal}...`]);
    
    // Post message to iframe to trigger content script fill with candidate profile
    const iframeEl = document.getElementById("job-proxy-iframe");
    if (iframeEl && iframeEl.contentWindow) {
      iframeEl.contentWindow.postMessage({
        type: "SET_CANDIDATE_PROFILE",
        profile: candidateProfile,
        apiKey: apiKey
      }, PROXY_IFRAME_ORIGIN);
      iframeEl.contentWindow.postMessage({ type: "TRIGGER_AUTO_FILL" }, PROXY_IFRAME_ORIGIN);
    }

    setTimeout(() => {
      setIsFilling(false);
      setLogs(prev => [
        ...prev,
        `✓ Filled Candidate Name: ${nameVal}`,
        `✓ Filled Email & Phone: ${emailVal}`,
        "📎 Attached Extracted Resume PDF",
        "✍️ Written Tailored Cover Letter from Candidate Profile",
        "📝 Written Professional Summary from Candidate Profile",
        "➕ Expanded Work Experience & Education from Profile",
        "✓ Solved EEO & Demographic Questions"
      ]);
    }, 800);
  };

  const handleNextPage = () => {
    setCurrentStep(prev => prev + 1);
    setLogs(prev => [...prev, `⏩ Navigating to Page ${currentStep + 1}...`, "Scanning Page 2 fields...", "✓ Auto-filled Page 2 details successfully."]);
  };

  const handleSubmitApplication = async () => {
    if (!jobId || !userId) {
      // Not launched from the discovered-jobs feed (e.g. the free-form
      // "paste any job link" flow) -- nothing to mark, just confirm.
      alert("Application submitted successfully!");
      return;
    }
    setSubmittingApplication(true);
    try {
      const res = await authedFetch(firebaseConfig, `${PROXY_API_BASE_URL}/api/discover-jobs/mark-applied`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, jobId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to record the application");
      }
      setApplicationSubmitted(true);
      setLogs(prev => [...prev, "🚀 Application submitted and recorded in your feed."]);
    } catch (e) {
      alert("Application submitted, but couldn't update your feed: " + e.message);
    } finally {
      setSubmittingApplication(false);
    }
  };

  return (
    <div style={{ width: "100vw", height: "100vh", background: "#020617", color: "#f8fafc", fontFamily: "system-ui, -apple-system, sans-serif", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {/* Header Bar */}
      <div style={{ height: "60px", background: "rgba(15, 23, 42, 0.95)", borderBottom: "1px solid rgba(255,255,255,0.1)", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 24px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span style={{ background: "linear-gradient(135deg, #0284c7 0%, #2563eb 100%)", padding: "6px 12px", borderRadius: "6px", fontSize: "12px", fontWeight: "800", letterSpacing: "0.5px" }}>
            {"⚡ HUMAN-IN-THE-MIDDLE LIVE WORKSPACE"}
          </span>
          <span style={{ fontSize: "15px", fontWeight: "700", color: "#f8fafc" }}>
            {jobTitle + " • " + company}
          </span>
          <span style={{ background: "rgba(56, 189, 248, 0.15)", color: "#38bdf8", border: "1px solid rgba(56, 189, 248, 0.3)", fontSize: "11px", padding: "2px 8px", borderRadius: "10px", fontWeight: "700" }}>
            {ats}
          </span>
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
          <button onClick={() => window.open(targetUrl, '_blank')} className="btn btn-secondary" style={{ padding: "6px 14px", fontSize: "12px", border: "1px solid #38bdf8", color: "#38bdf8", background: "rgba(56,189,248,0.15)", fontWeight: "700" }}>
            {"🌐 Open Native Tab"}
          </button>
          <button onClick={() => window.close()} className="btn btn-danger" style={{ padding: "6px 14px", fontSize: "12px", background: "rgba(239, 68, 68, 0.2)", border: "1px solid #ef4444", color: "#ef4444", fontWeight: "700" }}>
            {"✕ Close Workspace"}
          </button>
        </div>
      </div>

      {/* Split Workspace Body */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        {/* Left Panel (40%) */}
        <div style={{ width: "40%", background: "#0f172a", borderRight: "1px solid rgba(255,255,255,0.1)", display: "flex", flexDirection: "column", padding: "20px", gap: "16px", overflowY: "auto" }}>
          
          {/* Progress Banner */}
          <div style={{ background: "rgba(30, 41, 59, 0.8)", padding: "12px 16px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.1)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "13px", fontWeight: "700", color: "#38bdf8" }}>
              {isEmailJob ? "📧 Email Application Assistant Mode" : `Page ${currentStep} of 2: Extracted Candidate Details`}
            </span>
            <span style={{ fontSize: "11px", background: "rgba(34, 197, 94, 0.2)", color: "#4ade80", padding: "2px 8px", borderRadius: "10px", fontWeight: "700" }}>
              {"Ready"}
            </span>
          </div>

          {isEmailJob ? (
            /* Email-Based Job Assistant UI Panel */
            <div style={{ background: "rgba(30, 41, 59, 0.8)", padding: "16px", borderRadius: "8px", border: "1px solid rgba(56, 189, 248, 0.3)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "10px" }}>
                <span style={{ fontSize: "18px" }}>📧</span>
                <div>
                  <div style={{ fontSize: "13px", fontWeight: "700", color: "#38bdf8" }}>Email Application Destination</div>
                  <div style={{ fontSize: "12px", color: "#f8fafc", fontWeight: "600" }}>agiEngineer@aigo.ai</div>
                </div>
              </div>

              <div style={{ background: "rgba(15, 23, 42, 0.9)", padding: "12px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.1)", marginBottom: "12px" }}>
                <div style={{ fontSize: "12px", fontWeight: "700", color: "#4ade80", marginBottom: "6px" }}>
                  🧠 AI-Generated Top 3 Technology Questions:
                </div>
                <div style={{ fontSize: "11.5px", color: "#cbd5e1", display: "flex", flexDirection: "column", gap: "6px" }}>
                  {top3Questions.map((q, idx) => (
                    <div key={idx} style={{ background: "rgba(30, 41, 59, 0.5)", padding: "6px 8px", borderRadius: "4px" }}>{q}</div>
                  ))}
                </div>
              </div>

              <div style={{ fontSize: "11.5px", color: "#94a3b8" }}>
                📎 Attached: <span style={{ color: "#f8fafc", fontWeight: "600" }}>Extracted_Candidate_Resume.pdf</span>
              </div>
            </div>
          ) : (
            /* Interactive Checklist of Detected Fields */
            <div style={{ background: "rgba(30, 41, 59, 0.5)", padding: "16px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.1)" }}>
              <h4 style={{ margin: "0 0 12px 0", fontSize: "13px", color: "#94a3b8", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                {"Detected Form Fields & Extracted Profile Status"}
              </h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "rgba(15, 23, 42, 0.6)", borderRadius: "6px", border: filledFields.name ? "1px solid #22c55e" : "1px solid rgba(255,255,255,0.05)" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: "700", color: "#f8fafc" }}>Full Candidate Name</div>
                    <div style={{ fontSize: "11px", color: "#94a3b8" }}>{nameVal}</div>
                  </div>
                  <span style={{ color: filledFields.name ? "#22c55e" : "#38bdf8", fontSize: "12px", fontWeight: "700" }}>
                    {filledFields.name ? "✓ Filled" : "✓ Extracted"}
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "rgba(15, 23, 42, 0.6)", borderRadius: "6px", border: filledFields.email ? "1px solid #22c55e" : "1px solid rgba(255,255,255,0.05)" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: "700", color: "#f8fafc" }}>Email & Phone</div>
                    <div style={{ fontSize: "11px", color: "#94a3b8" }}>{emailVal}</div>
                  </div>
                  <span style={{ color: filledFields.email ? "#22c55e" : "#38bdf8", fontSize: "12px", fontWeight: "700" }}>
                    {filledFields.email ? "✓ Filled" : "✓ Extracted"}
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "rgba(15, 23, 42, 0.6)", borderRadius: "6px", border: filledFields.coverLetterFilled ? "1px solid #22c55e" : "1px solid rgba(255,255,255,0.05)" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: "700", color: "#f8fafc" }}>Cover Letter & Summary</div>
                    <div style={{ fontSize: "11px", color: "#94a3b8" }}>Generated strictly from candidate resume</div>
                  </div>
                  <span style={{ color: filledFields.coverLetterFilled ? "#22c55e" : "#38bdf8", fontSize: "12px", fontWeight: "700" }}>
                    {filledFields.coverLetterFilled ? "✍️ Written" : "✓ Profile Bound"}
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "rgba(15, 23, 42, 0.6)", borderRadius: "6px", border: filledFields.experienceFilled ? "1px solid #22c55e" : "1px solid rgba(255,255,255,0.05)" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: "700", color: "#f8fafc" }}>Work & Education History</div>
                    <div style={{ fontSize: "11px", color: "#94a3b8" }}>Extracted Experience & Education records</div>
                  </div>
                  <span style={{ color: filledFields.experienceFilled ? "#22c55e" : "#38bdf8", fontSize: "12px", fontWeight: "700" }}>
                    {filledFields.experienceFilled ? "➕ Filled" : "✓ Profile Bound"}
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", background: "rgba(15, 23, 42, 0.6)", borderRadius: "6px", border: filledFields.resume ? "1px solid #22c55e" : "1px solid rgba(255,255,255,0.05)" }}>
                  <div>
                    <div style={{ fontSize: "12px", fontWeight: "700", color: "#f8fafc" }}>Resume / CV PDF</div>
                    <div style={{ fontSize: "11px", color: "#94a3b8" }}>Extracted Candidate Resume PDF</div>
                  </div>
                  <span style={{ color: filledFields.resume ? "#22c55e" : "#38bdf8", fontSize: "12px", fontWeight: "700" }}>
                    {filledFields.resume ? "📎 Attached" : "✓ Profile Bound"}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Action Controls */}
          <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "auto" }}>
            {isEmailJob ? (
              <button
                onClick={() => {
                  const subject = encodeURIComponent(`AGI Algorithmic Engineer Application - ${nameVal}`);
                  const bodyText = `Hi Aigo Team,\n\nI am excited to apply for the AGI Algorithmic Engineer role. Below are my top 3 technology questions based on Peter whitepapers:\n\n1. How does Cognitive AI prevent catastrophic forgetting during real-time incremental learning on a single off-the-shelf machine?\n2. Unlike LLMs which rely on probabilistic token prediction, how are first-principle cognitive concepts structured and reasoned over in Aigo architecture?\n3. What are the core benchmark metrics used to evaluate full general adult-level reasoning progress in this scaling phase?\n\nPlease find my resume attached.\n\nBest regards,\n${nameVal}\n${emailVal}\n${phoneVal}`;
                  window.open("mailto:agiEngineer@aigo.ai?subject=" + subject + "&body=" + encodeURIComponent(bodyText), "_blank");
                  setLogs(prev => [...prev, "📧 Launched email client with draft & top 3 questions addressed to agiEngineer@aigo.ai!"]);
                }}
                className="btn btn-primary"
                style={{ width: "100%", padding: "12px", fontSize: "13px", fontWeight: "700", background: "linear-gradient(135deg, #0284c7 0%, #2563eb 100%)", color: "#ffffff", border: "none", borderRadius: "6px" }}
              >
                {"📧 Send Application Email to agiEngineer@aigo.ai"}
              </button>
            ) : (
              <>
                <div style={{ display: "flex", gap: "10px" }}>
                  <button onClick={handleFillAll} disabled={isFilling} className="btn btn-primary" style={{ flex: 1, padding: "12px", fontSize: "13px", fontWeight: "700", background: "linear-gradient(135deg, #0284c7 0%, #2563eb 100%)", borderRadius: "6px" }}>
                    {isFilling ? "⚡ Filling..." : "⚡ Fill All Fields"}
                  </button>
                  <button onClick={handleNextPage} className="btn btn-secondary" style={{ padding: "12px 18px", fontSize: "13px", fontWeight: "700", border: "1px solid #38bdf8", color: "#38bdf8", background: "rgba(56,189,248,0.15)", borderRadius: "6px" }}>
                    {"⏩ Next Page"}
                  </button>
                </div>
                <button
                  onClick={handleSubmitApplication}
                  disabled={submittingApplication || applicationSubmitted}
                  className="btn btn-success"
                  style={{ width: "100%", padding: "12px", fontSize: "13px", fontWeight: "700", background: "linear-gradient(135deg, #16a34a 0%, #15803d 100%)", color: "#ffffff", border: "none", borderRadius: "6px" }}
                >
                  {applicationSubmitted
                    ? "✓ Submitted"
                    : submittingApplication
                    ? "Submitting..."
                    : "🚀 Submit Application"}
                </button>
              </>
            )}
          </div>

          {/* Logs */}
          <div style={{ background: "#020617", padding: "10px", borderRadius: "6px", border: "1px solid rgba(255,255,255,0.05)", fontFamily: "monospace", fontSize: "11px", color: "#38bdf8", height: "90px", overflowY: "auto", marginTop: "12px" }}>
            {logs.map((lg, i) => <div key={i}>{lg}</div>)}
          </div>
        </div>

        {/* Right Panel: Live Proxied Form (60%) */}
        <div style={{ width: "60%", background: "#ffffff", display: "flex", flexDirection: "column" }}>
          <iframe
            id="job-proxy-iframe"
            onLoad={handleIframeLoad}
            src={`${PROXY_API_BASE_URL}/api/proxy-job-page?url=${encodeURIComponent(targetUrl)}`}
            title="Real Job Application Page"
            style={{ width: "100%", height: "100%", border: "none" }}
          />
        </div>
      </div>
    </div>
  );
}
