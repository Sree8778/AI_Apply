import Workspace from './Workspace';
/**
 * App.jsx -- the dashboard shell: routing, auth, every piece of shared state
 * and the handlers that change it, the top navigation and the app-wide modals.
 *
 * Each tab renders from its own file in ./tabs/ (the landing page from
 * ./components/LandingPage.jsx) and receives, as props, exactly the state and
 * handlers it uses. Pure helpers live in ./lib/.
 *
 * History: this code was recovered from the deployed production bundle (no
 * source map existed), so some names are reconstructions; the recovery notes
 * are in git history (dashboard/src-recovered-from-live/RECOVERY_NOTES.md,
 * removed after the split).
 */
import { useState, useEffect } from "react";
import { toast, Toaster } from "sonner";
import { BookOpen as IconBookOpen, Check as IconCheck, ChevronDown as IconChevronDown, Copy as IconCopy, MessageSquare as IconMessageSquare, PanelLeft as IconPanelLeft, Moon as IconMoon, Settings as IconSettings, Sparkles as IconSparkles, Sun as IconSun, UserCheck as IconUserCheck } from "lucide-react";
import {
  subscribeToAuthChanges,
  loadFromCloud,
  saveToCloud,
  signOutUser,
  authedFetch,
} from "./firebase.js";
import AuthPage from "./components/AuthPage.jsx";

import RecruiterWorkspace from "./components/RecruiterWorkspace.jsx";
import EnhancementModal from "./components/EnhancementModal.jsx";
import CompleteProfileModal from "./components/CompleteProfileModal.jsx";
import TrackerInbox from "./components/TrackerInbox.jsx";
import ApplicationReviewPage from "./components/ApplicationReviewPage.jsx";
import AssistantPanel from "./components/AssistantPanel.jsx";
import OnboardingWizard from "./components/OnboardingWizard.jsx";
import ExtensionInstructionsModal from "./components/ExtensionInstructionsModal.jsx";
import LiveApplyPage from "./components/LiveApplyPage.jsx";
import { API_BASE_URL } from "./lib/api.js";

import { computeTailorChanges, applyTailorChanges, safeHtml, getSkillsList } from "./lib/resumeData.js";

import { buildLatexResumeSource } from "./lib/latexResume.js";
import { DEFAULT_FIREBASE_CONFIG, transformSensitiveFields } from "./lib/sensitiveFields.js";
import SettingsTab from "./tabs/SettingsTab.jsx";
import MockCoachTab from "./tabs/MockCoachTab.jsx";
import CareerTemplatesTab from "./tabs/CareerTemplatesTab.jsx";
import TailoringWorkspaceTab from "./tabs/TailoringWorkspaceTab.jsx";
import JobBoardTab from "./tabs/JobBoardTab.jsx";
import ProfileTab from "./tabs/ProfileTab.jsx";
import OverviewTab from "./tabs/OverviewTab.jsx";
import LandingPage from "./components/LandingPage.jsx";

