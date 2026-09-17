/**
 * App.jsx — RECOVERED from the live production bundle at https://ai-apply-dashboard.web.app
 * (dashboard/index-<hash>.js, ~1.4MB minified, no source map available).
 *
 * This file was reconstructed by de-minifying and beautifying the deployed JS bundle,
 * then renaming mangled identifiers back to meaningful names using scope-safe AST
 * transforms (Babel) plus manual reading of the surrounding logic and UI copy.
 *
 * IMPORTANT — read dashboard/src-recovered-from-live/RECOVERY_NOTES.md before merging
 * this into dashboard/src/. This is best-effort reverse engineering, not a byte-perfect
 * restoration:
 *   - Variable/function names are our best reconstruction based on usage, not the
 *     original author's names.
 *   - JSX is expressed as `x.jsx(Type, props)` / `x.jsxs(Type, props, ...children)`
 *     calls (the compiled "automatic JSX runtime" form) rather than `<Type ... />`
 *     angle-bracket syntax, because the live bundle only contains the compiled form.
 *     A small shim below (`x = { jsx, jsxs, Fragment }`) makes this file runnable
 *     as-is; converting to angle-bracket JSX is optional cosmetic follow-up work.
 *   - Icon components are imported from lucide-react under `IconXxx` aliases so the
 *     internal call sites (already renamed) don't need to be touched again.
 */
import { useState, useEffect, useRef } from "react";
import { jsx, jsxs, Fragment } from "react/jsx-runtime";
const x = { jsx, jsxs, Fragment };
import { toast } from "sonner";
import {
  ArrowRight as IconArrowRight,
  Award as IconAward,
  BookOpen as IconBookOpen,
  Check as IconCheck,
  Copy as IconCopy,
  Download as IconDownload,
  ExternalLink as IconExternalLink,
  FileText as IconFileText,
  Globe as IconGlobe,
  LayoutDashboard as IconLayoutDashboard,
  Lock as IconLock,
  LogOut as IconLogOut,
  MessageSquare as IconMessageSquare,
  Mic as IconMic,
  Moon as IconMoon,
  Plus as IconPlus,
  Search as IconSearch,
  Send as IconSend,
  Settings as IconSettings,
  Sparkles as IconSparkles,
  Sun as IconSun,
  Terminal as IconTerminal,
  Trash2 as IconTrash2,
  User as IconUser,
  Zap as IconZap,
} from "lucide-react";
import {
  subscribeToAuthChanges,
  loadFromCloud,
  saveToCloud,
  signOutUser,
} from "./firebase.js";
import AuthPage from "./components/AuthPage.jsx";
import ProfileEditor from "./components/ProfileEditor.jsx";

const API_BASE_URL =
    "https://ai-apply-backend-414523842687.us-central1.run.app",
  formatUrl = (url) => {
    if (!url) return "";
    const trimmed = url.trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  };
function LandingPageDemoWidget() {
  const [typedText, setTypedText] = useState(""),
    fullText = `Dear Hiring Manager,

I am writing to express my strong interest in the Software Engineer position. With 5+ years of experience building React applications and optimizing database metrics IconAward 40%, I am excited to contribute to your engineering team...`;
  return (
    useEffect(() => {
      let r = 0;
      const i = setInterval(() => {
        (setTypedText(fullText.substring(0, r)),
          r++,
          r > fullText.length &&
            setTimeout(() => {
              r = 0;
            }, 3e3));
      }, 40);
      return () => clearInterval(i);
    }, []),
    x.jsxs("div", {
      className: "demo-widget",
      children: [
        x.jsxs("div", {
          className: "demo-pane",
          children: [
            x.jsx("div", {
              className: "demo-title",
              children: "📄 Candidate Resume",
            }),
            x.jsxs("div", {
              style: {
                fontSize: "12px",
                color: "var(--text-muted)",
                lineHeight: "1.6",
              },
              children: [
                x.jsx("strong", {
                  children: "Name:",
                }),
                " Steve Jobs",
                x.jsx("br", {}),
                x.jsx("strong", {
                  children: "Role:",
                }),
                " Product Leader",
                x.jsx("br", {}),
                x.jsx("strong", {
                  children: "Skills:",
                }),
                " Product Management, React, Mobile Apps",
                x.jsx("br", {}),
                x.jsx("strong", {
                  children: "Experience:",
                }),
                x.jsx("br", {}),
                "• CEO at Apple Inc (1997 - 2011)",
                x.jsx("br", {}),
                "• Founder & CEO at NeXT (1985 - 1996)",
              ],
            }),
          ],
        }),
        x.jsxs("div", {
          className: "demo-pane",
          style: {
            borderLeft: "1px solid var(--border-color)",
          },
          children: [
            x.jsx("div", {
              className: "demo-title",
              children: "✨ AI Cover Letter Generator",
            }),
            x.jsxs("div", {
              style: {
                fontSize: "11px",
                fontFamily: "monospace",
                color: "var(--text-main)",
                whiteSpace: "pre-wrap",
                minHeight: "120px",
                lineHeight: "1.4",
              },
              children: [
                typedText,
                x.jsx("span", {
                  className: "pulse-primary",
                  style: {
                    display: "inline-block",
                    width: "6px",
                    height: "12px",
                    background: "var(--primary)",
                  },
                }),
              ],
            }),
          ],
        }),
      ],
    })
  );
}
const cleanBulletText = (n) =>
  typeof n != "string" ? "" : n.trim().replace(/^[-•*]\s*/, "");
