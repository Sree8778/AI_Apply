export const cleanBulletText = (n) =>
  typeof n != "string" ? "" : n.trim().replace(/^[-•*]\s*/, "");

export const getEntryBullets = (entry) => {
  if (!entry) return [];
  if (Array.isArray(entry.achievements) && entry.achievements.length)
    return entry.achievements.map(cleanBulletText).filter(Boolean);
  if (typeof entry.description == "string" && entry.description.trim())
    return entry.description
      .split("\n")
      .map((s) => cleanBulletText(s))
      .filter(Boolean);
  return [];
};

// Diff the AI-tailored resume against the base version, one entry per changed
// summary / skills list / bullet, so each can be accepted or rejected on its own.
export const computeTailorChanges = (base, tailored) => {
  const changes = [];
  let nextId = 0;
  const push = (c) => changes.push({ ...c, id: `chg_${nextId++}`, accepted: true });
  const baseSummary = (base.summary || "").trim(),
    newSummary = ((tailored && tailored.summary) || "").trim();
  if (newSummary && newSummary !== baseSummary)
    push({
      kind: "summary",
      label: "Professional Summary",
      before: baseSummary,
      after: newSummary,
    });
  const baseSkills = base.skills || [],
    newSkills = (tailored && tailored.skills) || [];
  if (newSkills.length && JSON.stringify(baseSkills) !== JSON.stringify(newSkills))
    push({
      kind: "skills",
      label: "Skills",
      before: baseSkills.join(", "),
      after: newSkills.join(", "),
      afterSkills: newSkills.slice(),
    });
  for (const section of ["work_history", "projects"]) {
    const baseList = base[section] || [],
      newList = (tailored && tailored[section]) || [];
    newList.forEach((entry, i) => {
      const baseEntry = baseList[i];
      if (!baseEntry) return;
      const title =
        section === "work_history"
          ? `${baseEntry.position || baseEntry.role || "Role"}${baseEntry.company ? " @ " + baseEntry.company : ""}`
          : baseEntry.name || "Project";
      const baseBullets = getEntryBullets(baseEntry),
        newBullets = getEntryBullets(entry),
        max = Math.max(baseBullets.length, newBullets.length);
      for (let j = 0; j < max; j++) {
        const before = baseBullets[j] || "",
          after = newBullets[j] || "";
        if (before === after) continue;
        push({
          kind: "bullet",
          section,
          index: i,
          bullet: j,
          label: title,
          before,
          after,
        });
      }
    });
  }
  return changes;
};

export const applyTailorChanges = (base, changes) => {
  const result = JSON.parse(JSON.stringify(base));
  for (const c of changes) {
    if (c.kind !== "bullet") continue;
    const entry = (result[c.section] || [])[c.index];
    if (entry && !Array.isArray(entry.achievements))
      entry.achievements = getEntryBullets(entry);
  }
  for (const c of changes) {
    if (!c.accepted) continue;
    if (c.kind === "summary") result.summary = c.after;
    else if (c.kind === "skills") result.skills = c.afterSkills.slice();
    else {
      const entry = (result[c.section] || [])[c.index];
      if (entry) entry.achievements[c.bullet] = c.after || null;
    }
  }
  for (const c of changes) {
    if (c.kind !== "bullet") continue;
    const entry = (result[c.section] || [])[c.index];
    if (entry && Array.isArray(entry.achievements))
      entry.achievements = entry.achievements.filter(
        (b) => b != null && String(b).trim() !== "",
      );
  }
  return result;
};

export const countKeywordCoverage = (data, keywords) => {
  if (!keywords || !keywords.length) return null;
  const hay = JSON.stringify(data).toLowerCase();
  return keywords.filter((k) => hay.includes(String(k).toLowerCase())).length;
};

export const safeString = (val) => {
  if (typeof val === "string") return val.replace(/<[^>]*>/g, "");
  if (Array.isArray(val)) return val.map(v => typeof v === "string" ? v.replace(/<[^>]*>/g, "") : String(v)).join("\n");
  if (val != null) return String(val).replace(/<[^>]*>/g, "");
  return "";
};

export const formatHeaderLink = (url, format = "clean", type = "") => {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";

  if (format === "short") {
    if (type === "linkedin") return "LinkedIn";
    if (type === "github") return "GitHub";
    if (type === "website") return "Portfolio";
    return "Link";
  }

  if (format === "clean") {
    return trimmed.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
  }

  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
    return `https://${trimmed}`;
  }
  return trimmed;
};

export const safeHtml = (val) => {
  if (typeof val === "string") return val;
  if (Array.isArray(val)) return val.map(v => `<p>${String(v)}</p>`).join("");
  if (val != null) return String(val);
  return "";
};

export const getSkillsList = (skillsData) => {
  if (!skillsData) return [];
  if (Array.isArray(skillsData)) {
    return skillsData.flatMap((sk) => {
      if (typeof sk === "string") return sk.split(",").map(s => s.trim()).filter(Boolean);
      if (sk && typeof sk === "object") {
        const str = sk.skills_list || sk.name || sk.skill || "";
        return typeof str === "string" ? str.split(",").map(s => s.trim()).filter(Boolean) : [];
      }
      return [];
    });
  }
  if (typeof skillsData === "string") {
    return skillsData.split(",").map(s => s.trim()).filter(Boolean);
  }
  return [];
};