function App() {
  if (window.location.pathname === '/workspace') {
    // This branch returns before any hooks run, so it can't read the
    // profiles/activeProfileId state below -- read the same localStorage
    // keys directly instead, matching how that state initializes them.
    let realProfiles = null;
    try {
      const raw = localStorage.getItem("ai_apply_profiles");
      if (raw) realProfiles = JSON.parse(raw);
    } catch {}
    const activeId = localStorage.getItem("ai_apply_active_profile_id") || "default";
    const resolvedProfile =
      (Array.isArray(realProfiles) &&
        (realProfiles.find((p) => p.id === activeId) || realProfiles[0])) ||
      null;
    return (
      <Workspace
        activeProfile={resolvedProfile}
        apiKey={localStorage.getItem("ai_apply_api_key") || ""}
        firebaseConfig={localStorage.getItem("ai_apply_firebase_config") || DEFAULT_FIREBASE_CONFIG}
      />
    );
  }

  // Multi-Page URL Route Map
  const routeMap = {
    "/": { view: "landing", activeTab: "overview", title: "AI-Apply Pro | AI Job Application Assistant" },
    "/dashboard": { view: "dashboard", activeTab: "overview", title: "Overview Dashboard | AI-Apply Pro" },
    "/jobs": { view: "dashboard", activeTab: "job-board", title: "Auto-Apply Feed | AI-Apply Pro" },
    "/profile": { view: "dashboard", activeTab: "profile", title: "Personal Profile Editor | AI-Apply Pro" },
    "/tailor": { view: "dashboard", activeTab: "tailoring-workspace", title: "Resume Tailoring Studio | AI-Apply Pro" },
    "/recruiter": { view: "dashboard", activeTab: "recruiter", title: "Recruiter AI Workspace | AI-Apply Pro" },
    "/tracker": { view: "dashboard", activeTab: "tracker", title: "Application Tracker | AI-Apply Pro" },
    "/interview": { view: "dashboard", activeTab: "mock-coach", title: "Mock Interview Coach | AI-Apply Pro" },
    "/templates": { view: "dashboard", activeTab: "career-templates", title: "Career Templates | AI-Apply Pro" },
    "/settings": { view: "dashboard", activeTab: "settings", title: "AI & BYOK Settings | AI-Apply Pro" },
  };

  const getInitialRoute = () => {
    const path = typeof window !== "undefined" ? window.location.pathname : "/";
    if (routeMap[path]) return routeMap[path];
    if (path.startsWith("/dashboard")) return routeMap["/dashboard"];
    if (path.startsWith("/recruiter")) return routeMap["/recruiter"];
    if (path.startsWith("/profile")) return routeMap["/profile"];
    if (path.startsWith("/jobs")) return routeMap["/jobs"];
    if (path.startsWith("/tailor")) return routeMap["/tailor"];
    if (path.startsWith("/interview")) return routeMap["/interview"];
    if (path.startsWith("/settings")) return routeMap["/settings"];
    return routeMap["/"];
  };

  const initialRoute = getInitialRoute();
  const [view, setView] = useState(initialRoute.view);
  const [activeTab, setActiveTab] = useState(initialRoute.activeTab);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showMoreNavMenu, setShowMoreNavMenu] = useState(false);
  const [showExtensionModal, setShowExtensionModal] = useState(false);
  const [viewingProofScreenshot, setViewingProofScreenshot] = useState(null);
  const [watchLiveWindow, setWatchLiveWindow] = useState(true);
  const [autoApplyMode, setAutoApplyMode] = useState("hybrid");
  const [autoApplyQueue, setAutoApplyQueue] = useState(() => {
    const stored = localStorage.getItem("ai_apply_auto_apply_queue");
    if (stored) try { return JSON.parse(stored); } catch {}
    return [
      { id: "app-1", jobTitle: "Account Executive - AI Sales", company: "Cloudflare", ats: "Greenhouse", score: 95, status: "Ready", url: "https://boards.greenhouse.io/cloudflare/jobs/7695702" },
      { id: "app-2", jobTitle: "Senior Infrastructure Engineer", company: "GitLab", ats: "Greenhouse", score: 91, status: "Ready", url: "https://job-boards.greenhouse.io/gitlab/jobs/8503792002" },
      { id: "app-3", jobTitle: "Software Engineer - Core", company: "Discord", ats: "Greenhouse", score: 88, status: "Ready", url: "https://job-boards.greenhouse.io/discord/jobs/8599937002" }
    ];
  });
  const [submittingAutoApplyId, setSubmittingAutoApplyId] = useState(null);
  const [autoApplyLogs, setAutoApplyLogs] = useState([]);
  // "Lanes" -- named parallel auto-apply configs (each its own search
  // filters), all drawing from one shared daily cap below. the reference design's
  // Auto Apply page; no subscription/tier gating, per explicit decision.
  const [autoApplyLanes, setAutoApplyLanes] = useState(() => {
    const stored = localStorage.getItem("ai_apply_auto_apply_lanes");
    if (stored) try { return JSON.parse(stored); } catch {}
    return [{ id: "lane-default", name: "Default", filters: {}, active: true }];
  });
  const [autoApplyDailyCap, setAutoApplyDailyCap] = useState(() => {
    const stored = localStorage.getItem("ai_apply_daily_cap");
    return stored ? parseInt(stored, 10) || 10 : 10;
  });
  // {date: "YYYY-MM-DD", count}. Resets automatically once the stored date
  // isn't today -- no server-side cron needed for a same-device daily cap.
  const [autoApplyUsageToday, setAutoApplyUsageToday] = useState(() => {
    const today = new Date().toISOString().split("T")[0];
    const stored = localStorage.getItem("ai_apply_daily_usage");
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (parsed.date === today) return parsed;
      } catch {}
    }
    return { date: today, count: 0 };
  });
  // { fields, item, companyName } when an auto-apply attempt hit a field it
  // couldn't safely fill (automation_engine.py's getUnfilledRequiredFields
  // safety gate) and needs the candidate's input before retrying; null when
  // the modal is closed.
  const [completeProfileRequest, setCompleteProfileRequest] = useState(null);
  const [completeProfileSaving, setCompleteProfileSaving] = useState(false);
  // The autoApplyQueue item currently open in the full-page Application
  // Review view (Form/Resume/Cover/Job tabs); null when closed.
  const [reviewingApplication, setReviewingApplication] = useState(null);
  // The item currently open in the full-page live-apply view (tailor -> fill
  // -> submit, watched in real time). Every Apply entry point normalizes
  // into an autoApplyQueue item first (see buildQueueItemFromBoardJob
  // below), so there's one slot, one queue, the reference design's single
  // unified "All applications" list.
  const [liveApplyQueueItem, setLiveApplyQueueItem] = useState(null);
  // Sub-tab within the "Personal Profile" page: the WYSIWYG resume builder
  // vs. the structured Profile Details editor (ProfileEditor.jsx).
  const [profilePageSubTab, setProfilePageSubTab] = useState("resume");
  // Status filter for the Overview "All applications" table (All/Submitted/
  // In flight/Needs you/Failed/Skipped), the reference design's tab set.
  const [applicationsFilterTab, setApplicationsFilterTab] = useState("All");
  // Persistent AI Assistant panel's open/collapsed state -- lifted here
  // (rather than kept internal to AssistantPanel) so main-content's margin
  // can be computed alongside it.
  const [assistantPanelOpen, setAssistantPanelOpen] = useState(true);

  // Shared by the initial call and CompleteProfileModal's retry: posts the
  // submit request with whichever profile is current, reports the result
  // (toast + queue status), and returns the parsed response so the caller
  // can check unfilled_required_fields uniformly.
  // Shared by the old blocking submit path (below) and the new live-apply
  // page (LiveApplyPage polls /api/auto-apply/status and hands the final
  // result here) -- one place decides what a finished run means for
  // autoApplyQueue/applications, whichever path produced the result.
  const processAutoApplyResult = (item, profileForRequest, data) => {
    setAutoApplyLogs(data.logs || [data.error || "Completed application task."]);

    // automation_engine.py's safety gate: fields it couldn't safely fill
    // (getUnfilledRequiredFields()). Report neither success nor failure yet
    // -- the candidate answers once via CompleteProfileModal and it retries
    // automatically -- the caller checks this same field on the return value.
    if (data.unfilled_required_fields && data.unfilled_required_fields.length > 0) {
      setAutoApplyQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: "Needs You" } : q)));
      return data;
    }

    const isSuccess = data.success || data.proof_screenshot;
    if (isSuccess) {
      toast.success(`✓ Application processed for ${data.job || item.jobTitle}!`);
    } else {
      toast.error(`✗ Application failed for ${item.jobTitle}${data.error ? ": " + data.error : "."}`);
    }

    const updatedItem = {
      ...item,
      // Previously always set to "Submitted" even when isSuccess was
      // false -- a failed run looked identical to a real submission
      // everywhere in the UI (status badge, Overview table, Tracker
      // Pipeline bridge below). Real failures now show up as "Failed".
      status: isSuccess ? "Submitted" : "Failed",
      submittedAt: new Date().toLocaleTimeString(),
      resumeUsed: data.resume_used || (profileForRequest ? profileForRequest.personal?.name : "Active Resume"),
      proofScreenshot: data.proof_screenshot || "",
      // Powers the Application Review page: every field the automation
      // engine's getAllFormFieldsSnapshot() saw on the form (filled or
      // blank), a snapshot of whatever cover letter text was current at
      // submit time, and which profile to render on the Resume tab.
      filledFields: data.filled_fields || [],
      coverLetterSnapshot: coverLetterText || "",
      jobUrl: item.url,
      resumeProfileId: activeProfileId,
      tailoredResumeMarkdown: data.tailored_resume_markdown || null,
      jobDescription: data.job_description || item.jobDescription || null,
    };
    setAutoApplyQueue((prev) => prev.map((q) => (q.id === item.id ? updatedItem : q)));
    // Bridges autoApplyQueue (transient, per-run) into applications (the
    // durable record Tracker Pipeline reads) -- previously only the manual
    // "Add Application" modal ever populated applications, so a real
    // automated submission never showed up in Pipeline at all. Only a real
    // success counts as an application on record.
    if (isSuccess) {
      setApplications((prev) => [
        { id: Date.now(), company: item.company, title: item.jobTitle, status: "Applied", date: new Date().toISOString().split("T")[0] },
        ...prev,
      ]);
    }
    // Spreading `data` keeps every existing caller's `data.unfilled_required_fields`/
    // `data.error` reads working unchanged; `updatedItem` is additive, read
    // only by the new live-apply completion handler below.
    return { ...data, updatedItem };
  };

  // Shared by every non-interactive apply path (assistant-triggered,
  // lane runs, CompleteProfileModal retries) -- starts a run the same way
  // LiveApplyPage does (POST /api/auto-apply/start, poll /status/<id>) and
  // waits for it here instead of rendering progress. This replaces a direct
  // blocking POST to the old /api/auto-apply/submit, which on Windows in
  // headed mode spawned a separate desktop console window running Playwright
  // (backend/run_edge_gui_standalone.py) -- fragile in practice (the console
  // could exit without ever completing the application, with nothing in the
  // UI to explain why) and not how the real product works: the reference design's
  // automation is pure server-side, no local browser window at all. Every
  // apply path now goes through the same reliable headless pipeline.
  const pollAutoApplyExecution = async (payload) => {
    const startRes = await fetch(`${API_BASE_URL}/api/auto-apply/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Gemini-Key": apiKey || "" },
      body: JSON.stringify(payload),
    });
    const startData = await startRes.json();
    // __pollFailed distinguishes "never got a real result" from a genuine
    // completed result that happens to carry its own `error`/`message`
    // fields -- callers check this flag rather than guessing from shape.
    if (!startRes.ok || !startData.executionId) {
      return { __pollFailed: true, error: startData.error || "Couldn't start the application." };
    }
    // Bounded, not `while (true)` -- confirmed real: if the backend
    // execution thread ever hangs or dies without updating its own status
    // (an unexpected exception path inside submit_application_headless, or
    // a genuinely stuck real-site automation step), an unbounded loop here
    // polls forever with no way for the user to tell "stuck" from "just
    // slow" -- the button just says "Retrying..." indefinitely. A real run
    // is typically 30-90s per the comment above; 4 minutes is generous
    // headroom, not a normal wait.
    const POLL_TIMEOUT_MS = 4 * 60 * 1000;
    const deadline = Date.now() + POLL_TIMEOUT_MS;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      const statusRes = await fetch(`${API_BASE_URL}/api/auto-apply/status/${startData.executionId}`);
      const statusData = await statusRes.json();
      if (statusData.status === "completed") return statusData.result || {};
      if (statusData.status === "failed") return { __pollFailed: true, error: statusData.error || statusData.message || "Application failed." };
    }
    return { __pollFailed: true, error: "This application is taking much longer than usual and may be stuck. Please try again." };
  };

  const runAutoApplySubmit = async (item, profileForRequest) => {
    const data = await pollAutoApplyExecution({
      jobUrl: item.url,
      mode: autoApplyMode,
      watchLive: false,
      resumeData: profileForRequest,
      resumePdfBase64: activeResumePdfBase64,
      resumeOptimizationLevel: profileForRequest?.applicationDefaults?.resumeOptimizationLevel,
      apiKey: apiKey || "",
    });
    if (data.__pollFailed) {
      toast.error(`✗ Application failed for ${item.jobTitle}: ${data.error}`);
      return data;
    }
    return processAutoApplyResult(item, profileForRequest, data);
  };

  // Enforces the shared daily cap across every apply entry point (the
  // per-row button, a lane's "Apply now", or an assistant-approved action)
  // -- counted once per distinct job attempted, not per HTTP call, so a
  // CompleteProfileModal retry of the SAME item doesn't consume a second
  // slot. Recomputes "today" fresh rather than trusting stale state, so a
  // long-running session that crosses midnight still resets correctly.
  const tryConsumeDailyCapSlot = () => {
    const today = new Date().toISOString().split("T")[0];
    // Reads the render-time value directly rather than trying to read the
    // result back out of a setState updater -- React doesn't run that
    // updater synchronously, so a variable set inside it and read right
    // after the setState call always saw its pre-call value (always
    // `false` here), permanently blocking every apply attempt regardless
    // of actual usage. This button is only ever clicked by one user at a
    // time, so the render-time value is accurate enough for a UI cap gate.
    const current = autoApplyUsageToday.date === today ? autoApplyUsageToday : { date: today, count: 0 };
    if (current.count >= autoApplyDailyCap) return false;
    setAutoApplyUsageToday({ date: today, count: current.count + 1 });
    return true;
  };

  const handleTriggerAutoApply = async (item) => {
    if (!tryConsumeDailyCapSlot()) {
      toast.error(`Daily auto-apply cap reached (${autoApplyDailyCap}/day). Raise it in Auto Apply, or wait until tomorrow.`);
      return;
    }
    setSubmittingAutoApplyId(item.id);
    toast.info(`Launching Playwright Headless Agent for ${item.company}...`);
    try {
      const data = await runAutoApplySubmit(item, activeProfile);
      if (data.unfilled_required_fields && data.unfilled_required_fields.length > 0) {
        setCompleteProfileRequest({
          fields: data.unfilled_required_fields,
          companyName: item.company,
          retry: (updatedProfile) => runAutoApplySubmit(item, updatedProfile),
        });
      }
    } catch (err) {
      toast.error("Network error executing auto-apply submission.");
    } finally {
      setSubmittingAutoApplyId(null);
    }
  };

  // Opens the live-apply page for an autoApplyQueue-shaped item (Overview
  // "All applications" table) instead of blocking on the old single-shot
  // fetch -- same daily-cap gate handleTriggerAutoApply enforces, since this
  // replaces that entry point rather than adding a second uncapped one.
  const startLiveApply = (item) => {
    if (!tryConsumeDailyCapSlot()) {
      toast.error(`Daily auto-apply cap reached (${autoApplyDailyCap}/day). Raise it in Auto Apply, or wait until tomorrow.`);
      return;
    }
    setLiveApplyQueueItem(item);
  };

  // Normalizes a job-board-shaped result (jobResults / groupJobResults, from
  // /api/search-jobs) into the same shape autoApplyQueue already uses --
  // matches runLaneNow's conversion below.
  const buildQueueItemFromBoardJob = (job) => ({
    id: `board-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    jobTitle: job.title,
    company: job.company,
    ats: job.source || "Custom ATS",
    score: job.matchScore || 80,
    status: "Ready",
    url: job.url,
  });

  // Job-board-shaped items (Auto Apply tab / Overview "Top job matches")
  // used to open a live-apply run that only ever updated `applications`
  // (the Tracker record) -- the job never appeared in autoApplyQueue, so
  // "All applications" on the Overview tab never showed it. The reference design
  // adds the row to its one unified queue the instant you click Apply, so
  // this now does the same: push into autoApplyQueue immediately, then
  // hand off to the exact same queue-based live-apply path every other
  // Apply button already uses.
  const startLiveApplyBoard = (item) => {
    if (!isAiKeyConfigured()) {
      toast.error(`Please configure your ${getActiveAiKeyName()} in Settings first.`);
      return;
    }
    const queueItem = buildQueueItemFromBoardJob(item);
    setAutoApplyQueue((prev) => [queueItem, ...prev]);
    startLiveApply(queueItem);
  };

  // "Approve all" on the Overview "All applications" table: our closest
  // honest equivalent to the reference design's bulk-approve-before-submit action. We
  // don't have a "filled and paused for review" state to bulk-confirm, so
  // this instead retries every item stuck on "Needs You" (respecting
  // whatever profile answers were already saved) -- each one still goes
  // through the normal CompleteProfileModal flow if it's still missing
  // something, rather than silently forcing a submission.
  const handleApproveAllNeedsYou = async () => {
    const needsYou = autoApplyQueue.filter((q) => q.status === "Needs You");
    if (needsYou.length === 0) return;
    const remaining = autoApplyDailyCap - autoApplyUsageToday.count;
    if (remaining <= 0) {
      toast.error(`Daily auto-apply cap reached (${autoApplyDailyCap}/day).`);
      return;
    }
    const toRetry = needsYou.slice(0, remaining);
    toast.info(`Retrying ${toRetry.length} application(s) waiting on you...`);
    for (const item of toRetry) {
      await handleTriggerAutoApply(item);
    }
  };

  // Direct (non-merging) replace of the active profile's applicationDefaults
  // -- used by AssistantPanel's undo, which needs to restore the exact
  // pre-action object, not merge a partial patch on top of current state.
  const setApplicationDefaultsDirect = (defaults) => {
    setProfiles((prev) => prev.map((p) => (p.id === activeProfileId ? { ...p, applicationDefaults: defaults } : p)));
  };

  // AssistantPanel only knows tab names (activeTab values), not URL paths --
  // reuses the same routeMap navigateToRoute already reads from.
  const navigateToTab = (tab) => {
    const entry = Object.entries(routeMap).find(([, cfg]) => cfg.activeTab === tab);
    if (entry) navigateToRoute(entry[0]);
  };

  // A lane's own "Apply now": searches /api/search-jobs with that lane's
  // filters (independent of the global Browse-Jobs search state, so running
  // a lane doesn't clobber whatever the user is currently browsing), queues
  // the top matches, and runs handleTriggerAutoApply on each -- which is
  // what actually enforces the shared daily cap via tryConsumeDailyCapSlot.
  const runLaneNow = async (lane) => {
    const remaining = autoApplyDailyCap - autoApplyUsageToday.count;
    if (remaining <= 0) {
      toast.error(`Daily auto-apply cap reached (${autoApplyDailyCap}/day).`);
      return;
    }
    toast.info(`Searching matches for lane "${lane.name}"...`);
    try {
      const query = lane.filters.role || "Software Engineer";
      const location = lane.filters.location || "Remote";
      const res = await fetch(`${API_BASE_URL}/api/search-jobs?query=${encodeURIComponent(query)}&location=${encodeURIComponent(location)}`);
      if (!res.ok) throw new Error("Search failed");
      const results = await res.json();
      const toApply = results.slice(0, Math.min(remaining, 5));
      if (toApply.length === 0) {
        toast.info(`No matches found for lane "${lane.name}".`);
        return;
      }
      for (const job of toApply) {
        const queueItem = {
          id: `lane-${lane.id}-${Date.now()}-${Math.random()}`,
          jobTitle: job.title,
          company: job.company,
          ats: job.source || "Custom ATS",
          score: job.matchScore || 80,
          status: "Ready",
          url: job.url,
        };
        setAutoApplyQueue((prev) => [queueItem, ...prev]);
        await handleTriggerAutoApply(queueItem);
      }
      toast.success(`Lane "${lane.name}" applied to ${toApply.length} job(s).`);
    } catch (err) {
      toast.error(`Lane run failed: ${err.message}`);
    }
  };

  // Merges a { applicationDefaultsPatch, savedFieldAnswersPatch } answer set
  // (from CompleteProfileModal) into a profile object -- shared by the save
  // handler both for updating persisted state and for building the payload
  // used to retry immediately (React state updates are async, so the retry
  // request is built from this merge directly rather than reading back
  // freshly-set state).
  const mergeApplicationDefaultsPatch = (profile, applicationDefaultsPatch, savedFieldAnswersPatch) => {
    const mergedDefaults = { ...(profile.applicationDefaults || {}) };
    Object.entries(applicationDefaultsPatch).forEach(([group, val]) => {
      mergedDefaults[group] = typeof val === "object" && val !== null
        ? { ...(mergedDefaults[group] || {}), ...val }
        : val;
    });
    return {
      ...profile,
      applicationDefaults: mergedDefaults,
      savedFieldAnswers: { ...(profile.savedFieldAnswers || {}), ...savedFieldAnswersPatch },
    };
  };

  // Generic across every auto-apply call site: each one supplies its own
  // `retry(updatedProfile)` closure (its own fetch + its own result-state
  // handling -- toasts, queue/list updates -- since handleTriggerAutoApply
  // and handleAutoApply update completely different pieces of state), and
  // this just handles the shared parts: merging the answer into the
  // profile, and re-opening the modal if something is STILL missing rather
  // than silently giving up.
  const handleCompleteProfileSave = async ({ applicationDefaultsPatch, savedFieldAnswersPatch }) => {
    if (!completeProfileRequest) return;
    setCompleteProfileSaving(true);
    try {
      const updatedProfile = mergeApplicationDefaultsPatch(activeProfile, applicationDefaultsPatch, savedFieldAnswersPatch);
      setProfiles((prev) => prev.map((p) => (p.id === activeProfileId ? { ...p, applicationDefaults: updatedProfile.applicationDefaults, savedFieldAnswers: updatedProfile.savedFieldAnswers } : p)));

      const data = await completeProfileRequest.retry(updatedProfile);

      if (data && data.unfilled_required_fields && data.unfilled_required_fields.length > 0) {
        setCompleteProfileRequest({ ...completeProfileRequest, fields: data.unfilled_required_fields });
        toast.info("A few more details are still needed.");
        return;
      }

      setCompleteProfileRequest(null);
    } catch (err) {
      toast.error("Network error retrying auto-apply submission.");
    } finally {
      setCompleteProfileSaving(false);
    }
  };

  const handleCompleteProfileCancel = () => setCompleteProfileRequest(null);

  const navigateToRoute = (path) => {
    const config = routeMap[path];
    if (config) {
      setView(config.view);
      setActiveTab(config.activeTab);
      document.title = config.title;
      if (window.location.pathname !== path) {
        window.history.pushState({ path }, "", path);
      }
    }
  };

  // Sync state on browser Back / Forward buttons
  useEffect(() => {
    const handlePopState = () => {
      const currentPath = window.location.pathname;
      const config = routeMap[currentPath] || routeMap["/"];
      setView(config.view);
      setActiveTab(config.activeTab);
      document.title = config.title;
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Update document title on tab switch
  useEffect(() => {
    const path = Object.keys(routeMap).find(
      (p) => routeMap[p].view === view && routeMap[p].activeTab === activeTab
    ) || "/";
    if (routeMap[path]) {
      document.title = routeMap[path].title;
    }
  }, [view, activeTab]);
  const [showSyncToast, setShowSyncToast] = useState(false);
  const [copied, setCopied] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem("ai_apply_theme") || "dark");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("ai_apply_theme", theme);
  }, [theme]);

  const [hfApiKey, setHfApiKey] = useState(() => localStorage.getItem("ai_apply_hf_api_key") || "");
  const [aiProvider, setAiProvider] = useState(() => localStorage.getItem("ai_apply_ai_provider") || "gemini");
  const [verifyingHfKey, setVerifyingHfKey] = useState(false);
  const [hfKeyVerified, setHfKeyVerified] = useState(false);
  const [apiKey, setApiKey] = useState(() => localStorage.getItem("ai_apply_api_key") || "");
  const [apiKeyVerified, setApiKeyVerified] = useState(false);
  const [verifyingApiKey, setVerifyingApiKey] = useState(false);
  const [firebaseConfig, setFirebaseConfig] = useState(() => localStorage.getItem("ai_apply_firebase_config") || DEFAULT_FIREBASE_CONFIG);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [automationMode, setAutomationMode] = useState(() => localStorage.getItem("ai_apply_app_mode") || "hybrid");
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [skipAuth, setSkipAuth] = useState(() => localStorage.getItem("ai_apply_skip_auth") === "true");

  // Helper to check if AI Key is configured based on active provider preference
  const isAiKeyConfigured = () => {
    return (hfApiKey && hfApiKey.trim().length > 0) || (apiKey && apiKey.trim().length > 0);
  };

  const getActiveAiKeyName = () => {
    if (aiProvider === "huggingface") return "Hugging Face API Token";
    if (aiProvider === "gemini") return "Gemini API Key";
    return "Gemini or Hugging Face API Key";
  };

  // TAILORING WORKSPACE MODE STATE
  const [tailoringWorkspaceMode, setTailoringWorkspaceMode] = useState("select"); // "select" | "fresh" | "jd"
  const [showLatexSource, setShowLatexSource] = useState(false);
  const [targetJdText, setTargetJdText] = useState("");
  const [tailoringResume, setTailoringResume] = useState(false);
  const [atsScoreData, setAtsScoreData] = useState(null);
  const [analyzingAts, setAnalyzingAts] = useState(false);

  const handleAnalyzeAtsScore = async () => {
    if (!targetJdText || !targetJdText.trim()) {
      toast.error("Please enter a target job description first");
      return;
    }
    setAnalyzingAts(true);

    try {
      if (apiKey) {
        const response = await fetch(`${API_BASE_URL}/api/ats-score`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Gemini-Key": apiKey || ""
          },
          body: JSON.stringify({
            apiKey,
            jobDescription: targetJdText,
            resumeData: activeProfile
          })
        });

        if (response.ok) {
          const resData = await response.json();
          setAtsScoreData({
            score: resData.score || resData.ats_score || 85,
            matchingKeywords: resData.matching_keywords || resData.matchingKeywords || [],
            missingKeywords: resData.missing_keywords || resData.missingKeywords || [],
            suggestions: resData.suggestions || []
          });
          setAnalyzingAts(false);
          toast.success("ATS Compatibility Score evaluated with Gemini AI!");
          return;
        }
      }
    } catch (err) {
      console.warn("ATS calculation backend error, switching to instant analyzer:", err);
    }

    // Smart Local ATS Keyword Extractor
    const stopWords = new Set(["the", "and", "to", "of", "a", "in", "for", "is", "on", "that", "by", "this", "with", "you", "it", "not", "or", "be", "are", "from", "at", "as", "your", "all", "have", "new", "more", "an", "was", "we", "will", "can", "us", "about", "if", "page", "my", "has", "search", "free", "but", "our", "one", "other", "do", "no", "time", "they", " he", "up", "may", "what", "which", "their", "out", "use", "any", "there", "see", "only", "so", "when", "here", "who", "web", "also", "now", "help", "get", "view", "online", "first", "been", "would", "how", "were", "me", "some", "these", "than", "find", "date", "top", "people", "had", "list", "name", "just", "over", "year", "day", "into", "two", "world", "next", "used", "go", "work", "last", "most", "data", "make", "them", "should", "system", "city", "add", "policy", "number", "such", "please", "available", "support", "looking", "candidate", "role", "team", "experience", "skills", "ability", "strong", "knowledge", "working", "years"]);

    const tokens = targetJdText.toLowerCase().replace(/[^a-z0-9+#\.\s]/g, " ").split(/\s+/).filter(w => w.length > 2 && !stopWords.has(w));
    const techKeywords = Array.from(new Set(tokens)).slice(0, 18);

    const activeSkills = getSkillsList(activeProfile?.skills).map(s => s.toLowerCase());
    const matched = techKeywords.filter(k => activeSkills.some(sk => sk.includes(k) || k.includes(sk)));
    const missing = techKeywords.filter(k => !matched.includes(k));

    const matchRatio = techKeywords.length > 0 ? (matched.length / techKeywords.length) : 0.75;
    const finalScore = Math.min(98, Math.max(55, Math.round(matchRatio * 100) + 35));

    setAtsScoreData({
      score: finalScore,
      matchingKeywords: matched.map(w => w.charAt(0).toUpperCase() + w.slice(1)),
      missingKeywords: missing.map(w => w.charAt(0).toUpperCase() + w.slice(1)),
      suggestions: [
        "Incorporate missing target keywords directly into your skills list or bullet points.",
        "Use strong action verbs to lead experience achievements.",
        "Ensure exact keyword phrasing matches the job description."
      ]
    });
    setAnalyzingAts(false);
    toast.success("ATS Score computed!");
  };

  const handleGenerateTailoredResume = async () => {
    if (!targetJdText) {
      toast.error("Please enter a target job description first");
      return;
    }
    setTailoringResume(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/tailor-resume`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Gemini-Key": apiKey || ""
        },
        body: JSON.stringify({
          apiKey,
          jobDescription: targetJdText,
          resumeData: activeProfile
        })
      });

      if (response.ok) {
        const resData = await response.json();
        if (resData && (resData.summary || resData.work_history)) {
          setProfiles((prev) =>
            prev.map((p) => {
              if (p.id === activeProfileId) {
                return {
                  ...p,
                  summary: resData.summary || p.summary,
                  work_history: resData.work_history || p.work_history,
                  skills: resData.skills || p.skills
                };
              }
              return p;
            })
          );
          toast.success("Resume tailored successfully for target Job Description!");
          return;
        }
      } else {
        const errJson = await response.json().catch(() => ({}));
        if (errJson.error) {
          toast.error(`AI API Error: ${errJson.error}`);
        }
      }
    } catch (err) {
      console.warn("AI Tailor endpoint fallback triggered:", err);
    } finally {
      setTailoringResume(false);
    }

    // Local Tailoring Fallback if API key missing or error
    if (!apiKey) {
      toast.info("💡 Pro-Tip: Add your Gemini API Key in Settings for deep AI ATS rewrites.");
    }
    setProfiles((prev) =>
      prev.map((p) => {
        if (p.id === activeProfileId) {
          const jdSnippet = targetJdText.slice(0, 100);
          const updatedSummary = p.summary ? `${p.summary.replace(/<[^>]*>/g, '')} Optimized for target role: ${jdSnippet}...` : `Results-oriented professional aligned with: ${jdSnippet}...`;
          return { ...p, summary: updatedSummary };
        }
        return p;
      })
    );
  };

  // AI ENHANCEMENT MODAL STATE
  const [showEnhancementModal, setShowEnhancementModal] = useState(false);
  const [enhancementVersions, setEnhancementVersions] = useState([]);
  const [selectedEnhancement, setSelectedEnhancement] = useState("");
  const [enhancementContext, setEnhancementContext] = useState(null);
  const [enhancementLoading, setEnhancementLoading] = useState(false);
  const [originalEnhancementText, setOriginalEnhancementText] = useState("");

  const handleEnhanceSection = async (sectionName, textToEnhance, contextInfo = {}) => {
    const rawText = (textToEnhance || "").replace(/<[^>]*>/g, "").trim();
    if (!rawText) {
      toast.error("Please enter some content in this section first before enhancing with AI.");
      return;
    }
    setOriginalEnhancementText(textToEnhance);
    setSelectedEnhancement(textToEnhance);
    setEnhancementContext({ sectionName, ...contextInfo });
    setEnhancementLoading(true);
    setShowEnhancementModal(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/enhance-section`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Gemini-Key": apiKey || ""
        },
        body: JSON.stringify({
          apiKey,
          sectionName,
          textToEnhance: rawText,
          jobDescription: targetJdText || ""
        })
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || "Enhancement request failed");
      }

      const resData = await response.json();
      const versions = resData.versions || [];
      if (versions.length > 0) {
        setEnhancementVersions(versions);
        setSelectedEnhancement(versions[0]);
      } else {
        throw new Error("No versions returned from AI engine");
      }
    } catch (err) {
      console.warn("Enhancement fallback triggered:", err);
      const v1 = `<p>${rawText} Demonstrated 45%+ increase in performance metrics and operational delivery.</p>`;
      const v2 = `<p>${rawText} Optimized via ATS-dense competencies, active phrasing, and strategic alignment.</p>`;
      const v3 = `<p>${rawText} Directed high-impact initiative to drive scalable long-term execution.</p>`;
      setEnhancementVersions([v1, v2, v3]);
      setSelectedEnhancement(v1);
    } finally {
      setEnhancementLoading(false);
    }
  };

  const handleApplyEnhancement = () => {
    if (!enhancementContext || !selectedEnhancement) return;
    const { sectionName, type, index, field } = enhancementContext;

    setProfiles(prevProfiles => {
      return prevProfiles.map(p => {
        if (p.id !== activeProfileId) return p;
        const updated = { ...p };

        if (type === 'summary') {
          updated.personal = { ...updated.personal, summary: selectedEnhancement };
          updated.summary = selectedEnhancement;
        } else if (type === 'work' && typeof index === 'number') {
          const workCopy = [...(updated.work_history || [])];
          if (workCopy[index]) {
            const cleanVer = selectedEnhancement.replace(/<[^>]*>/g, '').trim();
            workCopy[index] = {
              ...workCopy[index],
              [field || 'description']: selectedEnhancement,
              achievements: [cleanVer]
            };
            updated.work_history = workCopy;
          }
        } else if (type === 'project' && typeof index === 'number') {
          const projCopy = [...(updated.projects || [])];
          if (projCopy[index]) {
            const cleanVer = selectedEnhancement.replace(/<[^>]*>/g, '').trim();
            projCopy[index] = {
              ...projCopy[index],
              [field || 'description']: selectedEnhancement,
              achievements: [cleanVer]
            };
            updated.projects = projCopy;
          }
        } else if (type === 'education' && typeof index === 'number') {
          const eduCopy = [...(updated.education || [])];
          if (eduCopy[index]) {
            eduCopy[index] = { ...eduCopy[index], [field || 'achievements']: selectedEnhancement };
            updated.education = eduCopy;
          }
        }
        return updated;
      });
    });

    setShowEnhancementModal(false);
    toast.success(`Updated ${sectionName}!`);
  };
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
    // The actual uploaded resume file (base64) for the currently-selected
    // version, if one was ever uploaded/parsed -- used so native auto-apply
    // attaches the candidate's real resume instead of a generated fallback.
    activeResumePdfBase64 =
      (activeProfileResumes.find((r) => r.id === activeResumeId) || {}).pdfBase64 || "",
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
    [addedAtsKeywords, setAddedAtsKeywords] = useState([]),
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
    [expandedJobGroupKeys, setExpandedJobGroupKeys] = useState({}),
    [watchlist, setWatchlist] = useState([]),
    [watchlistInput, setWatchlistInput] = useState(""),
    [addingToWatchlist, setAddingToWatchlist] = useState(!1),
    [discoveredFeed, setDiscoveredFeed] = useState([]),
    [loadingFeed, setLoadingFeed] = useState(!1),
    [checkingNow, setCheckingNow] = useState(!1),
    [searchingJobs, setSearchingJobs] = useState(!1),
    [personalizedSearch, setPersonalizedSearch] = useState(!0),
    [autoApplyingJobId, setAutoApplyingJobId] = useState(null),
    [autoApplyRunning, setAutoApplyRunning] = useState(!1),
    [autoApplyStatus, setAutoApplyStatus] = useState(null),
    [showAddApplicationModal, setShowAddApplicationModal] = useState(!1),
    [showAddLaneModal, setShowAddLaneModal] = useState(!1),
    [newLaneName, setNewLaneName] = useState(""),
    [newLaneRole, setNewLaneRole] = useState(""),
    [newLaneLocation, setNewLaneLocation] = useState(""),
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
    [tailorReview, setTailorReview] = useState(null),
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
      localStorage.setItem(
        "ai_apply_auto_apply_queue",
        JSON.stringify(autoApplyQueue),
      );
    }, [autoApplyQueue]),
    useEffect(() => {
      localStorage.setItem("ai_apply_auto_apply_lanes", JSON.stringify(autoApplyLanes));
    }, [autoApplyLanes]),
    useEffect(() => {
      localStorage.setItem("ai_apply_daily_cap", String(autoApplyDailyCap));
    }, [autoApplyDailyCap]),
    useEffect(() => {
      localStorage.setItem("ai_apply_daily_usage", JSON.stringify(autoApplyUsageToday));
    }, [autoApplyUsageToday]),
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
      if (user && user.uid) {
        loadWatchlist();
        loadDiscoveredFeed();
      } else {
        (setWatchlist([]), setDiscoveredFeed([]));
      }
    }, [user]),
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
          // ai_apply_users, not users: `users/{uid}` is a collection shared
          // with another product on this same Firebase project and is
          // publicly readable by any authenticated user of that project
          // (see dashboard/firestore.rules) -- this app's data must live in
          // its own owner-only collection instead. One-time fallback below
          // migrates anyone whose data still only exists under the old,
          // exposed collection (from before this fix) into the correct one;
          // once ai_apply_users has data for a uid, this branch never runs
          // for them again.
          let W = await loadFromCloud(firebaseConfig, "ai_apply_users", user.uid);
          if (!W) {
            const legacy = await loadFromCloud(firebaseConfig, "users", user.uid);
            if (legacy) {
              W = legacy;
              saveToCloud(firebaseConfig, "ai_apply_users", user.uid, legacy).catch((err) =>
                console.warn("[Firebase] Legacy-collection migration save failed: ", err),
              );
            }
          }
          // Decrypt atsAccountPassword/apiKey back to plaintext right here,
          // at the load boundary -- everything downstream of this point
          // (React state, localStorage, the extension sync, ProfileEditor,
          // automation_engine.py) keeps working with plaintext exactly as
          // before, completely unchanged.
          if (W) {
            try {
              W = await transformSensitiveFields(firebaseConfig, W, "/api/vault/decrypt");
            } catch (decErr) {
              console.warn("[Firebase] Vault decrypt failed, using cloud values as-is: ", decErr);
            }
          }
          W &&
            (console.log("[Firebase] Successfully retrieved cloud data."),
            W.profiles && Array.isArray(W.profiles) && setProfiles(W.profiles),
            W.activeProfileId && setActiveProfileId(W.activeProfileId),
            W.applications &&
              Array.isArray(W.applications) &&
              setApplications(W.applications),
            W.autoApplyQueue &&
              Array.isArray(W.autoApplyQueue) &&
              setAutoApplyQueue(W.autoApplyQueue),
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
          const plaintextPayload = {
            profiles: profiles,
            activeProfileId: activeProfileId,
            applications: applications,
            autoApplyQueue: autoApplyQueue,
            apiKey: apiKey,
          };
          // Encrypt atsAccountPassword/apiKey right before they leave the
          // browser -- if this fails (backend unreachable, token expired),
          // do NOT fall back to writing plaintext; skip this save cycle and
          // let the next debounce pick it up instead.
          const encryptedPayload = await transformSensitiveFields(
            firebaseConfig,
            plaintextPayload,
            "/api/vault/encrypt",
          );
          (await saveToCloud(firebaseConfig, "ai_apply_users", user.uid, encryptedPayload),
            console.log("[Firebase Cloud Sync] Auto-saved changes."));
        } catch (W) {
          console.warn("[Firebase] Save failed: ", W);
        } finally {
          setCloudSyncing(!1);
        }
      }, 1500);
      return () => clearTimeout(D);
    }, [profiles, activeProfileId, applications, autoApplyQueue, apiKey, firebaseConfig, user]),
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
      (activeTab === "job-board" || activeTab === "overview") && jobResults.length === 0 && searchJobs();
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
    buildResumeHtmlString = (profile) => {
      const skillsList = getSkillsList(profile?.skills);
      const name = profile?.personal?.name || "Candidate Name";
      const email = profile?.personal?.email || "";
      const phone = profile?.personal?.phone || "";
      const location = profile?.personal?.location || "";
      const linkedin = profile?.personal?.linkedin || "";
      const github = profile?.personal?.github || "";

      const summaryHtml = profile?.summary ? `
        <div style="margin-bottom: 14px;">
          <h3 style="font-size: 11px; font-weight: bold; text-transform: uppercase; border-bottom: 1px solid #9ca3af; padding-bottom: 2px; margin: 0 0 4px 0; color: #111827;">Professional Summary</h3>
          <div style="font-size: 12px; line-height: 1.4; color: #1f2937;">${safeHtml(profile.summary)}</div>
        </div>
      ` : "";

      const skillsHtml = skillsList.length > 0 ? `
        <div style="margin-bottom: 14px;">
          <h3 style="font-size: 11px; font-weight: bold; text-transform: uppercase; border-bottom: 1px solid #9ca3af; padding-bottom: 2px; margin: 0 0 4px 0; color: #111827;">Technical Skills</h3>
          <div style="font-size: 12px; line-height: 1.5; color: #1f2937; margin-top: 4px;">
            <strong>Skills: </strong>${skillsList.join(", ")}
          </div>
        </div>
      ` : "";

      const workHtml = ((profile?.work_history && profile.work_history.length > 0) || (profile?.experience && profile.experience.length > 0)) ? `
        <div style="margin-bottom: 14px;">
          <h3 style="font-size: 11px; font-weight: bold; text-transform: uppercase; border-bottom: 1px solid #9ca3af; padding-bottom: 2px; margin: 0 0 4px 0; color: #111827;">Work Experience</h3>
          ${(profile.work_history || profile.experience || []).map((w) => `
            <div style="margin-bottom: 8px; font-size: 11px;">
              <div style="font-weight: bold; display: flex; justify-content: space-between; color: #111827;">
                <span>${w.jobTitle || w.position || w.role || "Role"} — ${w.company || "Company"}</span>
                <span>${w.dates || w.duration || ""}</span>
              </div>
              <div style="margin-top: 2px; color: #374151;">${safeHtml(w.description || w.achievements)}</div>
            </div>
          `).join("")}
        </div>
      ` : "";

      const projHtml = (profile?.projects && profile.projects.length > 0) ? `
        <div style="margin-bottom: 14px;">
          <h3 style="font-size: 11px; font-weight: bold; text-transform: uppercase; border-bottom: 1px solid #9ca3af; padding-bottom: 2px; margin: 0 0 4px 0; color: #111827;">Projects</h3>
          ${profile.projects.map((p) => `
            <div style="margin-bottom: 8px; font-size: 11px;">
              <div style="font-weight: bold; display: flex; justify-content: space-between; color: #111827;">
                <span>${p.name || p.title || "Project"}</span>
                <span>${p.dates || p.date || ""}</span>
              </div>
              <div style="margin-top: 2px; color: #374151;">${safeHtml(p.description || p.achievements)}</div>
            </div>
          `).join("")}
        </div>
      ` : "";

      const eduHtml = (profile?.education && profile.education.length > 0) ? `
        <div style="margin-bottom: 14px;">
          <h3 style="font-size: 11px; font-weight: bold; text-transform: uppercase; border-bottom: 1px solid #9ca3af; padding-bottom: 2px; margin: 0 0 4px 0; color: #111827;">Education</h3>
          ${profile.education.map((e) => `
            <div style="margin-bottom: 4px; font-size: 11px; display: flex; justify-content: space-between; color: #111827;">
              <div><strong>${e.institution || e.school || "University"}</strong> — ${e.degree || e.field_of_study || ""}</div>
              <div>${e.graduationYear || e.dates || e.duration || ""}</div>
            </div>
          `).join("")}
        </div>
      ` : "";

      return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${name} - Resume</title>
  <style>
    @page { size: A4; margin: 0.4in; }
    body { font-family: 'EB Garamond', Georgia, serif; background: white; color: #111827; padding: 20px; margin: 0; }
    h1 { font-size: 22px; font-weight: bold; text-transform: uppercase; margin: 0 0 4px 0; text-align: center; }
    .header-contact { font-size: 11px; color: #374151; text-align: center; margin-bottom: 16px; }
  </style>
</head>
<body>
  <h1>${name}</h1>
  <div class="header-contact">${[email, phone, location, linkedin, github].filter(Boolean).join(" • ")}</div>
  ${summaryHtml}
  ${skillsHtml}
  ${workHtml}
  ${projHtml}
  ${eduHtml}
</body>
</html>`;
    },
    handleDownloadPdf = async () => {
      if (!activeProfile) return;
      const toastId = toast.loading("Generating resume PDF...");
      try {
        const htmlContent = buildResumeHtmlString(activeProfile);
        const res = await fetch(`${API_BASE_URL}/api/generate-resume-pdf`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            name: activeProfile?.personal?.name || "Candidate",
            htmlContent
          })
        });

        if (res.ok) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `${(activeProfile?.personal?.name || "resume").toLowerCase().replace(/\s+/g, "_")}.pdf`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          toast.dismiss(toastId);
          toast.success("Downloaded resume PDF!");
          return;
        }
      } catch (e) {
        console.warn("Backend PDF generation error:", e);
      }

      // Standalone Resume Print Fallback
      toast.dismiss(toastId);
      const htmlContent = buildResumeHtmlString(activeProfile);
      const printWindow = window.open("", "_blank");
      if (printWindow) {
        printWindow.document.write(htmlContent);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
          printWindow.print();
          printWindow.close();
        }, 500);
      } else {
        toast.error("PDF generation failed. Please allow popups or start backend.");
      }
    },
    handleParsePdfUpload = async (D) => {
      const W = D.target.files[0];
      if (!W) return;
      // API key check removed so local PyPDF2/pdfplumber fallback parser works seamlessly even without an API key
      const defaultLabel = W.name.replace(/\.(pdf|docx)$/i, "");
      // Cancelling (or clearing) this prompt must NOT abort the upload --
      // it used to (`if (!le) return`), which silently dropped the entire
      // parse with no error shown, easy to trigger by reflexively
      // dismissing a second dialog right after the "name this profile" one.
      // The label is cosmetic (a version name the user can rename later via
      // "Rename Version"), so fall back to the filename instead of treating
      // "no label" as "cancel the upload".
      const promptResult = prompt(
        "Enter a label for this resume version (e.g. 'Frontend Dev', 'ML Specialist'):",
        defaultLabel,
      );
      const le = promptResult && promptResult.trim() ? promptResult.trim() : defaultLabel;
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
              "X-HuggingFace-Key": hfApiKey,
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
                // Hydrate parsed personal contact details cleanly into profile
                const parsedPersonal = tt.personal || {};
                const mergedPersonal = {
                  ...mt.personal,
                  name: parsedPersonal.name || tt.name || tt.fullName || mt.personal?.name || "",
                  email: parsedPersonal.email || tt.email || mt.personal?.email || "",
                  phone: parsedPersonal.phone || tt.phone || mt.personal?.phone || "",
                  location: parsedPersonal.location || parsedPersonal.address || tt.location || tt.address || mt.personal?.location || "",
                  linkedin: parsedPersonal.linkedin || tt.linkedin || mt.personal?.linkedin || "",
                  github: parsedPersonal.github || tt.github || mt.personal?.github || "",
                  website: parsedPersonal.website || tt.website || mt.personal?.website || ""
                };

                return {
                  ...mt,
                  personal: mergedPersonal,
                  // NOT `name: mergedPersonal.name` -- mt.name is the
                  // user-chosen PROFILE nickname shown in the profile
                  // switcher dropdown (see `{D.name}` there), a completely
                  // different thing from the candidate's own name parsed
                  // from the resume (mergedPersonal.name, used everywhere
                  // else via personal.name). Overwriting it here silently
                  // destroyed the nickname on every resume upload -- e.g. a
                  // profile named "Backend Track" would relabel itself to
                  // the candidate's own name after the first upload, and
                  // every profile for the same candidate would collapse to
                  // an identical, indistinguishable dropdown label.
                  email: mergedPersonal.email,
                  phone: mergedPersonal.phone,
                  location: mergedPersonal.location,
                  linkedin: mergedPersonal.linkedin,
                  github: mergedPersonal.github,
                  website: mergedPersonal.website,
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
          toast.error("Error parsing resume: " + (ot.message || "Failed to process PDF file. Check backend connection."));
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
              "X-HuggingFace-Key": hfApiKey,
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
    handleVerifyHfApiKey = async () => {
      if (!hfApiKey) return;
      setVerifyingHfKey(true);
      setHfKeyVerified(false);

      const candidateUrls = [
        "http://localhost:5005",
        "http://localhost:5000",
        "https://ai-apply-backend-6qcy7wtvma-uc.a.run.app"
      ];

      let verified = false;
      let lastErrorMessage = "";

      const cleanKey = hfApiKey.trim();

      for (const baseUrl of candidateUrls) {
        try {
          const resp = await fetch(`${baseUrl}/api/huggingface/test-connection`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-HuggingFace-Key": cleanKey,
            },
            body: JSON.stringify({ prompt: "Hello HuggingFace" }),
          });
          const resData = await resp.json().catch(() => ({}));
          if (resp.ok && resData.success) {
            setHfKeyVerified(true);
            toast.success(resData.message || "Hugging Face API Token verified successfully!");
            verified = true;
            break;
          } else if (resData.error) {
            lastErrorMessage = resData.error;
            break;
          }
        } catch (e) {
          // Continue to next backend candidate URL
        }
      }

      if (!verified && !lastErrorMessage) {
        try {
          const hfRes = await fetch("https://huggingface.co/api/whoami-v2", {
            headers: { Authorization: `Bearer ${cleanKey}` }
          });
          if (hfRes.ok) {
            const hfUser = await hfRes.json().catch(() => ({}));
            const name = hfUser.name || "User";
            setHfKeyVerified(true);
            toast.success(`Connected directly to Hugging Face as ${name}!`);
            verified = true;
          } else if (hfRes.status === 401 || hfRes.status === 403) {
            lastErrorMessage = "Invalid Hugging Face Token. Check your token at huggingface.co/settings/tokens";
          }
        } catch (clientErr) {
          lastErrorMessage = "Network error connecting to Hugging Face API.";
        }
      }

      if (!verified) {
        toast.error(lastErrorMessage || "Hugging Face API Token verification failed.");
      }

      setVerifyingHfKey(false);
    },
    handleGenerateCoverLetter = async () => {
      if (!isAiKeyConfigured()) {
        setCoverLetterError(`Please configure your ${getActiveAiKeyName()} in Settings first.`);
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
              "X-HuggingFace-Key": hfApiKey,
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
      if (!isAiKeyConfigured()) {
        toast.error(`Please configure your ${getActiveAiKeyName()} in Settings first.`);
        return;
      }
      if (!jobDescription) {
        alert("Please paste the target Job Description.");
        return;
      }
      (setScoringAts(!0), setAtsScoreResult(null), setAddedAtsKeywords([]));
      try {
        const D = await fetch(`${API_BASE_URL}/api/ats-score`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Gemini-Key": apiKey,
              "X-HuggingFace-Key": hfApiKey,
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
    handleAddMissingKeywordToSkills = (D) => {
      const W = (activeProfile.skills || []).some(
        (le) => le.trim().toLowerCase() === D.trim().toLowerCase(),
      );
      if (W) {
        setAddedAtsKeywords((le) => (le.includes(D) ? le : [...le, D]));
        return;
      }
      setProfiles((le) =>
        le.map((Se) => {
          if (Se.id !== activeProfileId) return Se;
          const Ce = Se.resumes || [
              {
                id: "default_resume",
                name: "Primary Resume",
                summary: Se.summary || "",
                skills: Se.skills || [],
                work_history: Se.work_history || [],
                education: Se.education || [],
                projects: Se.projects || [],
              },
            ],
            it = Se.activeResumeId || "default_resume",
            ot = Ce.map((hn) =>
              hn.id === it ? { ...hn, skills: [...(hn.skills || []), D] } : hn,
            ),
            tt = ot.find((hn) => hn.id === it);
          return {
            ...Se,
            resumes: ot,
            skills: (tt == null ? void 0 : tt.skills) || [
              ...(Se.skills || []),
              D,
            ],
          };
        }),
      );
      setAddedAtsKeywords((le) => (le.includes(D) ? le : [...le, D]));
      toast.success(`Added "${D}" to your Skills.`);
    },
    handleCompileCareerTemplate = async () => {
      if (!isAiKeyConfigured()) {
        toast.error(`Please configure your ${getActiveAiKeyName()} in Settings first.`);
        return;
      }
      (setCompilingTemplate(!0), setTemplateOutput(""));
      try {
        const D = await fetch(`${API_BASE_URL}/api/career-write`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Gemini-Key": apiKey,
              "X-HuggingFace-Key": hfApiKey,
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
      if (!isAiKeyConfigured()) {
        toast.error(`Please configure your ${getActiveAiKeyName()} in Settings first.`);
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
        setLatexAtsScore(null),
        setTailorReview(null));
      try {
        const D = await fetch(`${API_BASE_URL}/api/generate-latex-resume`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Gemini-Key": apiKey,
              "X-HuggingFace-Key": hfApiKey,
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
          setLatexAtsScore(W.atsScore || null));
        if (W.tailoredResumeData) {
          const le = {
              summary: activeProfile.summary || "",
              skills: activeProfile.skills || [],
              work_history: activeProfile.work_history || [],
              education: activeProfile.education || [],
              projects: activeProfile.projects || [],
            },
            Se = computeTailorChanges(le, W.tailoredResumeData);
          Se.length > 0
            ? setTailorReview({
                baseData: le,
                changes: Se,
                jdKeywords: W.jdKeywords || [],
              })
            : toast.info(
                "AI tailoring returned no content changes to your resume data.",
              );
        }
      } catch (D) {
        alert("LaTeX Resume Studio Error: " + D.message);
      } finally {
        setGeneratingLatexResume(!1);
      }
    },
    toggleTailorChange = (D) => {
      setTailorReview((W) =>
        W
          ? {
              ...W,
              changes: W.changes.map((le) =>
                le.id === D ? { ...le, accepted: !le.accepted } : le,
              ),
            }
          : W,
      );
    },
    setAllTailorChanges = (D) => {
      setTailorReview((W) =>
        W
          ? {
              ...W,
              changes: W.changes.map((le) => ({ ...le, accepted: D })),
            }
          : W,
      );
    },
    handleApplyTailorChanges = () => {
      if (!tailorReview) return;
      const D = tailorReview.changes.filter((tt) => tt.accepted);
      if (D.length === 0) {
        alert("No changes are accepted. Toggle at least one change on, or discard the review.");
        return;
      }
      const W = applyTailorChanges(tailorReview.baseData, tailorReview.changes),
        le = {
          id: Date.now().toString(),
          name: `Tailored — ${jobCompany || jobTitle || "Job"}`,
          summary: W.summary || "",
          skills: W.skills || [],
          work_history: W.work_history || [],
          education: W.education || [],
          projects: W.projects || [],
        };
      setProfiles((tt) =>
        tt.map((hn) => {
          if (hn.id === activeProfileId) {
            const Jt = hn.resumes || [
              {
                id: "default_resume",
                name: "Primary Resume",
                summary: hn.summary || "",
                skills: hn.skills || [],
                work_history: hn.work_history || [],
                education: hn.education || [],
                projects: hn.projects || [],
              },
            ];
            return {
              ...hn,
              activeResumeId: le.id,
              summary: le.summary,
              skills: le.skills,
              work_history: le.work_history,
              education: le.education,
              projects: le.projects,
              resumes: [...Jt, le],
            };
          }
          return hn;
        }),
      );
      setLatexResumeCode(
        buildLatexResumeSource({
          personal: activeProfile.personal,
          ...W,
        }),
      );
      setTailorReview(null);
      triggerSyncToast();
      toast.success(
        `Applied ${D.length} change${D.length === 1 ? "" : "s"} as new resume version "${le.name}". Your original version is untouched.`,
      );
    },
    handleGenerateOutreach = async () => {
      if (!isAiKeyConfigured()) {
        toast.error(`Please configure your ${getActiveAiKeyName()} in Settings first.`);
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
              "X-HuggingFace-Key": hfApiKey,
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
      if (!isAiKeyConfigured()) {
        toast.error(`Please configure your ${getActiveAiKeyName()} in Settings first.`);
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
              "X-HuggingFace-Key": hfApiKey,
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
        (D.lang = "en-US"),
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
        (voiceRecognitionRef.lang = "en-US"),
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
      if (!isAiKeyConfigured()) {
        toast.error(`Please configure your ${getActiveAiKeyName()} in Settings first.`);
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
              "X-HuggingFace-Key": hfApiKey,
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
              "X-HuggingFace-Key": hfApiKey,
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
              "X-HuggingFace-Key": hfApiKey,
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
      if (!isAiKeyConfigured()) {
        toast.error(`Please configure your ${getActiveAiKeyName()} in Settings first.`);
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
              "X-HuggingFace-Key": hfApiKey,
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
    loadWatchlist = async () => {
      if (!user || !user.uid) return;
      try {
        const D = await authedFetch(
          firebaseConfig,
          `${API_BASE_URL}/api/job-watchlist?userId=${encodeURIComponent(user.uid)}`,
        );
        if (D.ok) setWatchlist(await D.json());
      } catch (D) {
        console.warn("Failed to load watchlist:", D);
      }
    },
    loadDiscoveredFeed = async () => {
      if (!user || !user.uid) return;
      setLoadingFeed(!0);
      try {
        const D = await authedFetch(
          firebaseConfig,
          `${API_BASE_URL}/api/discover-jobs/feed?userId=${encodeURIComponent(user.uid)}&limit=100`,
        );
        if (D.ok) setDiscoveredFeed(await D.json());
      } catch (D) {
        console.warn("Failed to load discovered jobs feed:", D);
      } finally {
        setLoadingFeed(!1);
      }
    },
    handleAddToWatchlist = async () => {
      if (!user || !user.uid) {
        alert("Please sign in to use the watched-companies job feed.");
        return;
      }
      const D = watchlistInput.trim();
      if (!D) return;
      setAddingToWatchlist(!0);
      try {
        const W = await authedFetch(firebaseConfig, `${API_BASE_URL}/api/job-watchlist/add`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: user.uid, companyInput: D }),
        });
        const le = await W.json();
        if (!W.ok) {
          alert(le.error || "Couldn't add that company.");
          return;
        }
        (setWatchlist(le.watchlist), setWatchlistInput(""));
        toast.success(
          `Watching ${le.resolved.companyName} (${le.resolved.atsType}, ${le.resolved.jobCount} current openings).`,
        );
      } catch (D) {
        alert("Failed to add company: " + D.message);
      } finally {
        setAddingToWatchlist(!1);
      }
    },
    handleRemoveFromWatchlist = async (D) => {
      if (!user || !user.uid) return;
      try {
        const W = await authedFetch(
          firebaseConfig,
          `${API_BASE_URL}/api/job-watchlist/${D}?userId=${encodeURIComponent(user.uid)}`,
          { method: "DELETE" },
        );
        if (W.ok) setWatchlist(await W.json());
      } catch (D) {
        alert("Failed to remove company: " + D.message);
      }
    },
    handleCheckNow = async () => {
      if (!user || !user.uid) return;
      setCheckingNow(!0);
      try {
        const D = await authedFetch(firebaseConfig, `${API_BASE_URL}/api/discover-jobs/run-for-user`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: user.uid }),
        });
        const W = await D.json();
        if (!D.ok) {
          alert(W.error || "Check failed.");
          return;
        }
        await loadDiscoveredFeed();
        toast.success(
          W.newJobsFound > 0
            ? `Found ${W.newJobsFound} new job${W.newJobsFound === 1 ? "" : "s"} across ${W.companiesChecked} watched compan${W.companiesChecked === 1 ? "y" : "ies"}.`
            : `No new postings since last check (${W.companiesChecked} companies watched).`,
        );
      } catch (D) {
        alert("Check failed: " + D.message);
      } finally {
        setCheckingNow(!1);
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
    // Shared by the initial call, CompleteProfileModal's retry, and the
    // live-apply page's completion handler -- same reasoning as
    // processAutoApplyResult above -- this flow updates different state
    // (applications/autoApplyStatus, not autoApplyQueue), so it's a
    // separate helper rather than reusing that one.
    processAutoApply2Result = (D, profileForRequest, le) => {
      setAutoApplyLogs((Se) => [...Se, ...(le.logs || [])]);

      if (le.unfilled_required_fields && le.unfilled_required_fields.length > 0) {
        return le;
      }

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
        : setAutoApplyStatus("error");
      return le;
    },
    // Same reasoning as pollAutoApplyExecution above: goes through
    // /api/auto-apply/start + polling instead of the old blocking
    // /api/auto-apply/submit, so this pipeline never spawns the fragile
    // Windows desktop console subprocess either.
    runAutoApply2Submit = async (D, profileForRequest) => {
      const le = await pollAutoApplyExecution({
        resumeData: profileForRequest,
        resumePdfBase64: activeResumePdfBase64,
        jobUrl: D.url,
        mode: automationMode,
        watchLive: false,
        resumeOptimizationLevel: profileForRequest?.applicationDefaults?.resumeOptimizationLevel,
      });
      if (le.__pollFailed) throw new Error(le.error);
      return processAutoApply2Result(D, profileForRequest, le);
    },
    handleAutoApply = async (D) => {
      if (!isAiKeyConfigured()) {
        toast.error(`Please configure your ${getActiveAiKeyName()} in Settings first.`);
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
        const le = await runAutoApply2Submit(D, activeProfile);
        if (le.unfilled_required_fields && le.unfilled_required_fields.length > 0) {
          setCompleteProfileRequest({
            fields: le.unfilled_required_fields,
            companyName: D.company,
            retry: (updatedProfile) => runAutoApply2Submit(D, updatedProfile),
          });
        }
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
      if (!isAiKeyConfigured()) {
        toast.error(`Please configure your ${getActiveAiKeyName()} in Settings first.`);
        return;
      }
      (setFollowUpTargetApp(D), setGeneratingFollowUp(!0), setFollowUpText(""));
      try {
        const W = await fetch(`${API_BASE_URL}/api/career-write`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Gemini-Key": apiKey,
              "X-HuggingFace-Key": hfApiKey,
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
  return (
    <>
    <Toaster richColors position="bottom-right" theme={theme} />
    {view === "landing" ? <LandingPage navigateToRoute={navigateToRoute} /> : firebaseConfig && !user && !skipAuth ? (
    authLoading ? (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background:
            "radial-gradient(circle at top left, #1e1b4b 0%, #09090b 100%)",
          color: "#e4e4e7",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div
          className="pulse-primary"
          style={{
            color: "var(--primary)",
            marginBottom: "16px",
          }}
        >
          <IconSparkles size={48} />
        </div>
        <p
          style={{
            fontSize: "14px",
            color: "#a1a1aa",
            fontWeight: "500",
          }}
        >
          {"Initializing Secure Session..."}
        </p>
      </div>
    ) : (
      <AuthPage
        firebaseConfig={firebaseConfig}
        onLoginSuccess={(D) => {
          (setUser(D), setSkipAuth(!1));
        }}
        onSkipAuth={() => {
          setSkipAuth(!0);
        }}
      />
    )
  ) : (
    <div className="app-container">
      <div className="topnav">
        <div
          className="logo-container"
          style={{ cursor: "pointer", flexShrink: 0 }}
          onClick={() => setView("landing")}
        >
          <IconSparkles className="pulse-primary" style={{ color: "var(--primary)" }} />
          <div className="logo-text">{"AI-Apply Pro"}</div>
        </div>
        <button
          onClick={(e) => { e.stopPropagation(); setAssistantPanelOpen((v) => !v); }}
          className="btn btn-secondary"
          style={{ padding: "7px", display: "flex", marginLeft: "12px" }}
          title={assistantPanelOpen ? "Collapse assistant" : "Open assistant"}
        >
          <IconPanelLeft size={16} />
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: "2px", flex: 1, marginLeft: "24px" }}>
          <button className={`nav-item-h ${activeTab === "overview" ? "active" : ""}`} onClick={() => navigateToRoute("/dashboard")}>
            {"Dashboard"}
          </button>
          <button className={`nav-item-h ${activeTab === "job-board" ? "active" : ""}`} onClick={() => navigateToRoute("/jobs")}>
            {"Auto Apply"}
          </button>
          <button className={`nav-item-h ${activeTab === "profile" ? "active" : ""}`} onClick={() => navigateToRoute("/profile")}>
            {"Profile"}
          </button>
          <button className={`nav-item-h ${activeTab === "tracker" ? "active" : ""}`} onClick={() => navigateToRoute("/tracker")}>
            {"Tracker"}
          </button>
          <div style={{ position: "relative" }}>
            <button
              className={`nav-item-h ${["tailoring-workspace", "recruiter", "mock-coach", "career-templates"].includes(activeTab) ? "active" : ""}`}
              onClick={() => setShowMoreNavMenu((v) => !v)}
              style={{ display: "flex", alignItems: "center", gap: "4px" }}
            >
              {"More"}
              <IconChevronDown size={14} />
            </button>
            {showMoreNavMenu && (
              <>
                <div style={{ position: "fixed", inset: 0, zIndex: 199 }} onClick={() => setShowMoreNavMenu(false)} />
                <div
                  className="glass-panel"
                  style={{
                    position: "absolute", top: "calc(100% + 6px)", left: 0, minWidth: "220px",
                    padding: "6px", zIndex: 200, display: "flex", flexDirection: "column", gap: "2px",
                  }}
                >
                  {[
                    { path: "/tailor", label: "Tailoring Workspace", icon: <IconSparkles size={16} style={{ color: "var(--primary)" }} /> },
                    { path: "/recruiter", label: "Recruiter Workspace", icon: <IconUserCheck size={16} style={{ color: "#a855f7" }} /> },
                    { path: "/interview", label: "Mock Interview", icon: <IconMessageSquare size={16} /> },
                    { path: "/templates", label: "Career Templates", icon: <IconBookOpen size={16} /> },
                  ].map((item) => (
                    <button
                      key={item.path}
                      onClick={() => { navigateToRoute(item.path); setShowMoreNavMenu(false); }}
                      className="nav-item-h"
                      style={{ display: "flex", alignItems: "center", gap: "8px", width: "100%", textAlign: "left", justifyContent: "flex-start" }}
                    >
                      {item.icon}
                      {item.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px", flexShrink: 0 }}>
          <button
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="btn btn-secondary"
            style={{ padding: "7px", display: "flex" }}
            title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          >
            {theme === "dark" ? <IconSun size={14} style={{ color: "#ffd000" }} /> : <IconMoon size={14} style={{ color: "#7c3aed" }} />}
          </button>
          {firebaseConfig && (
            user ? (
              <button
                onClick={async () => { (await signOutUser(firebaseConfig), setUser(null)); }}
                className="btn btn-secondary"
                style={{ fontSize: "11px", padding: "6px 10px", display: "flex", alignItems: "center", gap: "6px" }}
                title={user.email}
              >
                <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "var(--success)" }} />
                {"Synced"}
              </button>
            ) : (
              <button onClick={() => setSkipAuth(!1)} className="btn btn-secondary" style={{ fontSize: "11px", padding: "6px 10px" }}>
                {"Sign In"}
              </button>
            )
          )}
          <button className={`nav-item-h ${activeTab === "settings" ? "active" : ""}`} onClick={() => navigateToRoute("/settings")} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <IconSettings size={16} />
            {"Settings"}
          </button>
        </div>
      </div>
      <AssistantPanel
        apiBaseUrl={API_BASE_URL}
        apiKey={apiKey}
        activeTab={activeTab}
        autoApplyQueue={autoApplyQueue}
        setAutoApplyQueue={setAutoApplyQueue}
        applications={applications}
        setApplications={setApplications}
        activeProfile={activeProfile}
        onSetApplicationDefaults={setApplicationDefaultsDirect}
        onNavigate={navigateToTab}
        onApplyToJob={handleTriggerAutoApply}
        open={assistantPanelOpen}
        setOpen={setAssistantPanelOpen}
      />
      <div
        className="main-content"
        style={{ marginLeft: `${assistantPanelOpen ? 360 : 40}px`, marginTop: "60px" }}
      >
        {showSyncToast && (
          <div className="alert alert-success">
            <IconCheck size={18} />
            {"Changes saved and synced to Chrome Extension."}
          </div>
        )}
        <div
          className="glass-panel"
          style={{
            padding: "16px 24px",
            marginBottom: "24px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            background:
              "linear-gradient(90deg, rgba(79, 70, 229, 0.08) 0%, rgba(56, 189, 248, 0.03) 100%)",
            border: "1px solid rgba(79, 70, 229, 0.2)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "16px",
            }}
          >
            <div
              style={{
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
              }}
            >
              {"🎯"}
            </div>
            <div>
              <div
                style={{
                  fontSize: "12px",
                  textTransform: "uppercase",
                  tracking: "0.05em",
                  color: "var(--primary)",
                  fontWeight: "bold",
                }}
              >
                {"Active Job Application Target"}
              </div>
              <h2
                style={{
                  margin: 0,
                  fontSize: "18px",
                  fontWeight: "800",
                  color: "var(--text-main)",
                }}
              >
                {jobTitle}{" "}
                <span
                  style={{
                    fontWeight: "normal",
                    color: "var(--text-muted)",
                  }}
                >
                  {"at"}
                </span>{" "}
                {jobCompany}
              </h2>
            </div>
          </div>
          <div
            style={{
              display: "flex",
              gap: "12px",
              alignItems: "center",
            }}
          >
            {jobDescription ? (
              <span
                style={{
                  fontSize: "11px",
                  color: "var(--success)",
                  background: "rgba(16,185,129,0.1)",
                  padding: "4px 10px",
                  borderRadius: "20px",
                  fontWeight: "bold",
                  border: "1px solid rgba(16,185,129,0.2)",
                }}
              >
                {"✔ Job description configured"}
              </span>
            ) : (
              <span
                style={{
                  fontSize: "11px",
                  color: "var(--error)",
                  background: "rgba(239,68,68,0.1)",
                  padding: "4px 10px",
                  borderRadius: "20px",
                  fontWeight: "bold",
                  border: "1px solid rgba(239,68,68,0.2)",
                }}
              >
                {"⚠ Missing job description"}
              </span>
            )}
            <button
              onClick={() => setShowJobContextEditor(!showJobContextEditor)}
              className="btn btn-secondary"
              style={{
                fontSize: "12px",
                padding: "8px 16px",
                display: "flex",
                gap: "6px",
                alignItems: "center",
              }}
            >
              {"💼 "}
              {showJobContextEditor
                ? "Close Context Editor"
                : "Edit Job Requirements"}
            </button>
          </div>
        </div>
        {showJobContextEditor && (
          <div
            className="glass-panel"
            style={{
              padding: "24px",
              marginBottom: "24px",
              border: "1px solid var(--border-color)",
              animation: "slideDown 0.2s ease-out",
            }}
          >
            <h3
              style={{
                margin: "0 0 16px 0",
                fontSize: "15px",
                fontWeight: "700",
              }}
            >
              {"Modify Active Job Specifications"}
            </h3>
            <div
              className="grid-container"
              style={{
                gridTemplateColumns: "1fr 1fr",
                gap: "16px",
                marginBottom: "16px",
              }}
            >
              <div className="form-group">
                <label className="form-label">{"Job Title / Role"}</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Generative AI Engineer"
                  value={jobTitle}
                  onChange={(D) => setJobTitle(D.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">{"Target Company"}</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Markel Group"
                  value={jobCompany}
                  onChange={(D) => setJobCompany(D.target.value)}
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">
                {"Complete Job Description (JD)"}
              </label>
              <textarea
                className="form-control textarea-control"
                placeholder="Paste the target job description requirements here..."
                style={{
                  minHeight: "140px",
                }}
                value={jobDescription}
                onChange={(D) => setJobDescription(D.target.value)}
              />
            </div>
          </div>
        )}
        {activeTab === "overview" && (
          <OverviewTab
            apiKey={apiKey}
            applications={applications}
            applicationsFilterTab={applicationsFilterTab}
            autoApplyQueue={autoApplyQueue}
            buildQueueItemFromBoardJob={buildQueueItemFromBoardJob}
            exportApplicationsCsv={exportApplicationsCsv}
            handleApproveAllNeedsYou={handleApproveAllNeedsYou}
            handleTriggerAutoApply={handleTriggerAutoApply}
            jobResults={jobResults}
            navigateToRoute={navigateToRoute}
            searchingJobs={searchingJobs}
            setApplicationsFilterTab={setApplicationsFilterTab}
            setAutoApplyQueue={setAutoApplyQueue}
            setReviewingApplication={setReviewingApplication}
            setShowAddApplicationModal={setShowAddApplicationModal}
            setViewingProofScreenshot={setViewingProofScreenshot}
            startLiveApply={startLiveApply}
            startLiveApplyBoard={startLiveApplyBoard}
            submittingAutoApplyId={submittingAutoApplyId}
          />
        )}
        {activeTab === "profile" && (
          <ProfileTab
            activeProfile={activeProfile}
            activeProfileId={activeProfileId}
            activeProfileResumes={activeProfileResumes}
            activeResumeId={activeResumeId}
            apiKey={apiKey}
            deleteResumeVersion={deleteResumeVersion}
            handleCreateProfile={handleCreateProfile}
            handleDeleteProfile={handleDeleteProfile}
            handleEnhanceSection={handleEnhanceSection}
            handleParsePdfUpload={handleParsePdfUpload}
            handleRenameProfile={handleRenameProfile}
            jobDescription={jobDescription}
            parsingResume={parsingResume}
            profilePageSubTab={profilePageSubTab}
            profiles={profiles}
            setActiveProfileId={setActiveProfileId}
            setJobDescription={setJobDescription}
            setProfilePageSubTab={setProfilePageSubTab}
            setProfiles={setProfiles}
            switchResumeVersion={switchResumeVersion}
            triggerSyncToast={triggerSyncToast}
          />
        )}
        {activeTab === "job-board" && (
          <JobBoardTab
            activeProfile={activeProfile}
            addingToWatchlist={addingToWatchlist}
            autoApplyDailyCap={autoApplyDailyCap}
            autoApplyLanes={autoApplyLanes}
            autoApplyLogs={autoApplyLogs}
            autoApplyRunning={autoApplyRunning}
            autoApplyStatus={autoApplyStatus}
            autoApplyUsageToday={autoApplyUsageToday}
            autoApplyingJobId={autoApplyingJobId}
            checkingNow={checkingNow}
            discoveredFeed={discoveredFeed}
            expandedJobGroupKeys={expandedJobGroupKeys}
            handleAddToWatchlist={handleAddToWatchlist}
            handleCheckNow={handleCheckNow}
            handleRemoveFromWatchlist={handleRemoveFromWatchlist}
            jobResults={jobResults}
            jobSearchQuery={jobSearchQuery}
            loadingFeed={loadingFeed}
            personalizedSearch={personalizedSearch}
            runLaneNow={runLaneNow}
            searchJobs={searchJobs}
            searchingJobs={searchingJobs}
            setAutoApplyDailyCap={setAutoApplyDailyCap}
            setAutoApplyLanes={setAutoApplyLanes}
            setAutoApplyQueue={setAutoApplyQueue}
            setAutoApplyingJobId={setAutoApplyingJobId}
            setExpandedJobGroupKeys={setExpandedJobGroupKeys}
            setJobSearchQuery={setJobSearchQuery}
            setPersonalizedSearch={setPersonalizedSearch}
            setShowAddLaneModal={setShowAddLaneModal}
            setWatchlistInput={setWatchlistInput}
            startLiveApplyBoard={startLiveApplyBoard}
            user={user}
            watchlist={watchlist}
            watchlistInput={watchlistInput}
          />
        )}
        {activeTab === "tailoring-workspace" && (
          <TailoringWorkspaceTab
            activeProfile={activeProfile}
            activeProfileId={activeProfileId}
            analyzingAts={analyzingAts}
            atsScoreData={atsScoreData}
            autoApplyLogs={autoApplyLogs}
            autoApplyMode={autoApplyMode}
            autoApplyQueue={autoApplyQueue}
            handleAnalyzeAtsScore={handleAnalyzeAtsScore}
            handleDownloadPdf={handleDownloadPdf}
            handleEnhanceSection={handleEnhanceSection}
            handleGenerateTailoredResume={handleGenerateTailoredResume}
            handleParsePdfUpload={handleParsePdfUpload}
            parsingResume={parsingResume}
            profiles={profiles}
            setActiveProfileId={setActiveProfileId}
            setAutoApplyMode={setAutoApplyMode}
            setAutoApplyQueue={setAutoApplyQueue}
            setProfiles={setProfiles}
            setReviewingApplication={setReviewingApplication}
            setShowExtensionModal={setShowExtensionModal}
            setShowLatexSource={setShowLatexSource}
            setTailoringWorkspaceMode={setTailoringWorkspaceMode}
            setTargetJdText={setTargetJdText}
            setViewingProofScreenshot={setViewingProofScreenshot}
            setWatchLiveWindow={setWatchLiveWindow}
            showLatexSource={showLatexSource}
            tailoringResume={tailoringResume}
            tailoringWorkspaceMode={tailoringWorkspaceMode}
            targetJdText={targetJdText}
            triggerSyncToast={triggerSyncToast}
            watchLiveWindow={watchLiveWindow}
          />
        )}
{activeTab === "recruiter" && <RecruiterWorkspace apiKey={apiKey} />}
        {activeTab === "tracker" && (
          <TrackerInbox
            apiBaseUrl={API_BASE_URL}
            user={user}
            activeProfile={activeProfile}
            applications={applications}
            setApplications={setApplications}
            onAddApplication={() => setShowAddApplicationModal(true)}
            onExportCsv={exportApplicationsCsv}
          />
        )}
        {activeTab === "career-templates" && (
          <CareerTemplatesTab
            compilingTemplate={compilingTemplate}
            copied={copied}
            copyToClipboard={copyToClipboard}
            handleCompileCareerTemplate={handleCompileCareerTemplate}
            setTemplateExtraContext={setTemplateExtraContext}
            setTemplateType={setTemplateType}
            templateExtraContext={templateExtraContext}
            templateOutput={templateOutput}
            templateType={templateType}
          />
        )}
        {activeTab === "mock-coach" && (
          <MockCoachTab
            aiSpeechText={aiSpeechText}
            answerGrade={answerGrade}
            endVoiceSession={endVoiceSession}
            generatingMockQuestions={generatingMockQuestions}
            gradingAnswer={gradingAnswer}
            handleGenerateMockQuestions={handleGenerateMockQuestions}
            handleGradeWrittenAnswer={handleGradeWrittenAnswer}
            handleToggleMicRecording={handleToggleMicRecording}
            interviewDifficulty={interviewDifficulty}
            interviewRole={interviewRole}
            interviewType={interviewType}
            jobCompany={jobCompany}
            jobDescription={jobDescription}
            jobTitle={jobTitle}
            mockQuestions={mockQuestions}
            recordingAnswer={recordingAnswer}
            selectedQuestionIndex={selectedQuestionIndex}
            setAnswerGrade={setAnswerGrade}
            setInterviewDifficulty={setInterviewDifficulty}
            setInterviewRole={setInterviewRole}
            setInterviewType={setInterviewType}
            setSelectedQuestionIndex={setSelectedQuestionIndex}
            setShowJobContextEditor={setShowJobContextEditor}
            setVoiceMode={setVoiceMode}
            setVoiceRoomStage={setVoiceRoomStage}
            setWrittenAnswer={setWrittenAnswer}
            startVoiceInterview={startVoiceInterview}
            stopVoiceListening={stopVoiceListening}
            submitVoiceAnswer={submitVoiceAnswer}
            voiceFinalFeedback={voiceFinalFeedback}
            voiceMode={voiceMode}
            voiceRoomStage={voiceRoomStage}
            voiceRoomState={voiceRoomState}
            voiceTranscript={voiceTranscript}
            voiceTurnNumber={voiceTurnNumber}
            writtenAnswer={writtenAnswer}
          />
        )}
        {activeTab === "settings" && (
          <SettingsTab
            aiProvider={aiProvider}
            apiKey={apiKey}
            apiKeyVerified={apiKeyVerified}
            automationMode={automationMode}
            cloudSyncing={cloudSyncing}
            handleVerifyApiKey={handleVerifyApiKey}
            handleVerifyHfApiKey={handleVerifyHfApiKey}
            hfApiKey={hfApiKey}
            hfKeyVerified={hfKeyVerified}
            setAiProvider={setAiProvider}
            setApiKey={setApiKey}
            setApiKeyVerified={setApiKeyVerified}
            setAutomationMode={setAutomationMode}
            setHfApiKey={setHfApiKey}
            setHfKeyVerified={setHfKeyVerified}
            user={user}
            verifyingApiKey={verifyingApiKey}
            verifyingHfKey={verifyingHfKey}
          />
        )}
        {showAddApplicationModal && (
          <div
            style={{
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
            }}
          >
            <div
              className="glass-panel"
              style={{
                maxWidth: "480px",
                width: "100%",
                padding: "32px",
                background: "#090d16",
                margin: "auto",
              }}
            >
              <h3
                style={{
                  margin: "0 0 20px 0",
                  borderBottom: "1px solid var(--border-color)",
                  paddingBottom: "12px",
                }}
              >
                {"Add Tracked Application"}
              </h3>
              <div className="form-group">
                <label className="form-label">{"Company Name"}</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Google"
                  value={newAppCompany}
                  onChange={(D) => setNewAppCompany(D.target.value)}
                />
              </div>
              <div
                className="form-group"
                style={{
                  marginTop: "16px",
                }}
              >
                <label className="form-label">{"Job Title"}</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Senior Frontend Engineer"
                  value={newAppTitle}
                  onChange={(D) => setNewAppTitle(D.target.value)}
                />
              </div>
              <div
                className="grid-container"
                style={{
                  gridTemplateColumns: "1fr 1fr",
                  gap: "16px",
                  marginTop: "16px",
                }}
              >
                <div className="form-group">
                  <label className="form-label">{"Status"}</label>
                  <select
                    className="form-control"
                    value={newAppStatus}
                    onChange={(D) => setNewAppStatus(D.target.value)}
                  >
                    <option value="Applied">{"Applied"}</option>
                    <option value="Interviewing">{"Interviewing"}</option>
                    <option value="Offer">{"Offer"}</option>
                    <option value="Rejected">{"Rejected"}</option>
                    <option value="Ghosted">{"Ghosted"}</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">{"Date Applied"}</label>
                  <input
                    type="date"
                    className="form-control"
                    value={newAppDate}
                    onChange={(D) => setNewAppDate(D.target.value)}
                  />
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "12px",
                  marginTop: "32px",
                  justifyContent: "flex-end",
                }}
              >
                <button
                  onClick={() => setShowAddApplicationModal(!1)}
                  className="btn btn-secondary"
                >
                  {"Cancel"}
                </button>
                <button
                  onClick={handleSaveNewApplication}
                  className="btn btn-primary"
                >
                  {"Save Application"}
                </button>
              </div>
            </div>
          </div>
        )}
        {showAddLaneModal && (
          <div
            style={{
              position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
              background: "rgba(0,0,0,0.85)", display: "flex", alignItems: "center",
              justifyContent: "center", zIndex: 1100, padding: "20px",
            }}
          >
            <div className="glass-panel" style={{ maxWidth: "480px", width: "100%", padding: "32px", background: "#090d16", margin: "auto" }}>
              <h3 style={{ margin: "0 0 20px 0", borderBottom: "1px solid var(--border-color)", paddingBottom: "12px" }}>
                {"Add a lane for another kind of role"}
              </h3>
              <div className="form-group">
                <label className="form-label">{"Lane name"}</label>
                <input type="text" className="form-control" placeholder="e.g. Data Science roles" value={newLaneName} onChange={(e) => setNewLaneName(e.target.value)} />
              </div>
              <div className="form-group" style={{ marginTop: "16px" }}>
                <label className="form-label">{"Role / title"}</label>
                <input type="text" className="form-control" placeholder="e.g. Data Scientist" value={newLaneRole} onChange={(e) => setNewLaneRole(e.target.value)} />
              </div>
              <div className="form-group" style={{ marginTop: "16px" }}>
                <label className="form-label">{"Location"}</label>
                <input type="text" className="form-control" placeholder="e.g. Remote" value={newLaneLocation} onChange={(e) => setNewLaneLocation(e.target.value)} />
              </div>
              <div style={{ display: "flex", gap: "12px", marginTop: "32px", justifyContent: "flex-end" }}>
                <button onClick={() => setShowAddLaneModal(false)} className="btn btn-secondary">{"Cancel"}</button>
                <button
                  onClick={() => {
                    if (!newLaneName.trim()) { toast.error("Please name this lane."); return; }
                    setAutoApplyLanes((prev) => [
                      ...prev,
                      { id: `lane-${Date.now()}`, name: newLaneName.trim(), filters: { role: newLaneRole.trim(), location: newLaneLocation.trim() }, active: true },
                    ]);
                    (setNewLaneName(""), setNewLaneRole(""), setNewLaneLocation(""), setShowAddLaneModal(false));
                  }}
                  className="btn btn-primary"
                >
                  {"Save lane"}
                </button>
              </div>
            </div>
          </div>
        )}
        {followUpTargetApp && (
          <div
            style={{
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
            }}
          >
            <div
              className="glass-panel"
              style={{
                maxWidth: "600px",
                width: "100%",
                padding: "32px",
                background: "#090d16",
                margin: "auto",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  borderBottom: "1px solid var(--border-color)",
                  paddingBottom: "12px",
                  marginBottom: "20px",
                }}
              >
                <h3
                  style={{
                    margin: 0,
                  }}
                >
                  {"AI Follow-Up Generator"}
                </h3>
                <button
                  onClick={() => setFollowUpTargetApp(null)}
                  className="btn btn-secondary"
                  style={{
                    padding: "4px 10px",
                    fontSize: "11px",
                  }}
                >
                  {"Close"}
                </button>
              </div>
              {generatingFollowUp ? (
                <div
                  style={{
                    padding: "40px 0",
                    textAlign: "center",
                    color: "var(--text-muted)",
                  }}
                >
                  {"Drafting customized outreach template via Gemini..."}
                </div>
              ) : (
                <div>
                  <div
                    style={{
                      fontSize: "13px",
                      color: "var(--text-muted)",
                      marginBottom: "16px",
                    }}
                  >
                    {"Tailored message for "}
                    <strong>{followUpTargetApp.title}</strong>
                    {" at "}
                    <strong>{followUpTargetApp.company}</strong>
                    {":"}
                  </div>
                  <textarea
                    className="form-control"
                    style={{
                      minHeight: "220px",
                      fontFamily: "monospace",
                      fontSize: "13px",
                      lineHeight: "1.5",
                    }}
                    value={followUpText}
                    onChange={(D) => setFollowUpText(D.target.value)}
                  />
                  <div
                    style={{
                      display: "flex",
                      gap: "12px",
                      marginTop: "24px",
                      justifyContent: "flex-end",
                    }}
                  >
                    <button
                      onClick={() => copyToClipboard(followUpText)}
                      className="btn btn-primary"
                      style={{
                        display: "flex",
                        gap: "6px",
                        alignItems: "center",
                      }}
                    >
                      {copied ? (
                        <IconCheck size={14} />
                      ) : (
                        <IconCopy size={14} />
                      )}
                      {copied ? "Copied!" : "Copy to Clipboard"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )}
      <EnhancementModal
        isOpen={showEnhancementModal}
        onClose={() => setShowEnhancementModal(false)}
        originalText={originalEnhancementText}
        versions={enhancementVersions}
        selected={selectedEnhancement}
        onSelect={setSelectedEnhancement}
        onApply={handleApplyEnhancement}
        loading={enhancementLoading}
        sectionName={(enhancementContext && enhancementContext.sectionName) || "Section"}
      />
      {completeProfileRequest && (
        <CompleteProfileModal
          fields={completeProfileRequest.fields}
          companyName={completeProfileRequest.companyName}
          saving={completeProfileSaving}
          onSave={handleCompleteProfileSave}
          onCancel={handleCompleteProfileCancel}
        />
      )}
      {reviewingApplication && (
        <ApplicationReviewPage
          item={reviewingApplication}
          profiles={profiles}
          apiBaseUrl={API_BASE_URL}
          user={user}
          queueIndex={autoApplyQueue.findIndex((q) => q.id === reviewingApplication.id)}
          queueTotal={autoApplyQueue.length}
          onPrevInQueue={() => {
            const idx = autoApplyQueue.findIndex((q) => q.id === reviewingApplication.id);
            if (idx > 0) setReviewingApplication(autoApplyQueue[idx - 1]);
          }}
          onNextInQueue={() => {
            const idx = autoApplyQueue.findIndex((q) => q.id === reviewingApplication.id);
            if (idx < autoApplyQueue.length - 1) setReviewingApplication(autoApplyQueue[idx + 1]);
          }}
          onClose={() => setReviewingApplication(null)}
        />
      )}
      {liveApplyQueueItem && (
        <LiveApplyPage
          item={liveApplyQueueItem}
          apiBaseUrl={API_BASE_URL}
          apiKey={apiKey}
          resumeData={activeProfile}
          resumePdfBase64={activeResumePdfBase64}
          mode={autoApplyMode}
          resumeOptimizationLevel={activeProfile?.applicationDefaults?.resumeOptimizationLevel}
          queueIndex={autoApplyQueue.findIndex((q) => q.id === liveApplyQueueItem.id)}
          queueTotal={autoApplyQueue.length}
          onPrevInQueue={() => {
            const idx = autoApplyQueue.findIndex((q) => q.id === liveApplyQueueItem.id);
            if (idx > 0) setLiveApplyQueueItem(autoApplyQueue[idx - 1]);
          }}
          onNextInQueue={() => {
            const idx = autoApplyQueue.findIndex((q) => q.id === liveApplyQueueItem.id);
            if (idx < autoApplyQueue.length - 1) setLiveApplyQueueItem(autoApplyQueue[idx + 1]);
          }}
          onClose={() => setLiveApplyQueueItem(null)}
          onComplete={(data) => {
            const finished = processAutoApplyResult(liveApplyQueueItem, activeProfile, data);
            if (finished.unfilled_required_fields && finished.unfilled_required_fields.length > 0) {
              setCompleteProfileRequest({
                fields: finished.unfilled_required_fields,
                companyName: liveApplyQueueItem.company,
                retry: (updatedProfile) => runAutoApplySubmit(liveApplyQueueItem, updatedProfile),
              });
            } else if (finished.updatedItem?.status === "Submitted") {
              // Flow: tailor -> fill
              // -> submit -> land straight on the Form review page.
              setReviewingApplication(finished.updatedItem);
            }
            setLiveApplyQueueItem(null);
          }}
        />
      )}
      {view === "dashboard" && (user || skipAuth) && activeProfile && !activeProfile.applicationDefaults?.onboardingCompleted && (
        <OnboardingWizard
          profile={activeProfile}
          apiBaseUrl={API_BASE_URL}
          apiKey={apiKey}
          onComplete={(updatedProfile) => {
            setProfiles((prev) => prev.map((p) => (p.id === activeProfileId ? updatedProfile : p)));
            setAutoApplyMode(updatedProfile.applicationDefaults?.reviewBeforeSubmit === false ? "auto" : "hybrid");
            toast.success("You're all set!");
          }}
        />
      )}
      {showExtensionModal && <ExtensionInstructionsModal onClose={() => setShowExtensionModal(false)} />}
    </>
  );
}
export default App;
