import { API_BASE_URL } from "../lib/api.js";
import ProfileEditor, { computeProfileCompleteness } from "../components/ProfileEditor.jsx";
import ResumeBuilder from "../components/ResumeBuilder.jsx";

// Split out of App.jsx: its props are the App state and handlers it uses.
export default function ProfileTab({
  activeProfile,
  activeProfileId,
  activeProfileResumes,
  activeResumeId,
  apiKey,
  deleteResumeVersion,
  handleCreateProfile,
  handleDeleteProfile,
  handleEnhanceSection,
  handleParsePdfUpload,
  handleRenameProfile,
  jobDescription,
  parsingResume,
  profilePageSubTab,
  profiles,
  setActiveProfileId,
  setJobDescription,
  setProfilePageSubTab,
  setProfiles,
  switchResumeVersion,
  triggerSyncToast,
}) {
  return (
    <div>
      <div
        className="page-header"
        style={{
          marginBottom: "20px",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <h1 className="page-title" style={{ margin: 0 }}>{"Personal Profile"}</h1>
            <span
              style={{
                fontSize: "11px",
                fontWeight: "700",
                padding: "3px 10px",
                borderRadius: "20px",
                color: computeProfileCompleteness(activeProfile) >= 80 ? "var(--success)" : "#fb923c",
                background: computeProfileCompleteness(activeProfile) >= 80 ? "rgba(34,197,94,0.12)" : "rgba(251,146,60,0.12)",
                border: `1px solid ${computeProfileCompleteness(activeProfile) >= 80 ? "rgba(34,197,94,0.3)" : "rgba(251,146,60,0.3)"}`,
              }}
            >
              {`${computeProfileCompleteness(activeProfile)}% complete`}
            </span>
          </div>
          <div className="page-subtitle">
            {
              "Configure contact credentials and professional background details"
            }
          </div>
        </div>
        <button
          onClick={() => {
            (localStorage.setItem(
              "ai_apply_profiles",
              JSON.stringify(profiles),
            ),
              localStorage.setItem(
                "ai_apply_profile",
                JSON.stringify(activeProfile),
              ),
              triggerSyncToast());
          }}
          className="btn btn-primary"
        >
          {"Save All Profiles"}
        </button>
      </div>
      <div style={{ display: "flex", gap: "4px", marginBottom: "16px" }}>
        {[{ id: "resume", label: "Resume" }, { id: "profile-details", label: "Profile Details" }].map((t) => (
          <button
            key={t.id}
            onClick={() => setProfilePageSubTab(t.id)}
            style={{
              padding: "8px 18px",
              fontSize: "13px",
              fontWeight: "700",
              background: profilePageSubTab === t.id ? "var(--primary)" : "transparent",
              color: profilePageSubTab === t.id ? "#fff" : "var(--text-muted)",
              border: profilePageSubTab === t.id ? "none" : "1px solid var(--border-color)",
              borderRadius: "8px",
              cursor: "pointer",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div
        className="glass-panel"
        style={{
          padding: "16px",
          marginBottom: "24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
          flexWrap: "wrap",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
          }}
        >
          <span
            style={{
              fontSize: "13px",
              fontWeight: "bold",
              color: "var(--text-muted)",
            }}
          >
            {"Active Profile:"}
          </span>
          <select
            value={activeProfileId}
            onChange={(D) => setActiveProfileId(D.target.value)}
            style={{
              background: "rgba(15,23,42,0.6)",
              border: "1px solid var(--border-color)",
              borderRadius: "6px",
              padding: "8px 12px",
              color: "white",
              fontSize: "13px",
              outline: "none",
              cursor: "pointer",
              minWidth: "180px",
            }}
          >
            {profiles.map((D) => (
              <option value={D.id} key={D.id}>
                {D.name}
              </option>
            ))}
          </select>
        </div>
        <div
          style={{
            display: "flex",
            gap: "8px",
          }}
        >
          <button
            onClick={handleCreateProfile}
            className="btn btn-secondary"
            style={{
              fontSize: "12px",
              padding: "6px 12px",
              display: "flex",
              alignItems: "center",
              gap: "4px",
            }}
          >
            {"➕ New Profile"}
          </button>
          <button
            onClick={() =>
              handleRenameProfile(activeProfileId, activeProfile.name)
            }
            className="btn btn-secondary"
            style={{
              fontSize: "12px",
              padding: "6px 12px",
            }}
          >
            {"✏ Rename"}
          </button>
          <button
            onClick={() => handleDeleteProfile(activeProfileId)}
            className="btn btn-secondary"
            style={{
              fontSize: "12px",
              padding: "6px 12px",
              borderColor: "rgba(239,68,68,0.3)",
              color: "var(--error)",
            }}
          >
            {"🗑 Delete"}
          </button>
        </div>
      </div>
      <div
        className="glass-panel"
        style={{
          padding: "24px",
          marginBottom: "24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          background:
            "linear-gradient(135deg, rgba(56, 189, 248, 0.05) 0%, rgba(168, 85, 247, 0.05) 100%)",
        }}
      >
        <div>
          <h3
            style={{
              margin: 0,
              fontSize: "16px",
              fontWeight: "700",
            }}
          >
            {"Import Details from PDF"}
          </h3>
          <p
            style={{
              margin: "4px 0 0 0",
              fontSize: "13px",
              color: "var(--text-muted)",
            }}
          >
            {
              "Upload a PDF resume to instantly populate all forms using AI extraction."
            }
          </p>
        </div>
        <div>
          <label
            className="btn btn-primary"
            style={{
              display: "inline-flex",
              cursor: "pointer",
              padding: "10px 20px",
              fontSize: "13px",
            }}
          >
            <input
              type="file"
              accept=".pdf"
              onChange={handleParsePdfUpload}
              style={{
                display: "none",
              }}
            />
            {parsingResume ? "Parsing PDF..." : "Upload PDF Resume"}
          </label>
        </div>
      </div>
      <div
        className="glass-panel"
        style={{
          padding: "16px",
          marginBottom: "24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
          flexWrap: "wrap",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
          }}
        >
          <span
            style={{
              fontSize: "13px",
              fontWeight: "bold",
              color: "var(--text-muted)",
            }}
          >
            {"Resume Version:"}
          </span>
          <select
            value={activeResumeId}
            onChange={(D) => switchResumeVersion(D.target.value)}
            style={{
              background: "rgba(15,23,42,0.6)",
              border: "1px solid var(--border-color)",
              borderRadius: "6px",
              padding: "8px 12px",
              color: "white",
              fontSize: "13px",
              outline: "none",
              cursor: "pointer",
              minWidth: "180px",
            }}
          >
            {activeProfileResumes.map((D) => (
              <option value={D.id} key={D.id}>
                {D.name}
              </option>
            ))}
          </select>
        </div>
        <div
          style={{
            display: "flex",
            gap: "8px",
          }}
        >
          <button
            onClick={() => {
              var W;
              const D = prompt(
                "Rename resume version:",
                (W = activeProfileResumes.find(
                  (le) => le.id === activeResumeId,
                )) == null
                  ? void 0
                  : W.name,
              );
              D &&
                setProfiles((le) =>
                  le.map((Se) => {
                    if (Se.id === activeProfileId) {
                      const it = (
                        Se.resumes || [
                          {
                            id: "default_resume",
                            name: "Primary Resume",
                            summary: Se.summary || "",
                            skills: Se.skills || [],
                            work_history: Se.work_history || [],
                            education: Se.education || [],
                            projects: Se.projects || [],
                          },
                        ]
                      ).map((ot) =>
                        ot.id === activeResumeId
                          ? {
                              ...ot,
                              name: D,
                            }
                          : ot,
                      );
                      return {
                        ...Se,
                        resumes: it,
                      };
                    }
                    return Se;
                  }),
                );
            }}
            className="btn btn-secondary"
            style={{
              fontSize: "12px",
              padding: "6px 12px",
            }}
          >
            {"✏ Rename Version"}
          </button>
          <button
            onClick={() => deleteResumeVersion(activeResumeId)}
            className="btn btn-secondary"
            style={{
              fontSize: "12px",
              padding: "6px 12px",
              borderColor: "rgba(239,68,68,0.3)",
              color: "var(--error)",
            }}
          >
            {"🗑 Delete Version"}
          </button>
        </div>
      </div>
      <div
        style={{
          marginTop: "24px",
        }}
      >
        {profilePageSubTab === "resume" ? (
          <ResumeBuilder
            profile={activeProfile}
            apiBaseUrl={API_BASE_URL}
            apiKey={apiKey}
            jobDescription={jobDescription}
            setJobDescription={setJobDescription}
            onProfileUpdate={(D) => {
              setProfiles((W) =>
                W.map((le) => {
                  if (le.id === activeProfileId) {
                    const Se = le.resumes || [],
                      Ce = le.activeResumeId || "default_resume",
                      it = Se.map((ot) =>
                        ot.id === Ce
                          ? {
                              ...ot,
                              ...D,
                            }
                          : ot,
                      );
                    return {
                      ...le,
                      ...D,
                      resumes: it,
                    };
                  }
                  return le;
                }),
              );
            }}
          />
        ) : (
          <ProfileEditor
            profile={activeProfile}
            onEnhanceSection={handleEnhanceSection}
            onProfileUpdate={(D) => {
              setProfiles((W) =>
                W.map((le) => {
                  if (le.id === activeProfileId) {
                    const Se = le.resumes || [],
                      Ce = le.activeResumeId || "default_resume",
                      it = Se.map((ot) =>
                        ot.id === Ce
                          ? {
                              ...ot,
                              ...D,
                            }
                          : ot,
                      );
                    return {
                      ...le,
                      ...D,
                      resumes: it,
                    };
                  }
                  return le;
                }),
              );
            }}
          />
        )}
      </div>
    </div>
  );
}
