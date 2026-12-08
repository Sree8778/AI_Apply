import { formatHeaderLink, getSkillsList } from "./resumeData.js";

export function buildLatexResumeSource(resumeData) {
  if (!resumeData) return "";

  const name = resumeData.personal?.name || "Your Name";
  const email = resumeData.personal?.email || "";
  const phone = resumeData.personal?.phone || "";
  const location = resumeData.personal?.location || "";
  const linkFormat = resumeData.personal?.linkDisplayFormat || "clean";

  const rawLinkedin = resumeData.personal?.linkedin || "";
  const rawGithub = resumeData.personal?.github || "";
  const rawWebsite = resumeData.personal?.website || "";

  const linkedinText = formatHeaderLink(rawLinkedin, linkFormat, "linkedin");
  const githubText = formatHeaderLink(rawGithub, linkFormat, "github");
  const websiteText = formatHeaderLink(rawWebsite, linkFormat, "website");

  const buildHref = (url) => {
    if (!url) return "#";
    if (!url.startsWith("http://") && !url.startsWith("https://")) return `https://${url}`;
    return url;
  };

  const headerItems = [
    email && `\\href{mailto:${email}}{\\underline{${email}}}`,
    phone && phone,
    location && location,
    rawLinkedin && `\\href{${buildHref(rawLinkedin)}}{\\underline{${linkedinText}}}`,
    rawGithub && `\\href{${buildHref(rawGithub)}}{\\underline{${githubText}}}`,
    rawWebsite && `\\href{${buildHref(rawWebsite)}}{\\underline{${websiteText}}}`
  ].filter(Boolean);

  const defaultOrder = ['summary', 'skills', 'experience', 'projects', 'education', 'languages'];
  const sectionsOrder = resumeData?.sectionsOrder && resumeData.sectionsOrder.length > 0 ? resumeData.sectionsOrder : defaultOrder;
  const skillsList = getSkillsList(resumeData.skills);

  const cleanText = (str) => {
    if (!str) return "";
    return str.replace(/<[^>]*>/g, "").replace(/&/g, "\\&").replace(/%/g, "\\%").replace(/\$/g, "\\$").replace(/#/g, "\\#").replace(/_/g, "\\_");
  };

  let latexSections = [];

  sectionsOrder.forEach((secId) => {
    if (secId === "summary" && resumeData.summary) {
      const summaryText = cleanText(resumeData.summary);
      latexSections.push(`\\section{Professional Summary}
\\begin{itemize}[leftmargin=0.15in, label={}]
  \\small{\\item{${summaryText}}}
\\end{itemize}
\\vspace{-14pt}`);
    }

    if (secId === "skills" && skillsList.length > 0) {
      const skillsStr = skillsList.map(cleanText).join(", ");
      latexSections.push(`\\section{Technical Skills}
\\begin{itemize}[leftmargin=0.15in, label={}]
  \\small{\\item{
    \\textbf{Skills}{: ${skillsStr}}
  }}
\\end{itemize}
\\vspace{-14pt}`);
    }

    if (secId === "experience" && ((resumeData.work_history && resumeData.work_history.length > 0) || (resumeData.experience && resumeData.experience.length > 0))) {
      const works = resumeData.work_history || resumeData.experience || [];
      let workBlock = `\\section{Work Experience}
\\resumeSubHeadingListStart
`;
      works.forEach((w) => {
        const title = cleanText(w.jobTitle || w.position || w.role || "Position");
        const company = cleanText(w.company || "Company");
        const dates = cleanText(w.dates || w.duration || "Dates");
        const desc = w.description || w.achievements;
        workBlock += `  \\resumeSubheading
    {${title}}{${dates}}
    {${company}}{}
    \\resumeItemListStart
`;
        if (Array.isArray(desc)) {
          desc.forEach(item => {
            if (item) workBlock += `      \\resumeItem{${cleanText(String(item))}}\n`;
          });
        } else if (typeof desc === "string") {
          desc.replace(/<[^>]*>/g, "\n").split("\n").map(s => s.trim().replace(/^[-•*]\s*/, "")).filter(Boolean).forEach(item => {
            workBlock += `      \\resumeItem{${cleanText(item)}}\n`;
          });
        }
        workBlock += `    \\resumeItemListEnd\n`;
      });
      workBlock += `\\resumeSubHeadingListEnd
\\vspace{-14pt}`;
      latexSections.push(workBlock);
    }

    if (secId === "projects" && resumeData.projects && resumeData.projects.length > 0) {
      let projBlock = `\\section{Key Projects}
\\resumeSubHeadingListStart
`;
      resumeData.projects.forEach((p) => {
        const title = cleanText(p.name || p.title || "Project");
        const dates = cleanText(p.dates || p.date || "Dates");
        const desc = p.description || p.achievements;
        projBlock += `  \\resumeProjectHeading
    {\\textbf{${title}}}{${dates}}
    \\resumeItemListStart
`;
        if (Array.isArray(desc)) {
          desc.forEach(item => {
            if (item) projBlock += `      \\resumeItem{${cleanText(String(item))}}\n`;
          });
        } else if (typeof desc === "string") {
          desc.replace(/<[^>]*>/g, "\n").split("\n").map(s => s.trim().replace(/^[-•*]\s*/, "")).filter(Boolean).forEach(item => {
            projBlock += `      \\resumeItem{${cleanText(item)}}\n`;
          });
        }
        projBlock += `    \\resumeItemListEnd\n`;
      });
      projBlock += `\\resumeSubHeadingListEnd
\\vspace{-14pt}`;
      latexSections.push(projBlock);
    }

    if (secId === "education" && resumeData.education && resumeData.education.length > 0) {
      let eduBlock = `\\section{Education}
\\resumeSubHeadingListStart
`;
      resumeData.education.forEach((e) => {
        const inst = cleanText(e.institution || e.school || "University");
        const degree = cleanText(e.degree || e.field_of_study || "Degree");
        const dates = cleanText(e.graduationYear || e.dates || e.duration || "");
        eduBlock += `  \\resumeSubheading
    {${inst}}{${dates}}
    {${degree}}{}\n`;
      });
      eduBlock += `\\resumeSubHeadingListEnd
\\vspace{-14pt}`;
      latexSections.push(eduBlock);
    }

    if (secId === "languages" && resumeData.languages && resumeData.languages.length > 0) {
      const langStr = resumeData.languages.map(l => `${cleanText(l.language || l.name)} (${cleanText(l.proficiency || 'Conversational')})`).join(" $\\cdot$ ");
      latexSections.push(`\\section{Languages}
\\begin{itemize}[leftmargin=0.15in, label={}]
  \\small{\\item{${langStr}}}
\\end{itemize}
\\vspace{-14pt}`);
    }

    if (secId.startsWith("custom_") && resumeData[secId] && resumeData[secId].length > 0) {
      const customName = secId.replace(/^custom_/, "").replace(/_[0-9]+$/, "").replace(/_/g, " ");
      const title = customName.charAt(0).toUpperCase() + customName.slice(1);
      let customBlock = `\\section{${cleanText(title)}}
\\resumeSubHeadingListStart
`;
      resumeData[secId].forEach((c) => {
        const itemTitle = cleanText(c.title || "Title");
        const subtitle = cleanText(c.subtitle || "");
        const dates = cleanText(c.dates || "");
        const desc = c.description;
        customBlock += `  \\resumeSubheading
    {${itemTitle}}{${dates}}
    {${subtitle}}{}
    \\resumeItemListStart
`;
        if (typeof desc === "string") {
          desc.replace(/<[^>]*>/g, "\n").split("\n").map(s => s.trim().replace(/^[-•*]\s*/, "")).filter(Boolean).forEach(item => {
            customBlock += `      \\resumeItem{${cleanText(item)}}\n`;
          });
        }
        customBlock += `    \\resumeItemListEnd\n`;
      });
      customBlock += `\\resumeSubHeadingListEnd
\\vspace{-14pt}`;
      latexSections.push(customBlock);
    }
  });

  return `\\documentclass[letterpaper,11pt]{article}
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

\\pagestyle{fancy}
\\fancyhf{}
\\fancyfoot{}
\\renewcommand{\\headrulewidth}{0pt}
\\renewcommand{\\footrulewidth}{0pt}

\\addtolength{\\oddsidemargin}{-0.5in}
\\addtolength{\\evensidemargin}{-0.5in}
\\addtolength{\\textwidth}{1.0in}
\\addtolength{\\topmargin}{-.5in}
\\addtolength{\\textheight}{1.0in}

\\urlstyle{same}
\\raggedbottom
\\raggedright
\\setlength{\\tabcolsep}{0in}

\\titleformat{\\section}{
  \\vspace{-4pt}\\scshape\\raggedright\\large\\bfseries
}{}{0em}{}[\\color{black}\\titrule \\vspace{-5pt}]

\\newcommand{\\resumeItem}[1]{
  \\item\\small{{#1 \\vspace{-2pt}}}
}

\\newcommand{\\resumeSubheading}[4]{
  \\vspace{-2pt}\\item
    \\begin{tabular*}{0.97\\textwidth}[t]{l@{\\extracolsep{\\fill}}r}
      \\textbf{#1} & \\textbf{\\small #2} \\
      \\textit{\\small#3} & \\textit{\\small #4} \\
    \\end{tabular*}\\vspace{-7pt}
}

\\newcommand{\\resumeProjectHeading}[2]{
    \\item
    \\begin{tabular*}{0.97\\textwidth}{l@{\\extracolsep{\\fill}}r}
      \\small#1 & \\textbf{\\small #2}\\
    \\end{tabular*}\\vspace{-7pt}
}

\\newcommand{\\resumeSubHeadingListStart}{\\begin{itemize}[leftmargin=0.15in, label={}]}
\\newcommand{\\resumeSubHeadingListEnd}{\\end{itemize}}
\\newcommand{\\resumeItemListStart}{\\begin{itemize}}
\\newcommand{\\resumeItemListEnd}{\\end{itemize}\\vspace{-5pt}}

\\begin{document}

\\begin{center}
    {\\textbf{\\Huge \\scshape ${cleanText(name)}}} \\ \\vspace{1pt}
    \\small ${headerItems.join(" $|$ ")}
\\end{center}

${latexSections.join("\n\n")}

\\end{document}`;
}
