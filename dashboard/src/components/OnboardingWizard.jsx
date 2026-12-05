import { useState, useRef } from "react";
import { toast } from "sonner";
import { ArrowLeft as IconArrowLeft, Copy as IconCopy, Eye as IconEye, EyeOff as IconEyeOff, RefreshCw as IconRefresh, CheckCircle2 as IconCheckCircle, PuzzleIcon as IconPuzzle } from "lucide-react";
import { useExtensionStatus } from "../useExtensionStatus.js";
import {
  WORK_AUTH_BASIS_OPTIONS,
  SPONSORSHIP_OPTIONS,
  RACE_OPTIONS,
  GENDER_OPTIONS,
  VETERAN_STATUS_OPTIONS,
  DISABILITY_STATUS_OPTIONS,
  mergeApplicationDefaults,
} from "./ProfileEditor.jsx";

const STEP_TITLES = [
  "Upload your resume",
  "Where do you live?",
  "How should we reach out?",
  "Where can you work?",
  "A few last questions.",
  "Set a password for sites that ask",
  "How should we apply?",
  "Connect your browser extension",
];
const TOTAL_STEPS = STEP_TITLES.length;

function generateStrongPassword() {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ", lower = "abcdefghijkmnpqrstuvwxyz", digits = "23456789", special = "!@#$%^&*";
  const all = upper + lower + digits + special;
  const pick = (set) => set[Math.floor(Math.random() * set.length)];
  let pwd = pick(upper) + pick(lower) + pick(digits) + pick(special);
  for (let i = 0; i < 10; i++) pwd += pick(all);
  return pwd.split("").sort(() => Math.random() - 0.5).join("");
}

function passwordRules(pwd) {
  return [
    { label: "At least 12 characters", pass: pwd.length >= 12 },
    { label: "At least one lowercase letter", pass: /[a-z]/.test(pwd) },
    { label: "At least one uppercase letter", pass: /[A-Z]/.test(pwd) },
    { label: "At least one number", pass: /[0-9]/.test(pwd) },
    { label: "At least one special character", pass: /[^A-Za-z0-9]/.test(pwd) },
  ];
}

