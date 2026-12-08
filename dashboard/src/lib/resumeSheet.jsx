import { formatHeaderLink, getSkillsList, safeHtml } from "./resumeData.js";

export const renderVisualResumeSheet = (profile) => {
  const skillsList = getSkillsList(profile?.skills);
  const name = profile?.personal?.name || "Candidate Name";
  const email = profile?.personal?.email || "";
  const phone = profile?.personal?.phone || "";
  const location = profile?.personal?.location || "";
  const linkFormat = profile?.personal?.linkDisplayFormat || "clean";

  const rawLinkedin = profile?.personal?.linkedin || "";
  const rawGithub = profile?.personal?.github || "";
  const rawWebsite = profile?.personal?.website || "";

  const linkedinText = formatHeaderLink(rawLinkedin, linkFormat, "linkedin");
  const githubText = formatHeaderLink(rawGithub, linkFormat, "github");
  const websiteText = formatHeaderLink(rawWebsite, linkFormat, "website");

  const buildHref = (url) => {
    if (!url) return "#";
    if (!url.startsWith("http://") && !url.startsWith("https://")) return `https://${url}`;
    return url;
  };

  const defaultOrder = ['summary', 'skills', 'experience', 'projects', 'education', 'languages'];
  const sectionsOrder = profile?.sectionsOrder && profile.sectionsOrder.length > 0 ? profile.sectionsOrder : defaultOrder;

  const sectionRenderers = {
    summary: () => profile?.summary ? (
      <div key="summary" style={{ marginBottom: "16px" }}>
        <h3 style={{ fontSize: "12px", fontWeight: "bold", textTransform: "uppercase", letterSpacing: "1.2px", borderBottom: "1px solid #0f172a", paddingBottom: "2px", margin: "16px 0 6px 0", color: "#0f172a" }}>
          Professional Summary
        </h3>
        <div style={{ fontSize: "12px", lineHeight: "1.5", color: "#1e293b" }} dangerouslySetInnerHTML={{ __html: safeHtml(profile.summary) }} />
      </div>
    ) : null,

    skills: () => skillsList.length > 0 ? (
      <div key="skills" style={{ marginBottom: "16px" }}>
        <h3 style={{ fontSize: "12px", fontWeight: "bold", textTransform: "uppercase", letterSpacing: "1.2px", borderBottom: "1px solid #0f172a", paddingBottom: "2px", margin: "16px 0 6px 0", color: "#0f172a" }}>
          Technical Skills
        </h3>
        <div style={{ fontSize: "12px", lineHeight: "1.5", color: "#1e293b" }}>
          <strong style={{ color: "#0f172a" }}>Skills: </strong>{skillsList.join(", ")}
        </div>
      </div>
    ) : null,

    experience: () => ((profile?.work_history && profile.work_history.length > 0) || (profile?.experience && profile.experience.length > 0)) ? (
      <div key="experience" style={{ marginBottom: "16px" }}>
        <h3 style={{ fontSize: "12px", fontWeight: "bold", textTransform: "uppercase", letterSpacing: "1.2px", borderBottom: "1px solid #0f172a", paddingBottom: "2px", margin: "16px 0 8px 0", color: "#0f172a" }}>
          Work Experience
        </h3>
        {(profile.work_history || profile.experience || []).map((w, idx) => (
          <div key={idx} style={{ marginBottom: "10px", fontSize: "11.5px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "2px" }}>
              <div>
                <strong style={{ color: "#0f172a", fontSize: "12px" }}>{w.jobTitle || w.position || w.role || "Role"}</strong>
                <span style={{ color: "#334155", fontStyle: "italic" }}> — {w.company || "Company"}</span>
              </div>
              <div style={{ fontWeight: "600", color: "#475569", fontSize: "11px" }}>{w.dates || w.duration || ""}</div>
            </div>
            <div className="resume-bullet-content" style={{ marginTop: "2px", color: "#334155", lineHeight: "1.45" }} dangerouslySetInnerHTML={{ __html: safeHtml(w.description || w.achievements) }} />
          </div>
        ))}
      </div>
    ) : null,

    projects: () => (profile?.projects && profile.projects.length > 0) ? (
      <div key="projects" style={{ marginBottom: "16px" }}>
        <h3 style={{ fontSize: "12px", fontWeight: "bold", textTransform: "uppercase", letterSpacing: "1.2px", borderBottom: "1px solid #0f172a", paddingBottom: "2px", margin: "16px 0 8px 0", color: "#0f172a" }}>
          Key Projects
        </h3>
        {profile.projects.map((p, idx) => (
          <div key={idx} style={{ marginBottom: "10px", fontSize: "11.5px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "2px" }}>
              <strong style={{ color: "#0f172a", fontSize: "12px" }}>{p.name || p.title || "Project"}</strong>
              <div style={{ fontWeight: "600", color: "#475569", fontSize: "11px" }}>{p.dates || p.date || ""}</div>
            </div>
            <div className="resume-bullet-content" style={{ marginTop: "2px", color: "#334155", lineHeight: "1.45" }} dangerouslySetInnerHTML={{ __html: safeHtml(p.description || p.achievements) }} />
          </div>
        ))}
      </div>
    ) : null,

    education: () => (profile?.education && profile.education.length > 0) ? (
      <div key="education" style={{ marginBottom: "16px" }}>
        <h3 style={{ fontSize: "12px", fontWeight: "bold", textTransform: "uppercase", letterSpacing: "1.2px", borderBottom: "1px solid #0f172a", paddingBottom: "2px", margin: "16px 0 8px 0", color: "#0f172a" }}>
          Education
        </h3>
        {profile.education.map((e, idx) => (
          <div key={idx} style={{ marginBottom: "6px", fontSize: "11.5px", display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <div>
              <strong style={{ color: "#0f172a" }}>{e.institution || e.school || "University"}</strong>
              <span style={{ color: "#334155" }}> — {e.degree || e.field_of_study || ""}</span>
            </div>
            <div style={{ fontWeight: "600", color: "#475569", fontSize: "11px" }}>{e.graduationYear || e.dates || e.duration || ""}</div>
          </div>
        ))}
      </div>
    ) : null,

    languages: () => (profile?.languages && profile.languages.length > 0) ? (
      <div key="languages" style={{ marginBottom: "16px" }}>
        <h3 style={{ fontSize: "12px", fontWeight: "bold", textTransform: "uppercase", letterSpacing: "1.2px", borderBottom: "1px solid #0f172a", paddingBottom: "2px", margin: "16px 0 6px 0", color: "#0f172a" }}>
          Languages
        </h3>
        <div style={{ fontSize: "12px", color: "#1e293b" }}>
          {profile.languages.map((l) => `${l.language || l.name} (${l.proficiency || 'Conversational'})`).join(" • ")}
        </div>
      </div>
    ) : null
  };

  return (
    <div className="resume-sheet" style={{ background: "white", color: "#0f172a", padding: "44px 48px", fontFamily: '"EB Garamond", "Garamond", "Georgia", serif', minHeight: "750px", borderRadius: "6px", boxShadow: "0 20px 40px rgba(0,0,0,0.3), 0 0 0 1px rgba(0,0,0,0.05)" }}>
      {/* Header */}
      <div style={{ textAlign: "center", marginBottom: "18px" }}>
        <h1 style={{ margin: "0 0 4px 0", fontSize: "24px", fontWeight: "700", textTransform: "uppercase", letterSpacing: "2px", color: "#0f172a" }}>{name}</h1>
        <div style={{ fontSize: "11px", color: "#475569", display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "6px", fontWeight: "500" }}>
          {[
            email && <span key="e">{email}</span>,
            phone && <span key="p">{phone}</span>,
            location && <span key="loc">{location}</span>,
            linkedinText && <a key="li" href={buildHref(rawLinkedin)} target="_blank" rel="noreferrer" style={{ color: "#2563eb", textDecoration: "none" }}>{linkedinText}</a>,
            githubText && <a key="gh" href={buildHref(rawGithub)} target="_blank" rel="noreferrer" style={{ color: "#2563eb", textDecoration: "none" }}>{githubText}</a>,
            websiteText && <a key="web" href={buildHref(rawWebsite)} target="_blank" rel="noreferrer" style={{ color: "#2563eb", textDecoration: "none" }}>{websiteText}</a>
          ].filter(Boolean).reduce((acc, curr, i) => i === 0 ? [curr] : [...acc, <span key={`sep-${i}`} style={{ color: "#94a3b8" }}>•</span>, curr], [])}
        </div>
      </div>

      {/* Dynamic Ordered Sections */}
      {sectionsOrder.map((secId) => {
        if (sectionRenderers[secId]) return sectionRenderers[secId]();
        if (secId.startsWith("custom_") && profile?.[secId] && profile[secId].length > 0) {
          const customName = secId.replace(/^custom_/, "").replace(/_[0-9]+$/, "").replace(/_/g, " ");
          const title = customName.charAt(0).toUpperCase() + customName.slice(1);
          return (
            <div key={secId} style={{ marginBottom: "16px" }}>
              <h3 style={{ fontSize: "12px", fontWeight: "bold", textTransform: "uppercase", letterSpacing: "1.2px", borderBottom: "1px solid #0f172a", paddingBottom: "2px", margin: "16px 0 8px 0", color: "#0f172a" }}>{title}</h3>
              {profile[secId].map((c, idx) => (
                <div key={idx} style={{ marginBottom: "8px", fontSize: "11.5px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                    <div>
                      <strong style={{ color: "#0f172a" }}>{c.title || "Title"}</strong>
                      <span style={{ color: "#334155", fontStyle: "italic" }}> — {c.subtitle || ""}</span>
                    </div>
                    <div style={{ fontWeight: "600", color: "#475569", fontSize: "11px" }}>{c.dates || ""}</div>
                  </div>
                  <div className="resume-bullet-content" style={{ marginTop: "2px", color: "#334155", lineHeight: "1.45" }} dangerouslySetInnerHTML={{ __html: safeHtml(c.description) }} />
                </div>
              ))}
            </div>
          );
        }
        return null;
      })}
    </div>
  );
};