function buildLatexResumeSource(resumeData) {
  var personal_, name, email, phone, linkedin;
  if (!resumeData) return "";
  const e =
      ((personal_ = resumeData.personal) == null ? void 0 : personal_.name) ||
      "Your Name",
    t =
      ((name = resumeData.personal) == null ? void 0 : name.email) ||
      "email@example.com",
    r = ((email = resumeData.personal) == null ? void 0 : email.phone) || "",
    i = ((phone = resumeData.personal) == null ? void 0 : phone.linkedin) || "",
    s =
      ((linkedin = resumeData.personal) == null ? void 0 : linkedin.github) ||
      "";
  let skillsBlock = "";
  resumeData.skills && resumeData.skills.length > 0
    ? (skillsBlock = `\\section{Technical Skills}
 \\begin{itemize}[leftmargin=0.15in, label={}]
    \\small{\\item{
     \\textbf{Skills}{: ${resumeData.skills.join(", ")}}
    }}
 \\end{itemize}
\\vspace{-16pt}`)
    : (skillsBlock = `\\section{Technical Skills}
 \\begin{itemize}[leftmargin=0.15in, label={}]
    \\small{\\item{
     \\textbf{Skills}{: }
    }}
 \\end{itemize}
\\vspace{-16pt}`);
  let workBlock = "";
  resumeData.work_history && resumeData.work_history.length > 0
    ? ((workBlock = `\\section{Work Experience}
  \\resumeSubHeadingListStart
`),
      resumeData.work_history.forEach((w) => {
        const k = w.position || w.role || "Position",
          N = w.company || "Company",
          K = w.duration || w.dates || "Dates",
          ae = w.achievements || [];
        ((workBlock += `    \\resumeSubheading
      {${k}}{${K}}
      {${N}}{}
      \\resumeItemListStart
`),
          ae.length > 0
            ? ae.forEach((ie) => {
                workBlock += `        \\resumeItem{${cleanBulletText(ie)}}
`;
              })
            : typeof w.description == "string" && w.description.trim()
              ? w.description
                  .split(
                    `
`,
                  )
                  .map((ce) => ce.trim().replace(/^[-•*]\s*/, ""))
                  .filter(Boolean)
                  .forEach((ce) => {
                    workBlock += `        \\resumeItem{${ce}}
`;
                  })
              : (workBlock += `        \\resumeItem{}
        \\resumeItem{}
`),
          (workBlock += `      \\resumeItemListEnd

`));
      }),
      (workBlock += `  \\resumeSubHeadingListEnd
\\vspace{-16pt}`))
    : (workBlock = `\\section{Work Experience}
  \\resumeSubHeadingListStart
    \\resumeSubheading
      {Role / Position}{Dates}
      {Company Name}{Location}
      \\resumeItemListStart
        \\resumeItem{}
        \\resumeItem{}
      \\resumeItemListEnd
  \\resumeSubHeadingListEnd
\\vspace{-16pt}`);
  let projectsBlock = "";
  resumeData.projects && resumeData.projects.length > 0
    ? ((projectsBlock = `\\section{Projects}
  \\resumeSubHeadingListStart
`),
      resumeData.projects.forEach((w) => {
        const k = w.name || "Project Name",
          N = w.duration || w.dates || "Dates",
          K = w.achievements || [];
        ((projectsBlock += `    \\resumeProjectHeading
      {\\textbf{${k}}}{${N}}
      \\resumeItemListStart
`),
          K.length > 0
            ? K.forEach((ae) => {
                projectsBlock += `        \\resumeItem{${cleanBulletText(ae)}}
`;
              })
            : typeof w.description == "string" && w.description.trim()
              ? w.description
                  .split(
                    `
`,
                  )
                  .map((ie) => ie.trim().replace(/^[-•*]\s*/, ""))
                  .filter(Boolean)
                  .forEach((ie) => {
                    projectsBlock += `        \\resumeItem{${ie}}
`;
                  })
              : (projectsBlock += `        \\resumeItem{}
`),
          (projectsBlock += `      \\resumeItemListEnd
      \\vspace{-13pt}

`));
      }),
      (projectsBlock += `  \\resumeSubHeadingListEnd
\\vspace{-16pt}`))
    : (projectsBlock = `\\section{Projects}
  \\resumeSubHeadingListStart
    \\resumeProjectHeading
      {\\textbf{Project Name}}{Dates}
      \\resumeItemListStart
        \\resumeItem{}
      \\resumeItemListEnd
  \\resumeSubHeadingListEnd
\\vspace{-16pt}`);
  let educationBlock = "";
  return (
    resumeData.education && resumeData.education.length > 0
      ? ((educationBlock = `\\section{Education}
  \\resumeSubHeadingListStart
`),
        resumeData.education.forEach((w) => {
          const k = w.institution || w.school || "University Name",
            N = w.degree || w.field_of_study || "Degree",
            K = w.duration || w.date || w.graduation || "Dates";
          educationBlock += `    \\resumeSubheading
      {${k}}{${K}}
      {${N}}{}
`;
        }),
        (educationBlock += `  \\resumeSubHeadingListEnd
\\vspace{-16pt}`))
      : (educationBlock = `\\section{Education}
  \\resumeSubHeadingListStart
    \\resumeSubheading
      {University Name}{Dates}
      {Degree}{}
  \\resumeSubHeadingListEnd
\\vspace{-16pt}`),
    `\\documentclass[letterpaper,11pt]{article}

\\usepackage{latexsym}
\\usepackage[empty]{fullpage}
\\usepackage{titlesec}
\\usepackage{marvosym}
\\usepackage[usenames,dvipsnames]{color}
\\usepackage{verbatim}
\\usepackage{enumitem}
\\usepackage[hidelinks]{hyperref}
\\usepackage{fancyhdr}
\\usepackage[english]{babel}
\\usepackage{tabularx}
\\usepackage{fontawesome5}
\\usepackage{multicol}
\\setlength{\\multicolsep}{-3.0pt}
\\setlength{\\columnsep}{-1pt}
\\input{glyphtounicode}

\\pagestyle{fancy}
\\fancyhf{}
\\fancyfoot{}
\\renewcommand{\\headrulewidth}{0pt}
\\renewcommand{\\footrulewidth}{0pt}

\\addtolength{\\oddsidemargin}{-0.6in}
\\addtolength{\\evensidemargin}{-0.5in}
\\addtolength{\\textwidth}{1.19in}
\\addtolength{\\topmargin}{-.7in}
\\addtolength{\\textheight}{1.4in}

\\urlstyle{same}

\\raggedbottom
\\raggedright
\\setlength{\\tabcolsep}{0in}

\\titleformat{\\section}{
  \\vspace{-4pt}\\scshape\\raggedright\\large\\bfseries
}{}{0em}{}[\\color{black}\\titrule \\vspace{-5pt}]

\\pdfgentounicode=1

\\newcommand{\\resumeItem}[1]{
  \\item\\small{{
    {#1 \\vspace{-2pt}}
  }}
}

\\newcommand{\\classesList}[4]{
    \\item\\small{{
        {#1 #2 #3 #4 \\vspace{-2pt}}
  }}
}

\\newcommand{\\resumeSubheading}[4]{
  \\vspace{-2pt}\\item
    \\begin{tabular*}{1.0\\textwidth}[t]{l@{\\extracolsep{\\fill}}r}
      \\textbf{#1} & \\textbf{\\small #2} \\\\
      \\textit{\\small#3} & \\textit{\\small #4} \\\\
    \\end{tabular*}\\vspace{-7pt}
}

\\newcommand{\\resumeSubSubheading}[2]{
    \\item
    \\begin{tabular*}{0.97\\textwidth}{l@{\\extracolsep{\\fill}}r}
      \\textit{\\small#1} & \\textit{\\small #2} \\\\
    \\end{tabular*}\\vspace{-7pt}
}

\\newcommand{\\resumeProjectHeading}[2]{
    \\item
    \\begin{tabular*}{1.001\\textwidth}{l@{\\extracolsep{\\fill}}r}
      \\small#1 & \\textbf{\\small #2}\\\\
    \\end{tabular*}\\vspace{-7pt}
}

\\newcommand{\\resumeSubItem}[1]{\\resumeItem{#1}\\vspace{-4pt}}

\\renewcommand\\labelitemi{$\\vcenter{\\hbox{\\tiny$\\bullet$}}$}
\\renewcommand\\labelitemii{$\\vcenter{\\hbox{\\tiny$\\bullet$}}$}

\\newcommand{\\resumeSubHeadingListStart}{\\begin{itemize}[leftmargin=0.0in, label={}]}
\\newcommand{\\resumeSubHeadingListEnd}{\\end{itemize}}
\\newcommand{\\resumeItemListStart}{\\begin{itemize}[leftmargin=0.15in, label=$\\vcenter{\\hbox{\\tiny$\\bullet$}}$]}
\\newcommand{\\resumeItemListEnd}{\\end{itemize}\\vspace{-5pt}}

\\begin{document}

\\begin{center}
    {\\Huge \\scshape ${e}} \\\\ \\vspace{4pt}
    \\small
    ${r ? r + " \\;\\textbar\\; " : ""}
    \\href{mailto:${t}}{${t}}
    ${i ? " \\;\\textbar\\; \\href{" + i + "}{LinkedIn}" : ""}
    ${s ? " \\;\\textbar\\; \\href{" + s + "}{GitHub}" : ""}
    \\vspace{-6pt}
\\end{center}

%-----------PROFESSIONAL SUMMARY-----------
\\section{Professional Summary}
${resumeData.summary || ""}

%-----------TECHNICAL SKILLS-----------
${skillsBlock}

%-----------WORK EXPERIENCE-----------
${workBlock}

%-----------PROJECTS-----------
${projectsBlock}

%-----------EDUCATION-----------
${educationBlock}

\\end{document}`
  );
}
function App() {
  var Y, Z, xe, Je, Qt, _t, zt, Pr, Si, Wr, Yr, Qs, La;
  const [view, setView] = useState("landing"),
    [activeTab, setActiveTab] = useState("overview"),
    [showSyncToast, setShowSyncToast] = useState(!1),
    [copied, setCopied] = useState(!1),
    [theme, setTheme] = useState(
      () => localStorage.getItem("ai_apply_theme") || "dark",
    );
  useEffect(() => {
    (document.documentElement.setAttribute("data-theme", theme),
      localStorage.setItem("ai_apply_theme", theme));
  }, [theme]);
  const [apiKey, setApiKey] = useState(
      () => localStorage.getItem("ai_apply_api_key") || "",
    ),
    [apiKeyVerified, setApiKeyVerified] = useState(!1),
    [verifyingApiKey, setVerifyingApiKey] = useState(!1),
    [firebaseConfig, setFirebaseConfig] = useState(
      () => localStorage.getItem("ai_apply_firebase_config") || "",
    ),
    [cloudSyncing, setCloudSyncing] = useState(!1),
    [automationMode, setAutomationMode] = useState(
      () => localStorage.getItem("ai_apply_app_mode") || "hybrid",
    ),
    [user, setUser] = useState(null),
    [authLoading, setAuthLoading] = useState(!0),
    [skipAuth, setSkipAuth] = useState(
      () => localStorage.getItem("ai_apply_skip_auth") === "true",
    );
  (useEffect(() => {
    localStorage.setItem("ai_apply_skip_auth", skipAuth ? "true" : "false");
  }, [skipAuth]),
    useEffect(() => {
      if (!firebaseConfig) {
        (setAuthLoading(!1), setUser(null));
        return;
      }
      setAuthLoading(!0);
      try {
        const D = subscribeToAuthChanges(firebaseConfig, (W) => {
          (setUser(W), setAuthLoading(!1), W && setSkipAuth(!1));
        });
        return () => D();
      } catch (D) {
        (console.warn("Auth subscription error:", D), setAuthLoading(!1));
      }
    }, [firebaseConfig]));
  const [profiles, setProfiles] = useState(() => {
      const D = localStorage.getItem("ai_apply_profiles");
      if (D)
        try {
          const Ce = JSON.parse(D);
          if (Array.isArray(Ce) && Ce.length > 0) return Ce;
        } catch {}
      const W = localStorage.getItem("ai_apply_profile");
      let le = null;
      if (W)
        try {
          le = JSON.parse(W);
        } catch {}
      return [
        {
          id: "default",
          name: "Default Profile",
          personal: (le == null ? void 0 : le.personal) || {
            name: "",
            email: "",
            phone: "",
            website: "",
            github: "",
            linkedin: "",
            location: "",
          },
          summary: (le == null ? void 0 : le.summary) || "",
          skills: (le == null ? void 0 : le.skills) || [],
          work_history: (le == null ? void 0 : le.work_history) || [
            {
              role: "",
              company: "",
              dates: "",
              description: "",
            },
          ],
        },
      ];
    }),
    [activeProfileId, setActiveProfileId] = useState(
      () => localStorage.getItem("ai_apply_active_profile_id") || "default",
    ),
    activeProfile =
      profiles.find((D) => D.id === activeProfileId) || profiles[0],
    activeProfileResumes = activeProfile.resumes || [
      {
        id: "default_resume",
        name: "Primary Resume",
        summary: activeProfile.summary || "",
        skills: activeProfile.skills || [],
        work_history: activeProfile.work_history || [],
        education: activeProfile.education || [],
        projects: activeProfile.projects || [],
      },
    ],
    activeResumeId = activeProfile.activeResumeId || "default_resume",
    switchResumeVersion = (D) => {
      setProfiles((W) =>
        W.map((le) => {
          if (le.id === activeProfileId) {
            const Se = le.resumes || [
                {
                  id: "default_resume",
                  name: "Primary Resume",
                  summary: le.summary || "",
                  skills: le.skills || [],
                  work_history: le.work_history || [],
                  education: le.education || [],
                  projects: le.projects || [],
                },
              ],
              Ce = Se.find((it) => it.id === D) || Se[0];
            return {
              ...le,
              activeResumeId: Ce.id,
              summary: Ce.summary,
              skills: Ce.skills,
              work_history: Ce.work_history,
              education: Ce.education,
              projects: Ce.projects || [],
              resumes: Se,
            };
          }
          return le;
        }),
      );
    },
    deleteResumeVersion = (D) => {
      const W = activeProfile.resumes || [
        {
          id: "default_resume",
          name: "Primary Resume",
          summary: activeProfile.summary || "",
          skills: activeProfile.skills || [],
          work_history: activeProfile.work_history || [],
          education: activeProfile.education || [],
          projects: activeProfile.projects || [],
        },
      ];
      if (W.length <= 1) {
        alert("You must keep at least one resume version.");
        return;
      }
      if (!confirm("Are you sure you want to delete this resume version?"))
        return;
      const le = W.filter((it) => it.id !== D),
        Se = le[0].id,
        Ce = le[0];
      setProfiles((it) =>
        it.map((ot) =>
          ot.id === activeProfileId
            ? {
                ...ot,
                activeResumeId: Se,
                summary: Ce.summary,
                skills: Ce.skills,
                work_history: Ce.work_history,
                education: Ce.education,
                projects: Ce.projects || [],
                resumes: le,
              }
            : ot,
        ),
      );
    },
    [applications, setApplications] = useState(() => {
      const D = localStorage.getItem("ai_apply_applications");
      if (D)
        try {
          return JSON.parse(D);
        } catch {}
      return [];
    }),
    [parsingResume, setParsingResume] = useState(!1),
    [jobDescription, setJobDescription] = useState(
      () => localStorage.getItem("ai_apply_job_description") || "",
    ),
    [jobCompany, setJobCompany] = useState(
      () => localStorage.getItem("ai_apply_job_company") || "Markel Group",
    ),
    [jobTitle, setJobTitle] = useState(
      () =>
        localStorage.getItem("ai_apply_job_title") || "Generative AI Engineer",
    ),
    [showJobContextEditor, setShowJobContextEditor] = useState(!1),
    [tailoringSubTab, setTailoringSubTab] = useState("resume"),
    [showLatexCode, setShowLatexCode] = useState(!1),
    [coverLetterText, setCoverLetterText] = useState(""),
    [generatingCoverLetter, setGeneratingCoverLetter] = useState(!1),
    [coverLetterError, setCoverLetterError] = useState(""),
    [atsScoreResult, setAtsScoreResult] = useState(null),
    [scoringAts, setScoringAts] = useState(!1),
    [unusedState1_str, setUnusedState1_str] = useState(""),
    [unusedState2_bool, setUnusedState2_bool] = useState(!1),
    [templateType, setTemplateType] = useState("STAR Story"),
    [templateExtraContext, setTemplateExtraContext] = useState(""),
    [templateOutput, setTemplateOutput] = useState(""),
    [compilingTemplate, setCompilingTemplate] = useState(!1),
    [mockQuestions, setMockQuestions] = useState([]),
    [generatingMockQuestions, setGeneratingMockQuestions] = useState(!1),
    [selectedQuestionIndex, setSelectedQuestionIndex] = useState(null),
    [writtenAnswer, setWrittenAnswer] = useState(""),
    [recordingAnswer, setRecordingAnswer] = useState(!1),
    [answerGrade, setAnswerGrade] = useState(null),
    [gradingAnswer, setGradingAnswer] = useState(!1),
    [voiceMode, setVoiceMode] = useState(!1),
    [voiceRoomStage, setVoiceRoomStage] = useState("setup"),
    [interviewType, setInterviewType] = useState("Technical"),
    [interviewDifficulty, setInterviewDifficulty] = useState("Mid"),
    [interviewRole, setInterviewRole] = useState("Software Engineer"),
    [voiceConversation, setVoiceConversation] = useState([]),
    [voiceRoomState, setVoiceRoomState] = useState("loading"),
    [voiceTranscript, setVoiceTranscript] = useState(""),
    [aiSpeechText, setAiSpeechText] = useState(""),
    [voiceFinalFeedback, setVoiceFinalFeedback] = useState(null),
    [voiceTurnNumber, setVoiceTurnNumber] = useState(1),
    [jobSearchQuery, setJobSearchQuery] = useState(""),
    [jobResults, setJobResults] = useState([]),
    [searchingJobs, setSearchingJobs] = useState(!1),
    [personalizedSearch, setPersonalizedSearch] = useState(!0),
    [autoApplyingJobId, setAutoApplyingJobId] = useState(null),
    [autoApplyLogs, setAutoApplyLogs] = useState([]),
    [autoApplyRunning, setAutoApplyRunning] = useState(!1),
    [autoApplyStatus, setAutoApplyStatus] = useState(null),
    [showAddApplicationModal, setShowAddApplicationModal] = useState(!1),
    [newAppCompany, setNewAppCompany] = useState(""),
    [newAppTitle, setNewAppTitle] = useState(""),
    [newAppStatus, setNewAppStatus] = useState("Applied"),
    [newAppDate, setNewAppDate] = useState(
      () => new Date().toISOString().split("T")[0],
    ),
    [followUpTargetApp, setFollowUpTargetApp] = useState(null),
    [generatingFollowUp, setGeneratingFollowUp] = useState(!1),
    [followUpText, setFollowUpText] = useState(""),
    [latexPasscode, setLatexPasscode] = useState(
      () => localStorage.getItem("ai_apply_latex_passcode") || "",
    ),
    [latexResumeCode, setLatexResumeCode] = useState(""),
    [latexAtsScore, setLatexAtsScore] = useState(null),
    [generatingLatexResume, setGeneratingLatexResume] = useState(!1),
    [latexTemplate, setLatexTemplate] = useState("");
  useEffect(() => {
    activeProfile && setLatexTemplate(buildLatexResumeSource(activeProfile));
  }, [activeProfileId, profiles]);
  const [outreachContactName, setOutreachContactName] = useState(""),
    [outreachContactTitle, setOutreachContactTitle] = useState(""),
    [outreachContactAbout, setOutreachContactAbout] = useState(""),
    [generatingOutreach, setGeneratingOutreach] = useState(!1),
    [outreachResult, setOutreachResult] = useState(null);
  (useEffect(() => {
    (localStorage.setItem("ai_apply_profiles", JSON.stringify(profiles)),
      localStorage.setItem("ai_apply_profile", JSON.stringify(activeProfile)));
  }, [profiles, activeProfileId, activeProfile]),
    useEffect(() => {
      localStorage.setItem("ai_apply_active_profile_id", activeProfileId);
    }, [activeProfileId]),
    useEffect(() => {
      localStorage.setItem(
        "ai_apply_applications",
        JSON.stringify(applications),
      );
    }, [applications]),
    useEffect(() => {
      localStorage.setItem("ai_apply_api_key", apiKey);
    }, [apiKey]),
    useEffect(() => {
      localStorage.setItem("ai_apply_app_mode", automationMode);
    }, [automationMode]),
    useEffect(() => {
      localStorage.setItem("ai_apply_firebase_config", firebaseConfig);
    }, [firebaseConfig]),
    useEffect(() => {
      localStorage.setItem("ai_apply_latex_passcode", latexPasscode);
    }, [latexPasscode]),
    useEffect(() => {
      localStorage.setItem("ai_apply_latex_template", latexTemplate);
    }, [latexTemplate]),
    useEffect(() => {
      localStorage.setItem("ai_apply_job_description", jobDescription);
    }, [jobDescription]),
    useEffect(() => {
      localStorage.setItem("ai_apply_job_company", jobCompany);
    }, [jobCompany]),
    useEffect(() => {
      localStorage.setItem("ai_apply_job_title", jobTitle);
    }, [jobTitle]),
    useEffect(() => {
      const D = () => {
        (console.log(
          "[AI-Apply Web Sync] Received custom sync event from extension. Reloading context parameters...",
        ),
          setJobDescription(
            localStorage.getItem("ai_apply_job_description") || "",
          ),
          setJobCompany(
            localStorage.getItem("ai_apply_job_company") || "Markel Group",
          ),
          setJobTitle(
            localStorage.getItem("ai_apply_job_title") ||
              "Generative AI Engineer",
          ));
      };
      return (
        window.addEventListener("ai_apply_sync", D),
        () => window.removeEventListener("ai_apply_sync", D)
      );
    }, []),
    useEffect(() => {
      if (!firebaseConfig || !user) return;
      (async () => {
        try {
          const W = await loadFromCloud(firebaseConfig, "users", user.uid);
          W &&
            (console.log("[Firebase] Successfully retrieved cloud data."),
            W.profiles && Array.isArray(W.profiles) && setProfiles(W.profiles),
            W.activeProfileId && setActiveProfileId(W.activeProfileId),
            W.applications &&
              Array.isArray(W.applications) &&
              setApplications(W.applications),
            W.apiKey && setApiKey(W.apiKey));
        } catch (W) {
          console.warn("[Firebase] Initial load failed: ", W);
        }
      })();
    }, [firebaseConfig, user]),
    useEffect(() => {
      if (!firebaseConfig || !user) return;
      const D = setTimeout(async () => {
        setCloudSyncing(!0);
        try {
          (await saveToCloud(firebaseConfig, "users", user.uid, {
            profiles: profiles,
            activeProfileId: activeProfileId,
            applications: applications,
            apiKey: apiKey,
          }),
            console.log("[Firebase Cloud Sync] Auto-saved changes."));
        } catch (W) {
          console.warn("[Firebase] Save failed: ", W);
        } finally {
          setCloudSyncing(!1);
        }
      }, 1500);
      return () => clearTimeout(D);
    }, [profiles, activeProfileId, applications, apiKey, firebaseConfig, user]),
    useEffect(() => {
      const D = (W) => {
        W.key === "ai_apply_app_mode" &&
          setAutomationMode(W.newValue || "hybrid");
      };
      return (
        window.addEventListener("storage", D),
        () => window.removeEventListener("storage", D)
      );
    }, []),
    useEffect(() => {
      activeTab === "job-board" && searchJobs();
    }, [activeTab]));
  const handleCreateProfile = () => {
      const D = prompt(
        "Enter a name for the new candidate profile (e.g. 'Backend Engineer'):",
      );
      if (!D) return;
      const W = Date.now().toString(),
        le = {
          id: W,
          name: D,
          personal: {
            name: "",
            email: "",
            phone: "",
            website: "",
            github: "",
            linkedin: "",
            location: "",
          },
          summary: "",
          skills: [],
          work_history: [
            {
              role: "",
              company: "",
              dates: "",
              description: "",
            },
          ],
        };
      (setProfiles((Se) => [...Se, le]), setActiveProfileId(W));
    },
    handleDeleteProfile = (D) => {
      if (profiles.length <= 1) {
        alert("You must keep at least one profile.");
        return;
      }
      if (!confirm("Are you sure you want to delete this profile?")) return;
      const W = profiles.filter((le) => le.id !== D);
      (setProfiles(W), activeProfileId === D && setActiveProfileId(W[0].id));
    },
    handleRenameProfile = (D, W) => {
      const le = prompt("Enter a new name for the profile:", W);
      le &&
        setProfiles((Se) =>
          Se.map((Ce) =>
            Ce.id === D
              ? {
                  ...Ce,
                  name: le,
                }
              : Ce,
          ),
        );
    },
    triggerSyncToast = () => {
      (setShowSyncToast(!0), setTimeout(() => setShowSyncToast(!1), 3e3));
    },
    handleParsePdfUpload = async (D) => {
      const W = D.target.files[0];
      if (!W) return;
      if (!apiKey) {
        alert(
          "Please add your Gemini API Key in the Settings tab first to parse resumes.",
        );
        return;
      }
      const le = prompt(
        "Enter a label for this resume version (e.g. 'Frontend Dev', 'ML Specialist'):",
        W.name.replace(".pdf", ""),
      );
      if (!le) return;
      setParsingResume(!0);
      const Se = new FileReader();
      ((Se.onload = async () => {
        const Ce = Se.result,
          it = new FormData();
        it.append("file", W);
        try {
          const ot = await fetch(`${API_BASE_URL}/api/parse-resume`, {
            method: "POST",
            headers: {
              "X-Gemini-Key": apiKey,
            },
            body: it,
          });
          if (!ot.ok) {
            const Ge = await ot.json();
            throw new Error(Ge.error || "Failed to parse resume");
          }
          const tt = await ot.json(),
            hn = (tt.work_history || []).map((Ge) => {
              let mt = [];
              return (
                Ge.achievements
                  ? (mt = Array.isArray(Ge.achievements)
                      ? Ge.achievements
                      : [Ge.achievements])
                  : Ge.description &&
                    (mt =
                      typeof Ge.description == "string"
                        ? Ge.description
                            .split(
                              `
`,
                            )
                            .map((rn) => rn.trim().replace(/^[-•*]\s*/, ""))
                            .filter(Boolean)
                        : []),
                {
                  position: Ge.position || Ge.role || "",
                  company: Ge.company || "",
                  duration: Ge.duration || Ge.dates || "",
                  achievements: mt,
                }
              );
            }),
            Jt = (tt.education || []).map((Ge) => ({
              institution: Ge.institution || Ge.school || "",
              degree: Ge.degree || Ge.field_of_study || "",
              duration:
                Ge.duration || Ge.dates || Ge.date || Ge.graduation || "",
            })),
            Js = (tt.projects || []).map((Ge) => {
              let mt = [];
              return (
                Ge.achievements
                  ? (mt = Array.isArray(Ge.achievements)
                      ? Ge.achievements
                      : [Ge.achievements])
                  : Ge.description &&
                    (mt =
                      typeof Ge.description == "string"
                        ? Ge.description
                            .split(
                              `
`,
                            )
                            .map((rn) => rn.trim().replace(/^[-*]\s*/, ""))
                            .filter(Boolean)
                        : []),
                {
                  name: Ge.name || "",
                  dates: Ge.dates || Ge.duration || "",
                  achievements: mt,
                  description:
                    Ge.description ||
                    mt.join(`
`),
                }
              );
            });
          (setProfiles((Ge) =>
            Ge.map((mt) => {
              if (mt.id === activeProfileId) {
                const rn = mt.resumes || [
                    {
                      id: "default_resume",
                      name: "Primary Resume",
                      summary: mt.summary || "",
                      skills: mt.skills || [],
                      work_history: mt.work_history || [],
                      education: mt.education || [],
                      projects: mt.projects || [],
                    },
                  ],
                  Qr = {
                    id: Date.now().toString(),
                    name: le,
                    summary: tt.summary || "",
                    skills: tt.skills || [],
                    work_history: hn,
                    education: Jt,
                    projects: Js,
                    pdfBase64: Ce,
                  };
                return {
                  ...mt,
                  activeResumeId: Qr.id,
                  summary: Qr.summary,
                  skills: Qr.skills,
                  work_history: Qr.work_history,
                  education: Qr.education,
                  projects: Qr.projects,
                  resumes: [...rn, Qr],
                };
              }
              return mt;
            }),
          ),
            triggerSyncToast());
        } catch (ot) {
          alert("Error parsing resume: " + ot.message);
        } finally {
          setParsingResume(!1);
        }
      }),
        Se.readAsDataURL(W));
    },
    handleVerifyApiKey = async () => {
      if (apiKey) {
        (setVerifyingApiKey(!0), setApiKeyVerified(!1));
        try {
          const D = await fetch(`${API_BASE_URL}/api/solve-questions`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Gemini-Key": apiKey,
            },
            body: JSON.stringify({
              resumeData: activeProfile,
              questions: ["Hi! Verify connection."],
            }),
          });
          if (D.ok) setApiKeyVerified(!0);
          else
            try {
              const W = await D.json();
              alert(`Verification failed: ${W.error || "Unknown error"}`);
            } catch {
              alert(
                "Invalid API key or backend connection failure. Please confirm backend server is running on port 5005.",
              );
            }
        } catch {
          alert(
            "Error contacting local server. Verify that `python app.py` is running on port 5005.",
          );
        } finally {
          setVerifyingApiKey(!1);
        }
      }
    },
    handleGenerateCoverLetter = async () => {
      if (!apiKey) {
        setCoverLetterError(
          "Please configure your Gemini API Key in Settings first.",
        );
        return;
      }
      if (!jobDescription) {
        setCoverLetterError("Please paste a Job Description.");
        return;
      }
      (setGeneratingCoverLetter(!0),
        setCoverLetterError(""),
        setCoverLetterText(""));
      try {
        const D = await fetch(`${API_BASE_URL}/api/generate-cover-letter`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Gemini-Key": apiKey,
          },
          body: JSON.stringify({
            resumeData: activeProfile,
            jobDescription: jobDescription,
            companyName: jobCompany,
            passcode: latexPasscode,
          }),
        });
        if (!D.ok) {
          const le = await D.json();
          throw new Error(le.error || "Failed generation");
        }
        const W = await D.json();
        (setCoverLetterText(W.coverLetter || ""),
          setApplications((le) => [
            {
              id: Date.now(),
              company: jobCompany,
              title: "Custom Role (Studio)",
              status: "Drafting",
              date: new Date().toISOString().split("T")[0],
            },
            ...le,
          ]));
      } catch (D) {
        setCoverLetterError(D.message || "Failed to contact local AI engine.");
      } finally {
        setGeneratingCoverLetter(!1);
      }
    },
    handleDownloadCoverLetterPdf = async () => {
      var D, W, le, Se, Ce, it;
      try {
        const ot = await fetch(
          `${API_BASE_URL}/api/generate-cover-letter-pdf`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              name:
                ((D = activeProfile.personal) == null ? void 0 : D.name) ||
                "Candidate",
              email:
                ((W = activeProfile.personal) == null ? void 0 : W.email) || "",
              phone:
                ((le = activeProfile.personal) == null ? void 0 : le.phone) ||
                "",
              linkedin:
                ((Se = activeProfile.personal) == null
                  ? void 0
                  : Se.linkedin) || "",
              github:
                ((Ce = activeProfile.personal) == null ? void 0 : Ce.github) ||
                "",
              companyName: jobCompany,
              text: coverLetterText,
            }),
          },
        );
        if (!ot.ok) throw new Error("Failed to generate PDF");
        const tt = await ot.blob(),
          hn = window.URL.createObjectURL(tt),
          Jt = document.createElement("a");
        ((Jt.href = hn),
          (Jt.download = `${(((it = activeProfile.personal) == null ? void 0 : it.name) || "Candidate").replace(/\s+/g, "_")}_CoverLetter.pdf`),
          document.body.appendChild(Jt),
          Jt.click(),
          Jt.remove());
      } catch (ot) {
        alert("PDF download failed: " + ot.message);
      }
    },
    handleDownloadCoverLetterLatex = async () => {
      var D, W, le, Se, Ce, it;
      try {
        const ot = await fetch(`${API_BASE_URL}/api/generate-latex-tex`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name:
              ((D = activeProfile.personal) == null ? void 0 : D.name) ||
              "Candidate",
            email:
              ((W = activeProfile.personal) == null ? void 0 : W.email) ||
              "email@example.com",
            phone:
              ((le = activeProfile.personal) == null ? void 0 : le.phone) || "",
            linkedin:
              ((Se = activeProfile.personal) == null ? void 0 : Se.linkedin) ||
              "",
            github:
              ((Ce = activeProfile.personal) == null ? void 0 : Ce.github) ||
              "",
            companyName: jobCompany,
            text: coverLetterText,
          }),
        });
        if (!ot.ok) throw new Error("Failed to generate LaTeX");
        const tt = await ot.blob(),
          hn = window.URL.createObjectURL(tt),
          Jt = document.createElement("a");
        ((Jt.href = hn),
          (Jt.download = `${(((it = activeProfile.personal) == null ? void 0 : it.name) || "Candidate").replace(/\s+/g, "_")}_CoverLetter.tex`),
          document.body.appendChild(Jt),
          Jt.click(),
          Jt.remove());
      } catch (ot) {
        alert("LaTeX download failed: " + ot.message);
      }
    },
    handleAnalyzeAts = async () => {
      if (!apiKey) {
        alert("Please configure your Gemini API Key in Settings first.");
        return;
      }
      if (!jobDescription) {
        alert("Please paste the target Job Description.");
        return;
      }
      (setScoringAts(!0), setAtsScoreResult(null));
      try {
        const D = await fetch(`${API_BASE_URL}/api/ats-score`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Gemini-Key": apiKey,
          },
          body: JSON.stringify({
            resumeData: activeProfile,
            jobDescription: jobDescription,
          }),
        });
        if (!D.ok) {
          const le = await D.json();
          throw new Error(le.error || "Failed ATS evaluation");
        }
        const W = await D.json();
        setAtsScoreResult(W);
      } catch (D) {
        alert("ATS Optimization Error: " + D.message);
      } finally {
        setScoringAts(!1);
      }
    },
    handleCompileCareerTemplate = async () => {
      if (!apiKey) {
        alert("Please configure your Gemini API Key in Settings first.");
        return;
      }
      (setCompilingTemplate(!0), setTemplateOutput(""));
      try {
        const D = await fetch(`${API_BASE_URL}/api/career-write`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Gemini-Key": apiKey,
          },
          body: JSON.stringify({
            resumeData: activeProfile,
            templateType: templateType,
            extraContext: templateExtraContext,
            passcode: latexPasscode,
          }),
        });
        if (!D.ok) {
          const le = await D.json();
          throw new Error(le.error || "Failed templates compiling");
        }
        const W = await D.json();
        setTemplateOutput(W.text || "");
      } catch (D) {
        alert("Career compiler error: " + D.message);
      } finally {
        setCompilingTemplate(!1);
      }
    },
    handleGenerateLatexResume = async () => {
      if (!apiKey) {
        alert("Please configure your Gemini API Key in Settings first.");
        return;
      }
      if (!jobDescription) {
        alert("Please paste the target Job Description.");
        return;
      }
      if (!latexTemplate) {
        alert("LaTeX Template is empty.");
        return;
      }
      (setGeneratingLatexResume(!0),
        setLatexResumeCode(""),
        setLatexAtsScore(null));
      try {
        const D = await fetch(`${API_BASE_URL}/api/generate-latex-resume`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Gemini-Key": apiKey,
          },
          body: JSON.stringify({
            resumeData: activeProfile,
            jobDescription: jobDescription,
            latexTemplate: latexTemplate,
          }),
        });
        if (!D.ok) {
          const le = await D.json();
          throw new Error(le.error || "Failed LaTeX Resume generation");
        }
        const W = await D.json();
        (setLatexResumeCode(W.latex || ""),
          setLatexAtsScore(W.atsScore || null),
          W.tailoredResumeData &&
            setProfiles((le) =>
              le.map((Se) => {
                if (Se.id === activeProfileId) {
                  const Ce = Se.resumes || [],
                    it = Se.activeResumeId || "default_resume",
                    ot = Ce.map((hn) =>
                      hn.id === it
                        ? {
                            ...hn,
                            personal: {
                              ...hn.personal,
                              ...W.tailoredResumeData.personal,
                            },
                            skills: W.tailoredResumeData.skills || hn.skills,
                            work_history:
                              W.tailoredResumeData.work_history ||
                              hn.work_history,
                            projects:
                              W.tailoredResumeData.projects || hn.projects,
                            education:
                              W.tailoredResumeData.education || hn.education,
                          }
                        : hn,
                    ),
                    tt = ot.find((hn) => hn.id === it);
                  return {
                    ...Se,
                    resumes: ot,
                    personal: {
                      ...Se.personal,
                      ...W.tailoredResumeData.personal,
                    },
                    skills: (tt == null ? void 0 : tt.skills) || Se.skills,
                    work_history:
                      (tt == null ? void 0 : tt.work_history) ||
                      Se.work_history,
                    projects:
                      (tt == null ? void 0 : tt.projects) || Se.projects,
                    education:
                      (tt == null ? void 0 : tt.education) || Se.education,
                  };
                }
                return Se;
              }),
            ));
      } catch (D) {
        alert("LaTeX Resume Studio Error: " + D.message);
      } finally {
        setGeneratingLatexResume(!1);
      }
    },
    handleGenerateOutreach = async () => {
      if (!apiKey) {
        alert("Please configure your Gemini API Key in Settings first.");
        return;
      }
      if (!outreachContactName) {
        alert("Please provide the contact person's name.");
        return;
      }
      if (!outreachContactTitle) {
        alert("Please provide the contact's title/role.");
        return;
      }
      (setGeneratingOutreach(!0), setOutreachResult(null));
      try {
        const D = await fetch(`${API_BASE_URL}/api/generate-outreach`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Gemini-Key": apiKey,
          },
          body: JSON.stringify({
            resumeData: activeProfile,
            contactName: outreachContactName,
            contactTitle: outreachContactTitle,
            contactAbout: outreachContactAbout,
            passcode: latexPasscode,
          }),
        });
        if (!D.ok) {
          const le = await D.json();
          throw new Error(le.error || "Failed outreach generation");
        }
        const W = await D.json();
        setOutreachResult(W);
      } catch (D) {
        alert("Outreach Studio Error: " + D.message);
      } finally {
        setGeneratingOutreach(!1);
      }
    },
    handleGenerateMockQuestions = async () => {
      if (!apiKey) {
        alert("Please configure your Gemini API Key in Settings first.");
        return;
      }
      if (!jobDescription) {
        alert("Please paste a target Job Description.");
        return;
      }
      (setGeneratingMockQuestions(!0),
        setMockQuestions([]),
        setSelectedQuestionIndex(null),
        setWrittenAnswer(""),
        setAnswerGrade(null));
      try {
        const D = await fetch(`${API_BASE_URL}/api/mock-coach`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Gemini-Key": apiKey,
          },
          body: JSON.stringify({
            resumeData: activeProfile,
            jobDescription: jobDescription,
          }),
        });
        if (!D.ok) {
          const le = await D.json();
          throw new Error(le.error || "Failed mock generation");
        }
        const W = await D.json();
        setMockQuestions(W.questions || []);
      } catch (D) {
        alert("Error: " + D.message);
      } finally {
        setGeneratingMockQuestions(!1);
      }
    },
    handleToggleMicRecording = () => {
      if (!("webkitSpeechRecognition" in window)) {
        alert(
          "Speech recognition is not supported in this browser version. Please type your response.",
        );
        return;
      }
      const D = new webkitSpeechRecognition();
      ((D.continuous = !1),
        (D.interimResults = !1),
        (D.lang = "en-IconGlobe"),
        (D.onstart = () => {
          setRecordingAnswer(!0);
        }),
        (D.onresult = (W) => {
          const le = W.results[0][0].transcript;
          setWrittenAnswer((Se) => (Se ? Se + " " : "") + le);
        }),
        (D.onerror = (W) => {
          (setRecordingAnswer(!1),
            alert("Speech capturing failed: " + W.error));
        }),
        (D.onend = () => {
          setRecordingAnswer(!1);
        }),
        D.start());
    };
  let voiceRecognitionRef = null;
  const speakText = (D, W) => {
      if (typeof window > "u") return;
      window.speechSynthesis.cancel();
      const le = new SpeechSynthesisUtterance(D);
      ((le.rate = 1), (le.pitch = 1));
      const Ce = window.speechSynthesis
        .getVoices()
        .find(
          (it) =>
            it.lang.startsWith("en") &&
            (it.name.includes("Google") || it.name.includes("Natural")),
        );
      (Ce && (le.voice = Ce),
        (le.onend = () => {
          W && W();
        }),
        window.speechSynthesis.speak(le));
    },
    startVoiceListening = () => {
      const D = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!D) {
        alert("Speech recognition not supported in this browser version.");
        return;
      }
      ((voiceRecognitionRef = new D()),
        (voiceRecognitionRef.continuous = !0),
        (voiceRecognitionRef.interimResults = !1),
        (voiceRecognitionRef.lang = "en-IconGlobe"),
        (voiceRecognitionRef.onstart = () => {
          setVoiceRoomState("listening");
        }),
        (voiceRecognitionRef.onresult = (W) => {
          const le = W.results[W.results.length - 1][0].transcript;
          setVoiceTranscript((Se) => (Se ? Se + " " : "") + le);
        }),
        (voiceRecognitionRef.onerror = (W) => {
          W.error !== "no-speech" &&
            console.error("Speech Recognition Error:", W.error);
        }),
        voiceRecognitionRef.start());
    },
    stopVoiceListening = () => {
      if (voiceRecognitionRef) {
        try {
          voiceRecognitionRef.stop();
        } catch {}
        voiceRecognitionRef = null;
      }
    },
    startVoiceInterview = async () => {
      if (!apiKey) {
        alert("API key missing. Load in settings.");
        return;
      }
      (setVoiceConversation([]),
        setVoiceRoomStage("room"),
        setVoiceRoomState("loading"),
        setVoiceTranscript(""),
        setAiSpeechText(""),
        setVoiceTurnNumber(1));
      try {
        const D = await fetch(
          `${API_BASE_URL}/api/practice-interview/ai-turn`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Gemini-Key": apiKey,
            },
            body: JSON.stringify({
              conversation: [],
              role: interviewRole,
              interviewType: interviewType,
              difficulty: interviewDifficulty,
              turnNumber: 1,
              totalTurns: 5,
              jobDescription: jobDescription,
            }),
          },
        );
        if (!D.ok) throw new Error("Voice turn generation failed");
        const le = (await D.json()).text;
        (setAiSpeechText(le),
          setVoiceConversation([
            {
              role: "ai",
              text: le,
            },
          ]),
          setVoiceRoomState("ai-speaking"),
          speakText(le, () => {
            startVoiceListening();
          }));
      } catch (D) {
        (alert("Voice error: " + D.message), setVoiceRoomStage("setup"));
      }
    },
    submitVoiceAnswer = async () => {
      (stopVoiceListening(), setVoiceRoomState("processing"));
      const D = [
        ...voiceConversation,
        {
          role: "user",
          text: voiceTranscript,
        },
      ];
      if ((setVoiceConversation(D), voiceTurnNumber >= 5))
        try {
          const W = await fetch(
            `${API_BASE_URL}/api/practice-interview/final-feedback`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-Gemini-Key": apiKey,
              },
              body: JSON.stringify({
                conversation: D,
                role: interviewRole,
                interviewType: interviewType,
              }),
            },
          );
          if (!W.ok) throw new Error("Evaluation failed");
          const le = await W.json();
          (setVoiceFinalFeedback(le), setVoiceRoomStage("results"));
        } catch (W) {
          (alert("Evaluation failed: " + W.message),
            setVoiceRoomStage("setup"));
        }
      else {
        const W = voiceTurnNumber + 1;
        (setVoiceTurnNumber(W), setVoiceTranscript(""));
        try {
          const le = await fetch(
            `${API_BASE_URL}/api/practice-interview/ai-turn`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-Gemini-Key": apiKey,
              },
              body: JSON.stringify({
                conversation: D,
                role: interviewRole,
                interviewType: interviewType,
                difficulty: interviewDifficulty,
                turnNumber: W,
                totalTurns: 5,
                jobDescription: jobDescription,
              }),
            },
          );
          if (!le.ok) throw new Error("Voice turn generation failed");
          const Ce = (await le.json()).text;
          (setAiSpeechText(Ce),
            setVoiceConversation([
              ...D,
              {
                role: "ai",
                text: Ce,
              },
            ]),
            setVoiceRoomState("ai-speaking"),
            speakText(Ce, () => {
              startVoiceListening();
            }));
        } catch (le) {
          (alert("Voice turn failed: " + le.message),
            setVoiceRoomStage("setup"));
        }
      }
    },
    endVoiceSession = () => {
      (stopVoiceListening(),
        typeof window < "u" && window.speechSynthesis.cancel(),
        setVoiceRoomStage("setup"));
    },
    handleGradeWrittenAnswer = async () => {
      if (!apiKey) {
        alert("API key missing.");
        return;
      }
      if (selectedQuestionIndex === null || !writtenAnswer) {
        alert("Select a question and answer it first.");
        return;
      }
      (setGradingAnswer(!0), setAnswerGrade(null));
      try {
        const D = await fetch(`${API_BASE_URL}/api/mock-coach/grade`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Gemini-Key": apiKey,
          },
          body: JSON.stringify({
            question: mockQuestions[selectedQuestionIndex],
            answer: writtenAnswer,
            resumeData: activeProfile,
          }),
        });
        if (!D.ok) {
          const le = await D.json();
          throw new Error(le.error || "Failed answer grading");
        }
        const W = await D.json();
        setAnswerGrade(W);
      } catch (D) {
        alert("Grading failed: " + D.message);
      } finally {
        setGradingAnswer(!1);
      }
    },
    searchJobs = async () => {
      var D;
      (setSearchingJobs(!0), setJobResults([]));
      try {
        let W = jobSearchQuery,
          le = "Remote",
          Se = "";
        (personalizedSearch &&
          (!W &&
            activeProfile != null &&
            activeProfile.work_history &&
            activeProfile.work_history.length > 0 &&
            (W = activeProfile.work_history[0].role),
          (D = activeProfile == null ? void 0 : activeProfile.personal) !=
            null &&
            D.location &&
            (le = activeProfile.personal.location),
          activeProfile != null &&
            activeProfile.skills &&
            activeProfile.skills.length > 0 &&
            (Se = activeProfile.skills.join(","))),
          W || (W = "Software Engineer"));
        const Ce = await fetch(
          `${API_BASE_URL}/api/search-jobs?query=${encodeURIComponent(W)}&location=${encodeURIComponent(le)}&skills=${encodeURIComponent(Se)}`,
        );
        if (!Ce.ok) throw new Error("Failed to fetch jobs");
        const it = await Ce.json();
        setJobResults(it);
      } catch (W) {
        alert("Job board error: " + W.message);
      } finally {
        setSearchingJobs(!1);
      }
    },
    handleAutoApply = async (D) => {
      if (!apiKey) {
        alert("Configure API Key in Settings first.");
        return;
      }
      (setAutoApplyingJobId(D.id),
        setAutoApplyRunning(!0),
        setAutoApplyStatus(null),
        setAutoApplyLogs([
          "[AUTO-APPLY] Spawning headless Playwright browser thread...",
          `[AUTO-APPLY] Querying URL: ${D.url}`,
        ]));
      try {
        const W = await fetch(`${API_BASE_URL}/api/auto-apply/submit`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Gemini-Key": apiKey,
          },
          body: JSON.stringify({
            resumeData: activeProfile,
            jobUrl: D.url,
            mode: automationMode,
          }),
        });
        if (!W.ok) throw new Error("Auto-apply request failed");
        const le = await W.json();
        (setAutoApplyLogs((Se) => [...Se, ...le.logs]),
          le.success
            ? (setAutoApplyStatus("success"),
              setApplications((Se) => [
                {
                  id: Date.now(),
                  company: D.company,
                  title: D.title,
                  status:
                    automationMode === "auto"
                      ? "Applied (Auto)"
                      : "Applied (Review)",
                  date: new Date().toISOString().split("T")[0],
                },
                ...Se,
              ]))
            : setAutoApplyStatus("error"));
      } catch (W) {
        (setAutoApplyLogs((le) => [...le, `[AUTO-APPLY ERROR] ${W.message}`]),
          setAutoApplyStatus("error"));
      } finally {
        setAutoApplyRunning(!1);
      }
    },
    copyToClipboard = (D) => {
      (navigator.clipboard.writeText(D),
        setCopied(!0),
        setTimeout(() => setCopied(!1), 2e3));
    },
    handleSaveNewApplication = () => {
      if (!newAppCompany || !newAppTitle) {
        alert("Please enter both Company and Job Title.");
        return;
      }
      const D = {
        id: Date.now(),
        company: newAppCompany,
        title: newAppTitle,
        status: newAppStatus,
        date: newAppDate,
      };
      (setApplications((W) => [D, ...W]),
        setNewAppCompany(""),
        setNewAppTitle(""),
        setNewAppStatus("Applied"),
        setNewAppDate(new Date().toISOString().split("T")[0]),
        setShowAddApplicationModal(!1));
    },
    handleDeleteApplication = (D) => {
      confirm("Are you sure you want to delete this tracked application?") &&
        setApplications((W) => W.filter((le) => le.id !== D));
    },
    handleUpdateApplicationStatus = (D, W) => {
      setApplications((le) =>
        le.map((Se) =>
          Se.id === D
            ? {
                ...Se,
                status: W,
              }
            : Se,
        ),
      );
    },
    exportApplicationsCsv = () => {
      if (applications.length === 0) {
        alert("No applications to export.");
        return;
      }
      const D = ["Company", "Job Title", "Status", "Date Applied"],
        W = applications.map((it) => [
          `"${it.company.replace(/"/g, '""')}"`,
          `"${it.title.replace(/"/g, '""')}"`,
          `"${it.status}"`,
          `"${it.date}"`,
        ]),
        le = [D.join(","), ...W.map((it) => it.join(","))].join(`
`),
        Se = new Blob([le], {
          type: "text/csv;charset=utf-8;",
        }),
        Ce = document.createElement("a");
      ((Ce.href = URL.createObjectURL(Se)),
        Ce.setAttribute(
          "download",
          `AI_Apply_Job_Applications_${new Date().toISOString().split("T")[0]}.csv`,
        ),
        document.body.appendChild(Ce),
        Ce.click(),
        document.body.removeChild(Ce));
    },
    handleGenerateFollowUp = async (D) => {
      if (!apiKey) {
        alert("Configure your Gemini API Key in Settings first.");
        return;
      }
      (setFollowUpTargetApp(D), setGeneratingFollowUp(!0), setFollowUpText(""));
      try {
        const W = await fetch(`${API_BASE_URL}/api/career-write`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Gemini-Key": apiKey,
          },
          body: JSON.stringify({
            resumeData: activeProfile,
            templateType: "LinkedIn Outreach",
            extraContext: `Write a friendly follow-up email/outreach message to ${D.company} regarding my application for the ${D.title} position.`,
          }),
        });
        if (!W.ok) throw new Error("Outreach compiler failed");
        const le = await W.json();
        setFollowUpText(le.text || "");
      } catch (W) {
        (alert("AI follow-up error: " + W.message), setFollowUpTargetApp(null));
      } finally {
        setGeneratingFollowUp(!1);
      }
    };
  return view === "landing"
    ? x.jsxs("div", {
        className: "landing-container",
        style: {
          paddingBottom: "80px",
        },
        children: [
          x.jsxs("div", {
            className: "landing-nav",
            children: [
              x.jsxs("div", {
                className: "logo-container",
                style: {
                  marginBottom: 0,
                },
                children: [
                  x.jsx(IconSparkles, {
                    className: "pulse-primary",
                    style: {
                      color: "var(--primary)",
                    },
                  }),
                  x.jsx("div", {
                    className: "logo-text",
                    children: "AI-Apply Pro",
                  }),
                ],
              }),
              x.jsxs("div", {
                className: "landing-nav-links",
                children: [
                  x.jsx("a", {
                    href: "#features",
                    className: "landing-nav-link",
                    children: "Features",
                  }),
                  x.jsx("a", {
                    href: "#pricing",
                    className: "landing-nav-link",
                    children: "Pricing",
                  }),
                  x.jsx("a", {
                    href: "#reviews",
                    className: "landing-nav-link",
                    children: "Reviews",
                  }),
                ],
              }),
              x.jsxs("button", {
                onClick: () => setView("dashboard"),
                className: "btn btn-primary",
                children: [
                  "Launch Dashboard ",
                  x.jsx(IconArrowRight, {
                    size: 14,
                  }),
                ],
              }),
            ],
          }),
          x.jsxs("div", {
            className: "hero-section",
            children: [
              x.jsx("h1", {
                className: "hero-title",
                children:
                  "Automate Your Entire Job Search With Privacy-First AI",
              }),
              x.jsx("p", {
                className: "hero-subtitle",
                children:
                  "AI-Apply Pro finds high-match roles, tailors your resumes & cover letters, and auto-applies in the background—powered completely IconAward your own API key.",
              }),
              x.jsxs("div", {
                className: "hero-buttons",
                children: [
                  x.jsx("button", {
                    onClick: () => setView("dashboard"),
                    className: "btn btn-primary",
                    style: {
                      padding: "16px 32px",
                      fontSize: "15px",
                    },
                    children: "Start for Free (BYOK)",
                  }),
                  x.jsx("a", {
                    href: `${API_BASE_URL}/sandbox.html`,
                    target: "_blank",
                    rel: "noreferrer",
                    className: "btn btn-secondary",
                    style: {
                      padding: "16px 32px",
                      fontSize: "15px",
                    },
                    children: "Test Extension Sandbox",
                  }),
                ],
              }),
              x.jsx(LandingPageDemoWidget, {}),
            ],
          }),
          x.jsxs("div", {
            id: "features",
            style: {
              padding: "40px 0",
            },
            children: [
              x.jsx("h2", {
                className: "section-title",
                children: "All-In-One AI Job Hunting Toolkit",
              }),
              x.jsx("p", {
                className: "section-subtitle",
                children:
                  "Ditch the manual search fatigue. Get more responses with high-impact automated modules.",
              }),
              x.jsxs("div", {
                className: "grid-container",
                style: {
                  marginBottom: "80px",
                },
                children: [
                  x.jsxs("div", {
                    className: "glass-panel dashboard-card",
                    style: {
                      padding: "32px",
                    },
                    children: [
                      x.jsxs("div", {
                        style: {
                          display: "flex",
                          gap: "12px",
                          alignItems: "center",
                          marginBottom: "16px",
                        },
                        children: [
                          x.jsx(IconZap, {
                            style: {
                              color: "var(--primary)",
                            },
                          }),
                          x.jsx("h3", {
                            style: {
                              margin: 0,
                            },
                            children: "Auto-Apply Feed",
                          }),
                        ],
                      }),
                      x.jsx("p", {
                        style: {
                          color: "var(--text-muted)",
                          fontSize: "13px",
                          lineHeight: "1.5",
                          margin: 0,
                        },
                        children:
                          "Aggregate active remote jobs and trigger background Playwright browser sessions to auto-fill applications with one click.",
                      }),
                    ],
                  }),
                  x.jsxs("div", {
                    className: "glass-panel dashboard-card",
                    style: {
                      padding: "32px",
                    },
                    children: [
                      x.jsxs("div", {
                        style: {
                          display: "flex",
                          gap: "12px",
                          alignItems: "center",
                          marginBottom: "16px",
                        },
                        children: [
                          x.jsx(IconAward, {
                            style: {
                              color: "var(--secondary)",
                            },
                          }),
                          x.jsx("h3", {
                            style: {
                              margin: 0,
                            },
                            children: "ATS Optimizer",
                          }),
                        ],
                      }),
                      x.jsx("p", {
                        style: {
                          color: "var(--text-muted)",
                          fontSize: "13px",
                          lineHeight: "1.5",
                          margin: 0,
                        },
                        children:
                          "Identify score compatibility against target roles, isolate missing keywords, and download tailored markdown resumes.",
                      }),
                    ],
                  }),
                  x.jsxs("div", {
                    className: "glass-panel dashboard-card",
                    style: {
                      padding: "32px",
                    },
                    children: [
                      x.jsxs("div", {
                        style: {
                          display: "flex",
                          gap: "12px",
                          alignItems: "center",
                          marginBottom: "16px",
                        },
                        children: [
                          x.jsx(IconMessageSquare, {
                            style: {
                              color: "var(--success)",
                            },
                          }),
                          x.jsx("h3", {
                            style: {
                              margin: 0,
                            },
                            children: "Mock Coach",
                          }),
                        ],
                      }),
                      x.jsx("p", {
                        style: {
                          color: "var(--text-muted)",
                          fontSize: "13px",
                          lineHeight: "1.5",
                          margin: 0,
                        },
                        children:
                          "Simulate role-specific technical and behavioral mock interview sessions using voice-to-text inputs and receive structural grades.",
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
          x.jsxs("div", {
            id: "pricing",
            style: {
              padding: "40px 0",
            },
            children: [
              x.jsx("h2", {
                className: "section-title",
                children: "100% Free & Open Source",
              }),
              x.jsx("p", {
                className: "section-subtitle",
                children:
                  "No subscriptions, no credits, no limitations. Run everything locally on your own terms.",
              }),
              x.jsx("div", {
                className: "pricing-grid",
                style: {
                  gridTemplateColumns: "1fr",
                  maxWidth: "600px",
                  margin: "0 auto 80px auto",
                },
                children: x.jsxs("div", {
                  className: "glass-panel pricing-card featured",
                  style: {
                    padding: "40px",
                  },
                  children: [
                    x.jsx("span", {
                      className: "pricing-badge",
                      children: "UNLIMITED",
                    }),
                    x.jsxs("div", {
                      children: [
                        x.jsx("h3", {
                          style: {
                            fontSize: "22px",
                            margin: "0 0 8px 0",
                            color: "var(--primary)",
                          },
                          children: "Self-Hosted BYOK Edition",
                        }),
                        x.jsxs("div", {
                          style: {
                            fontSize: "36px",
                            fontWeight: "800",
                            margin: "16px 0",
                            color: "var(--text-main)",
                          },
                          children: [
                            "$0 ",
                            x.jsx("span", {
                              style: {
                                fontSize: "14px",
                                color: "var(--text-muted)",
                              },
                              children: "/ forever",
                            }),
                          ],
                        }),
                        x.jsx("p", {
                          style: {
                            fontSize: "14px",
                            color: "var(--text-muted)",
                            lineHeight: "1.6",
                            marginBottom: "24px",
                          },
                          children:
                            "Enjoy all premium features without paying for marked-up SaaS subscriptions. Supply your personal Gemini API Key and pay only direct Google API costs (fractions of a cent).",
                        }),
                        x.jsxs("div", {
                          style: {
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: "16px",
                            textAlign: "left",
                            marginBottom: "24px",
                          },
                          children: [
                            x.jsxs("ul", {
                              style: {
                                paddingLeft: "20px",
                                fontSize: "13px",
                                color: "#cbd5e1",
                                lineHeight: "2",
                                margin: 0,
                              },
                              children: [
                                x.jsx("li", {
                                  children: "100% Free & Open-Source",
                                }),
                                x.jsx("li", {
                                  children: "Bring Your Own Key (BYOK)",
                                }),
                                x.jsx("li", {
                                  children: "Unlimited Resume Tailoring",
                                }),
                                x.jsx("li", {
                                  children: "Unlimited Cover Letters",
                                }),
                              ],
                            }),
                            x.jsxs("ul", {
                              style: {
                                paddingLeft: "20px",
                                fontSize: "13px",
                                color: "#cbd5e1",
                                lineHeight: "2",
                                margin: 0,
                              },
                              children: [
                                x.jsx("li", {
                                  children: "One-Click Auto-Apply Feed",
                                }),
                                x.jsx("li", {
                                  children: "Playwright Browser Automation",
                                }),
                                x.jsx("li", {
                                  children: "Speech-to-Text Mock Coach",
                                }),
                                x.jsx("li", {
                                  children: "Live Voice Interview Buddy",
                                }),
                              ],
                            }),
                          ],
                        }),
                      ],
                    }),
                    x.jsxs("button", {
                      onClick: () => setView("dashboard"),
                      className: "btn btn-primary",
                      style: {
                        width: "100%",
                        justifyContent: "center",
                      },
                      children: [
                        "Launch Free Dashboard ",
                        x.jsx(IconArrowRight, {
                          size: 14,
                        }),
                      ],
                    }),
                  ],
                }),
              }),
            ],
          }),
          x.jsxs("div", {
            id: "reviews",
            style: {
              padding: "40px 0",
            },
            children: [
              x.jsx("h2", {
                className: "section-title",
                children: "Success Stories From Our Users",
              }),
              x.jsx("p", {
                className: "section-subtitle",
                children:
                  "Over 1,166,440+ experienced job seekers are automating their searches.",
              }),
              x.jsxs("div", {
                className: "testimonial-grid",
                children: [
                  x.jsxs("div", {
                    className: "glass-panel testimonial-card",
                    children: [
                      x.jsx("p", {
                        className: "testimonial-text",
                        children:
                          '"Before AI Apply I was stuck in an underpaid role with a terrible boss. A couple of days later I gave AI Apply a try, and within 48 hours the interview requests started rolling in!"',
                      }),
                      x.jsxs("div", {
                        children: [
                          x.jsx("div", {
                            className: "testimonial-author",
                            children: "Alexander K.",
                          }),
                          x.jsx("div", {
                            className: "testimonial-meta",
                            children:
                              "Software Developer • Landed job in 2 weeks",
                          }),
                        ],
                      }),
                    ],
                  }),
                  x.jsxs("div", {
                    className: "glass-panel testimonial-card",
                    children: [
                      x.jsx("p", {
                        className: "testimonial-text",
                        children:
                          '"I got hired IconAward Truist bank! They wrote an amazing cover letter and highlighted my experience beautifully. The responses keep coming, and recruiters call me almost every day."',
                      }),
                      x.jsxs("div", {
                        children: [
                          x.jsx("div", {
                            className: "testimonial-author",
                            children: "Jessica M.",
                          }),
                          x.jsx("div", {
                            className: "testimonial-meta",
                            children:
                              "Financial Analyst • Landed Corporate Role",
                          }),
                        ],
                      }),
                    ],
                  }),
                  x.jsxs("div", {
                    className: "glass-panel testimonial-card",
                    children: [
                      x.jsx("p", {
                        className: "testimonial-text",
                        children:
                          '"Having AIApply find the jobs, tailor my resume, and apply for me automatically makes the whole thing so much easier. I got 4 interviews booked in the first week!"',
                      }),
                      x.jsxs("div", {
                        children: [
                          x.jsx("div", {
                            className: "testimonial-author",
                            children: "Daniel S.",
                          }),
                          x.jsx("div", {
                            className: "testimonial-meta",
                            children:
                              "Product Manager • Landing 4 interviews in Week 1",
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
          x.jsx("div", {
            style: {
              textAlign: "center",
              paddingTop: "40px",
              borderTop: "1px solid var(--border-color)",
              fontSize: "13px",
              color: "var(--text-muted)",
            },
            children:
              "© 2026 AI-Apply Pro Limited, All rights reserved. Powered IconAward Google Gemini.",
          }),
        ],
      })
    : firebaseConfig && !user && !skipAuth
      ? authLoading
        ? x.jsxs("div", {
            style: {
              minHeight: "100vh",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              background:
                "radial-gradient(circle at top left, #1e1b4b 0%, #09090b 100%)",
              color: "#e4e4e7",
              fontFamily: "system-ui, sans-serif",
            },
            children: [
              x.jsx("div", {
                className: "pulse-primary",
                style: {
                  color: "var(--primary)",
                  marginBottom: "16px",
                },
                children: x.jsx(IconSparkles, {
                  size: 48,
                }),
              }),
              x.jsx("p", {
                style: {
                  fontSize: "14px",
                  color: "#a1a1aa",
                  fontWeight: "500",
                },
                children: "Initializing Secure Session...",
              }),
            ],
          })
        : x.jsx(AuthPage, {
            firebaseConfig: firebaseConfig,
            setFirebaseConfig: setFirebaseConfig,
            onLoginSuccess: (D) => {
              (setUser(D), setSkipAuth(!1));
            },
            onSkipAuth: () => {
              setSkipAuth(!0);
            },
          })
      : x.jsxs("div", {
          className: "app-container",
          children: [
            x.jsxs("div", {
              className: "sidebar",
              children: [
                x.jsxs("div", {
                  children: [
                    x.jsxs("div", {
                      className: "logo-container",
                      style: {
                        cursor: "pointer",
                      },
                      onClick: () => setView("landing"),
                      children: [
                        x.jsx(IconSparkles, {
                          className: "pulse-primary",
                          style: {
                            color: "var(--primary)",
                          },
                        }),
                        x.jsx("div", {
                          className: "logo-text",
                          children: "AI-Apply Pro",
                        }),
                      ],
                    }),
                    x.jsxs("div", {
                      className: "nav-links",
                      children: [
                        x.jsx("div", {
                          style: {
                            padding: "0 12px 6px 12px",
                            fontSize: "10px",
                            fontWeight: "bold",
                            textTransform: "uppercase",
                            tracking: "0.05em",
                            color: "var(--text-muted)",
                            marginTop: "12px",
                          },
                          children: "Pipeline & CRM",
                        }),
                        x.jsxs("button", {
                          className: `nav-item ${activeTab === "overview" ? "active" : ""}`,
                          onClick: () => setActiveTab("overview"),
                          children: [
                            x.jsx(IconLayoutDashboard, {
                              size: 18,
                            }),
                            "Overview",
                          ],
                        }),
                        x.jsxs("button", {
                          className: `nav-item ${activeTab === "job-board" ? "active" : ""}`,
                          onClick: () => setActiveTab("job-board"),
                          children: [
                            x.jsx(IconSearch, {
                              size: 18,
                            }),
                            "Auto-Apply Feed",
                          ],
                        }),
                        x.jsx("div", {
                          style: {
                            padding: "16px 12px 6px 12px",
                            fontSize: "10px",
                            fontWeight: "bold",
                            textTransform: "uppercase",
                            tracking: "0.05em",
                            color: "var(--text-muted)",
                          },
                          children: "Base Materials",
                        }),
                        x.jsxs("button", {
                          className: `nav-item ${activeTab === "profile" ? "active" : ""}`,
                          onClick: () => setActiveTab("profile"),
                          children: [
                            x.jsx(IconUser, {
                              size: 18,
                            }),
                            "Personal Profile",
                          ],
                        }),
                        x.jsx("div", {
                          style: {
                            padding: "16px 12px 6px 12px",
                            fontSize: "10px",
                            fontWeight: "bold",
                            textTransform: "uppercase",
                            tracking: "0.05em",
                            color: "var(--text-muted)",
                          },
                          children: "Tailoring Studio",
                        }),
                        x.jsxs("button", {
                          className: `nav-item ${activeTab === "tailoring-workspace" ? "active" : ""}`,
                          onClick: () => setActiveTab("tailoring-workspace"),
                          children: [
                            x.jsx(IconSparkles, {
                              size: 18,
                              style: {
                                color: "var(--primary)",
                              },
                            }),
                            "Tailoring Workspace",
                          ],
                        }),
                        x.jsx("div", {
                          style: {
                            padding: "16px 12px 6px 12px",
                            fontSize: "10px",
                            fontWeight: "bold",
                            textTransform: "uppercase",
                            tracking: "0.05em",
                            color: "var(--text-muted)",
                          },
                          children: "Outreach & Prep",
                        }),
                        x.jsxs("button", {
                          className: `nav-item ${activeTab === "mock-coach" ? "active" : ""}`,
                          onClick: () => setActiveTab("mock-coach"),
                          children: [
                            x.jsx(IconMessageSquare, {
                              size: 18,
                            }),
                            "Mock Interview",
                          ],
                        }),
                        x.jsxs("button", {
                          className: `nav-item ${activeTab === "career-templates" ? "active" : ""}`,
                          onClick: () => setActiveTab("career-templates"),
                          children: [
                            x.jsx(IconBookOpen, {
                              size: 18,
                            }),
                            "Career Templates",
                          ],
                        }),
                        x.jsx("div", {
                          style: {
                            padding: "16px 12px 6px 12px",
                            fontSize: "10px",
                            fontWeight: "bold",
                            textTransform: "uppercase",
                            tracking: "0.05em",
                            color: "var(--text-muted)",
                          },
                          children: "Configuration",
                        }),
                        x.jsxs("button", {
                          className: `nav-item ${activeTab === "settings" ? "active" : ""}`,
                          onClick: () => setActiveTab("settings"),
                          children: [
                            x.jsx(IconSettings, {
                              size: 18,
                            }),
                            "AI settings (BYOK)",
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
                firebaseConfig &&
                  x.jsx("div", {
                    style: {
                      background: "rgba(255, 255, 255, 0.03)",
                      border: "1px solid rgba(255, 255, 255, 0.05)",
                      borderRadius: "8px",
                      padding: "12px",
                      marginBottom: "4px",
                      fontSize: "12px",
                      textAlign: "left",
                    },
                    children: user
                      ? x.jsxs("div", {
                          children: [
                            x.jsxs("div", {
                              style: {
                                display: "flex",
                                alignItems: "center",
                                gap: "6px",
                                color: "var(--success)",
                                fontWeight: "600",
                                marginBottom: "4px",
                              },
                              children: [
                                x.jsx("div", {
                                  style: {
                                    width: "6px",
                                    height: "6px",
                                    borderRadius: "50%",
                                    background: "var(--success)",
                                  },
                                }),
                                "Cloud Sync Active",
                              ],
                            }),
                            x.jsx("div", {
                              style: {
                                color: "var(--text-muted)",
                                textOverflow: "ellipsis",
                                overflow: "hidden",
                                whiteSpace: "nowrap",
                                marginBottom: "8px",
                              },
                              title: user.email,
                              children: user.email,
                            }),
                            x.jsxs("button", {
                              onClick: async () => {
                                (await signOutUser(firebaseConfig), setUser(null));
                              },
                              className: "btn btn-secondary",
                              style: {
                                width: "100%",
                                padding: "6px 10px",
                                fontSize: "11px",
                                justifyContent: "center",
                                gap: "6px",
                                display: "flex",
                                alignItems: "center",
                              },
                              children: [
                                x.jsx(IconLogOut, {
                                  size: 12,
                                }),
                                " Sign Out",
                              ],
                            }),
                          ],
                        })
                      : x.jsxs("div", {
                          children: [
                            x.jsx("div", {
                              style: {
                                color: "#f87171",
                                fontWeight: "600",
                                marginBottom: "4px",
                              },
                              children: "Local Storage Mode",
                            }),
                            x.jsx("div", {
                              style: {
                                color: "var(--text-muted)",
                                fontSize: "11px",
                                marginBottom: "8px",
                                lineHeight: "1.3",
                              },
                              children:
                                "Connect cloud workspace to save and sync profiles.",
                            }),
                            x.jsx("button", {
                              onClick: () => {
                                setSkipAuth(!1);
                              },
                              className: "btn btn-primary",
                              style: {
                                width: "100%",
                                padding: "6px 10px",
                                fontSize: "11px",
                                justifyContent: "center",
                              },
                              children: "Sign In / Sync Cloud",
                            }),
                          ],
                        }),
                  }),
                x.jsxs("div", {
                  style: {
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                  },
                  children: [
                    x.jsxs("button", {
                      onClick: () =>
                        setTheme(theme === "dark" ? "light" : "dark"),
                      className: "btn btn-secondary",
                      style: {
                        padding: "8px 12px",
                        fontSize: "11px",
                        justifyContent: "center",
                        display: "flex",
                        gap: "8px",
                        alignItems: "center",
                      },
                      children: [
                        theme === "dark"
                          ? x.jsx(IconSun, {
                              size: 14,
                              style: {
                                color: "#ffd000",
                              },
                            })
                          : x.jsx(IconMoon, {
                              size: 14,
                              style: {
                                color: "#7c3aed",
                              },
                            }),
                        "Toggle ",
                        theme === "dark" ? "Light" : "Dark",
                        " Mode",
                      ],
                    }),
                    x.jsx("button", {
                      onClick: () => setView("landing"),
                      className: "btn btn-secondary",
                      style: {
                        padding: "8px 12px",
                        fontSize: "11px",
                        justifyContent: "center",
                      },
                      children: "Back to Homepage",
                    }),
                    x.jsx("div", {
                      style: {
                        fontSize: "11px",
                        color: "var(--text-muted)",
                        textAlign: "center",
                      },
                      children: "Local Sync Server: Active",
                    }),
                  ],
                }),
              ],
            }),
            x.jsxs("div", {
              className: "main-content",
              children: [
                showSyncToast &&
                  x.jsxs("div", {
                    className: "alert alert-success",
                    children: [
                      x.jsx(IconCheck, {
                        size: 18,
                      }),
                      "Changes saved and synced to Chrome Extension.",
                    ],
                  }),
                x.jsxs("div", {
                  className: "glass-panel",
                  style: {
                    padding: "16px 24px",
                    marginBottom: "24px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    background:
                      "linear-gradient(90deg, rgba(79, 70, 229, 0.08) 0%, rgba(56, 189, 248, 0.03) 100%)",
                    border: "1px solid rgba(79, 70, 229, 0.2)",
                  },
                  children: [
                    x.jsxs("div", {
                      style: {
                        display: "flex",
                        alignItems: "center",
                        gap: "16px",
                      },
                      children: [
                        x.jsx("div", {
                          style: {
                            width: "40px",
                            height: "40px",
                            borderRadius: "8px",
                            background: "rgba(79, 70, 229, 0.1)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "18px",
                            fontWeight: "bold",
                            color: "var(--primary)",
                          },
                          children: "🎯",
                        }),
                        x.jsxs("div", {
                          children: [
                            x.jsx("div", {
                              style: {
                                fontSize: "12px",
                                textTransform: "uppercase",
                                tracking: "0.05em",
                                color: "var(--primary)",
                                fontWeight: "bold",
                              },
                              children: "Active Job Application Target",
                            }),
                            x.jsxs("h2", {
                              style: {
                                margin: 0,
                                fontSize: "18px",
                                fontWeight: "800",
                                color: "var(--text-main)",
                              },
                              children: [
                                jobTitle,
                                " ",
                                x.jsx("span", {
                                  style: {
                                    fontWeight: "normal",
                                    color: "var(--text-muted)",
                                  },
                                  children: "at",
                                }),
                                " ",
                                jobCompany,
                              ],
                            }),
                          ],
                        }),
                      ],
                    }),
                    x.jsxs("div", {
                      style: {
                        display: "flex",
                        gap: "12px",
                        alignItems: "center",
                      },
                      children: [
                        jobDescription
                          ? x.jsx("span", {
                              style: {
                                fontSize: "11px",
                                color: "var(--success)",
                                background: "rgba(16,185,129,0.1)",
                                padding: "4px 10px",
                                borderRadius: "20px",
                                fontWeight: "bold",
                                border: "1px solid rgba(16,185,129,0.2)",
                              },
                              children: "✔ Job description configured",
                            })
                          : x.jsx("span", {
                              style: {
                                fontSize: "11px",
                                color: "var(--error)",
                                background: "rgba(239,68,68,0.1)",
                                padding: "4px 10px",
                                borderRadius: "20px",
                                fontWeight: "bold",
                                border: "1px solid rgba(239,68,68,0.2)",
                              },
                              children: "⚠ Missing job description",
                            }),
                        x.jsxs("button", {
                          onClick: () =>
                            setShowJobContextEditor(!showJobContextEditor),
                          className: "btn btn-secondary",
                          style: {
                            fontSize: "12px",
                            padding: "8px 16px",
                            display: "flex",
                            gap: "6px",
                            alignItems: "center",
                          },
                          children: [
                            "💼 ",
                            showJobContextEditor
                              ? "Close Context Editor"
                              : "Edit Job Requirements",
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
                showJobContextEditor &&
                  x.jsxs("div", {
                    className: "glass-panel",
                    style: {
                      padding: "24px",
                      marginBottom: "24px",
                      border: "1px solid var(--border-color)",
                      animation: "slideDown 0.2s ease-out",
                    },
                    children: [
                      x.jsx("h3", {
                        style: {
                          margin: "0 0 16px 0",
                          fontSize: "15px",
                          fontWeight: "700",
                        },
                        children: "Modify Active Job Specifications",
                      }),
                      x.jsxs("div", {
                        className: "grid-container",
                        style: {
                          gridTemplateColumns: "1fr 1fr",
                          gap: "16px",
                          marginBottom: "16px",
                        },
                        children: [
                          x.jsxs("div", {
                            className: "form-group",
                            children: [
                              x.jsx("label", {
                                className: "form-label",
                                children: "Job Title / Role",
                              }),
                              x.jsx("input", {
                                type: "text",
                                className: "form-control",
                                placeholder: "e.g. Generative AI Engineer",
                                value: jobTitle,
                                onChange: (D) => setJobTitle(D.target.value),
                              }),
                            ],
                          }),
                          x.jsxs("div", {
                            className: "form-group",
                            children: [
                              x.jsx("label", {
                                className: "form-label",
                                children: "Target Company",
                              }),
                              x.jsx("input", {
                                type: "text",
                                className: "form-control",
                                placeholder: "e.g. Markel Group",
                                value: jobCompany,
                                onChange: (D) => setJobCompany(D.target.value),
                              }),
                            ],
                          }),
                        ],
                      }),
                      x.jsxs("div", {
                        className: "form-group",
                        children: [
                          x.jsx("label", {
                            className: "form-label",
                            children: "Complete Job Description (JD)",
                          }),
                          x.jsx("textarea", {
                            className: "form-control textarea-control",
                            placeholder:
                              "Paste the target job description requirements here...",
                            style: {
                              minHeight: "140px",
                            },
                            value: jobDescription,
                            onChange: (D) => setJobDescription(D.target.value),
                          }),
                        ],
                      }),
                    ],
                  }),
                activeTab === "overview" &&
                  x.jsxs("div", {
                    children: [
                      x.jsxs("div", {
                        className: "page-header",
                        children: [
                          x.jsxs("div", {
                            children: [
                              x.jsx("h1", {
                                className: "page-title",
                                children: "Candidate Hub",
                              }),
                              x.jsx("div", {
                                className: "page-subtitle",
                                children:
                                  "Track your automated applications and configurations",
                              }),
                            ],
                          }),
                          x.jsxs("a", {
                            href: `${API_BASE_URL}/sandbox.html`,
                            target: "_blank",
                            rel: "noreferrer",
                            className: "btn btn-secondary",
                            children: [
                              "Open Testing Sandbox ",
                              x.jsx(IconExternalLink, {
                                size: 14,
                              }),
                            ],
                          }),
                        ],
                      }),
                      x.jsxs("div", {
                        className: "grid-container",
                        style: {
                          marginBottom: "40px",
                        },
                        children: [
                          x.jsxs("div", {
                            className: "glass-panel dashboard-card",
                            children: [
                              x.jsx("div", {
                                className: "form-label",
                                children: "Total Applications",
                              }),
                              x.jsx("div", {
                                style: {
                                  fontSize: "36px",
                                  fontWeight: 800,
                                  color: "var(--primary)",
                                  marginTop: "8px",
                                },
                                children: applications.length,
                              }),
                            ],
                          }),
                          x.jsxs("div", {
                            className: "glass-panel dashboard-card",
                            children: [
                              x.jsx("div", {
                                className: "form-label",
                                children: "API Status",
                              }),
                              x.jsxs("div", {
                                style: {
                                  fontSize: "20px",
                                  fontWeight: 700,
                                  color: apiKey
                                    ? "var(--success)"
                                    : "var(--error)",
                                  marginTop: "16px",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "8px",
                                },
                                children: [
                                  x.jsx(IconLock, {
                                    size: 16,
                                  }),
                                  apiKey ? "BYOK Configured" : "Needs API Key",
                                ],
                              }),
                            ],
                          }),
                          x.jsxs("div", {
                            className: "glass-panel dashboard-card",
                            children: [
                              x.jsx("div", {
                                className: "form-label",
                                children: "Extension Pairing",
                              }),
                              x.jsx("div", {
                                style: {
                                  fontSize: "14px",
                                  color: "var(--text-muted)",
                                  marginTop: "16px",
                                },
                                children:
                                  "Open Extension Popup on any page to start auto-filling. Keep this tab open to sync.",
                              }),
                            ],
                          }),
                        ],
                      }),
                      x.jsxs("div", {
                        className: "glass-panel",
                        style: {
                          padding: "24px",
                        },
                        children: [
                          x.jsxs("div", {
                            style: {
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              borderBottom: "1px solid var(--border-color)",
                              paddingBottom: "12px",
                              marginBottom: "16px",
                            },
                            children: [
                              x.jsx("h3", {
                                style: {
                                  margin: 0,
                                },
                                children: "Application Pipeline",
                              }),
                              x.jsxs("div", {
                                style: {
                                  display: "flex",
                                  gap: "8px",
                                },
                                children: [
                                  x.jsxs("button", {
                                    onClick: () =>
                                      setShowAddApplicationModal(!0),
                                    className: "btn btn-primary",
                                    style: {
                                      padding: "6px 12px",
                                      fontSize: "12px",
                                      display: "flex",
                                      gap: "6px",
                                      alignItems: "center",
                                    },
                                    children: [
                                      x.jsx(IconPlus, {
                                        size: 14,
                                      }),
                                      " Add Application",
                                    ],
                                  }),
                                  x.jsxs("button", {
                                    onClick: exportApplicationsCsv,
                                    className: "btn btn-secondary",
                                    style: {
                                      padding: "6px 12px",
                                      fontSize: "12px",
                                      display: "flex",
                                      gap: "6px",
                                      alignItems: "center",
                                    },
                                    children: [
                                      x.jsx(IconDownload, {
                                        size: 14,
                                      }),
                                      " Export CSV",
                                    ],
                                  }),
                                ],
                              }),
                            ],
                          }),
                          applications.length === 0
                            ? x.jsx("div", {
                                style: {
                                  padding: "20px",
                                  textAlign: "center",
                                  color: "var(--text-muted)",
                                },
                                children:
                                  "No applications tracked yet. Autofill applications via the extension or manually log them above.",
                              })
                            : x.jsxs("table", {
                                style: {
                                  width: "100%",
                                  borderCollapse: "collapse",
                                  textAlign: "left",
                                },
                                children: [
                                  x.jsx("thead", {
                                    children: x.jsxs("tr", {
                                      style: {
                                        borderBottom:
                                          "1px solid var(--border-color)",
                                        color: "var(--text-muted)",
                                      },
                                      children: [
                                        x.jsx("th", {
                                          style: {
                                            padding: "12px",
                                          },
                                          children: "Company",
                                        }),
                                        x.jsx("th", {
                                          style: {
                                            padding: "12px",
                                          },
                                          children: "Job Title",
                                        }),
                                        x.jsx("th", {
                                          style: {
                                            padding: "12px",
                                          },
                                          children: "Status",
                                        }),
                                        x.jsx("th", {
                                          style: {
                                            padding: "12px",
                                          },
                                          children: "Date",
                                        }),
                                        x.jsx("th", {
                                          style: {
                                            padding: "12px",
                                            textAlign: "right",
                                          },
                                          children: "Actions",
                                        }),
                                      ],
                                    }),
                                  }),
                                  x.jsx("tbody", {
                                    children: applications.map((D) =>
                                      x.jsxs(
                                        "tr",
                                        {
                                          style: {
                                            borderBottom:
                                              "1px solid rgba(255,255,255,0.03)",
                                          },
                                          children: [
                                            x.jsx("td", {
                                              style: {
                                                padding: "12px",
                                                fontWeight: 600,
                                              },
                                              children: D.company,
                                            }),
                                            x.jsx("td", {
                                              style: {
                                                padding: "12px",
                                                color: "var(--text-muted)",
                                              },
                                              children: D.title,
                                            }),
                                            x.jsx("td", {
                                              style: {
                                                padding: "12px",
                                              },
                                              children: x.jsxs("select", {
                                                value: D.status,
                                                onChange: (W) =>
                                                  handleUpdateApplicationStatus(
                                                    D.id,
                                                    W.target.value,
                                                  ),
                                                style: {
                                                  padding: "4px 8px",
                                                  borderRadius: "4px",
                                                  fontSize: "11px",
                                                  background:
                                                    D.status === "Offer"
                                                      ? "rgba(16, 185, 129, 0.15)"
                                                      : D.status ===
                                                          "Interviewing"
                                                        ? "rgba(56, 189, 248, 0.15)"
                                                        : D.status ===
                                                            "Rejected"
                                                          ? "rgba(239, 68, 68, 0.15)"
                                                          : "rgba(168, 85, 247, 0.15)",
                                                  color:
                                                    D.status === "Offer"
                                                      ? "var(--success)"
                                                      : D.status ===
                                                          "Interviewing"
                                                        ? "var(--primary)"
                                                        : D.status ===
                                                            "Rejected"
                                                          ? "var(--error)"
                                                          : "var(--secondary)",
                                                  border:
                                                    "1px solid var(--border-color)",
                                                  cursor: "pointer",
                                                  outline: "none",
                                                },
                                                children: [
                                                  x.jsx("option", {
                                                    value: "Applied",
                                                    children: "Applied",
                                                  }),
                                                  x.jsx("option", {
                                                    value: "Applied (Auto)",
                                                    children: "Applied (Auto)",
                                                  }),
                                                  x.jsx("option", {
                                                    value: "Applied (Review)",
                                                    children:
                                                      "Applied (Review)",
                                                  }),
                                                  x.jsx("option", {
                                                    value: "Interviewing",
                                                    children: "Interviewing",
                                                  }),
                                                  x.jsx("option", {
                                                    value: "Offer",
                                                    children: "Offer",
                                                  }),
                                                  x.jsx("option", {
                                                    value: "Rejected",
                                                    children: "Rejected",
                                                  }),
                                                ],
                                              }),
                                            }),
                                            x.jsx("td", {
                                              style: {
                                                padding: "12px",
                                                color: "var(--text-muted)",
                                              },
                                              children: D.date,
                                            }),
                                            x.jsx("td", {
                                              style: {
                                                padding: "12px",
                                                textAlign: "right",
                                              },
                                              children: x.jsxs("div", {
                                                style: {
                                                  display: "flex",
                                                  gap: "8px",
                                                  justifyContent: "flex-end",
                                                },
                                                children: [
                                                  x.jsx("button", {
                                                    onClick: () =>
                                                      handleGenerateFollowUp(D),
                                                    title:
                                                      "Write AI Follow-up Outreach",
                                                    className:
                                                      "btn btn-secondary",
                                                    style: {
                                                      padding: "6px",
                                                      borderRadius: "4px",
                                                    },
                                                    children: x.jsx(IconSend, {
                                                      size: 14,
                                                      style: {
                                                        color: "var(--primary)",
                                                      },
                                                    }),
                                                  }),
                                                  x.jsx("button", {
                                                    onClick: () =>
                                                      handleDeleteApplication(
                                                        D.id,
                                                      ),
                                                    title: "Delete entry",
                                                    className:
                                                      "btn btn-secondary",
                                                    style: {
                                                      padding: "6px",
                                                      borderRadius: "4px",
                                                      borderColor:
                                                        "rgba(239,68,68,0.2)",
                                                    },
                                                    children: x.jsx(
                                                      IconTrash2,
                                                      {
                                                        size: 14,
                                                        style: {
                                                          color: "var(--error)",
                                                        },
                                                      },
                                                    ),
                                                  }),
                                                ],
                                              }),
                                            }),
                                          ],
                                        },
                                        D.id,
                                      ),
                                    ),
                                  }),
                                ],
                              }),
                        ],
                      }),
                    ],
                  }),
                activeTab === "profile" &&
                  x.jsxs("div", {
                    children: [
                      x.jsxs("div", {
                        className: "page-header",
                        style: {
                          marginBottom: "20px",
                        },
                        children: [
                          x.jsxs("div", {
                            children: [
                              x.jsx("h1", {
                                className: "page-title",
                                children: "Personal Profile",
                              }),
                              x.jsx("div", {
                                className: "page-subtitle",
                                children:
                                  "Configure contact credentials and professional background details",
                              }),
                            ],
                          }),
                          x.jsx("button", {
                            onClick: () => {
                              (localStorage.setItem(
                                "ai_apply_profiles",
                                JSON.stringify(profiles),
                              ),
                                localStorage.setItem(
                                  "ai_apply_profile",
                                  JSON.stringify(activeProfile),
                                ),
                                triggerSyncToast());
                            },
                            className: "btn btn-primary",
                            children: "Save All Profiles",
                          }),
                        ],
                      }),
                      x.jsxs("div", {
                        className: "glass-panel",
                        style: {
                          padding: "16px",
                          marginBottom: "24px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "16px",
                          flexWrap: "wrap",
                        },
                        children: [
                          x.jsxs("div", {
                            style: {
                              display: "flex",
                              alignItems: "center",
                              gap: "10px",
                            },
                            children: [
                              x.jsx("span", {
                                style: {
                                  fontSize: "13px",
                                  fontWeight: "bold",
                                  color: "var(--text-muted)",
                                },
                                children: "Active Profile:",
                              }),
                              x.jsx("select", {
                                value: activeProfileId,
                                onChange: (D) =>
                                  setActiveProfileId(D.target.value),
                                style: {
                                  background: "rgba(15,23,42,0.6)",
                                  border: "1px solid var(--border-color)",
                                  borderRadius: "6px",
                                  padding: "8px 12px",
                                  color: "white",
                                  fontSize: "13px",
                                  outline: "none",
                                  cursor: "pointer",
                                  minWidth: "180px",
                                },
                                children: profiles.map((D) =>
                                  x.jsx(
                                    "option",
                                    {
                                      value: D.id,
                                      children: D.name,
                                    },
                                    D.id,
                                  ),
                                ),
                              }),
                            ],
                          }),
                          x.jsxs("div", {
                            style: {
                              display: "flex",
                              gap: "8px",
                            },
                            children: [
                              x.jsx("button", {
                                onClick: handleCreateProfile,
                                className: "btn btn-secondary",
                                style: {
                                  fontSize: "12px",
                                  padding: "6px 12px",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "4px",
                                },
                                children: "➕ New Profile",
                              }),
                              x.jsx("button", {
                                onClick: () =>
                                  handleRenameProfile(
                                    activeProfileId,
                                    activeProfile.name,
                                  ),
                                className: "btn btn-secondary",
                                style: {
                                  fontSize: "12px",
                                  padding: "6px 12px",
                                },
                                children: "✏ Rename",
                              }),
                              x.jsx("button", {
                                onClick: () =>
                                  handleDeleteProfile(activeProfileId),
                                className: "btn btn-secondary",
                                style: {
                                  fontSize: "12px",
                                  padding: "6px 12px",
                                  borderColor: "rgba(239,68,68,0.3)",
                                  color: "var(--error)",
                                },
                                children: "🗑 Delete",
                              }),
                            ],
                          }),
                        ],
                      }),
                      x.jsxs("div", {
                        className: "glass-panel",
                        style: {
                          padding: "24px",
                          marginBottom: "24px",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          background:
                            "linear-gradient(135deg, rgba(56, 189, 248, 0.05) 0%, rgba(168, 85, 247, 0.05) 100%)",
                        },
                        children: [
                          x.jsxs("div", {
                            children: [
                              x.jsx("h3", {
                                style: {
                                  margin: 0,
                                  fontSize: "16px",
                                  fontWeight: "700",
                                },
                                children: "Import Details from PDF",
                              }),
                              x.jsx("p", {
                                style: {
                                  margin: "4px 0 0 0",
                                  fontSize: "13px",
                                  color: "var(--text-muted)",
                                },
                                children:
                                  "Upload a PDF resume to instantly populate all forms using AI extraction.",
                              }),
                            ],
                          }),
                          x.jsx("div", {
                            children: x.jsxs("label", {
                              className: "btn btn-primary",
                              style: {
                                display: "inline-flex",
                                cursor: "pointer",
                                padding: "10px 20px",
                                fontSize: "13px",
                              },
                              children: [
                                x.jsx("input", {
                                  type: "file",
                                  accept: ".pdf",
                                  onChange: handleParsePdfUpload,
                                  style: {
                                    display: "none",
                                  },
                                }),
                                parsingResume
                                  ? "Parsing PDF..."
                                  : "Upload PDF Resume",
                              ],
                            }),
                          }),
                        ],
                      }),
                      x.jsxs("div", {
                        className: "glass-panel",
                        style: {
                          padding: "16px",
                          marginBottom: "24px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "16px",
                          flexWrap: "wrap",
                        },
                        children: [
                          x.jsxs("div", {
                            style: {
                              display: "flex",
                              alignItems: "center",
                              gap: "10px",
                            },
                            children: [
                              x.jsx("span", {
                                style: {
                                  fontSize: "13px",
                                  fontWeight: "bold",
                                  color: "var(--text-muted)",
                                },
                                children: "Resume Version:",
                              }),
                              x.jsx("select", {
                                value: activeResumeId,
                                onChange: (D) =>
                                  switchResumeVersion(D.target.value),
                                style: {
                                  background: "rgba(15,23,42,0.6)",
                                  border: "1px solid var(--border-color)",
                                  borderRadius: "6px",
                                  padding: "8px 12px",
                                  color: "white",
                                  fontSize: "13px",
                                  outline: "none",
                                  cursor: "pointer",
                                  minWidth: "180px",
                                },
                                children: activeProfileResumes.map((D) =>
                                  x.jsx(
                                    "option",
                                    {
                                      value: D.id,
                                      children: D.name,
                                    },
                                    D.id,
                                  ),
                                ),
                              }),
                            ],
                          }),
                          x.jsxs("div", {
                            style: {
                              display: "flex",
                              gap: "8px",
                            },
                            children: [
                              x.jsx("button", {
                                onClick: () => {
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
                                                work_history:
                                                  Se.work_history || [],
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
                                },
                                className: "btn btn-secondary",
                                style: {
                                  fontSize: "12px",
                                  padding: "6px 12px",
                                },
                                children: "✏ Rename Version",
                              }),
                              x.jsx("button", {
                                onClick: () =>
                                  deleteResumeVersion(activeResumeId),
                                className: "btn btn-secondary",
                                style: {
                                  fontSize: "12px",
                                  padding: "6px 12px",
                                  borderColor: "rgba(239,68,68,0.3)",
                                  color: "var(--error)",
                                },
                                children: "🗑 Delete Version",
                              }),
                            ],
                          }),
                        ],
                      }),
                      x.jsx("div", {
                        style: {
                          marginTop: "24px",
                        },
                        children: x.jsx(ProfileEditor, {
                          profile: activeProfile,
                          onProfileUpdate: (D) => {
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
                          },
                        }),
                      }),
                    ],
                  }),
                activeTab === "job-board" &&
                  x.jsxs("div", {
                    children: [
                      x.jsx("div", {
                        className: "page-header",
                        children: x.jsxs("div", {
                          children: [
                            x.jsx("h1", {
                              className: "page-title",
                              children: "Auto-Apply Feed",
                            }),
                            x.jsx("div", {
                              className: "page-subtitle",
                              children:
                                "Browse active remote listings and trigger one-click automated submissions",
                            }),
                          ],
                        }),
                      }),
                      x.jsxs("div", {
                        className: "glass-panel",
                        style: {
                          padding: "24px",
                          marginBottom: "24px",
                          display: "flex",
                          flexDirection: "column",
                          gap: "16px",
                        },
                        children: [
                          x.jsxs("div", {
                            style: {
                              display: "flex",
                              gap: "12px",
                            },
                            children: [
                              x.jsx("input", {
                                type: "text",
                                className: "form-control",
                                placeholder: personalizedSearch
                                  ? "Search keywords (or leave empty to match your resume)..."
                                  : "Search job titles or keywords (e.g. react, python, designer)...",
                                value: jobSearchQuery,
                                onChange: (D) =>
                                  setJobSearchQuery(D.target.value),
                                onKeyDown: (D) =>
                                  D.key === "Enter" && searchJobs(),
                              }),
                              x.jsxs("button", {
                                onClick: searchJobs,
                                className: "btn btn-primary",
                                style: {
                                  display: "flex",
                                  gap: "6px",
                                  alignItems: "center",
                                },
                                children: [
                                  x.jsx(IconSearch, {
                                    size: 16,
                                  }),
                                  " Search",
                                ],
                              }),
                            ],
                          }),
                          x.jsxs("div", {
                            style: {
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              paddingLeft: "4px",
                            },
                            children: [
                              x.jsx("input", {
                                type: "checkbox",
                                id: "personalized-search-toggle",
                                checked: personalizedSearch,
                                onChange: (D) =>
                                  setPersonalizedSearch(D.target.checked),
                                style: {
                                  width: "16px",
                                  height: "16px",
                                  cursor: "pointer",
                                },
                              }),
                              x.jsxs("label", {
                                htmlFor: "personalized-search-toggle",
                                style: {
                                  fontSize: "13px",
                                  color: "var(--text-main)",
                                  cursor: "pointer",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "6px",
                                },
                                children: [
                                  "🎯 ",
                                  x.jsx("strong", {
                                    children: "Personalized Search:",
                                  }),
                                  " Scrape and filter matching my resume skills, location (",
                                  ((Y =
                                    activeProfile == null
                                      ? void 0
                                      : activeProfile.personal) == null
                                    ? void 0
                                    : Y.location) || "Remote",
                                  "), and role (",
                                  ((xe =
                                    (Z =
                                      activeProfile == null
                                        ? void 0
                                        : activeProfile.work_history) == null
                                      ? void 0
                                      : Z[0]) == null
                                    ? void 0
                                    : xe.role) || "Developer",
                                  ")",
                                ],
                              }),
                            ],
                          }),
                        ],
                      }),
                      searchingJobs
                        ? x.jsx("div", {
                            style: {
                              padding: "60px",
                              textAlign: "center",
                              color: "var(--text-muted)",
                            },
                            children:
                              "Scraping live listings from LinkedIn and Indeed...",
                          })
                        : x.jsx("div", {
                            className: "grid-container",
                            style: {
                              gridTemplateColumns: "1fr",
                              gap: "16px",
                            },
                            children: jobResults.map((D) => {
                              var W;
                              return x.jsxs(
                                "div",
                                {
                                  className: "glass-panel",
                                  style: {
                                    padding: "20px",
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                  },
                                  children: [
                                    x.jsxs("div", {
                                      style: {
                                        display: "flex",
                                        gap: "16px",
                                        alignItems: "center",
                                      },
                                      children: [
                                        D.logo
                                          ? x.jsx("img", {
                                              src: D.logo,
                                              alt: D.company,
                                              style: {
                                                width: "48px",
                                                height: "48px",
                                                borderRadius: "8px",
                                              },
                                            })
                                          : x.jsx("div", {
                                              style: {
                                                width: "48px",
                                                height: "48px",
                                                borderRadius: "8px",
                                                background:
                                                  "rgba(255,255,255,0.05)",
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "center",
                                                fontSize: "18px",
                                                fontWeight: "bold",
                                              },
                                              children:
                                                (W = D.company) == null
                                                  ? void 0
                                                  : W[0],
                                            }),
                                        x.jsxs("div", {
                                          children: [
                                            x.jsx("div", {
                                              style: {
                                                fontSize: "16px",
                                                fontWeight: "700",
                                                color: "var(--text-main)",
                                              },
                                              children: D.title,
                                            }),
                                            x.jsxs("div", {
                                              style: {
                                                fontSize: "13px",
                                                color: "var(--text-muted)",
                                                marginTop: "2px",
                                                display: "flex",
                                                alignItems: "center",
                                                gap: "8px",
                                                flexWrap: "wrap",
                                              },
                                              children: [
                                                x.jsx("strong", {
                                                  children: D.company,
                                                }),
                                                x.jsx("span", {
                                                  children: "•",
                                                }),
                                                x.jsx("span", {
                                                  children: D.location,
                                                }),
                                                x.jsx("span", {
                                                  children: "•",
                                                }),
                                                x.jsx("span", {
                                                  style: {
                                                    background:
                                                      D.source === "LinkedIn"
                                                        ? "rgba(10, 102, 194, 0.15)"
                                                        : "rgba(255, 98, 0, 0.15)",
                                                    color:
                                                      D.source === "LinkedIn"
                                                        ? "#0a66c2"
                                                        : "#ff6200",
                                                    padding: "2px 6px",
                                                    borderRadius: "4px",
                                                    fontSize: "11px",
                                                    fontWeight: "bold",
                                                  },
                                                  children: D.source,
                                                }),
                                                D.matchScore &&
                                                  x.jsxs(x.Fragment, {
                                                    children: [
                                                      x.jsx("span", {
                                                        children: "•",
                                                      }),
                                                      x.jsxs("span", {
                                                        style: {
                                                          color:
                                                            D.matchScore > 85
                                                              ? "var(--success)"
                                                              : "var(--primary)",
                                                          fontWeight: "bold",
                                                          fontSize: "11px",
                                                        },
                                                        children: [
                                                          "🎯 ",
                                                          D.matchScore,
                                                          "% Match",
                                                        ],
                                                      }),
                                                    ],
                                                  }),
                                              ],
                                            }),
                                            x.jsx("div", {
                                              style: {
                                                display: "flex",
                                                gap: "6px",
                                                flexWrap: "wrap",
                                                marginTop: "8px",
                                              },
                                              children: D.tags
                                                .slice(0, 4)
                                                .map((le, Se) =>
                                                  x.jsx(
                                                    "span",
                                                    {
                                                      style: {
                                                        fontSize: "10px",
                                                        padding: "2px 8px",
                                                        borderRadius: "4px",
                                                        background:
                                                          "rgba(255,255,255,0.04)",
                                                        color:
                                                          "var(--text-muted)",
                                                      },
                                                      children: le,
                                                    },
                                                    Se,
                                                  ),
                                                ),
                                            }),
                                          ],
                                        }),
                                      ],
                                    }),
                                    x.jsxs("div", {
                                      style: {
                                        display: "flex",
                                        gap: "12px",
                                      },
                                      children: [
                                        x.jsxs("a", {
                                          href: D.url,
                                          target: "_blank",
                                          rel: "noreferrer",
                                          className: "btn btn-secondary",
                                          style: {
                                            padding: "8px 16px",
                                            fontSize: "12px",
                                          },
                                          children: [
                                            "View Job ",
                                            x.jsx(IconExternalLink, {
                                              size: 12,
                                            }),
                                          ],
                                        }),
                                        x.jsxs("button", {
                                          onClick: () => handleAutoApply(D),
                                          className: "btn btn-primary",
                                          style: {
                                            padding: "8px 16px",
                                            fontSize: "12px",
                                            display: "flex",
                                            gap: "6px",
                                            alignItems: "center",
                                          },
                                          children: [
                                            x.jsx(IconZap, {
                                              size: 12,
                                            }),
                                            " One-Click Apply",
                                          ],
                                        }),
                                      ],
                                    }),
                                  ],
                                },
                                D.id,
                              );
                            }),
                          }),
                      autoApplyingJobId &&
                        x.jsx("div", {
                          style: {
                            position: "fixed",
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            background: "rgba(0,0,0,0.85)",
                            display: "flex",
                            alignItems: "center",
                            justifycontent: "center",
                            zIndex: 1e3,
                            padding: "20px",
                          },
                          children: x.jsxs("div", {
                            className: "glass-panel",
                            style: {
                              maxWidth: "640px",
                              width: "100%",
                              padding: "32px",
                              background: "#090d16",
                              margin: "auto",
                            },
                            children: [
                              x.jsxs("div", {
                                style: {
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  borderBottom: "1px solid var(--border-color)",
                                  paddingBottom: "12px",
                                  marginBottom: "20px",
                                },
                                children: [
                                  x.jsxs("h3", {
                                    style: {
                                      margin: 0,
                                      display: "flex",
                                      alignItems: "center",
                                      gap: "8px",
                                    },
                                    children: [
                                      x.jsx(IconTerminal, {
                                        size: 18,
                                        style: {
                                          color: "var(--primary)",
                                        },
                                      }),
                                      " Auto-Apply Execution Console",
                                    ],
                                  }),
                                  x.jsx("button", {
                                    onClick: () => setAutoApplyingJobId(null),
                                    className: "btn btn-secondary",
                                    disabled: autoApplyRunning,
                                    style: {
                                      padding: "4px 10px",
                                      fontSize: "11px",
                                    },
                                    children: "Close Console",
                                  }),
                                ],
                              }),
                              x.jsxs("div", {
                                style: {
                                  background: "#020617",
                                  border: "1px solid var(--border-color)",
                                  borderRadius: "8px",
                                  padding: "16px",
                                  fontFamily: "monospace",
                                  fontSize: "11px",
                                  height: "240px",
                                  overflowY: "auto",
                                  color: "#38bdf8",
                                  lineHeight: "1.4",
                                  marginBottom: "20px",
                                },
                                children: [
                                  autoApplyLogs.map((D, W) =>
                                    x.jsx(
                                      "div",
                                      {
                                        style: {
                                          marginBottom: "6px",
                                          color:
                                            D.includes("ERROR") ||
                                            D.includes("❌")
                                              ? "var(--error)"
                                              : D.includes("✓") ||
                                                  D.includes("success")
                                                ? "var(--success)"
                                                : "#38bdf8",
                                        },
                                        children: D,
                                      },
                                      W,
                                    ),
                                  ),
                                  autoApplyRunning &&
                                    x.jsx("div", {
                                      className: "pulse-primary",
                                      style: {
                                        display: "inline-block",
                                        width: "8px",
                                        height: "12px",
                                        background: "var(--primary)",
                                      },
                                    }),
                                ],
                              }),
                              x.jsx("div", {
                                style: {
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                },
                                children: x.jsx("div", {
                                  style: {
                                    fontSize: "13px",
                                    color: autoApplyRunning
                                      ? "var(--text-muted)"
                                      : autoApplyStatus === "success"
                                        ? "var(--success)"
                                        : "var(--error)",
                                  },
                                  children: autoApplyRunning
                                    ? "🚀 Executing backend browser task..."
                                    : autoApplyStatus === "success"
                                      ? "✔ Application filled successfully (Review Mode)."
                                      : "❌ Execution failed. Check logs.",
                                }),
                              }),
                            ],
                          }),
                        }),
                    ],
                  }),
                activeTab === "tailoring-workspace" &&
                  x.jsxs("div", {
                    children: [
                      x.jsxs("div", {
                        className: "page-header",
                        style: {
                          marginBottom: "20px",
                        },
                        children: [
                          x.jsxs("div", {
                            children: [
                              x.jsx("h1", {
                                className: "page-title",
                                children: "Tailoring Workspace",
                              }),
                              x.jsx("div", {
                                className: "page-subtitle",
                                children:
                                  "Configure, match, and tailor all job application assets in one workspace",
                              }),
                            ],
                          }),
                          x.jsxs("div", {
                            className: "glass-panel",
                            style: {
                              display: "flex",
                              gap: "4px",
                              padding: "6px",
                              background: "rgba(255,255,255,0.02)",
                              borderRadius: "8px",
                            },
                            children: [
                              x.jsxs("button", {
                                onClick: () => setTailoringSubTab("resume"),
                                className: `btn ${tailoringSubTab === "resume" ? "btn-primary" : "btn-secondary"}`,
                                style: {
                                  padding: "8px 16px",
                                  fontSize: "12px",
                                  border: "none",
                                  background:
                                    tailoringSubTab === "resume"
                                      ? "var(--primary)"
                                      : "transparent",
                                  boxShadow: "none",
                                },
                                children: [
                                  x.jsx(IconAward, {
                                    size: 14,
                                    style: {
                                      marginRight: "6px",
                                    },
                                  }),
                                  " Resume & Match",
                                ],
                              }),
                              x.jsxs("button", {
                                onClick: () =>
                                  setTailoringSubTab("coverletter"),
                                className: `btn ${tailoringSubTab === "coverletter" ? "btn-primary" : "btn-secondary"}`,
                                style: {
                                  padding: "8px 16px",
                                  fontSize: "12px",
                                  border: "none",
                                  background:
                                    tailoringSubTab === "coverletter"
                                      ? "var(--primary)"
                                      : "transparent",
                                  boxShadow: "none",
                                },
                                children: [
                                  x.jsx(IconSparkles, {
                                    size: 14,
                                    style: {
                                      marginRight: "6px",
                                    },
                                  }),
                                  " Cover Letter",
                                ],
                              }),
                              x.jsxs("button", {
                                onClick: () => setTailoringSubTab("outreach"),
                                className: `btn ${tailoringSubTab === "outreach" ? "btn-primary" : "btn-secondary"}`,
                                style: {
                                  padding: "8px 16px",
                                  fontSize: "12px",
                                  border: "none",
                                  background:
                                    tailoringSubTab === "outreach"
                                      ? "var(--primary)"
                                      : "transparent",
                                  boxShadow: "none",
                                },
                                children: [
                                  x.jsx(IconSend, {
                                    size: 14,
                                    style: {
                                      marginRight: "6px",
                                    },
                                  }),
                                  " Outreach Studio",
                                ],
                              }),
                            ],
                          }),
                        ],
                      }),
                      jobDescription
                        ? x.jsxs("div", {
                            children: [
                              tailoringSubTab === "resume" &&
                                x.jsxs("div", {
                                  className: "grid-container",
                                  style: {
                                    gridTemplateColumns: "1.2fr 1fr",
                                    gap: "24px",
                                    alignItems: "start",
                                  },
                                  children: [
                                    x.jsxs("div", {
                                      children: [
                                        x.jsxs("div", {
                                          style: {
                                            display: "flex",
                                            justifyContent: "space-between",
                                            alignItems: "center",
                                            marginBottom: "12px",
                                          },
                                          children: [
                                            x.jsx("span", {
                                              style: {
                                                fontSize: "12px",
                                                textTransform: "uppercase",
                                                color: "var(--text-muted)",
                                                fontWeight: "bold",
                                              },
                                              children:
                                                "Interactive Visual Resume Preview",
                                            }),
                                            x.jsx("span", {
                                              style: {
                                                fontSize: "11px",
                                                color: "var(--success)",
                                                fontStyle: "italic",
                                              },
                                              children:
                                                "✎ Click bullet points below to edit inline",
                                            }),
                                          ],
                                        }),
                                        x.jsxs("div", {
                                          className: "resume-sheet",
                                          style: {
                                            background: "white",
                                            color: "#111827",
                                            padding: "40px",
                                            fontFamily:
                                              '"EB Garamond", "Garamond", "Times New Roman", serif',
                                            minHeight: "750px",
                                            boxShadow:
                                              "0 10px 25px rgba(0,0,0,0.15)",
                                            borderRadius: "4px",
                                            lineHeight: "1.4",
                                            fontSize: "13px",
                                          },
                                          children: [
                                            x.jsxs("div", {
                                              style: {
                                                textAlign: "center",
                                                marginBottom: "16px",
                                              },
                                              children: [
                                                x.jsx("h1", {
                                                  style: {
                                                    margin: "0 0 6px 0",
                                                    fontSize: "24px",
                                                    fontWeight: "bold",
                                                    letterSpacing: "-0.02em",
                                                    textTransform: "uppercase",
                                                  },
                                                  children:
                                                    (Je =
                                                      activeProfile.personal) ==
                                                    null
                                                      ? void 0
                                                      : Je.name,
                                                }),
                                                x.jsxs("div", {
                                                  style: {
                                                    fontSize: "11px",
                                                    color: "#4b5563",
                                                  },
                                                  children: [
                                                    (Qt =
                                                      activeProfile.personal) ==
                                                    null
                                                      ? void 0
                                                      : Qt.phone,
                                                    " • ",
                                                    (_t =
                                                      activeProfile.personal) ==
                                                    null
                                                      ? void 0
                                                      : _t.email,
                                                    " • ",
                                                    x.jsx("a", {
                                                      href:
                                                        (zt =
                                                          activeProfile.personal) ==
                                                        null
                                                          ? void 0
                                                          : zt.linkedin,
                                                      style: {
                                                        color: "#1f2937",
                                                        textDecoration:
                                                          "underline",
                                                      },
                                                      target: "_blank",
                                                      rel: "noreferrer",
                                                      children: "LinkedIn",
                                                    }),
                                                    " • ",
                                                    x.jsx("a", {
                                                      href:
                                                        (Pr =
                                                          activeProfile.personal) ==
                                                        null
                                                          ? void 0
                                                          : Pr.github,
                                                      style: {
                                                        color: "#1f2937",
                                                        textDecoration:
                                                          "underline",
                                                      },
                                                      target: "_blank",
                                                      rel: "noreferrer",
                                                      children: "GitHub",
                                                    }),
                                                  ],
                                                }),
                                              ],
                                            }),
                                            activeProfile.education &&
                                              activeProfile.education.length >
                                                0 &&
                                              x.jsxs("div", {
                                                style: {
                                                  marginBottom: "16px",
                                                },
                                                children: [
                                                  x.jsx("h3", {
                                                    style: {
                                                      fontSize: "12px",
                                                      fontWeight: "bold",
                                                      textTransform:
                                                        "uppercase",
                                                      letterSpacing: "0.05em",
                                                      margin: "0 0 4px 0",
                                                      borderBottom:
                                                        "1px solid #9ca3af",
                                                      paddingBottom: "2px",
                                                    },
                                                    children: "Education",
                                                  }),
                                                  activeProfile.education.map(
                                                    (D, W) =>
                                                      x.jsxs(
                                                        "div",
                                                        {
                                                          style: {
                                                            display: "flex",
                                                            justifyContent:
                                                              "space-between",
                                                            fontSize: "11px",
                                                            marginBottom: "4px",
                                                          },
                                                          children: [
                                                            x.jsxs("div", {
                                                              children: [
                                                                x.jsx(
                                                                  "strong",
                                                                  {
                                                                    children:
                                                                      D.institution ||
                                                                      D.school,
                                                                  },
                                                                ),
                                                                " — ",
                                                                x.jsx("em", {
                                                                  children:
                                                                    D.degree ||
                                                                    D.field_of_study,
                                                                }),
                                                              ],
                                                            }),
                                                            x.jsx("div", {
                                                              children:
                                                                D.duration ||
                                                                D.date ||
                                                                D.graduation,
                                                            }),
                                                          ],
                                                        },
                                                        W,
                                                      ),
                                                  ),
                                                ],
                                              }),
                                            activeProfile.work_history &&
                                              activeProfile.work_history
                                                .length > 0 &&
                                              x.jsxs("div", {
                                                style: {
                                                  marginBottom: "16px",
                                                },
                                                children: [
                                                  x.jsx("h3", {
                                                    style: {
                                                      fontSize: "12px",
                                                      fontWeight: "bold",
                                                      textTransform:
                                                        "uppercase",
                                                      letterSpacing: "0.05em",
                                                      margin: "0 0 4px 0",
                                                      borderBottom:
                                                        "1px solid #9ca3af",
                                                      paddingBottom: "2px",
                                                    },
                                                    children: "Experience",
                                                  }),
                                                  activeProfile.work_history.map(
                                                    (D, W) =>
                                                      x.jsxs(
                                                        "div",
                                                        {
                                                          style: {
                                                            marginBottom:
                                                              "10px",
                                                          },
                                                          children: [
                                                            x.jsxs("div", {
                                                              style: {
                                                                display: "flex",
                                                                justifyContent:
                                                                  "space-between",
                                                                fontWeight:
                                                                  "bold",
                                                                fontSize:
                                                                  "11px",
                                                              },
                                                              children: [
                                                                x.jsxs("div", {
                                                                  children: [
                                                                    D.position ||
                                                                      D.role ||
                                                                      "Position",
                                                                    " — ",
                                                                    D.company,
                                                                  ],
                                                                }),
                                                                x.jsx("div", {
                                                                  children:
                                                                    D.duration ||
                                                                    D.dates,
                                                                }),
                                                              ],
                                                            }),
                                                            x.jsx("ul", {
                                                              style: {
                                                                margin:
                                                                  "4px 0 0 0",
                                                                paddingLeft:
                                                                  "18px",
                                                                fontSize:
                                                                  "11px",
                                                                color:
                                                                  "#374151",
                                                              },
                                                              children: (
                                                                D.achievements ||
                                                                (typeof D.description ==
                                                                "string"
                                                                  ? D.description
                                                                      .split(
                                                                        `
`,
                                                                      )
                                                                      .map(
                                                                        (le) =>
                                                                          le
                                                                            .trim()
                                                                            .replace(
                                                                              /^[-•*]\s*/,
                                                                              "",
                                                                            ),
                                                                      )
                                                                      .filter(
                                                                        Boolean,
                                                                      )
                                                                  : [])
                                                              ).map((le, Se) =>
                                                                x.jsx(
                                                                  "li",
                                                                  {
                                                                    style: {
                                                                      marginBottom:
                                                                        "3px",
                                                                    },
                                                                    children:
                                                                      x.jsx(
                                                                        "span",
                                                                        {
                                                                          contentEditable:
                                                                            !0,
                                                                          suppressContentEditableWarning:
                                                                            !0,
                                                                          onBlur:
                                                                            (
                                                                              Ce,
                                                                            ) => {
                                                                              const it =
                                                                                Ce.target.innerText.trim();
                                                                              setProfiles(
                                                                                (
                                                                                  ot,
                                                                                ) =>
                                                                                  ot.map(
                                                                                    (
                                                                                      tt,
                                                                                    ) => {
                                                                                      if (
                                                                                        tt.id ===
                                                                                        activeProfileId
                                                                                      ) {
                                                                                        const hn =
                                                                                            tt.resumes ||
                                                                                            [],
                                                                                          Jt =
                                                                                            tt.activeResumeId ||
                                                                                            "default_resume",
                                                                                          Js =
                                                                                            hn.map(
                                                                                              (
                                                                                                mt,
                                                                                              ) => {
                                                                                                if (
                                                                                                  mt.id ===
                                                                                                  Jt
                                                                                                ) {
                                                                                                  const rn =
                                                                                                      [
                                                                                                        ...mt.work_history,
                                                                                                      ],
                                                                                                    Qr =
                                                                                                      rn[
                                                                                                        W
                                                                                                      ]
                                                                                                        .achievements ||
                                                                                                      (typeof rn[
                                                                                                        W
                                                                                                      ]
                                                                                                        .description ==
                                                                                                      "string"
                                                                                                        ? rn[
                                                                                                            W
                                                                                                          ].description
                                                                                                            .split(
                                                                                                              `
`,
                                                                                                            )
                                                                                                            .map(
                                                                                                              (
                                                                                                                Xs,
                                                                                                              ) =>
                                                                                                                Xs.trim().replace(
                                                                                                                  /^[-•*]\s*/,
                                                                                                                  "",
                                                                                                                ),
                                                                                                            )
                                                                                                            .filter(
                                                                                                              Boolean,
                                                                                                            )
                                                                                                        : []);
                                                                                                  return (
                                                                                                    (rn[
                                                                                                      W
                                                                                                    ] =
                                                                                                      {
                                                                                                        ...rn[
                                                                                                          W
                                                                                                        ],
                                                                                                        achievements:
                                                                                                          Qr.map(
                                                                                                            (
                                                                                                              Xs,
                                                                                                              Eu,
                                                                                                            ) =>
                                                                                                              Eu ===
                                                                                                              Se
                                                                                                                ? it
                                                                                                                : Xs,
                                                                                                          ),
                                                                                                      }),
                                                                                                    {
                                                                                                      ...mt,
                                                                                                      work_history:
                                                                                                        rn,
                                                                                                    }
                                                                                                  );
                                                                                                }
                                                                                                return mt;
                                                                                              },
                                                                                            ),
                                                                                          Ge =
                                                                                            Js.find(
                                                                                              (
                                                                                                mt,
                                                                                              ) =>
                                                                                                mt.id ===
                                                                                                Jt,
                                                                                            );
                                                                                        return {
                                                                                          ...tt,
                                                                                          resumes:
                                                                                            Js,
                                                                                          work_history:
                                                                                            (Ge ==
                                                                                            null
                                                                                              ? void 0
                                                                                              : Ge.work_history) ||
                                                                                            tt.work_history,
                                                                                        };
                                                                                      }
                                                                                      return tt;
                                                                                    },
                                                                                  ),
                                                                              );
                                                                            },
                                                                          style:
                                                                            {
                                                                              outline:
                                                                                "none",
                                                                              borderBottom:
                                                                                "1px dashed transparent",
                                                                              display:
                                                                                "inline-block",
                                                                              width:
                                                                                "100%",
                                                                              cursor:
                                                                                "text",
                                                                            },
                                                                          onMouseEnter:
                                                                            (
                                                                              Ce,
                                                                            ) =>
                                                                              (Ce.target.style.backgroundColor =
                                                                                "rgba(79, 70, 229, 0.05)"),
                                                                          onMouseLeave:
                                                                            (
                                                                              Ce,
                                                                            ) =>
                                                                              (Ce.target.style.backgroundColor =
                                                                                "transparent"),
                                                                          children:
                                                                            le,
                                                                        },
                                                                      ),
                                                                  },
                                                                  Se,
                                                                ),
                                                              ),
                                                            }),
                                                          ],
                                                        },
                                                        W,
                                                      ),
                                                  ),
                                                ],
                                              }),
                                            activeProfile.projects &&
                                              activeProfile.projects.length >
                                                0 &&
                                              x.jsxs("div", {
                                                style: {
                                                  marginBottom: "16px",
                                                },
                                                children: [
                                                  x.jsx("h3", {
                                                    style: {
                                                      fontSize: "12px",
                                                      fontWeight: "bold",
                                                      textTransform:
                                                        "uppercase",
                                                      letterSpacing: "0.05em",
                                                      margin: "0 0 4px 0",
                                                      borderBottom:
                                                        "1px solid #9ca3af",
                                                      paddingBottom: "2px",
                                                    },
                                                    children: "Projects",
                                                  }),
                                                  activeProfile.projects.map(
                                                    (D, W) =>
                                                      x.jsxs(
                                                        "div",
                                                        {
                                                          style: {
                                                            marginBottom: "8px",
                                                          },
                                                          children: [
                                                            x.jsxs("div", {
                                                              style: {
                                                                display: "flex",
                                                                justifyContent:
                                                                  "space-between",
                                                                fontWeight:
                                                                  "bold",
                                                                fontSize:
                                                                  "11px",
                                                              },
                                                              children: [
                                                                x.jsx("div", {
                                                                  children:
                                                                    D.name,
                                                                }),
                                                                x.jsx("div", {
                                                                  children:
                                                                    D.duration ||
                                                                    D.dates,
                                                                }),
                                                              ],
                                                            }),
                                                            x.jsx("ul", {
                                                              style: {
                                                                margin:
                                                                  "4px 0 0 0",
                                                                paddingLeft:
                                                                  "18px",
                                                                fontSize:
                                                                  "11px",
                                                                color:
                                                                  "#374151",
                                                              },
                                                              children: (
                                                                D.achievements ||
                                                                (typeof D.description ==
                                                                "string"
                                                                  ? D.description
                                                                      .split(
                                                                        `
`,
                                                                      )
                                                                      .map(
                                                                        (le) =>
                                                                          le
                                                                            .trim()
                                                                            .replace(
                                                                              /^[-•*]\s*/,
                                                                              "",
                                                                            ),
                                                                      )
                                                                      .filter(
                                                                        Boolean,
                                                                      )
                                                                  : [])
                                                              ).map((le, Se) =>
                                                                x.jsx(
                                                                  "li",
                                                                  {
                                                                    style: {
                                                                      marginBottom:
                                                                        "2px",
                                                                    },
                                                                    children:
                                                                      x.jsx(
                                                                        "span",
                                                                        {
                                                                          contentEditable:
                                                                            !0,
                                                                          suppressContentEditableWarning:
                                                                            !0,
                                                                          onBlur:
                                                                            (
                                                                              Ce,
                                                                            ) => {
                                                                              const it =
                                                                                Ce.target.innerText.trim();
                                                                              setProfiles(
                                                                                (
                                                                                  ot,
                                                                                ) =>
                                                                                  ot.map(
                                                                                    (
                                                                                      tt,
                                                                                    ) => {
                                                                                      if (
                                                                                        tt.id ===
                                                                                        activeProfileId
                                                                                      ) {
                                                                                        const hn =
                                                                                            tt.resumes ||
                                                                                            [],
                                                                                          Jt =
                                                                                            tt.activeResumeId ||
                                                                                            "default_resume",
                                                                                          Js =
                                                                                            hn.map(
                                                                                              (
                                                                                                mt,
                                                                                              ) => {
                                                                                                if (
                                                                                                  mt.id ===
                                                                                                  Jt
                                                                                                ) {
                                                                                                  const rn =
                                                                                                      [
                                                                                                        ...mt.projects,
                                                                                                      ],
                                                                                                    Qr =
                                                                                                      rn[
                                                                                                        W
                                                                                                      ]
                                                                                                        .achievements ||
                                                                                                      (typeof rn[
                                                                                                        W
                                                                                                      ]
                                                                                                        .description ==
                                                                                                      "string"
                                                                                                        ? rn[
                                                                                                            W
                                                                                                          ].description
                                                                                                            .split(
                                                                                                              `
`,
                                                                                                            )
                                                                                                            .map(
                                                                                                              (
                                                                                                                Xs,
                                                                                                              ) =>
                                                                                                                Xs.trim().replace(
                                                                                                                  /^[-•*]\s*/,
                                                                                                                  "",
                                                                                                                ),
                                                                                                            )
                                                                                                            .filter(
                                                                                                              Boolean,
                                                                                                            )
                                                                                                        : []);
                                                                                                  return (
                                                                                                    (rn[
                                                                                                      W
                                                                                                    ] =
                                                                                                      {
                                                                                                        ...rn[
                                                                                                          W
                                                                                                        ],
                                                                                                        achievements:
                                                                                                          Qr.map(
                                                                                                            (
                                                                                                              Xs,
                                                                                                              Eu,
                                                                                                            ) =>
                                                                                                              Eu ===
                                                                                                              Se
                                                                                                                ? it
                                                                                                                : Xs,
                                                                                                          ),
                                                                                                      }),
                                                                                                    {
                                                                                                      ...mt,
                                                                                                      projects:
                                                                                                        rn,
                                                                                                    }
                                                                                                  );
                                                                                                }
                                                                                                return mt;
                                                                                              },
                                                                                            ),
                                                                                          Ge =
                                                                                            Js.find(
                                                                                              (
                                                                                                mt,
                                                                                              ) =>
                                                                                                mt.id ===
                                                                                                Jt,
                                                                                            );
                                                                                        return {
                                                                                          ...tt,
                                                                                          resumes:
                                                                                            Js,
                                                                                          projects:
                                                                                            (Ge ==
                                                                                            null
                                                                                              ? void 0
                                                                                              : Ge.projects) ||
                                                                                            tt.projects,
                                                                                        };
                                                                                      }
                                                                                      return tt;
                                                                                    },
                                                                                  ),
                                                                              );
                                                                            },
                                                                          style:
                                                                            {
                                                                              outline:
                                                                                "none",
                                                                              borderBottom:
                                                                                "1px dashed transparent",
                                                                              display:
                                                                                "inline-block",
                                                                              width:
                                                                                "100%",
                                                                              cursor:
                                                                                "text",
                                                                            },
                                                                          onMouseEnter:
                                                                            (
                                                                              Ce,
                                                                            ) =>
                                                                              (Ce.target.style.backgroundColor =
                                                                                "rgba(79, 70, 229, 0.05)"),
                                                                          onMouseLeave:
                                                                            (
                                                                              Ce,
                                                                            ) =>
                                                                              (Ce.target.style.backgroundColor =
                                                                                "transparent"),
                                                                          children:
                                                                            le,
                                                                        },
                                                                      ),
                                                                  },
                                                                  Se,
                                                                ),
                                                              ),
                                                            }),
                                                          ],
                                                        },
                                                        W,
                                                      ),
                                                  ),
                                                ],
                                              }),
                                            activeProfile.skills &&
                                              activeProfile.skills.length > 0 &&
                                              x.jsxs("div", {
                                                children: [
                                                  x.jsx("h3", {
                                                    style: {
                                                      fontSize: "12px",
                                                      fontWeight: "bold",
                                                      textTransform:
                                                        "uppercase",
                                                      letterSpacing: "0.05em",
                                                      margin: "0 0 4px 0",
                                                      borderBottom:
                                                        "1px solid #9ca3af",
                                                      paddingBottom: "2px",
                                                    },
                                                    children: "Skills",
                                                  }),
                                                  x.jsxs("div", {
                                                    style: {
                                                      fontSize: "11px",
                                                      color: "#374151",
                                                    },
                                                    children: [
                                                      x.jsx("strong", {
                                                        children:
                                                          "Technical Skills:",
                                                      }),
                                                      " ",
                                                      activeProfile.skills.join(
                                                        ", ",
                                                      ),
                                                    ],
                                                  }),
                                                ],
                                              }),
                                          ],
                                        }),
                                      ],
                                    }),
                                    x.jsxs("div", {
                                      style: {
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: "20px",
                                      },
                                      children: [
                                        x.jsxs("div", {
                                          className: "glass-panel",
                                          style: {
                                            padding: "24px",
                                          },
                                          children: [
                                            x.jsxs("div", {
                                              style: {
                                                display: "flex",
                                                justifyContent: "space-between",
                                                alignItems: "center",
                                                marginBottom: "16px",
                                              },
                                              children: [
                                                x.jsx("h3", {
                                                  style: {
                                                    margin: 0,
                                                    fontSize: "15px",
                                                  },
                                                  children:
                                                    "ATS Match Evaluation",
                                                }),
                                                x.jsx("button", {
                                                  onClick: handleAnalyzeAts,
                                                  className:
                                                    "btn btn-secondary",
                                                  style: {
                                                    padding: "6px 12px",
                                                    fontSize: "11px",
                                                  },
                                                  disabled: scoringAts,
                                                  children: scoringAts
                                                    ? "Scoring..."
                                                    : "Analyze Match",
                                                }),
                                              ],
                                            }),
                                            atsScoreResult
                                              ? x.jsxs("div", {
                                                  children: [
                                                    x.jsxs("div", {
                                                      style: {
                                                        display: "flex",
                                                        alignItems: "center",
                                                        gap: "16px",
                                                        marginBottom: "20px",
                                                      },
                                                      children: [
                                                        x.jsxs("div", {
                                                          style: {
                                                            position:
                                                              "relative",
                                                            width: "70px",
                                                            height: "70px",
                                                            borderRadius: "50%",
                                                            background:
                                                              "rgba(255,255,255,0.02)",
                                                            border: `3px solid ${atsScoreResult.score >= 80 ? "var(--success)" : atsScoreResult.score >= 60 ? "var(--warning)" : "var(--error)"}`,
                                                            display: "flex",
                                                            alignItems:
                                                              "center",
                                                            justifyContent:
                                                              "center",
                                                            fontSize: "18px",
                                                            fontWeight: "800",
                                                            color:
                                                              atsScoreResult.score >=
                                                              80
                                                                ? "var(--success)"
                                                                : atsScoreResult.score >=
                                                                    60
                                                                  ? "var(--warning)"
                                                                  : "var(--error)",
                                                          },
                                                          children: [
                                                            atsScoreResult.score,
                                                            "%",
                                                          ],
                                                        }),
                                                        x.jsxs("div", {
                                                          children: [
                                                            x.jsx("div", {
                                                              style: {
                                                                fontSize:
                                                                  "12px",
                                                                color:
                                                                  "var(--text-muted)",
                                                              },
                                                              children:
                                                                "Match Grade",
                                                            }),
                                                            x.jsx("div", {
                                                              style: {
                                                                fontSize:
                                                                  "14px",
                                                                fontWeight:
                                                                  "bold",
                                                                color:
                                                                  atsScoreResult.score >=
                                                                  80
                                                                    ? "var(--success)"
                                                                    : atsScoreResult.score >=
                                                                        60
                                                                      ? "var(--warning)"
                                                                      : "var(--error)",
                                                              },
                                                              children:
                                                                atsScoreResult.score >=
                                                                80
                                                                  ? "ATS Compatible"
                                                                  : atsScoreResult.score >=
                                                                      60
                                                                    ? "Needs Keyword Adjustments"
                                                                    : "High Risk Rejection",
                                                            }),
                                                          ],
                                                        }),
                                                      ],
                                                    }),
                                                    x.jsx("h4", {
                                                      style: {
                                                        margin: "0 0 8px 0",
                                                        fontSize: "12px",
                                                        color:
                                                          "var(--text-muted)",
                                                      },
                                                      children:
                                                        "Missing Keywords:",
                                                    }),
                                                    atsScoreResult.missingKeywords &&
                                                    atsScoreResult
                                                      .missingKeywords.length >
                                                      0
                                                      ? x.jsx("div", {
                                                          style: {
                                                            display: "flex",
                                                            flexWrap: "wrap",
                                                            gap: "6px",
                                                            marginBottom:
                                                              "16px",
                                                          },
                                                          children:
                                                            atsScoreResult.missingKeywords.map(
                                                              (D, W) =>
                                                                x.jsx(
                                                                  "span",
                                                                  {
                                                                    style: {
                                                                      padding:
                                                                        "3px 8px",
                                                                      borderRadius:
                                                                        "4px",
                                                                      fontSize:
                                                                        "11px",
                                                                      background:
                                                                        "rgba(239, 68, 68, 0.1)",
                                                                      color:
                                                                        "var(--error)",
                                                                      border:
                                                                        "1px solid rgba(239, 68, 68, 0.2)",
                                                                    },
                                                                    children: D,
                                                                  },
                                                                  W,
                                                                ),
                                                            ),
                                                        })
                                                      : x.jsx("div", {
                                                          style: {
                                                            color:
                                                              "var(--success)",
                                                            fontSize: "12px",
                                                            marginBottom:
                                                              "16px",
                                                          },
                                                          children:
                                                            "✔ Zero missing keywords!",
                                                        }),
                                                  ],
                                                })
                                              : x.jsx("div", {
                                                  style: {
                                                    padding: "16px 0",
                                                    textAlign: "center",
                                                    color: "var(--text-muted)",
                                                    fontSize: "12px",
                                                  },
                                                  children:
                                                    'Click "Analyze Match" to get keywords score.',
                                                }),
                                          ],
                                        }),
                                        x.jsxs("div", {
                                          className: "glass-panel",
                                          style: {
                                            padding: "24px",
                                          },
                                          children: [
                                            x.jsx("h3", {
                                              style: {
                                                margin: "0 0 12px 0",
                                                fontSize: "15px",
                                              },
                                              children: "LaTeX Compilation",
                                            }),
                                            x.jsx("p", {
                                              style: {
                                                fontSize: "12px",
                                                color: "var(--text-muted)",
                                                lineHeight: "1.4",
                                                margin: "0 0 16px 0",
                                              },
                                              children:
                                                "Injects job-specific highlights and missing keywords into a tailored LaTeX document structure.",
                                            }),
                                            x.jsxs("div", {
                                              style: {
                                                display: "flex",
                                                gap: "12px",
                                                marginBottom: "16px",
                                              },
                                              children: [
                                                x.jsx("button", {
                                                  onClick:
                                                    handleGenerateLatexResume,
                                                  className: "btn btn-primary",
                                                  style: {
                                                    flex: 1,
                                                    justifyContent: "center",
                                                  },
                                                  disabled:
                                                    generatingLatexResume,
                                                  children:
                                                    generatingLatexResume
                                                      ? "Tailoring LaTeX..."
                                                      : "Generate LaTeX Resume",
                                                }),
                                                latexResumeCode &&
                                                  x.jsx("button", {
                                                    onClick: () =>
                                                      setShowLatexCode(
                                                        !showLatexCode,
                                                      ),
                                                    className:
                                                      "btn btn-secondary",
                                                    style: {
                                                      display: "flex",
                                                      gap: "6px",
                                                      alignItems: "center",
                                                    },
                                                    children: showLatexCode
                                                      ? "Hide Code"
                                                      : "View Code",
                                                  }),
                                              ],
                                            }),
                                            latexResumeCode &&
                                              x.jsxs("div", {
                                                style: {
                                                  display: "flex",
                                                  flexDirection: "column",
                                                  gap: "12px",
                                                },
                                                children: [
                                                  x.jsxs("button", {
                                                    onClick: () => {
                                                      var le;
                                                      const D =
                                                          document.createElement(
                                                            "a",
                                                          ),
                                                        W = new Blob(
                                                          [latexResumeCode],
                                                          {
                                                            type: "text/plain",
                                                          },
                                                        );
                                                      ((D.href =
                                                        URL.createObjectURL(W)),
                                                        (D.download = `${(((le = activeProfile.personal) == null ? void 0 : le.name) || "Sumanth_Gadiraju").replace(/\s+/g, "_")}_Resume.tex`),
                                                        document.body.appendChild(
                                                          D,
                                                        ),
                                                        D.click(),
                                                        document.body.removeChild(
                                                          D,
                                                        ));
                                                    },
                                                    className:
                                                      "btn btn-secondary",
                                                    style: {
                                                      justifyContent: "center",
                                                    },
                                                    children: [
                                                      x.jsx(IconDownload, {
                                                        size: 14,
                                                      }),
                                                      " Download LaTeX (.tex)",
                                                    ],
                                                  }),
                                                  showLatexCode &&
                                                    x.jsxs("div", {
                                                      style: {
                                                        marginTop: "12px",
                                                      },
                                                      children: [
                                                        x.jsx("label", {
                                                          className:
                                                            "form-label",
                                                          style: {
                                                            fontSize: "11px",
                                                          },
                                                          children:
                                                            "LaTeX Source Code",
                                                        }),
                                                        x.jsx("textarea", {
                                                          className:
                                                            "form-control",
                                                          readOnly: !0,
                                                          style: {
                                                            minHeight: "180px",
                                                            fontFamily:
                                                              "monospace",
                                                            fontSize: "11px",
                                                            background:
                                                              "rgba(0,0,0,0.2)",
                                                          },
                                                          value:
                                                            latexResumeCode,
                                                        }),
                                                      ],
                                                    }),
                                                ],
                                              }),
                                          ],
                                        }),
                                      ],
                                    }),
                                  ],
                                }),
                              tailoringSubTab === "coverletter" &&
                                x.jsxs("div", {
                                  className: "grid-container",
                                  style: {
                                    gridTemplateColumns: "1.2fr 1fr",
                                    gap: "24px",
                                    alignItems: "start",
                                  },
                                  children: [
                                    x.jsx("div", {
                                      children: x.jsxs("div", {
                                        className: "resume-sheet",
                                        style: {
                                          background: "white",
                                          color: "#111827",
                                          padding: "50px 60px",
                                          fontFamily:
                                            '"EB Garamond", "Garamond", "Times New Roman", serif',
                                          minHeight: "750px",
                                          boxShadow:
                                            "0 10px 25px rgba(0,0,0,0.15)",
                                          borderRadius: "4px",
                                          lineHeight: "1.5",
                                          fontSize: "14px",
                                        },
                                        children: [
                                          x.jsxs("div", {
                                            style: {
                                              borderBottom: "1px solid #d1d5db",
                                              paddingBottom: "12px",
                                              marginBottom: "24px",
                                              textAlign: "center",
                                            },
                                            children: [
                                              x.jsx("h1", {
                                                style: {
                                                  margin: "0 0 4px 0",
                                                  fontSize: "22px",
                                                  fontWeight: "bold",
                                                },
                                                children:
                                                  (Si =
                                                    activeProfile.personal) ==
                                                  null
                                                    ? void 0
                                                    : Si.name,
                                              }),
                                              x.jsxs("div", {
                                                style: {
                                                  fontSize: "12px",
                                                  color: "#4b5563",
                                                  display: "flex",
                                                  flexWrap: "wrap",
                                                  gap: "8px",
                                                  justifyContent: "center",
                                                  alignItems: "center",
                                                },
                                                children: [
                                                  ((Wr =
                                                    activeProfile.personal) ==
                                                  null
                                                    ? void 0
                                                    : Wr.email) &&
                                                    x.jsx("span", {
                                                      children:
                                                        activeProfile.personal
                                                          .email,
                                                    }),
                                                  ((Yr =
                                                    activeProfile.personal) ==
                                                  null
                                                    ? void 0
                                                    : Yr.phone) &&
                                                    x.jsxs(x.Fragment, {
                                                      children: [
                                                        x.jsx("span", {
                                                          children: "•",
                                                        }),
                                                        x.jsx("span", {
                                                          children:
                                                            activeProfile
                                                              .personal.phone,
                                                        }),
                                                      ],
                                                    }),
                                                  ((Qs =
                                                    activeProfile.personal) ==
                                                  null
                                                    ? void 0
                                                    : Qs.linkedin) &&
                                                    x.jsxs(x.Fragment, {
                                                      children: [
                                                        x.jsx("span", {
                                                          children: "•",
                                                        }),
                                                        x.jsx("a", {
                                                          href: formatUrl(
                                                            activeProfile
                                                              .personal
                                                              .linkedin,
                                                          ),
                                                          target: "_blank",
                                                          rel: "noopener noreferrer",
                                                          style: {
                                                            color: "#1e40af",
                                                            textDecoration:
                                                              "underline",
                                                          },
                                                          children: "LinkedIn",
                                                        }),
                                                      ],
                                                    }),
                                                  ((La =
                                                    activeProfile.personal) ==
                                                  null
                                                    ? void 0
                                                    : La.github) &&
                                                    x.jsxs(x.Fragment, {
                                                      children: [
                                                        x.jsx("span", {
                                                          children: "•",
                                                        }),
                                                        x.jsx("a", {
                                                          href: formatUrl(
                                                            activeProfile
                                                              .personal.github,
                                                          ),
                                                          target: "_blank",
                                                          rel: "noopener noreferrer",
                                                          style: {
                                                            color: "#1e40af",
                                                            textDecoration:
                                                              "underline",
                                                          },
                                                          children: "GitHub",
                                                        }),
                                                      ],
                                                    }),
                                                ],
                                              }),
                                            ],
                                          }),
                                          x.jsxs("div", {
                                            style: {
                                              marginBottom: "24px",
                                            },
                                            children: [
                                              x.jsx("div", {
                                                style: {
                                                  marginBottom: "16px",
                                                },
                                                children:
                                                  new Date().toLocaleDateString(
                                                    "en-IconGlobe",
                                                    {
                                                      year: "numeric",
                                                      month: "long",
                                                      day: "numeric",
                                                    },
                                                  ),
                                              }),
                                              x.jsx("strong", {
                                                children: "Hiring Committee",
                                              }),
                                              x.jsx("br", {}),
                                              jobCompany,
                                            ],
                                          }),
                                          coverLetterText
                                            ? x.jsx("div", {
                                                style: {
                                                  whiteSpace: "pre-wrap",
                                                  textAlign: "justify",
                                                },
                                                children: coverLetterText,
                                              })
                                            : x.jsx("div", {
                                                style: {
                                                  color: "#9ca3af",
                                                  fontStyle: "italic",
                                                  textAlign: "center",
                                                  padding: "100px 0",
                                                },
                                                children:
                                                  'Click "Generate Cover Letter" to compile a customized pitch matching your profile.',
                                              }),
                                        ],
                                      }),
                                    }),
                                    x.jsxs("div", {
                                      className: "glass-panel",
                                      style: {
                                        padding: "24px",
                                      },
                                      children: [
                                        x.jsx("h3", {
                                          style: {
                                            margin: "0 0 12px 0",
                                            fontSize: "15px",
                                          },
                                          children: "Cover Letter Generation",
                                        }),
                                        x.jsx("p", {
                                          style: {
                                            fontSize: "12px",
                                            color: "var(--text-muted)",
                                            lineHeight: "1.4",
                                            margin: "0 0 16px 0",
                                          },
                                          children:
                                            "Drafts a professional 3-4 paragraph cover letter pitching your achievements for this position.",
                                        }),
                                        coverLetterError &&
                                          x.jsx("div", {
                                            className: "alert alert-error",
                                            style: {
                                              fontSize: "12px",
                                              padding: "10px",
                                              marginBottom: "16px",
                                            },
                                            children: coverLetterError,
                                          }),
                                        x.jsx("button", {
                                          onClick: handleGenerateCoverLetter,
                                          className: "btn btn-primary",
                                          style: {
                                            width: "100%",
                                            justifyContent: "center",
                                            marginBottom: "16px",
                                          },
                                          disabled: generatingCoverLetter,
                                          children: generatingCoverLetter
                                            ? "Generating Letter..."
                                            : "Generate Cover Letter",
                                        }),
                                        coverLetterText &&
                                          x.jsxs("div", {
                                            style: {
                                              display: "flex",
                                              flexDirection: "column",
                                              gap: "10px",
                                            },
                                            children: [
                                              x.jsx("button", {
                                                onClick: () =>
                                                  copyToClipboard(
                                                    coverLetterText,
                                                  ),
                                                className: "btn btn-secondary",
                                                style: {
                                                  justifyContent: "center",
                                                },
                                                children: copied
                                                  ? "Copied!"
                                                  : "Copy to Clipboard",
                                              }),
                                              x.jsxs("button", {
                                                onClick:
                                                  handleDownloadCoverLetterPdf,
                                                className: "btn btn-secondary",
                                                style: {
                                                  justifyContent: "center",
                                                },
                                                children: [
                                                  x.jsx(IconDownload, {
                                                    size: 14,
                                                  }),
                                                  " Download PDF",
                                                ],
                                              }),
                                              x.jsxs("button", {
                                                onClick:
                                                  handleDownloadCoverLetterLatex,
                                                className: "btn btn-secondary",
                                                style: {
                                                  justifyContent: "center",
                                                },
                                                children: [
                                                  x.jsx(IconFileText, {
                                                    size: 14,
                                                  }),
                                                  " Download LaTeX (.tex)",
                                                ],
                                              }),
                                            ],
                                          }),
                                      ],
                                    }),
                                  ],
                                }),
                              tailoringSubTab === "outreach" &&
                                x.jsxs("div", {
                                  className: "grid-container",
                                  style: {
                                    gridTemplateColumns: "1fr 1fr",
                                    gap: "24px",
                                    alignItems: "start",
                                  },
                                  children: [
                                    x.jsxs("div", {
                                      className: "glass-panel",
                                      style: {
                                        padding: "24px",
                                      },
                                      children: [
                                        x.jsx("h3", {
                                          style: {
                                            margin: "0 0 16px 0",
                                            borderBottom:
                                              "1px solid var(--border-color)",
                                            paddingBottom: "8px",
                                          },
                                          children: "Recipient & Context",
                                        }),
                                        x.jsxs("div", {
                                          style: {
                                            marginBottom: "16px",
                                            background: "rgba(79,70,229,0.04)",
                                            padding: "12px 16px",
                                            borderRadius: "8px",
                                            border:
                                              "1px solid rgba(79,70,229,0.1)",
                                          },
                                          children: [
                                            x.jsx("span", {
                                              style: {
                                                fontSize: "11px",
                                                textTransform: "uppercase",
                                                tracking: "0.05em",
                                                color: "var(--primary)",
                                                fontWeight: "bold",
                                              },
                                              children:
                                                "Active Job Target Context",
                                            }),
                                            x.jsxs("div", {
                                              style: {
                                                fontSize: "13px",
                                                fontWeight: "bold",
                                                color: "var(--text-main)",
                                              },
                                              children: [
                                                jobTitle,
                                                " at ",
                                                jobCompany,
                                              ],
                                            }),
                                          ],
                                        }),
                                        x.jsxs("div", {
                                          className: "form-group",
                                          children: [
                                            x.jsx("label", {
                                              className: "form-label",
                                              children: "Contact Name",
                                            }),
                                            x.jsx("input", {
                                              type: "text",
                                              className: "form-control",
                                              placeholder: "e.g. Sarah Jenkins",
                                              value: outreachContactName,
                                              onChange: (D) =>
                                                setOutreachContactName(
                                                  D.target.value,
                                                ),
                                            }),
                                          ],
                                        }),
                                        x.jsxs("div", {
                                          className: "form-group",
                                          style: {
                                            marginTop: "16px",
                                          },
                                          children: [
                                            x.jsx("label", {
                                              className: "form-label",
                                              children: "Title / Role",
                                            }),
                                            x.jsx("input", {
                                              type: "text",
                                              className: "form-control",
                                              placeholder:
                                                "e.g. Lead Software Engineer or Technical Recruiter",
                                              value: outreachContactTitle,
                                              onChange: (D) =>
                                                setOutreachContactTitle(
                                                  D.target.value,
                                                ),
                                            }),
                                          ],
                                        }),
                                        x.jsxs("div", {
                                          className: "form-group",
                                          style: {
                                            marginTop: "16px",
                                          },
                                          children: [
                                            x.jsx("label", {
                                              className: "form-label",
                                              children:
                                                "LinkedIn About / Bio (Optional)",
                                            }),
                                            x.jsx("textarea", {
                                              className:
                                                "form-control textarea-control",
                                              placeholder:
                                                "Paste their LinkedIn 'About' section or details from their profile to personalize...",
                                              style: {
                                                minHeight: "120px",
                                              },
                                              value: outreachContactAbout,
                                              onChange: (D) =>
                                                setOutreachContactAbout(
                                                  D.target.value,
                                                ),
                                            }),
                                          ],
                                        }),
                                        x.jsx("button", {
                                          onClick: handleGenerateOutreach,
                                          className: "btn btn-primary",
                                          style: {
                                            width: "100%",
                                            marginTop: "24px",
                                            justifyContent: "center",
                                          },
                                          disabled: generatingOutreach,
                                          children: generatingOutreach
                                            ? "Generating Outreach..."
                                            : "Generate Outreach Messages",
                                        }),
                                      ],
                                    }),
                                    x.jsx("div", {
                                      style: {
                                        display: "flex",
                                        flexDirection: "column",
                                        gap: "24px",
                                      },
                                      children: outreachResult
                                        ? x.jsxs("div", {
                                            className: "glass-panel",
                                            style: {
                                              padding: "24px",
                                            },
                                            children: [
                                              x.jsxs("div", {
                                                style: {
                                                  display: "flex",
                                                  justifyContent:
                                                    "space-between",
                                                  alignItems: "center",
                                                  marginBottom: "16px",
                                                },
                                                children: [
                                                  x.jsx("h3", {
                                                    style: {
                                                      margin: 0,
                                                      fontSize: "15px",
                                                    },
                                                    children:
                                                      "Outreach Deliverables",
                                                  }),
                                                  x.jsxs("span", {
                                                    style: {
                                                      fontSize: "11px",
                                                      fontWeight: "bold",
                                                      color: "var(--primary)",
                                                      background:
                                                        "rgba(79,70,229,0.1)",
                                                      padding: "4px 8px",
                                                      borderRadius: "4px",
                                                    },
                                                    children: [
                                                      "Detected: ",
                                                      outreachResult.detectedRole,
                                                    ],
                                                  }),
                                                ],
                                              }),
                                              x.jsx("h4", {
                                                style: {
                                                  margin: "16px 0 8px 0",
                                                  fontSize: "12px",
                                                  color: "var(--text-muted)",
                                                },
                                                children:
                                                  "LinkedIn Connection Request",
                                              }),
                                              x.jsxs("div", {
                                                style: {
                                                  position: "relative",
                                                },
                                                children: [
                                                  x.jsx("textarea", {
                                                    className:
                                                      "form-control textarea-control",
                                                    readOnly: !0,
                                                    style: {
                                                      minHeight: "80px",
                                                      fontSize: "13px",
                                                      background:
                                                        "rgba(0,0,0,0.2)",
                                                      marginBottom: "8px",
                                                    },
                                                    value:
                                                      outreachResult.linkedinMessage,
                                                  }),
                                                  x.jsx("button", {
                                                    onClick: () =>
                                                      copyToClipboard(
                                                        outreachResult.linkedinMessage,
                                                      ),
                                                    className:
                                                      "btn btn-secondary",
                                                    style: {
                                                      position: "absolute",
                                                      right: "8px",
                                                      bottom: "16px",
                                                      padding: "4px 8px",
                                                      fontSize: "11px",
                                                    },
                                                    children: copied
                                                      ? "Copied!"
                                                      : "Copy",
                                                  }),
                                                ],
                                              }),
                                              x.jsx("h4", {
                                                style: {
                                                  margin: "20px 0 8px 0",
                                                  fontSize: "12px",
                                                  color: "var(--text-muted)",
                                                },
                                                children: "Cold Email Outreach",
                                              }),
                                              x.jsxs("div", {
                                                style: {
                                                  display: "flex",
                                                  flexDirection: "column",
                                                  gap: "8px",
                                                },
                                                children: [
                                                  x.jsxs("div", {
                                                    className: "form-group",
                                                    children: [
                                                      x.jsx("label", {
                                                        className: "form-label",
                                                        style: {
                                                          fontSize: "11px",
                                                        },
                                                        children:
                                                          "Subject Line",
                                                      }),
                                                      x.jsx("input", {
                                                        type: "text",
                                                        className:
                                                          "form-control",
                                                        readOnly: !0,
                                                        style: {
                                                          background:
                                                            "rgba(0,0,0,0.2)",
                                                          fontSize: "13px",
                                                        },
                                                        value:
                                                          outreachResult.emailSubject,
                                                      }),
                                                    ],
                                                  }),
                                                  x.jsxs("div", {
                                                    className: "form-group",
                                                    style: {
                                                      position: "relative",
                                                    },
                                                    children: [
                                                      x.jsx("label", {
                                                        className: "form-label",
                                                        style: {
                                                          fontSize: "11px",
                                                        },
                                                        children: "Body",
                                                      }),
                                                      x.jsx("textarea", {
                                                        className:
                                                          "form-control textarea-control",
                                                        readOnly: !0,
                                                        style: {
                                                          minHeight: "180px",
                                                          fontSize: "13px",
                                                          background:
                                                            "rgba(0,0,0,0.2)",
                                                        },
                                                        value:
                                                          outreachResult.emailBody,
                                                      }),
                                                      x.jsx("button", {
                                                        onClick: () =>
                                                          copyToClipboard(`${outreachResult.emailSubject}

${outreachResult.emailBody}`),
                                                        className:
                                                          "btn btn-secondary",
                                                        style: {
                                                          position: "absolute",
                                                          right: "8px",
                                                          bottom: "8px",
                                                          padding: "4px 8px",
                                                          fontSize: "11px",
                                                        },
                                                        children: copied
                                                          ? "Copied!"
                                                          : "Copy Subject + Body",
                                                      }),
                                                    ],
                                                  }),
                                                ],
                                              }),
                                            ],
                                          })
                                        : x.jsx("div", {
                                            className: "glass-panel",
                                            style: {
                                              padding: "40px",
                                              textAlign: "center",
                                              color: "var(--text-muted)",
                                            },
                                            children:
                                              'Fill out the details on the left and click "Generate Outreach" to build tailored templates.',
                                          }),
                                    }),
                                  ],
                                }),
                            ],
                          })
                        : x.jsxs("div", {
                            className: "glass-panel",
                            style: {
                              padding: "48px",
                              textAlign: "center",
                              background: "rgba(255,255,255,0.01)",
                              border: "1px dashed var(--border-color)",
                              borderRadius: "12px",
                            },
                            children: [
                              x.jsx("div", {
                                style: {
                                  fontSize: "48px",
                                  marginBottom: "16px",
                                },
                                children: "💼",
                              }),
                              x.jsx("h3", {
                                style: {
                                  fontSize: "18px",
                                  fontWeight: "800",
                                  margin: "0 0 8px 0",
                                  color: "var(--text-main)",
                                },
                                children:
                                  "No Target Job Description Configured",
                              }),
                              x.jsx("p", {
                                style: {
                                  fontSize: "13px",
                                  color: "var(--text-muted)",
                                  maxWidth: "440px",
                                  margin: "0 auto 24px auto",
                                  lineHeight: "1.5",
                                },
                                children:
                                  "Target a job description first (via Chrome Extension popup or Workspace context editor) to unlock automated asset tailoring.",
                              }),
                              x.jsx("button", {
                                onClick: () => setShowJobContextEditor(!0),
                                className: "btn btn-primary",
                                style: {
                                  display: "inline-flex",
                                  gap: "8px",
                                  alignItems: "center",
                                },
                                children:
                                  "💼 Configure Active Job Requirements",
                              }),
                            ],
                          }),
                    ],
                  }),
                activeTab === "career-templates" &&
                  x.jsxs("div", {
                    children: [
                      x.jsx("div", {
                        className: "page-header",
                        children: x.jsxs("div", {
                          children: [
                            x.jsx("h1", {
                              className: "page-title",
                              children: "Career Templates Studio",
                            }),
                            x.jsx("div", {
                              className: "page-subtitle",
                              children:
                                "Compile STAR stories, outreach template, or salary negotiation scripts",
                            }),
                          ],
                        }),
                      }),
                      x.jsx("div", {
                        className: "glass-panel",
                        style: {
                          padding: "32px",
                          marginBottom: "24px",
                        },
                        children: x.jsxs("div", {
                          className: "grid-container",
                          style: {
                            gridTemplateColumns: "1fr 2fr",
                            gap: "24px",
                          },
                          children: [
                            x.jsxs("div", {
                              children: [
                                x.jsxs("div", {
                                  className: "form-group",
                                  children: [
                                    x.jsx("label", {
                                      className: "form-label",
                                      children: "Template Type",
                                    }),
                                    x.jsxs("select", {
                                      className: "form-control",
                                      value: templateType,
                                      onChange: (D) =>
                                        setTemplateType(D.target.value),
                                      children: [
                                        x.jsx("option", {
                                          value: "STAR Story",
                                          children:
                                            "STAR Method Behavioral Answer",
                                        }),
                                        x.jsx("option", {
                                          value: "LinkedIn Outreach",
                                          children:
                                            "LinkedIn Recruiter Cold Message",
                                        }),
                                        x.jsx("option", {
                                          value: "Salary Negotiation",
                                          children:
                                            "Salary Counteroffer Negotiation Email",
                                        }),
                                        x.jsx("option", {
                                          value: "Professional Bio",
                                          children:
                                            "Professional Bio Generator",
                                        }),
                                        x.jsx("option", {
                                          value: "Subject Line Creator",
                                          children:
                                            "Networking Email Subject Line Creator",
                                        }),
                                        x.jsx("option", {
                                          value: "JD Keyword Finder",
                                          children:
                                            "Job Description Keyword Finder",
                                        }),
                                      ],
                                    }),
                                  ],
                                }),
                                x.jsxs("div", {
                                  className: "form-group",
                                  style: {
                                    marginTop: "16px",
                                  },
                                  children: [
                                    x.jsx("label", {
                                      className: "form-label",
                                      children: "Extra Context",
                                    }),
                                    x.jsx("textarea", {
                                      className: "form-control",
                                      style: {
                                        minHeight: "100px",
                                      },
                                      placeholder:
                                        "STAR situation prompt, company targets, target base salary details...",
                                      value: templateExtraContext,
                                      onChange: (D) =>
                                        setTemplateExtraContext(D.target.value),
                                    }),
                                  ],
                                }),
                                x.jsx("button", {
                                  onClick: handleCompileCareerTemplate,
                                  className: "btn btn-primary",
                                  style: {
                                    width: "100%",
                                    justifyContent: "center",
                                    marginTop: "16px",
                                  },
                                  disabled: compilingTemplate,
                                  children: compilingTemplate
                                    ? "Compiling Template..."
                                    : "Compile Document",
                                }),
                              ],
                            }),
                            x.jsxs("div", {
                              className: "glass-panel",
                              style: {
                                padding: "24px",
                                background: "rgba(0,0,0,0.1)",
                              },
                              children: [
                                x.jsxs("div", {
                                  style: {
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    marginBottom: "12px",
                                  },
                                  children: [
                                    x.jsx("h4", {
                                      style: {
                                        margin: 0,
                                      },
                                      children: "Generated Output",
                                    }),
                                    templateOutput &&
                                      x.jsx("button", {
                                        onClick: () =>
                                          copyToClipboard(templateOutput),
                                        className: "btn btn-secondary",
                                        style: {
                                          padding: "4px 10px",
                                          fontSize: "11px",
                                        },
                                        children: copied ? "Copied!" : "Copy",
                                      }),
                                  ],
                                }),
                                templateOutput
                                  ? x.jsx("div", {
                                      style: {
                                        whiteSpace: "pre-wrap",
                                        fontSize: "13px",
                                        lineHeight: "1.5",
                                        color: "#cbd5e1",
                                        padding: "16px",
                                        border: "1px solid var(--border-color)",
                                        borderRadius: "6px",
                                        background: "#020617",
                                      },
                                      children: templateOutput,
                                    })
                                  : x.jsx("div", {
                                      style: {
                                        padding: "40px 0",
                                        textAlign: "center",
                                        color: "var(--text-muted)",
                                        fontSize: "13px",
                                      },
                                      children:
                                        'Click "Compile Document" to generate template.',
                                    }),
                              ],
                            }),
                          ],
                        }),
                      }),
                    ],
                  }),
                activeTab === "mock-coach" &&
                  x.jsxs("div", {
                    children: [
                      x.jsxs("div", {
                        className: "page-header",
                        style: {
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        },
                        children: [
                          x.jsxs("div", {
                            children: [
                              x.jsx("h1", {
                                className: "page-title",
                                children: "AI Mock Interview Coach",
                              }),
                              x.jsx("div", {
                                className: "page-subtitle",
                                children:
                                  "Simulate real-time interviews with voice captures and AI evaluations",
                              }),
                            ],
                          }),
                          x.jsxs("div", {
                            style: {
                              display: "flex",
                              gap: "8px",
                            },
                            children: [
                              x.jsx("button", {
                                onClick: () => {
                                  (setVoiceMode(!1), stopVoiceListening());
                                },
                                className: `btn ${voiceMode ? "btn-secondary" : "btn-primary"}`,
                                style: {
                                  fontSize: "12px",
                                  padding: "8px 16px",
                                },
                                children: "Written Mode",
                              }),
                              x.jsxs("button", {
                                onClick: () => {
                                  (setVoiceMode(!0),
                                    setVoiceRoomStage("setup"));
                                },
                                className: `btn ${voiceMode ? "btn-primary" : "btn-secondary"}`,
                                style: {
                                  fontSize: "12px",
                                  padding: "8px 16px",
                                  display: "flex",
                                  gap: "6px",
                                  alignItems: "center",
                                },
                                children: [
                                  x.jsx(IconMic, {
                                    size: 14,
                                  }),
                                  " Voice AI Room (Alex)",
                                ],
                              }),
                            ],
                          }),
                        ],
                      }),
                      jobDescription
                        ? voiceMode
                          ? x.jsxs("div", {
                              children: [
                                voiceRoomStage === "setup" &&
                                  x.jsxs("div", {
                                    className: "glass-panel",
                                    style: {
                                      padding: "32px",
                                    },
                                    children: [
                                      x.jsx("h3", {
                                        style: {
                                          margin: "0 0 24px 0",
                                          borderBottom:
                                            "1px solid var(--border-color)",
                                          paddingBottom: "12px",
                                        },
                                        children:
                                          "Configure Voice Interview Session",
                                      }),
                                      x.jsxs("div", {
                                        className: "grid-container",
                                        style: {
                                          gridTemplateColumns: "1fr 1fr 1fr",
                                          gap: "20px",
                                        },
                                        children: [
                                          x.jsxs("div", {
                                            className: "form-group",
                                            children: [
                                              x.jsx("label", {
                                                className: "form-label",
                                                children: "Interview Role",
                                              }),
                                              x.jsx("input", {
                                                type: "text",
                                                className: "form-control",
                                                value: interviewRole,
                                                onChange: (D) =>
                                                  setInterviewRole(
                                                    D.target.value,
                                                  ),
                                              }),
                                            ],
                                          }),
                                          x.jsxs("div", {
                                            className: "form-group",
                                            children: [
                                              x.jsx("label", {
                                                className: "form-label",
                                                children: "Interview Type",
                                              }),
                                              x.jsxs("select", {
                                                className: "form-control",
                                                value: interviewType,
                                                onChange: (D) =>
                                                  setInterviewType(
                                                    D.target.value,
                                                  ),
                                                children: [
                                                  x.jsx("option", {
                                                    value: "Technical",
                                                    children: "Technical",
                                                  }),
                                                  x.jsx("option", {
                                                    value: "Behavioral",
                                                    children: "Behavioral",
                                                  }),
                                                  x.jsx("option", {
                                                    value: "HR",
                                                    children: "HR",
                                                  }),
                                                  x.jsx("option", {
                                                    value: "Mixed",
                                                    children: "Mixed",
                                                  }),
                                                ],
                                              }),
                                            ],
                                          }),
                                          x.jsxs("div", {
                                            className: "form-group",
                                            children: [
                                              x.jsx("label", {
                                                className: "form-label",
                                                children: "Difficulty Level",
                                              }),
                                              x.jsxs("select", {
                                                className: "form-control",
                                                value: interviewDifficulty,
                                                onChange: (D) =>
                                                  setInterviewDifficulty(
                                                    D.target.value,
                                                  ),
                                                children: [
                                                  x.jsx("option", {
                                                    value: "Junior",
                                                    children: "Junior",
                                                  }),
                                                  x.jsx("option", {
                                                    value: "Mid",
                                                    children:
                                                      "Mid / Intermediate",
                                                  }),
                                                  x.jsx("option", {
                                                    value: "Senior",
                                                    children: "Senior",
                                                  }),
                                                ],
                                              }),
                                            ],
                                          }),
                                        ],
                                      }),
                                      x.jsxs("div", {
                                        style: {
                                          marginTop: "16px",
                                          marginBottom: "16px",
                                          background: "rgba(79,70,229,0.04)",
                                          padding: "12px 16px",
                                          borderRadius: "8px",
                                          border:
                                            "1px solid rgba(79,70,229,0.1)",
                                        },
                                        children: [
                                          x.jsx("span", {
                                            style: {
                                              fontSize: "11px",
                                              textTransform: "uppercase",
                                              tracking: "0.05em",
                                              color: "var(--primary)",
                                              fontWeight: "bold",
                                            },
                                            children:
                                              "Active Job Target Context",
                                          }),
                                          x.jsxs("div", {
                                            style: {
                                              fontSize: "13px",
                                              fontWeight: "bold",
                                              color: "var(--text-main)",
                                            },
                                            children: [
                                              jobTitle,
                                              " at ",
                                              jobCompany,
                                            ],
                                          }),
                                        ],
                                      }),
                                      x.jsxs("button", {
                                        onClick: startVoiceInterview,
                                        className: "btn btn-primary",
                                        style: {
                                          padding: "12px 24px",
                                          fontSize: "14px",
                                          display: "flex",
                                          gap: "8px",
                                          alignItems: "center",
                                        },
                                        children: [
                                          x.jsx(IconMic, {
                                            size: 16,
                                          }),
                                          " Start Voice Practice Room",
                                        ],
                                      }),
                                    ],
                                  }),
                                voiceRoomStage === "room" &&
                                  x.jsxs("div", {
                                    className: "glass-panel",
                                    style: {
                                      padding: "40px",
                                      display: "flex",
                                      flexDirection: "column",
                                      alignItems: "center",
                                      textAlign: "center",
                                    },
                                    children: [
                                      x.jsxs("div", {
                                        style: {
                                          position: "relative",
                                          width: "160px",
                                          height: "160px",
                                          marginBottom: "24px",
                                        },
                                        children: [
                                          voiceRoomState === "ai-speaking" &&
                                            x.jsxs(x.Fragment, {
                                              children: [
                                                x.jsx("div", {
                                                  className: "pulse-primary",
                                                  style: {
                                                    position: "absolute",
                                                    inset: 0,
                                                    borderRadius: "50%",
                                                    border:
                                                      "4px solid var(--primary)",
                                                    opacity: 0.3,
                                                  },
                                                }),
                                                x.jsx("div", {
                                                  className: "pulse-primary",
                                                  style: {
                                                    position: "absolute",
                                                    inset: "-12px",
                                                    borderRadius: "50%",
                                                    border:
                                                      "2px solid var(--primary)",
                                                    opacity: 0.15,
                                                  },
                                                }),
                                              ],
                                            }),
                                          x.jsx("div", {
                                            style: {
                                              width: "100%",
                                              height: "100%",
                                              borderRadius: "50%",
                                              background:
                                                "linear-gradient(135deg, var(--primary) 0%, var(--secondary) 100%)",
                                              display: "flex",
                                              alignItems: "center",
                                              justifyContent: "center",
                                              fontSize: "56px",
                                              boxShadow:
                                                "0 10px 30px rgba(56, 189, 248, 0.2)",
                                            },
                                            children:
                                              voiceRoomState === "loading" ||
                                              voiceRoomState === "processing"
                                                ? "⚙"
                                                : "🤖",
                                          }),
                                          x.jsx("div", {
                                            style: {
                                              position: "absolute",
                                              bottom: 0,
                                              right: 0,
                                              padding: "4px 10px",
                                              borderRadius: "12px",
                                              fontSize: "11px",
                                              fontWeight: "bold",
                                              color: "white",
                                              background:
                                                voiceRoomState === "listening"
                                                  ? "var(--success)"
                                                  : "var(--primary)",
                                            },
                                            children:
                                              voiceRoomState === "ai-speaking"
                                                ? "SPEAKING"
                                                : voiceRoomState === "listening"
                                                  ? "LISTENING"
                                                  : "PROCESSING",
                                          }),
                                        ],
                                      }),
                                      x.jsx("div", {
                                        style: {
                                          fontSize: "18px",
                                          fontWeight: "800",
                                          marginBottom: "6px",
                                        },
                                        children: "Alex (AI Interviewer)",
                                      }),
                                      x.jsxs("div", {
                                        style: {
                                          fontSize: "12px",
                                          color: "var(--text-muted)",
                                          marginBottom: "32px",
                                        },
                                        children: [
                                          "Question ",
                                          voiceTurnNumber,
                                          " of 5 • ",
                                          interviewType,
                                          " Mode (",
                                          interviewDifficulty,
                                          ")",
                                        ],
                                      }),
                                      x.jsxs("div", {
                                        className: "glass-panel",
                                        style: {
                                          width: "100%",
                                          maxWidth: "640px",
                                          padding: "24px",
                                          background: "#020617",
                                          textAlign: "left",
                                          marginBottom: "32px",
                                          minHeight: "120px",
                                        },
                                        children: [
                                          x.jsx("div", {
                                            style: {
                                              fontSize: "12px",
                                              textTransform: "uppercase",
                                              color: "var(--primary)",
                                              fontWeight: "bold",
                                              marginBottom: "6px",
                                            },
                                            children: "Alex:",
                                          }),
                                          x.jsx("div", {
                                            style: {
                                              fontSize: "15px",
                                              color: "var(--text-main)",
                                              lineHeight: "1.5",
                                              marginBottom: "20px",
                                              fontStyle: "italic",
                                            },
                                            children:
                                              aiSpeechText ||
                                              "Initializing conversation thread...",
                                          }),
                                          voiceTranscript &&
                                            x.jsxs(x.Fragment, {
                                              children: [
                                                x.jsx("div", {
                                                  style: {
                                                    fontSize: "12px",
                                                    textTransform: "uppercase",
                                                    color: "var(--success)",
                                                    fontWeight: "bold",
                                                    marginBottom: "6px",
                                                  },
                                                  children: "You:",
                                                }),
                                                x.jsx("div", {
                                                  style: {
                                                    fontSize: "14px",
                                                    color: "#cbd5e1",
                                                    lineHeight: "1.4",
                                                  },
                                                  children: voiceTranscript,
                                                }),
                                              ],
                                            }),
                                        ],
                                      }),
                                      x.jsxs("div", {
                                        style: {
                                          display: "flex",
                                          gap: "16px",
                                        },
                                        children: [
                                          x.jsx("button", {
                                            onClick: submitVoiceAnswer,
                                            className: "btn btn-primary",
                                            disabled:
                                              voiceRoomState !== "listening",
                                            style: {
                                              padding: "12px 24px",
                                              fontSize: "14px",
                                            },
                                            children:
                                              "Submit Response & Continue",
                                          }),
                                          x.jsx("button", {
                                            onClick: endVoiceSession,
                                            className: "btn btn-secondary",
                                            style: {
                                              padding: "12px 24px",
                                              fontSize: "14px",
                                              color: "var(--error)",
                                              borderColor:
                                                "rgba(239, 68, 68, 0.2)",
                                            },
                                            children: "End Session",
                                          }),
                                        ],
                                      }),
                                    ],
                                  }),
                                voiceRoomStage === "results" &&
                                  voiceFinalFeedback &&
                                  x.jsxs("div", {
                                    className: "glass-panel",
                                    style: {
                                      padding: "40px",
                                    },
                                    children: [
                                      x.jsxs("div", {
                                        style: {
                                          display: "flex",
                                          justifyContent: "space-between",
                                          alignItems: "center",
                                          borderBottom:
                                            "1px solid var(--border-color)",
                                          paddingBottom: "16px",
                                          marginBottom: "32px",
                                        },
                                        children: [
                                          x.jsxs("div", {
                                            children: [
                                              x.jsx("h3", {
                                                style: {
                                                  margin: 0,
                                                  fontSize: "22px",
                                                },
                                                children:
                                                  "Holistic Performance Evaluation",
                                              }),
                                              x.jsx("p", {
                                                style: {
                                                  margin: "4px 0 0 0",
                                                  fontSize: "13px",
                                                  color: "var(--text-muted)",
                                                },
                                                children:
                                                  "Feedback provided IconAward senior interviewer coach AI",
                                              }),
                                            ],
                                          }),
                                          x.jsxs("div", {
                                            style: {
                                              textAlign: "right",
                                            },
                                            children: [
                                              x.jsx("div", {
                                                style: {
                                                  fontSize: "12px",
                                                  color: "var(--text-muted)",
                                                  textTransform: "uppercase",
                                                  fontWeight: "bold",
                                                },
                                                children: "Overall Score",
                                              }),
                                              x.jsxs("div", {
                                                style: {
                                                  fontSize: "36px",
                                                  fontWeight: "800",
                                                  color: "var(--primary)",
                                                },
                                                children: [
                                                  voiceFinalFeedback.overallScore,
                                                  " ",
                                                  x.jsx("span", {
                                                    style: {
                                                      fontSize: "16px",
                                                      color:
                                                        "var(--text-muted)",
                                                    },
                                                    children: "/ 10",
                                                  }),
                                                ],
                                              }),
                                            ],
                                          }),
                                        ],
                                      }),
                                      x.jsxs("div", {
                                        className: "grid-container",
                                        style: {
                                          gridTemplateColumns: "2fr 1.2fr",
                                          gap: "32px",
                                        },
                                        children: [
                                          x.jsxs("div", {
                                            children: [
                                              x.jsx("h4", {
                                                style: {
                                                  margin: "0 0 12px 0",
                                                },
                                                children: "Coaching Summary",
                                              }),
                                              x.jsx("p", {
                                                style: {
                                                  fontSize: "14px",
                                                  lineHeight: "1.6",
                                                  color: "#cbd5e1",
                                                  marginBottom: "32px",
                                                  background: "rgba(0,0,0,0.1)",
                                                  padding: "16px",
                                                  borderRadius: "8px",
                                                  border:
                                                    "1px solid var(--border-color)",
                                                },
                                                children:
                                                  voiceFinalFeedback.summary,
                                              }),
                                              x.jsx("h4", {
                                                style: {
                                                  margin: "0 0 12px 0",
                                                },
                                                children: "Key Strengths",
                                              }),
                                              x.jsx("ul", {
                                                style: {
                                                  paddingLeft: "20px",
                                                  fontSize: "13px",
                                                  color: "#e2e8f0",
                                                  lineHeight: "2",
                                                  marginBottom: "32px",
                                                },
                                                children:
                                                  voiceFinalFeedback.strengths &&
                                                  voiceFinalFeedback.strengths.map(
                                                    (D, W) =>
                                                      x.jsxs(
                                                        "li",
                                                        {
                                                          style: {
                                                            color:
                                                              "var(--success)",
                                                          },
                                                          children: ["✔ ", D],
                                                        },
                                                        W,
                                                      ),
                                                  ),
                                              }),
                                            ],
                                          }),
                                          x.jsxs("div", {
                                            className: "glass-panel",
                                            style: {
                                              padding: "24px",
                                            },
                                            children: [
                                              x.jsx("h4", {
                                                style: {
                                                  margin: "0 0 16px 0",
                                                  color: "var(--warning)",
                                                },
                                                children:
                                                  "Areas for Improvement",
                                              }),
                                              x.jsx("ul", {
                                                style: {
                                                  paddingLeft: "20px",
                                                  fontSize: "13px",
                                                  color: "#e2e8f0",
                                                  lineHeight: "1.8",
                                                },
                                                children:
                                                  voiceFinalFeedback.improvements &&
                                                  voiceFinalFeedback.improvements.map(
                                                    (D, W) =>
                                                      x.jsxs(
                                                        "li",
                                                        {
                                                          style: {
                                                            marginBottom: "8px",
                                                          },
                                                          children: ["• ", D],
                                                        },
                                                        W,
                                                      ),
                                                  ),
                                              }),
                                            ],
                                          }),
                                        ],
                                      }),
                                      x.jsx("button", {
                                        onClick: () =>
                                          setVoiceRoomStage("setup"),
                                        className: "btn btn-primary",
                                        style: {
                                          marginTop: "32px",
                                        },
                                        children: "Start New Voice Session",
                                      }),
                                    ],
                                  }),
                              ],
                            })
                          : x.jsxs("div", {
                              children: [
                                x.jsx("div", {
                                  className: "glass-panel",
                                  style: {
                                    padding: "32px",
                                    marginBottom: "24px",
                                    background:
                                      "linear-gradient(135deg, rgba(79,70,229,0.02) 0%, rgba(255,255,255,0.01) 100%)",
                                  },
                                  children: x.jsxs("div", {
                                    style: {
                                      display: "flex",
                                      justifyContent: "space-between",
                                      alignItems: "center",
                                      flexWrap: "wrap",
                                      gap: "16px",
                                    },
                                    children: [
                                      x.jsxs("div", {
                                        children: [
                                          x.jsx("h3", {
                                            style: {
                                              margin: 0,
                                              fontSize: "16px",
                                              fontWeight: "700",
                                            },
                                            children:
                                              "Written Interview Simulation",
                                          }),
                                          x.jsxs("p", {
                                            style: {
                                              margin: "4px 0 0 0",
                                              fontSize: "13px",
                                              color: "var(--text-muted)",
                                            },
                                            children: [
                                              "Prepare answers to custom behavioral and technical questions for ",
                                              x.jsx("strong", {
                                                children: jobTitle,
                                              }),
                                              " at ",
                                              x.jsx("strong", {
                                                children: jobCompany,
                                              }),
                                              ".",
                                            ],
                                          }),
                                        ],
                                      }),
                                      x.jsx("button", {
                                        onClick: handleGenerateMockQuestions,
                                        className: "btn btn-primary",
                                        disabled: generatingMockQuestions,
                                        children: generatingMockQuestions
                                          ? "Generating Questions..."
                                          : "Generate Mock Questions",
                                      }),
                                    ],
                                  }),
                                }),
                                mockQuestions.length > 0 &&
                                  x.jsxs("div", {
                                    className: "grid-container",
                                    style: {
                                      gridTemplateColumns: "1fr 1fr",
                                      gap: "24px",
                                    },
                                    children: [
                                      x.jsxs("div", {
                                        className: "glass-panel",
                                        style: {
                                          padding: "24px",
                                        },
                                        children: [
                                          x.jsx("h3", {
                                            style: {
                                              margin: "0 0 16px 0",
                                              borderBottom:
                                                "1px solid var(--border-color)",
                                              paddingBottom: "8px",
                                            },
                                            children: "Select Question",
                                          }),
                                          x.jsx("div", {
                                            style: {
                                              display: "flex",
                                              flexDirection: "column",
                                              gap: "8px",
                                            },
                                            children: mockQuestions.map(
                                              (D, W) =>
                                                x.jsxs(
                                                  "button",
                                                  {
                                                    onClick: () => {
                                                      (setSelectedQuestionIndex(
                                                        W,
                                                      ),
                                                        setAnswerGrade(null),
                                                        setWrittenAnswer(""));
                                                    },
                                                    className: "nav-item",
                                                    style: {
                                                      textAlign: "left",
                                                      border:
                                                        "1px solid var(--border-color)",
                                                      background:
                                                        selectedQuestionIndex ===
                                                        W
                                                          ? "rgba(56, 189, 248, 0.08)"
                                                          : "transparent",
                                                      borderColor:
                                                        selectedQuestionIndex ===
                                                        W
                                                          ? "var(--primary)"
                                                          : "var(--border-color)",
                                                      color:
                                                        selectedQuestionIndex ===
                                                        W
                                                          ? "var(--text-main)"
                                                          : "var(--text-muted)",
                                                    },
                                                    children: [W + 1, ". ", D],
                                                  },
                                                  W,
                                                ),
                                            ),
                                          }),
                                        ],
                                      }),
                                      x.jsx("div", {
                                        className: "glass-panel",
                                        style: {
                                          padding: "24px",
                                        },
                                        children:
                                          selectedQuestionIndex !== null
                                            ? x.jsxs("div", {
                                                children: [
                                                  x.jsxs("h4", {
                                                    style: {
                                                      margin: "0 0 16px 0",
                                                      color: "var(--primary)",
                                                    },
                                                    children: [
                                                      "Q: ",
                                                      mockQuestions[
                                                        selectedQuestionIndex
                                                      ],
                                                    ],
                                                  }),
                                                  x.jsxs("div", {
                                                    className: "form-group",
                                                    children: [
                                                      x.jsx("label", {
                                                        className: "form-label",
                                                        children:
                                                          "Your Response",
                                                      }),
                                                      x.jsxs("div", {
                                                        style: {
                                                          position: "relative",
                                                        },
                                                        children: [
                                                          x.jsx("textarea", {
                                                            className:
                                                              "form-control",
                                                            style: {
                                                              minHeight:
                                                                "120px",
                                                              paddingRight:
                                                                "48px",
                                                            },
                                                            placeholder:
                                                              "Type your response, or click the mic button to speak your answer...",
                                                            value:
                                                              writtenAnswer,
                                                            onChange: (D) =>
                                                              setWrittenAnswer(
                                                                D.target.value,
                                                              ),
                                                          }),
                                                          x.jsx("button", {
                                                            onClick:
                                                              handleToggleMicRecording,
                                                            className:
                                                              "btn btn-secondary",
                                                            style: {
                                                              position:
                                                                "absolute",
                                                              right: "12px",
                                                              bottom: "12px",
                                                              padding: "8px",
                                                              borderRadius:
                                                                "50%",
                                                              background:
                                                                recordingAnswer
                                                                  ? "var(--error)"
                                                                  : "rgba(255,255,255,0.05)",
                                                              color:
                                                                recordingAnswer
                                                                  ? "white"
                                                                  : "var(--text-main)",
                                                            },
                                                            children: x.jsx(
                                                              IconMic,
                                                              {
                                                                size: 16,
                                                                className:
                                                                  recordingAnswer
                                                                    ? "pulse-primary"
                                                                    : "",
                                                              },
                                                            ),
                                                          }),
                                                        ],
                                                      }),
                                                      recordingAnswer &&
                                                        x.jsx("div", {
                                                          style: {
                                                            fontSize: "11px",
                                                            color:
                                                              "var(--error)",
                                                            marginTop: "4px",
                                                            fontStyle: "italic",
                                                          },
                                                          children:
                                                            "🎙 Capture in progress... speak now. Click mic again or stop to end.",
                                                        }),
                                                    ],
                                                  }),
                                                  x.jsx("button", {
                                                    onClick:
                                                      handleGradeWrittenAnswer,
                                                    className:
                                                      "btn btn-primary",
                                                    style: {
                                                      width: "100%",
                                                      justifycontent: "center",
                                                    },
                                                    disabled:
                                                      gradingAnswer ||
                                                      !writtenAnswer,
                                                    children: gradingAnswer
                                                      ? "Evaluating Answer..."
                                                      : "Submit Answer for Grading",
                                                  }),
                                                ],
                                              })
                                            : x.jsx("div", {
                                                style: {
                                                  padding: "40px 0",
                                                  textAlign: "center",
                                                  color: "var(--text-muted)",
                                                },
                                                children:
                                                  "Select an interview question to start responding.",
                                              }),
                                      }),
                                    ],
                                  }),
                                answerGrade &&
                                  x.jsxs("div", {
                                    className: "glass-panel",
                                    style: {
                                      padding: "32px",
                                      marginTop: "24px",
                                    },
                                    children: [
                                      x.jsxs("div", {
                                        style: {
                                          display: "flex",
                                          justifyContent: "space-between",
                                          alignItems: "center",
                                          borderBottom:
                                            "1px solid var(--border-color)",
                                          paddingBottom: "12px",
                                          marginBottom: "20px",
                                        },
                                        children: [
                                          x.jsx("h3", {
                                            style: {
                                              margin: 0,
                                            },
                                            children: "AI Evaluation Results",
                                          }),
                                          x.jsxs("div", {
                                            style: {
                                              fontSize: "20px",
                                              fontWeight: "800",
                                              color: "var(--primary)",
                                            },
                                            children: [
                                              "Grade Score: ",
                                              answerGrade.score,
                                              "/100",
                                            ],
                                          }),
                                        ],
                                      }),
                                      x.jsxs("div", {
                                        className: "grid-container",
                                        style: {
                                          gridTemplateColumns: "1.5fr 1fr",
                                          gap: "24px",
                                        },
                                        children: [
                                          x.jsxs("div", {
                                            children: [
                                              x.jsx("h4", {
                                                style: {
                                                  margin: "0 0 8px 0",
                                                },
                                                children:
                                                  "Structural Evaluation",
                                              }),
                                              x.jsx("p", {
                                                style: {
                                                  fontSize: "14px",
                                                  lineHeight: "1.5",
                                                  color: "#cbd5e1",
                                                  margin: "0 0 20px 0",
                                                },
                                                children: answerGrade.feedback,
                                              }),
                                              x.jsx("h4", {
                                                style: {
                                                  margin: "0 0 8px 0",
                                                },
                                                children: "Clarity & Style",
                                              }),
                                              x.jsx("p", {
                                                style: {
                                                  fontSize: "14px",
                                                  lineHeight: "1.5",
                                                  color: "#cbd5e1",
                                                  margin: "0 0 20px 0",
                                                },
                                                children: answerGrade.clarity,
                                              }),
                                              x.jsx("h4", {
                                                style: {
                                                  margin: "0 0 8px 0",
                                                },
                                                children: "Grammar Status",
                                              }),
                                              x.jsx("p", {
                                                style: {
                                                  fontSize: "14px",
                                                  lineHeight: "1.5",
                                                  color: "#cbd5e1",
                                                  margin: 0,
                                                },
                                                children: answerGrade.grammar,
                                              }),
                                            ],
                                          }),
                                          x.jsxs("div", {
                                            className: "glass-panel",
                                            style: {
                                              padding: "20px",
                                              background: "rgba(0,0,0,0.1)",
                                            },
                                            children: [
                                              x.jsx("h4", {
                                                style: {
                                                  margin: "0 0 12px 0",
                                                  color: "var(--warning)",
                                                },
                                                children:
                                                  "Suggested Improvements:",
                                              }),
                                              x.jsx("ul", {
                                                style: {
                                                  margin: 0,
                                                  paddingLeft: "16px",
                                                  fontSize: "13px",
                                                  color: "#e2e8f0",
                                                  lineHeight: "1.6",
                                                },
                                                children:
                                                  answerGrade.suggestedImprovement &&
                                                  answerGrade.suggestedImprovement.map(
                                                    (D, W) =>
                                                      x.jsx(
                                                        "li",
                                                        {
                                                          style: {
                                                            marginBottom: "8px",
                                                          },
                                                          children: D,
                                                        },
                                                        W,
                                                      ),
                                                  ),
                                              }),
                                            ],
                                          }),
                                        ],
                                      }),
                                    ],
                                  }),
                              ],
                            })
                        : x.jsxs("div", {
                            className: "glass-panel",
                            style: {
                              padding: "48px",
                              textAlign: "center",
                              background: "rgba(255,255,255,0.01)",
                              border: "1px dashed var(--border-color)",
                              borderRadius: "12px",
                              marginTop: "24px",
                            },
                            children: [
                              x.jsx("div", {
                                style: {
                                  fontSize: "48px",
                                  marginBottom: "16px",
                                },
                                children: "💼",
                              }),
                              x.jsx("h3", {
                                style: {
                                  fontSize: "18px",
                                  fontWeight: "800",
                                  margin: "0 0 8px 0",
                                  color: "var(--text-main)",
                                },
                                children:
                                  "No Target Job Description Configured",
                              }),
                              x.jsx("p", {
                                style: {
                                  fontSize: "13px",
                                  color: "var(--text-muted)",
                                  maxWidth: "440px",
                                  margin: "0 auto 24px auto",
                                  lineHeight: "1.5",
                                },
                                children:
                                  "Paste a target job description to customize mock interview questions and voice practice scenarios.",
                              }),
                              x.jsx("button", {
                                onClick: () => setShowJobContextEditor(!0),
                                className: "btn btn-primary",
                                style: {
                                  display: "inline-flex",
                                  gap: "8px",
                                  alignItems: "center",
                                },
                                children:
                                  "💼 Configure Active Job Requirements",
                              }),
                            ],
                          }),
                    ],
                  }),
                activeTab === "settings" &&
                  x.jsxs("div", {
                    children: [
                      x.jsx("div", {
                        className: "page-header",
                        children: x.jsxs("div", {
                          children: [
                            x.jsx("h1", {
                              className: "page-title",
                              children: "AI Settings (BYOK)",
                            }),
                            x.jsx("div", {
                              className: "page-subtitle",
                              children:
                                "Manage Gemini API keys for local question answering",
                            }),
                          ],
                        }),
                      }),
                      x.jsxs("div", {
                        className: "glass-panel",
                        style: {
                          padding: "32px",
                        },
                        children: [
                          x.jsxs("div", {
                            style: {
                              display: "flex",
                              gap: "16px",
                              alignItems: "flex-start",
                              background: "rgba(56, 189, 248, 0.05)",
                              border: "1px solid rgba(56, 189, 248, 0.1)",
                              padding: "16px",
                              borderRadius: "8px",
                              marginBottom: "24px",
                            },
                            children: [
                              x.jsx(IconLock, {
                                style: {
                                  color: "var(--primary)",
                                  flexShrink: 0,
                                  marginTop: "2px",
                                },
                              }),
                              x.jsxs("div", {
                                children: [
                                  x.jsx("div", {
                                    style: {
                                      fontSize: "14px",
                                      fontWeight: 600,
                                      color: "var(--text-main)",
                                    },
                                    children: "Bring Your Own Key (BYOK)",
                                  }),
                                  x.jsx("div", {
                                    style: {
                                      fontSize: "13px",
                                      color: "var(--text-muted)",
                                      marginTop: "4px",
                                      lineHeight: "1.4",
                                    },
                                    children:
                                      "Your API keys are stored purely in your browser's local storage and are never sent to external servers other than directly to the Gemini API during query resolutions.",
                                  }),
                                ],
                              }),
                            ],
                          }),
                          x.jsxs("div", {
                            className: "form-group",
                            children: [
                              x.jsx("label", {
                                className: "form-label",
                                children: "Gemini API Key",
                              }),
                              x.jsxs("div", {
                                style: {
                                  display: "flex",
                                  gap: "12px",
                                },
                                children: [
                                  x.jsx("input", {
                                    type: "password",
                                    className: "form-control",
                                    placeholder:
                                      "Enter your Gemini API key (AIzaSy...)",
                                    value: apiKey,
                                    onChange: (D) => {
                                      (setApiKey(D.target.value),
                                        setApiKeyVerified(!1));
                                    },
                                  }),
                                  x.jsx("button", {
                                    onClick: handleVerifyApiKey,
                                    className: "btn btn-secondary",
                                    disabled: !apiKey || verifyingApiKey,
                                    style: {
                                      whiteSpace: "nowrap",
                                    },
                                    children: verifyingApiKey
                                      ? "Verifying..."
                                      : "Verify Connection",
                                  }),
                                ],
                              }),
                              apiKeyVerified &&
                                x.jsx("div", {
                                  style: {
                                    color: "var(--success)",
                                    fontSize: "12px",
                                    marginTop: "6px",
                                    fontWeight: 500,
                                  },
                                  children:
                                    "✔ API Key is valid and successfully connected to the Gemini API!",
                                }),
                            ],
                          }),
                          x.jsxs("div", {
                            className: "form-group",
                            style: {
                              marginTop: "24px",
                            },
                            children: [
                              x.jsx("label", {
                                className: "form-label",
                                children: "Default Automation Mode",
                              }),
                              x.jsxs("select", {
                                className: "form-control",
                                value: automationMode,
                                onChange: (D) =>
                                  setAutomationMode(D.target.value),
                                style: {
                                  maxWidth: "400px",
                                  cursor: "pointer",
                                },
                                children: [
                                  x.jsx("option", {
                                    value: "manual",
                                    children:
                                      "Manual (Basic contact details + Resume only)",
                                  }),
                                  x.jsx("option", {
                                    value: "hybrid",
                                    children:
                                      "Hybrid (Autofill everything, manual review before submit)",
                                  }),
                                  x.jsx("option", {
                                    value: "auto",
                                    children:
                                      "Auto (Full auto-fill & auto-submit)",
                                  }),
                                ],
                              }),
                              x.jsx("div", {
                                style: {
                                  color: "var(--text-muted)",
                                  fontSize: "12px",
                                  marginTop: "6px",
                                  lineHeight: "1.4",
                                },
                                children:
                                  "Choose how automated your job applications should be. This preference synchronizes automatically with your Chrome Extension popup settings.",
                              }),
                            ],
                          }),
                          x.jsxs("div", {
                            className: "form-group",
                            style: {
                              marginTop: "32px",
                              paddingTop: "24px",
                              borderTop: "1px solid var(--border-color)",
                            },
                            children: [
                              x.jsxs("label", {
                                className: "form-label",
                                style: {
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "6px",
                                },
                                children: [
                                  x.jsx(IconGlobe, {
                                    size: 14,
                                  }),
                                  " Firebase Firestore Sync (Optional)",
                                ],
                              }),
                              x.jsx("textarea", {
                                className: "form-control",
                                style: {
                                  minHeight: "120px",
                                  fontFamily: "monospace",
                                  fontSize: "12px",
                                },
                                placeholder: `Paste your Firebase config JSON here:
{
  "apiKey": "...",
  "authDomain": "...",
  "projectId": "...",
  "storageBucket": "...",
  "messagingSenderId": "...",
  "appId": "..."
}`,
                                value: firebaseConfig,
                                onChange: (D) =>
                                  setFirebaseConfig(D.target.value),
                              }),
                              x.jsx("div", {
                                style: {
                                  color: "var(--text-muted)",
                                  fontSize: "12px",
                                  marginTop: "6px",
                                  lineHeight: "1.4",
                                },
                                children: cloudSyncing
                                  ? x.jsx("span", {
                                      style: {
                                        color: "var(--success)",
                                        fontWeight: "bold",
                                      },
                                      children:
                                        "⚡ Synchronizing updates to cloud Firestore...",
                                    })
                                  : x.jsx("span", {
                                      children:
                                        "Provide your Firebase SDK configuration to enable cloud synchronization for your candidate profiles, applications log, and active configurations.",
                                    }),
                              }),
                            ],
                          }),
                        ],
                      }),
                    ],
                  }),
                showAddApplicationModal &&
                  x.jsx("div", {
                    style: {
                      position: "fixed",
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      background: "rgba(0,0,0,0.85)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      zIndex: 1100,
                      padding: "20px",
                    },
                    children: x.jsxs("div", {
                      className: "glass-panel",
                      style: {
                        maxWidth: "480px",
                        width: "100%",
                        padding: "32px",
                        background: "#090d16",
                        margin: "auto",
                      },
                      children: [
                        x.jsx("h3", {
                          style: {
                            margin: "0 0 20px 0",
                            borderBottom: "1px solid var(--border-color)",
                            paddingBottom: "12px",
                          },
                          children: "Add Tracked Application",
                        }),
                        x.jsxs("div", {
                          className: "form-group",
                          children: [
                            x.jsx("label", {
                              className: "form-label",
                              children: "Company Name",
                            }),
                            x.jsx("input", {
                              type: "text",
                              className: "form-control",
                              placeholder: "e.g. Google",
                              value: newAppCompany,
                              onChange: (D) => setNewAppCompany(D.target.value),
                            }),
                          ],
                        }),
                        x.jsxs("div", {
                          className: "form-group",
                          style: {
                            marginTop: "16px",
                          },
                          children: [
                            x.jsx("label", {
                              className: "form-label",
                              children: "Job Title",
                            }),
                            x.jsx("input", {
                              type: "text",
                              className: "form-control",
                              placeholder: "e.g. Senior Frontend Engineer",
                              value: newAppTitle,
                              onChange: (D) => setNewAppTitle(D.target.value),
                            }),
                          ],
                        }),
                        x.jsxs("div", {
                          className: "grid-container",
                          style: {
                            gridTemplateColumns: "1fr 1fr",
                            gap: "16px",
                            marginTop: "16px",
                          },
                          children: [
                            x.jsxs("div", {
                              className: "form-group",
                              children: [
                                x.jsx("label", {
                                  className: "form-label",
                                  children: "Status",
                                }),
                                x.jsxs("select", {
                                  className: "form-control",
                                  value: newAppStatus,
                                  onChange: (D) =>
                                    setNewAppStatus(D.target.value),
                                  children: [
                                    x.jsx("option", {
                                      value: "Applied",
                                      children: "Applied",
                                    }),
                                    x.jsx("option", {
                                      value: "Interviewing",
                                      children: "Interviewing",
                                    }),
                                    x.jsx("option", {
                                      value: "Offer",
                                      children: "Offer",
                                    }),
                                    x.jsx("option", {
                                      value: "Rejected",
                                      children: "Rejected",
                                    }),
                                  ],
                                }),
                              ],
                            }),
                            x.jsxs("div", {
                              className: "form-group",
                              children: [
                                x.jsx("label", {
                                  className: "form-label",
                                  children: "Date Applied",
                                }),
                                x.jsx("input", {
                                  type: "date",
                                  className: "form-control",
                                  value: newAppDate,
                                  onChange: (D) =>
                                    setNewAppDate(D.target.value),
                                }),
                              ],
                            }),
                          ],
                        }),
                        x.jsxs("div", {
                          style: {
                            display: "flex",
                            gap: "12px",
                            marginTop: "32px",
                            justifyContent: "flex-end",
                          },
                          children: [
                            x.jsx("button", {
                              onClick: () => setShowAddApplicationModal(!1),
                              className: "btn btn-secondary",
                              children: "Cancel",
                            }),
                            x.jsx("button", {
                              onClick: handleSaveNewApplication,
                              className: "btn btn-primary",
                              children: "Save Application",
                            }),
                          ],
                        }),
                      ],
                    }),
                  }),
                followUpTargetApp &&
                  x.jsx("div", {
                    style: {
                      position: "fixed",
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      background: "rgba(0,0,0,0.85)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      zIndex: 1100,
                      padding: "20px",
                    },
                    children: x.jsxs("div", {
                      className: "glass-panel",
                      style: {
                        maxWidth: "600px",
                        width: "100%",
                        padding: "32px",
                        background: "#090d16",
                        margin: "auto",
                      },
                      children: [
                        x.jsxs("div", {
                          style: {
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            borderBottom: "1px solid var(--border-color)",
                            paddingBottom: "12px",
                            marginBottom: "20px",
                          },
                          children: [
                            x.jsx("h3", {
                              style: {
                                margin: 0,
                              },
                              children: "AI Follow-Up Generator",
                            }),
                            x.jsx("button", {
                              onClick: () => setFollowUpTargetApp(null),
                              className: "btn btn-secondary",
                              style: {
                                padding: "4px 10px",
                                fontSize: "11px",
                              },
                              children: "Close",
                            }),
                          ],
                        }),
                        generatingFollowUp
                          ? x.jsx("div", {
                              style: {
                                padding: "40px 0",
                                textAlign: "center",
                                color: "var(--text-muted)",
                              },
                              children:
                                "Drafting customized outreach template via Gemini...",
                            })
                          : x.jsxs("div", {
                              children: [
                                x.jsxs("div", {
                                  style: {
                                    fontSize: "13px",
                                    color: "var(--text-muted)",
                                    marginBottom: "16px",
                                  },
                                  children: [
                                    "Tailored message for ",
                                    x.jsx("strong", {
                                      children: followUpTargetApp.title,
                                    }),
                                    " at ",
                                    x.jsx("strong", {
                                      children: followUpTargetApp.company,
                                    }),
                                    ":",
                                  ],
                                }),
                                x.jsx("textarea", {
                                  className: "form-control",
                                  style: {
                                    minHeight: "220px",
                                    fontFamily: "monospace",
                                    fontSize: "13px",
                                    lineHeight: "1.5",
                                  },
                                  value: followUpText,
                                  onChange: (D) =>
                                    setFollowUpText(D.target.value),
                                }),
                                x.jsx("div", {
                                  style: {
                                    display: "flex",
                                    gap: "12px",
                                    marginTop: "24px",
                                    justifyContent: "flex-end",
                                  },
                                  children: x.jsxs("button", {
                                    onClick: () =>
                                      copyToClipboard(followUpText),
                                    className: "btn btn-primary",
                                    style: {
                                      display: "flex",
                                      gap: "6px",
                                      alignItems: "center",
                                    },
                                    children: [
                                      copied
                                        ? x.jsx(IconCheck, {
                                            size: 14,
                                          })
                                        : x.jsx(IconCopy, {
                                            size: 14,
                                          }),
                                      copied ? "Copied!" : "Copy to Clipboard",
                                    ],
                                  }),
                                }),
                              ],
                            }),
                      ],
                    }),
                  }),
              ],
            }),
          ],
        });
}

export default App;