// Yes/No(/Prefer not to say) pill toggle -- matches the reference design's onboarding
// screens exactly, distinct from ProfileEditor.jsx's DefaultChoiceField
// (a <select>, used for the same data elsewhere in the app where a dropdown
// fits the denser "Profile Details" layout better).
function PillToggle({ question, hint, value, onChange, includePreferNot }) {
  const options = includePreferNot ? ["Yes", "No", "Prefer not"] : ["Yes", "No"];
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 0", borderBottom: "1px solid var(--border-color)" }}>
      <div>
        <div style={{ fontSize: "14px", fontWeight: "600" }}>{question}</div>
        {hint && <div style={{ fontSize: "11.5px", color: "var(--text-muted)", marginTop: "2px" }}>{hint}</div>}
      </div>
      <div style={{ display: "flex", gap: "0" }}>
        {options.map((opt) => (
          <button
            key={opt}
            onClick={() => onChange(opt)}
            style={{
              padding: "7px 14px",
              fontSize: "12.5px",
              fontWeight: "700",
              border: "1px solid var(--border-color)",
              background: value === opt ? "#0f172a" : "transparent",
              color: value === opt ? "#fff" : "var(--text-main)",
              cursor: "pointer",
            }}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}

// First-run guided setup, following a 6-step signup flow (plus
// the resume-upload step that precedes it). Writes into a local draft and
// only commits to the real profile once, on final completion -- backing out
// mid-wizard never leaves partial writes on the actual profile.
export default function OnboardingWizard({ profile, onComplete, apiBaseUrl, apiKey }) {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(() => ({
    ...profile,
    personal: {
      ...profile.personal,
      // profile.personal predates addressDetails for every existing profile
      // (it's brand new) -- never trust it to already be a full object.
      addressDetails: {
        street: "", city: "", zip: "", county: "", country: "", state: "",
        ...(profile.personal?.addressDetails || {}),
      },
    },
    applicationDefaults: mergeApplicationDefaults(profile.applicationDefaults),
  }));
  const [resumeParseStatus, setResumeParseStatus] = useState("idle"); // idle | parsing | done | error
  const [showPassword, setShowPassword] = useState(false);
  const fileInputRef = useRef(null);

  const patchPersonal = (patch) => setDraft((d) => ({ ...d, personal: { ...d.personal, ...patch } }));
  const patchAddress = (patch) => setDraft((d) => ({ ...d, personal: { ...d.personal, addressDetails: { ...d.personal.addressDetails, ...patch } } }));
  const patchDefaults = (group, patch) =>
    setDraft((d) => ({
      ...d,
      applicationDefaults: {
        ...d.applicationDefaults,
        [group]: patch && typeof patch === "object" && !Array.isArray(patch) ? { ...d.applicationDefaults[group], ...patch } : patch,
      },
    }));

  const handleResumeFile = async (file) => {
    if (!file) return;
    setResumeParseStatus("parsing");
    try {
      const reader = new FileReader();
      const base64Promise = new Promise((resolve) => {
        reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
        reader.readAsDataURL(file);
      });
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`${apiBaseUrl}/api/parse-resume`, {
        method: "POST",
        headers: { "X-Gemini-Key": apiKey || "" },
        body: formData,
      });
      if (!res.ok) throw new Error("Failed to parse resume");
      const parsed = await res.json();
      const pdfBase64 = await base64Promise;

      const workHistory = (parsed.work_history || []).map((w) => ({
        position: w.position || w.role || "",
        company: w.company || "",
        dates: w.duration || w.dates || "",
        achievements: w.achievements || (w.description ? w.description.split("\n").filter(Boolean) : []),
      }));
      const education = (parsed.education || []).map((e) => ({
        institution: e.institution || e.school || "",
        degree: e.degree || "",
        dates: e.duration || e.dates || e.year || "",
      }));
      const parsedPersonal = parsed.personal || {};

      setDraft((d) => ({
        ...d,
        summary: parsed.summary || d.summary || "",
        skills: parsed.skills || d.skills || [],
        work_history: workHistory.length ? workHistory : d.work_history,
        education: education.length ? education : d.education,
        projects: parsed.projects || d.projects || [],
        personal: {
          ...d.personal,
          name: parsedPersonal.name || parsed.name || d.personal.name || "",
          email: parsedPersonal.email || parsed.email || d.personal.email || "",
          phone: parsedPersonal.phone || d.personal.phone || "",
          linkedin: parsedPersonal.linkedin || d.personal.linkedin || "",
          github: parsedPersonal.github || d.personal.github || "",
          website: parsedPersonal.website || d.personal.website || "",
          location: parsedPersonal.location || d.personal.location || "",
        },
        resumes: [{
          id: "default_resume",
          name: "Primary Resume",
          summary: parsed.summary || "",
          skills: parsed.skills || [],
          work_history: workHistory,
          education,
          projects: parsed.projects || [],
          pdfBase64,
        }],
        activeResumeId: "default_resume",
      }));
      setResumeParseStatus("done");
      toast.success("Resume parsed -- we've pre-filled what we could find.");
    } catch (err) {
      setResumeParseStatus("error");
      toast.error("Couldn't parse that resume, but you can still fill in the rest manually.");
    }
  };

  const finish = () => {
    const finalDefaults = { ...draft.applicationDefaults, onboardingCompleted: true };
    onComplete({ ...draft, applicationDefaults: finalDefaults });
  };

  const goNext = () => setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1));
  const goBack = () => setStep((s) => Math.max(0, s - 1));

  const ad = draft.applicationDefaults;
  const citizenshipCountries = ad.citizenshipCountries || [];
  const [citizenshipInput, setCitizenshipInput] = useState("");
  const [countryInput, setCountryInput] = useState("");

  const inputStyle = { width: "100%", padding: "11px 14px", fontSize: "14px", border: "1px solid var(--border-color)", borderRadius: "6px", marginTop: "6px" };
  const labelStyle = { fontSize: "11px", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.4px", color: "var(--text-muted)" };

  return (
    <div style={{ position: "fixed", inset: 0, background: "var(--bg-main, #f8fafc)", zIndex: 300, overflowY: "auto" }}>
      <div style={{ maxWidth: "1000px", margin: "0 auto", padding: "24px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
          <span style={{ fontSize: "13px", color: "var(--text-muted)" }}>{`Step ${step + 1} of ${TOTAL_STEPS}`}</span>
          <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
            {step > 0 && (
              <button onClick={goBack} className="btn btn-secondary" style={{ display: "flex", alignItems: "center", gap: "4px", padding: "5px 10px", fontSize: "12px" }}>
                <IconArrowLeft size={13} />
                {"Back"}
              </button>
            )}
            <button onClick={finish} style={{ background: "none", border: "none", color: "var(--text-muted)", fontSize: "12px", cursor: "pointer", textDecoration: "underline" }}>
              {"Skip for now"}
            </button>
          </div>
        </div>
        <div style={{ height: "4px", background: "var(--border-color)", borderRadius: "2px", marginBottom: "28px" }}>
          <div style={{ height: "100%", width: `${((step + 1) / TOTAL_STEPS) * 100}%`, background: "#0f172a", borderRadius: "2px", transition: "width 0.2s" }} />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "220px 1fr", gap: "40px" }}>
          <div>
            <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "6px" }}>
              {"Resume"}
              <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: resumeParseStatus === "done" ? "var(--success)" : resumeParseStatus === "parsing" ? "#fb923c" : "var(--border-subtle)" }} />
              <span style={{ textTransform: "none", fontWeight: "600", color: resumeParseStatus === "done" ? "var(--success)" : "var(--text-muted)" }}>
                {resumeParseStatus === "done" ? "done" : resumeParseStatus === "parsing" ? "in progress" : resumeParseStatus === "error" ? "skipped" : "not started"}
              </span>
            </div>
            <div style={{ height: "4px", background: "var(--border-color)", borderRadius: "2px", marginTop: "8px", overflow: "hidden" }}>
              <div style={{ height: "100%", width: resumeParseStatus === "done" ? "100%" : resumeParseStatus === "parsing" ? "60%" : "0%", background: "var(--success)", transition: "width 0.3s" }} />
            </div>
            <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "10px", lineHeight: "1.5" }}>
              {"Takes 30-60 seconds. We're pulling your work history and skills while you finish these."}
            </div>
            {step > 0 && (
              <div style={{ marginTop: "20px" }}>
                <div style={{ fontSize: "12px", fontWeight: "700" }}>{"Why we ask"}</div>
                <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px", lineHeight: "1.5" }}>
                  {"Every application asks these. Answer once here, we fill the forms."}
                </div>
              </div>
            )}
          </div>

          <div>
            {step === 0 && (
              <div>
                <div style={labelStyle}>{"RESUME UPLOAD"}</div>
                <h2 style={{ fontSize: "26px", fontWeight: "700", margin: "6px 0 8px" }}>{STEP_TITLES[0]}</h2>
                <p style={{ color: "var(--text-muted)", fontSize: "14px", marginBottom: "20px" }}>
                  {"We'll extract your work history, education, and skills automatically."}
                </p>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  style={{ border: "2px dashed var(--border-color)", borderRadius: "10px", padding: "40px", textAlign: "center", cursor: "pointer" }}
                >
                  <div style={{ fontWeight: "700", marginBottom: "6px" }}>
                    {resumeParseStatus === "done" ? "Resume uploaded -- click to replace" : "Click to upload your resume (PDF or DOCX)"}
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>{resumeParseStatus === "parsing" ? "Parsing..." : "Or continue and add it later from Profile"}</div>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx"
                  style={{ display: "none" }}
                  onChange={(e) => handleResumeFile(e.target.files?.[0])}
                />
                <button onClick={goNext} className="btn btn-primary" style={{ marginTop: "24px", padding: "12px 24px" }}>
                  {"Continue"}
                </button>
              </div>
            )}

            {step === 1 && (
              <div>
                <div style={labelStyle}>{"LOCATION"}</div>
                <h2 style={{ fontSize: "26px", fontWeight: "700", margin: "6px 0 8px" }}>{STEP_TITLES[1]}</h2>
                <p style={{ color: "var(--text-muted)", fontSize: "14px", marginBottom: "20px" }}>
                  {"Most job sites need a full address. We'll fill it in automatically from here."}
                </p>
                <label style={labelStyle}>{"STREET ADDRESS"}</label>
                <input style={inputStyle} placeholder="Start typing your address..." value={draft.personal.addressDetails.street} onChange={(e) => patchAddress({ street: e.target.value })} />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px", marginTop: "18px" }}>
                  <div>
                    <label style={labelStyle}>{"CITY"}</label>
                    <input style={inputStyle} value={draft.personal.addressDetails.city} onChange={(e) => patchAddress({ city: e.target.value })} />
                  </div>
                  <div>
                    <label style={labelStyle}>{"ZIP"}</label>
                    <input style={inputStyle} value={draft.personal.addressDetails.zip} onChange={(e) => patchAddress({ zip: e.target.value })} />
                  </div>
                  <div>
                    <label style={labelStyle}>{"COUNTY / DISTRICT"}</label>
                    <input style={inputStyle} placeholder="Auto-filled from your address" value={draft.personal.addressDetails.county} onChange={(e) => patchAddress({ county: e.target.value })} />
                  </div>
                  <div />
                  <div>
                    <label style={labelStyle}>{"COUNTRY"}</label>
                    <input style={inputStyle} placeholder="Search country..." value={draft.personal.addressDetails.country} onChange={(e) => patchAddress({ country: e.target.value })} />
                  </div>
                  <div>
                    <label style={labelStyle}>{"STATE"}</label>
                    <input style={inputStyle} placeholder="Pick a country first" value={draft.personal.addressDetails.state} onChange={(e) => patchAddress({ state: e.target.value })} />
                  </div>
                </div>
                <button
                  onClick={() => {
                    const a = draft.personal.addressDetails;
                    const combined = [a.city, a.state].filter(Boolean).join(", ");
                    if (combined) patchPersonal({ location: combined });
                    goNext();
                  }}
                  className="btn btn-primary"
                  style={{ marginTop: "24px", padding: "12px 24px" }}
                >
                  {"Continue"}
                </button>
              </div>
            )}

            {step === 2 && (
              <div>
                <div style={labelStyle}>{"CONTACT"}</div>
                <h2 style={{ fontSize: "26px", fontWeight: "700", margin: "6px 0 8px" }}>{STEP_TITLES[2]}</h2>
                <p style={{ color: "var(--text-muted)", fontSize: "14px", marginBottom: "20px" }}>
                  {"Phone and LinkedIn show up on most applications. Skip and we'll use whatever the resume parser finds."}
                </p>
                <label style={labelStyle}>{"PHONE"}</label>
                <input style={inputStyle} placeholder="+1 555 123 4567" value={draft.personal.phone} onChange={(e) => patchPersonal({ phone: e.target.value })} />
                <div style={{ fontSize: "11.5px", color: "var(--text-muted)", marginTop: "6px" }}>{"Example: +1 for US/Canada, +91 for India, etc."}</div>
                <label style={{ ...labelStyle, marginTop: "20px", display: "block" }}>{"LINKEDIN"}</label>
                <input style={inputStyle} placeholder="www.linkedin.com/in/yourname" value={draft.personal.linkedin} onChange={(e) => patchPersonal({ linkedin: e.target.value })} />
                <div style={{ fontSize: "11.5px", color: "var(--text-muted)", marginTop: "6px" }}>{"Asked on basically every Workday / Greenhouse application."}</div>
                <button onClick={goNext} className="btn btn-primary" style={{ marginTop: "24px", padding: "12px 24px" }}>
                  {"Continue"}
                </button>
              </div>
            )}

            {step === 3 && (
              <div>
                <div style={labelStyle}>{"WORK ELIGIBILITY"}</div>
                <h2 style={{ fontSize: "26px", fontWeight: "700", margin: "6px 0 8px" }}>{STEP_TITLES[3]}</h2>
                <p style={{ color: "var(--text-muted)", fontSize: "14px", marginBottom: "20px" }}>
                  {"Add each country you'd take a job in, then answer a couple quick questions. We use this to filter out jobs you can't apply to."}
                </p>
                <label style={labelStyle}>{"COUNTRIES OF CITIZENSHIP"}</label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "8px", marginBottom: "6px" }}>
                  {citizenshipCountries.map((c) => (
                    <span key={c} style={{ background: "#ecfdf5", color: "#059669", padding: "5px 10px", borderRadius: "16px", fontSize: "12.5px", fontWeight: "600", display: "flex", alignItems: "center", gap: "6px" }}>
                      {c}
                      <span
                        style={{ cursor: "pointer" }}
                        onClick={() => patchDefaults("citizenshipCountries", citizenshipCountries.filter((x) => x !== c))}
                      >
                        {"×"}
                      </span>
                    </span>
                  ))}
                </div>
                <input
                  style={inputStyle}
                  placeholder="Type a country and press Enter..."
                  value={citizenshipInput}
                  onChange={(e) => setCitizenshipInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && citizenshipInput.trim()) {
                      const next = [...citizenshipCountries, citizenshipInput.trim()];
                      patchDefaults("citizenshipCountries", next);
                      setDraft((d) => ({ ...d, applicationDefaults: { ...d.applicationDefaults, citizenship: next.join(", ") } }));
                      setCitizenshipInput("");
                    }
                  }}
                />

                <div style={{ marginTop: "24px", padding: "18px", border: "1px solid var(--border-color)", borderRadius: "8px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
                    <div style={{ fontWeight: "700" }}>{ad.workAuthorization.country || "United States"}</div>
                  </div>
                  <label style={labelStyle}>{"TARGET COUNTRY"}</label>
                  <input
                    style={inputStyle}
                    value={ad.workAuthorization.country}
                    onChange={(e) => patchDefaults("workAuthorization", { country: e.target.value })}
                  />
                  <PillToggle
                    question={`Are you legally authorized to work in ${ad.workAuthorization.country || "this country"}?`}
                    value={ad.workAuthorization.authorizedToWork}
                    onChange={(v) => patchDefaults("workAuthorization", { authorizedToWork: v })}
                  />
                  <PillToggle
                    question="Will you now or in the future require employer sponsorship?"
                    value={ad.workAuthorization.needsSponsorship}
                    onChange={(v) => patchDefaults("workAuthorization", { needsSponsorship: v })}
                  />
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginTop: "16px" }}>
                    <div>
                      <label style={labelStyle}>{"AUTHORIZATION BASIS"}</label>
                      <select style={inputStyle} value={ad.workAuthorization.authorizationBasis} onChange={(e) => patchDefaults("workAuthorization", { authorizationBasis: e.target.value })}>
                        <option value="">{"Select..."}</option>
                        {WORK_AUTH_BASIS_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>{"NEEDS SPONSORSHIP?"}</label>
                      <select style={inputStyle} value={ad.workAuthorization.needsSponsorship} onChange={(e) => patchDefaults("workAuthorization", { needsSponsorship: e.target.value })}>
                        <option value="">{"Select..."}</option>
                        {SPONSORSHIP_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    </div>
                  </div>
                </div>
                <button onClick={goNext} className="btn btn-primary" style={{ marginTop: "24px", padding: "12px 24px" }}>
                  {"Continue"}
                </button>
              </div>
            )}

            {step === 4 && (
              <div>
                <div style={labelStyle}>{"QUICK CHECKLIST"}</div>
                <h2 style={{ fontSize: "26px", fontWeight: "700", margin: "6px 0 8px" }}>{STEP_TITLES[4]}</h2>
                <p style={{ color: "var(--text-muted)", fontSize: "14px", marginBottom: "10px" }}>
                  {"Tap through. Defaults work for most people. Only change what applies."}
                </p>

                <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-muted)", marginTop: "18px" }}>{"Preferences"}</div>
                <PillToggle question="Open to in-person work?" value={ad.workPreferences.inPersonOk} onChange={(v) => patchDefaults("workPreferences", { inPersonOk: v })} />
                <PillToggle question="Willing to relocate?" value={ad.workPreferences.canRelocate} onChange={(v) => patchDefaults("workPreferences", { canRelocate: v })} />
                <PillToggle question="Can start immediately?" value={ad.workPreferences.startImmediately} onChange={(v) => patchDefaults("workPreferences", { startImmediately: v })} />
                <PillToggle question="Reliable transportation?" value={ad.workPreferences.hasTransport} onChange={(v) => patchDefaults("workPreferences", { hasTransport: v })} />
                <PillToggle
                  question="Need workplace accommodations?"
                  hint="Disability, religious, or other."
                  value={ad.workPreferences.needsAccommodations}
                  onChange={(v) => patchDefaults("workPreferences", { needsAccommodations: v })}
                  includePreferNot
                />

                <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-muted)", marginTop: "22px" }}>{"Background"}</div>
                <PillToggle question="Active government clearance?" value={ad.background.govClearance} onChange={(v) => patchDefaults("background", { govClearance: v })} />
                <PillToggle question="Family ties to foreign governments?" hint="Employers are required to ask." value={ad.background.govTies} onChange={(v) => patchDefaults("background", { govTies: v })} />

                <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-muted)", marginTop: "22px" }}>{"Diversity & Inclusion (optional)"}</div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", borderBottom: "1px solid var(--border-color)" }}>
                  <span style={{ fontSize: "14px", fontWeight: "600" }}>{"Gender"}</span>
                  <select style={{ ...inputStyle, width: "260px", marginTop: 0 }} value={ad.voluntarySelfId.gender} onChange={(e) => patchDefaults("voluntarySelfId", { gender: e.target.value })}>
                    <option value="">{"Select..."}</option>
                    {GENDER_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 0", borderBottom: "1px solid var(--border-color)" }}>
                  <span style={{ fontSize: "14px", fontWeight: "600" }}>{"Race / Ethnicity"}</span>
                  <select style={{ ...inputStyle, width: "260px", marginTop: 0 }} value={ad.voluntarySelfId.race} onChange={(e) => patchDefaults("voluntarySelfId", { race: e.target.value })}>
                    <option value="">{"Select..."}</option>
                    {RACE_OPTIONS.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                </div>
                <PillToggle question="Veteran status?" value={ad.voluntarySelfId.veteranStatus === VETERAN_STATUS_OPTIONS[1] ? "No" : ad.voluntarySelfId.veteranStatus === VETERAN_STATUS_OPTIONS[0] ? "Yes" : ad.voluntarySelfId.veteranStatus === VETERAN_STATUS_OPTIONS[2] ? "Prefer not" : ""}
                  onChange={(v) => patchDefaults("voluntarySelfId", { veteranStatus: v === "Yes" ? VETERAN_STATUS_OPTIONS[0] : v === "No" ? VETERAN_STATUS_OPTIONS[1] : VETERAN_STATUS_OPTIONS[2] })}
                  includePreferNot
                />
                <PillToggle question="Disability status?" value={ad.voluntarySelfId.disabilityStatus === DISABILITY_STATUS_OPTIONS[0] ? "Yes" : ad.voluntarySelfId.disabilityStatus === DISABILITY_STATUS_OPTIONS[1] ? "No" : ad.voluntarySelfId.disabilityStatus === DISABILITY_STATUS_OPTIONS[2] ? "Prefer not" : ""}
                  onChange={(v) => patchDefaults("voluntarySelfId", { disabilityStatus: v === "Yes" ? DISABILITY_STATUS_OPTIONS[0] : v === "No" ? DISABILITY_STATUS_OPTIONS[1] : DISABILITY_STATUS_OPTIONS[2] })}
                  includePreferNot
                />

                <button onClick={goNext} className="btn btn-primary" style={{ marginTop: "24px", padding: "12px 24px" }}>
                  {"Continue"}
                </button>
              </div>
            )}

            {step === 5 && (
              <div>
                <div style={labelStyle}>{"APPLICATION PASSWORD"}</div>
                <h2 style={{ fontSize: "26px", fontWeight: "700", margin: "6px 0 8px" }}>{STEP_TITLES[5]}</h2>
                <p style={{ color: "var(--text-muted)", fontSize: "14px", marginBottom: "16px" }}>
                  {"Some applications (Workday, iCIMS, Oracle) require you to create an account mid-flow. We use this to sign you up automatically."}
                </p>
                <div style={{ display: "flex", gap: "8px", marginBottom: "16px" }}>
                  {["Workday", "iCIMS", "Oracle", "+ more"].map((chip) => (
                    <span key={chip} style={{ background: "var(--bg-subtle, #f1f5f9)", padding: "5px 12px", borderRadius: "6px", fontSize: "12.5px", fontWeight: "600" }}>{chip}</span>
                  ))}
                </div>
                <div style={{ border: "1px solid var(--border-color)", borderRadius: "8px", padding: "16px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                    <span style={labelStyle}>{"PASSWORD"}</span>
                    <button
                      onClick={() => patchDefaults("atsAccountPassword", generateStrongPassword())}
                      style={{ background: "none", border: "none", color: "var(--primary)", fontSize: "12.5px", fontWeight: "700", cursor: "pointer", display: "flex", alignItems: "center", gap: "4px" }}
                    >
                      <IconRefresh size={12} />
                      {"Generate strong password"}
                    </button>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <input
                      type={showPassword ? "text" : "password"}
                      style={{ ...inputStyle, marginTop: 0, flex: 1 }}
                      value={ad.atsAccountPassword}
                      onChange={(e) => patchDefaults("atsAccountPassword", e.target.value)}
                    />
                    <button onClick={() => setShowPassword((v) => !v)} className="btn btn-secondary" style={{ padding: "8px" }}>
                      {showPassword ? <IconEyeOff size={14} /> : <IconEye size={14} />}
                    </button>
                    <button
                      onClick={() => { navigator.clipboard.writeText(ad.atsAccountPassword); toast.success("Copied."); }}
                      className="btn btn-secondary"
                      style={{ padding: "8px" }}
                    >
                      <IconCopy size={14} />
                    </button>
                  </div>
                  <div style={{ marginTop: "14px", display: "flex", flexDirection: "column", gap: "6px" }}>
                    {passwordRules(ad.atsAccountPassword).map((r) => (
                      <div key={r.label} style={{ fontSize: "12.5px", color: r.pass ? "var(--success)" : "var(--text-muted)", display: "flex", alignItems: "center", gap: "6px" }}>
                        {r.pass ? "✓" : "○"} {r.label}
                      </div>
                    ))}
                  </div>
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "10px" }}>{"Stored with the rest of your profile."}</div>
                <button onClick={goNext} className="btn btn-primary" style={{ marginTop: "24px", padding: "12px 24px" }}>
                  {"Save & continue"}
                </button>
              </div>
            )}

            {step === 6 && (
              <div>
                <h2 style={{ fontSize: "26px", fontWeight: "700", margin: "6px 0 8px" }}>{STEP_TITLES[6]}</h2>
                <p style={{ color: "var(--text-muted)", fontSize: "14px", marginBottom: "20px" }}>{"You can change these anytime from settings."}</p>

                <div style={{ border: "1px solid var(--border-color)", borderRadius: "8px", overflow: "hidden", marginBottom: "16px" }}>
                  <div style={{ ...labelStyle, background: "var(--bg-subtle, #f1f5f9)", padding: "10px 16px" }}>{"RESUME OPTIMIZATION"}</div>
                  {[
                    { v: "off", label: "Off", desc: "Send your resume exactly as uploaded." },
                    { v: "honest", label: "Honest", desc: "Reorder and emphasize experience that's relevant to each job." },
                    { v: "aggressive", label: "Aggressive", desc: "Rewrite content to match the job description closely." },
                  ].map((opt) => (
                    <label key={opt.v} style={{ display: "flex", gap: "10px", padding: "14px 16px", borderTop: "1px solid var(--border-color)", cursor: "pointer", background: ad.resumeOptimizationLevel === opt.v ? "var(--bg-subtle, #f8fafc)" : "transparent" }}>
                      <input type="radio" checked={ad.resumeOptimizationLevel === opt.v} onChange={() => patchDefaults("resumeOptimizationLevel", opt.v)} style={{ marginTop: "3px" }} />
                      <div>
                        <div style={{ fontWeight: "700", fontSize: "14px" }}>{opt.label}</div>
                        <div style={{ fontSize: "12.5px", color: "var(--text-muted)" }}>{opt.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>

                <div style={{ border: "1px solid var(--border-color)", borderRadius: "8px", overflow: "hidden", marginBottom: "16px" }}>
                  <div style={{ ...labelStyle, background: "var(--bg-subtle, #f1f5f9)", padding: "10px 16px" }}>{"COVER LETTER"}</div>
                  <div style={{ padding: "14px 16px", fontSize: "12.5px", color: "var(--text-muted)" }}>
                    {"Generated automatically when a job asks for one. Tailored to the role from your profile. No setup needed."}
                  </div>
                </div>

                <div style={{ border: "1px solid var(--border-color)", borderRadius: "8px", overflow: "hidden" }}>
                  <div style={{ ...labelStyle, background: "var(--bg-subtle, #f1f5f9)", padding: "10px 16px" }}>{"REVIEW BEFORE SUBMIT"}</div>
                  {[
                    { v: true, label: "On", desc: "Pause on a review screen so you can check and edit each application before it's submitted." },
                    { v: false, label: "Off", desc: "Submit applications automatically once they're filled." },
                  ].map((opt) => (
                    <label key={String(opt.v)} style={{ display: "flex", gap: "10px", padding: "14px 16px", borderTop: "1px solid var(--border-color)", cursor: "pointer", background: ad.reviewBeforeSubmit === opt.v ? "var(--bg-subtle, #f8fafc)" : "transparent" }}>
                      <input type="radio" checked={ad.reviewBeforeSubmit === opt.v} onChange={() => patchDefaults("reviewBeforeSubmit", opt.v)} style={{ marginTop: "3px" }} />
                      <div>
                        <div style={{ fontWeight: "700", fontSize: "14px" }}>{opt.label}</div>
                        <div style={{ fontSize: "12.5px", color: "var(--text-muted)" }}>{opt.desc}</div>
                      </div>
                    </label>
                  ))}
                  <div style={{ padding: "12px 16px", fontSize: "11px", color: "var(--text-muted)", borderTop: "1px solid var(--border-color)" }}>
                    {"Available for Ashby, Greenhouse, Lever, Oracle Recruiting, SmartRecruiters, Workday, Gem, BambooHR, BreezyHR, JazzHR, Jobvite, Workable, Zoho Recruit, Paylocity, Rippling, UltiPro / UKG, Dover, Naukri and BrassRing. Other ATSes apply normally for now."}
                  </div>
                </div>

                <button onClick={goNext} className="btn btn-primary" style={{ marginTop: "24px", padding: "12px 24px" }}>
                  {"Continue"}
                </button>
              </div>
            )}

            {step === 7 && <ExtensionConnectStep onFinish={finish} />}
          </div>
        </div>
      </div>
    </div>
  );
}

// Everything above this point works from the profile alone -- but none of it
// matters if the browser extension isn't actually installed, since that's
// what performs the real autofill on job sites. This is the step that used
// to not exist: a user could finish the whole wizard, land on the
// dashboard, and only discover autofill "just doesn't work" the first time
// they tried it on a real job posting. Detection is via useExtensionStatus
// (content.js marks the shared DOM on load); there's deliberately no
// install-CTA link here yet -- the extension isn't on the Chrome Web Store
// yet, so a real link isn't available, and a fake one would be worse than
// none.
function ExtensionConnectStep({ onFinish }) {
  const { status, recheck } = useExtensionStatus();
  const labelStyle = { fontSize: "11px", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.4px", color: "var(--text-muted)" };

  return (
    <div>
      <div style={labelStyle}>{"BROWSER EXTENSION"}</div>
      <h2 style={{ fontSize: "26px", fontWeight: "700", margin: "6px 0 8px" }}>{STEP_TITLES[7]}</h2>
      <p style={{ color: "var(--text-muted)", fontSize: "14px", marginBottom: "20px" }}>
        {"Everything so far is your profile. The extension is what actually fills the forms on job sites -- without it, autofill won't do anything."}
      </p>

      <div
        style={{
          border: `1px solid ${status === "installed" ? "var(--success)" : "var(--border-color)"}`,
          borderRadius: "10px",
          padding: "24px",
          display: "flex",
          alignItems: "center",
          gap: "16px",
          background: status === "installed" ? "#ecfdf5" : "transparent",
        }}
      >
        {status === "installed" ? (
          <IconCheckCircle size={28} color="var(--success)" />
        ) : (
          <IconPuzzle size={28} color="var(--text-muted)" />
        )}
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: "700", fontSize: "15px" }}>
            {status === "checking" && "Checking for the extension..."}
            {status === "installed" && "Extension connected"}
            {status === "not-installed" && "Extension not detected"}
          </div>
          <div style={{ fontSize: "12.5px", color: "var(--text-muted)", marginTop: "4px" }}>
            {status === "checking" && "This only takes a second."}
            {status === "installed" && "You're ready to autofill real applications."}
            {status === "not-installed" &&
              "Install the AI-Apply extension, then come back to this tab and click Recheck (or just reload the page)."}
          </div>
        </div>
        {status === "not-installed" && (
          <button onClick={recheck} className="btn btn-secondary" style={{ display: "flex", alignItems: "center", gap: "6px", padding: "8px 14px" }}>
            <IconRefresh size={13} />
            {"Recheck"}
          </button>
        )}
      </div>

      <button onClick={onFinish} className="btn btn-primary" style={{ marginTop: "24px", padding: "12px 24px" }}>
        {status === "installed" ? "Finish setup" : "Finish setup anyway"}
      </button>
    </div>
  );
}
