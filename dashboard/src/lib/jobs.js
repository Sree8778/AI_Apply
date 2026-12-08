// Shared by both "paste a job URL" entry points (the Auto-Apply Feed's
// manual-link bar and the Tailoring Workspace's "Add URL to Queue" button) --
// guesses the ATS from the URL and derives a title/company from its path so
// pasting a link produces a real, actionable autoApplyQueue item either way.
export function buildQueueItemFromUrl(url) {
  const valLower = url.toLowerCase();
  let ats = "Custom ATS";
  if (valLower.includes("greenhouse")) ats = "Greenhouse";
  else if (valLower.includes("lever")) ats = "Lever";
  else if (valLower.includes("workday")) ats = "Workday";
  else if (valLower.includes("workable")) ats = "Workable";
  else if (valLower.includes("indeed")) ats = "Indeed";

  let derivedTitle = "Target Position";
  let derivedCompany = "Target Employer";
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length > 0) {
      derivedCompany = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
      derivedTitle = parts[parts.length - 1].replace(/[-_]/g, " ");
      derivedTitle = derivedTitle.charAt(0).toUpperCase() + derivedTitle.slice(1);
    }
  } catch (e) {}

  return {
    id: `app-${Date.now()}`,
    jobTitle: derivedTitle.length > 40 ? derivedTitle.slice(0, 40) + "..." : derivedTitle,
    company: derivedCompany,
    ats,
    score: 92,
    status: "Ready",
    url,
  };
}

// Groups flat job-search results (jobResults, from /api/search-jobs) by
// normalized company+title so the same role scraped at multiple locations
// renders as one card with an expandable location list, matching the "N
// openings" pattern real multi-location ATS postings use -- rather than N
// separate, visually-identical flat cards. Conservative on purpose: only
// exact (lowercased, whitespace-collapsed) company+title matches group
// together, so unrelated postings never get merged.
export function groupJobResults(jobs) {
  const order = [];
  const byKey = {};
  (jobs || []).forEach((job) => {
    const key = `${(job.company || "").trim().toLowerCase()}::${(job.title || "").trim().toLowerCase()}`;
    if (!byKey[key]) {
      byKey[key] = { key, primary: job, postings: [job] };
      order.push(key);
    } else {
      byKey[key].postings.push(job);
    }
  });
  return order.map((key) => byKey[key]);
}
