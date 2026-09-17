import { useState } from "react";

// Mirrors extension/content.js's APPLICATION_DEFAULT_RULES patterns -- used
// here ONLY to decide where a saved answer goes (the structured Application
// Defaults section, reusable across any differently-worded ATS question
// matching the same pattern, vs a one-off savedFieldAnswers entry keyed to
// this exact question text). The actual filling/option-matching logic lives
// solely in content.js; this never touches a live page. Keep these patterns
// in sync with content.js's APPLICATION_DEFAULT_RULES if either changes.
const STRUCTURED_FIELD_RULES = [
  { pattern: /legally authorized to work/i, path: "workAuthorization.authorizedToWork" },
  { pattern: /require.*sponsorship|sponsorship.*visa|need.*sponsorship/i, path: "workAuthorization.needsSponsorship" },
  { pattern: /citizenship/i, path: "citizenship" },
  { pattern: /relocat/i, path: "workPreferences.canRelocate" },
  { pattern: /start.*immediat|available.*start|notice period|earliest.*start/i, path: "workPreferences.startImmediately" },
  { pattern: /reliable transportation|have.*transport/i, path: "workPreferences.hasTransport" },
  { pattern: /in.?person|on.?site|willing to work.*office/i, path: "workPreferences.inPersonOk" },
  { pattern: /accommodation/i, path: "workPreferences.needsAccommodations" },
  { pattern: /previously (worked|employed)|prior employee|former employee/i, path: "background.priorEmployee" },
  { pattern: /(currently hold|do you have|possess)[^.?]{0,25}security clearance/i, path: "background.govClearance" },
  { pattern: /government (agency|ties|relationship)/i, path: "background.govTies" },
  { pattern: /gender/i, path: "voluntarySelfId.gender" },
  { pattern: /race|ethnicity/i, path: "voluntarySelfId.race" },
  { pattern: /veteran/i, path: "voluntarySelfId.veteranStatus" },
  { pattern: /disabilit/i, path: "voluntarySelfId.disabilityStatus" },
];

function normalizeQuestionLabel(text) {
  return (text || "").toLowerCase().replace(/\s+/g, " ").trim();
}

// Splits saved answers into { applicationDefaultsPatch, savedFieldAnswersPatch }
// so the caller can merge each into the right part of the profile.
export function classifyCompleteProfileAnswers(fields, answers) {
  const applicationDefaultsPatch = {};
  const savedFieldAnswersPatch = {};

  fields.forEach((field, idx) => {
    const value = (answers[idx] || "").trim();
    if (!value) return; // leaving a field blank is a valid choice -- never force an answer
    const rule = STRUCTURED_FIELD_RULES.find((r) => r.pattern.test(field.label));
    if (rule) {
      const [group, key] = rule.path.split(".");
      if (key) {
        applicationDefaultsPatch[group] = { ...(applicationDefaultsPatch[group] || {}), [key]: value };
      } else {
        applicationDefaultsPatch[group] = value;
      }
    } else {
      savedFieldAnswersPatch[normalizeQuestionLabel(field.label)] = value;
    }
  });

  return { applicationDefaultsPatch, savedFieldAnswersPatch };
}

// "Review before submit"-style modal: shown when an auto-apply attempt
// returns unfilled required fields (automation_engine.py's
// getUnfilledRequiredFields() safety gate). Answers saved here go into the
// candidate's own profile (Application Defaults or a one-off remembered
// answer) so the SAME question never has to be asked again on a future
// application -- this is the completion of the "never guess, ask once"
// principle already enforced in content.js, not a relaxation of it.
export default function CompleteProfileModal({ fields, companyName, onSave, onCancel, saving }) {
  const [answers, setAnswers] = useState({});
  const setAnswer = (idx, value) => setAnswers((prev) => ({ ...prev, [idx]: value }));

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "20px" }}>
      <div style={{ background: "#fff", borderRadius: "12px", padding: "28px", width: "560px", maxWidth: "100%", maxHeight: "80vh", overflowY: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.3)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
          <span style={{ fontSize: "20px" }}>{"⚠️"}</span>
          <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>{"Complete Your Profile"}</h2>
        </div>
        <p style={{ color: "#64748b", fontSize: "13px", marginBottom: "18px", lineHeight: 1.5 }}>
          {(companyName ? `This application to ${companyName} needs ` : "This application needs ") +
            "the details below. Add them and we'll retry your application."}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {fields.map((field, idx) => (
            <div key={idx}>
              <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#334155", marginBottom: "6px" }}>
                {field.label}
              </label>
              {field.options && field.options.length > 0 ? (
                <select
                  value={answers[idx] || ""}
                  onChange={(e) => setAnswer(idx, e.target.value)}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "14px", background: "#fff" }}
                >
                  <option value="">{"Select..."}</option>
                  {field.options.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={answers[idx] || ""}
                  onChange={(e) => setAnswer(idx, e.target.value)}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "14px", boxSizing: "border-box" }}
                />
              )}
            </div>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "24px" }}>
          <button
            onClick={onCancel}
            disabled={saving}
            style={{ padding: "10px 18px", borderRadius: "8px", border: "1px solid #cbd5e1", background: "#fff", cursor: saving ? "default" : "pointer", fontWeight: 600, opacity: saving ? 0.6 : 1 }}
          >
            {"Cancel"}
          </button>
          <button
            onClick={() => onSave(classifyCompleteProfileAnswers(fields, answers))}
            disabled={saving}
            style={{ padding: "10px 18px", borderRadius: "8px", border: "none", background: "#059669", color: "#fff", cursor: saving ? "default" : "pointer", fontWeight: 700, opacity: saving ? 0.7 : 1 }}
          >
            {saving ? "Retrying..." : "Save & Retry"}
          </button>
        </div>
      </div>
    </div>
  );
}
