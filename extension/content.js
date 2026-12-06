// EzMatch Production Auto-Apply Content Script (Universal Robust Auto-Fill Engine)
(function() {
  console.log("⚡ [EzMatch Engine] Content script active. Universal Robust Auto-Fill initialized.");

  if (window.__ezmatch_initialized) return;
  window.__ezmatch_initialized = true;

  // Lets the dashboard (running in the page's own JS world, which this
  // isolated-world content script can't touch via `window.x = ...`) detect
  // whether the extension is actually installed and active, so onboarding
  // can show real connection status instead of silently failing to autofill
  // later. The DOM is the one thing both worlds share -- an attribute plus
  // a CustomEvent covers both "dashboard already mounted and is listening"
  // and "dashboard mounts after this line runs and checks on mount."
  try {
    document.documentElement.setAttribute(
      "data-ai-apply-extension-active",
      chrome.runtime.getManifest().version,
    );
    document.dispatchEvent(new CustomEvent("ai-apply-extension-ready"));
  } catch (e) {
    // Non-fatal -- worst case, the dashboard's detection just times out and
    // shows "not detected" instead of crashing anything.
  }

  // ---------------------------------------------------------------------
  // Shadow DOM
  // ---------------------------------------------------------------------
  // document.querySelectorAll cannot see inside web components' shadow
  // roots, so forms built from them (Salesforce/LWC careers sites, design-
  // system inputs) looked empty. deepQueryAll also searches every OPEN
  // shadow root (closed ones are unreachable by design). Shadow roots are
  // re-collected at most every 300ms: scans call this many times per pass.
  let shadowRootCache = { at: 0, roots: [] };
  function openShadowRoots() {
    const now = Date.now();
    if (now - shadowRootCache.at < 300) return shadowRootCache.roots;
    const roots = [];
    const visit = (root) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (n.shadowRoot) { roots.push(n.shadowRoot); visit(n.shadowRoot); }
      }
    };
    visit(document);
    shadowRootCache = { at: now, roots };
    return roots;
  }
  function deepQueryAll(selector) {
    const out = Array.from(document.querySelectorAll(selector));
    for (const root of openShadowRoots()) out.push(...root.querySelectorAll(selector));
    return out;
  }
  // parentElement stops at a shadow root; continue from the host element so
  // label lookups can climb out of a web component into the page around it.
  function composedParent(node) {
    if (!node) return null;
    if (node.parentElement) return node.parentElement;
    const root = node.getRootNode && node.getRootNode();
    return (root && root.host) || null;
  }

  // Tracks exactly which fields OUR code actually set a value on, as opposed
  // to every input/select/textarea that merely happens to have a non-empty
  // value on the page (confirmed real: on a job-search listing page with no
  // application form present, e.g. a stale Workable job link that redirected
  // to the company's "Job Openings" search page, getAllFormFieldsSnapshot()
  // was reporting the page's own geo-detected "Location: United States"
  // filter and a WeChat share widget's hidden input as if this product had
  // filled them -- which then rendered verbatim on the real Application
  // Review page as fields "we" filled. Only elements/groups marked here are
  // eligible to appear in that snapshot.
  const EZMATCH_FILLED_ELEMENTS = new WeakSet();
  const EZMATCH_FILLED_GROUP_NAMES = new Set();
  function markFilled(el) {
    if (!el) return;
    EZMATCH_FILLED_ELEMENTS.add(el);
    if ((el.type === "radio" || el.type === "checkbox") && el.name) {
      EZMATCH_FILLED_GROUP_NAMES.add(el.type + ":" + el.name);
    }
  }

  // Master Candidate Profile Data. These are PLACEHOLDER defaults only, used
  // if no real profile ever arrives (e.g. this content script running with
  // nothing to bind to yet) -- applyRealProfile() below overwrites every
  // field once the actual candidate profile is available, which is the
  // normal path (via the extension popup or the live workspace iframe).
  let CANDIDATE_PROFILE = {
    firstName: "",
    lastName: "",
    fullName: "",
    email: "",
    phone: "",
    linkedin: "",
    github: "",
    website: "",
    location: "",
    summary: "",
    // For ATS platforms (Workday, iCIMS, UltiPro/UKG) that require creating
    // or logging into an account before the real application form appears --
    // some ask for a username distinct from email, alongside the password.
    atsAccountPassword: "",
    username: "",
    experience: [],
    education: [],
    // Kept for the AI open-ended-question answering path below: the app's
    // native profile schema (personal/summary/work_history/education), as
    // opposed to this object's own flattened shape, plus the Gemini key
    // needed to call the backend. Neither is used by the heuristic matchers.
    rawProfile: null,
    apiKey: ""
  };

  // Maps this app's real Candidate Profile schema (personal/summary/
  // work_history/education, as produced by the resume parser and profile
  // editor) onto CANDIDATE_PROFILE. This is the ONE place real profile data
  // enters the content script -- both the extension-popup flow
  // (chrome.runtime message) and the live-workspace iframe flow
  // (window.postMessage) call this, so neither path can silently keep
  // stale/hardcoded placeholder data like a previous version of this file did.
  function applyRealProfile(prof) {
    if (!prof || typeof prof !== "object") return;
    CANDIDATE_PROFILE.rawProfile = prof;
    const personal = prof.personal || {};
    if (personal.name) {
      CANDIDATE_PROFILE.fullName = personal.name;
      const parts = personal.name.trim().split(/\s+/);
      CANDIDATE_PROFILE.firstName = parts[0] || CANDIDATE_PROFILE.firstName;
      CANDIDATE_PROFILE.lastName = parts.slice(1).join(" ") || CANDIDATE_PROFILE.lastName;
    }
    CANDIDATE_PROFILE.email = personal.email || CANDIDATE_PROFILE.email;
    CANDIDATE_PROFILE.phone = personal.phone || CANDIDATE_PROFILE.phone;
    CANDIDATE_PROFILE.linkedin = personal.linkedin || CANDIDATE_PROFILE.linkedin;
    // github and website used to be conflated into one field, so a "Portfolio
    // URL" field asking for a personal site got filled with the GitHub link
    // instead -- real, wrong data on a real Lever application. Kept separate now.
    CANDIDATE_PROFILE.github = personal.github || CANDIDATE_PROFILE.github;
    CANDIDATE_PROFILE.website = personal.website || CANDIDATE_PROFILE.website;
    CANDIDATE_PROFILE.location = personal.location || CANDIDATE_PROFILE.location;
    CANDIDATE_PROFILE.username = personal.username || CANDIDATE_PROFILE.username;
    CANDIDATE_PROFILE.atsAccountPassword = (prof.applicationDefaults && prof.applicationDefaults.atsAccountPassword) || CANDIDATE_PROFILE.atsAccountPassword;

    CANDIDATE_PROFILE.resumeFile = getActiveResumeFile(prof);

    if (typeof prof.summary === "string" && prof.summary.trim()) {
      CANDIDATE_PROFILE.summary = prof.summary.trim();
    }

    if (Array.isArray(prof.work_history) && prof.work_history.length) {
      CANDIDATE_PROFILE.experience = prof.work_history.map((w) => {
        const dates = w.dates || w.duration || "";
        const [startDate, endDate] = dates.split(/\s*-\s*|\s+to\s+/i);
        return {
          company: w.company || "",
          title: w.role || w.position || "",
          startDate: (startDate || "").trim(),
          endDate: (endDate || "Present").trim(),
          achievements: Array.isArray(w.achievements) ? w.achievements : [],
        };
      });
    }

    if (Array.isArray(prof.education) && prof.education.length) {
      CANDIDATE_PROFILE.education = prof.education.map((e) => ({
        school: e.institution || e.school || "",
        degree: e.degree || "",
        field: e.field || e.major || "",
        gradYear: e.dates || e.duration || e.year || "",
      }));
    }

    // Widget is typically created before real profile data ever arrives
    // (500ms after page load vs. whenever the extension popup/workspace
    // sends it) -- refresh its header once real data is actually here,
    // rather than leaving the avatar/name permanently showing whatever was
    // true at creation time.
    refreshWidgetHeader();
  }

  // Helper: Force native property setter and dispatch comprehensive React/Vue DOM events
  function setElementValue(el, val, opts) {
    if (!el || !val) return false;
    // Location/city fields are frequently backed by an autocomplete widget
    // (Google Places-style) that listens for blur to check "did the user
    // actually pick a suggestion?" and wipes free-typed text that wasn't
    // selected from its dropdown -- confirmed on Lever's own location field,
    // which silently cleared back to empty right after being blurred.
    // Skipping the *dispatched* blur event alone isn't enough to avoid this:
    // scanAndFillAllFields() calls setElementValue (and its el.focus()) on
    // every field in DOM order in one pass, and location fields commonly sit
    // earlier in the DOM than name/email/company/etc -- so focusing any
    // later field naturally blurs this one too, via a REAL browser blur no
    // "skip the synthetic event" flag can prevent. The only reliable fix is
    // to never take focus on this element at all, so there's nothing to lose
    // later in the same pass. This trades "properly validated by their
    // widget" for "visibly filled for the human to confirm/reselect", which
    // fits the human-in-the-middle review this app is built around better
    // than an empty field that's easy to miss.
    const skipFocus = opts && opts.skipBlur;
    recordIntent(el, val, skipFocus ? "location" : "text");
    try {
      if (!skipFocus) el.focus();

      // Calling HTMLInputElement's native "value" setter with `this` bound
      // to a <select> (or vice versa) throws "Illegal invocation" -- the
      // browser enforces the setter's `this` be a genuine instance of the
      // class it belongs to. Confirmed real: every heuristic match in
      // scanAndFillAllFields that happened to land on a <select> threw here
      // instead of setting the value, since this only ever branched
      // between TEXTAREA and (implicitly) INPUT.
      const prototype = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype
        : el.tagName === "SELECT" ? window.HTMLSelectElement.prototype
        : window.HTMLInputElement.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
      if (descriptor && descriptor.set) {
        descriptor.set.call(el, val);
      } else {
        el.value = val;
      }
      // A <select> silently refuses a value that is none of its options:
      // nothing was filled, so nothing is marked or verified.
      if (el.tagName === "SELECT" && el.value !== String(val)) {
        FILL_INTENTS.delete(el);
        return false;
      }

      if (skipFocus) {
        // Minimal signal for React/Vue value binding, deliberately excluding
        // the whole focus/keydown/keyup/blur lifecycle this element never
        // actually entered.
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        markFilled(el);
        return true;
      }

      // Dispatch full event sequence for framework binding (React 16+, Vue 3, Angular)
      el.dispatchEvent(new Event("focus", { bubbles: true }));
      el.dispatchEvent(new Event("keydown", { bubbles: true }));
      el.dispatchEvent(new Event("keypress", { bubbles: true }));
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      el.dispatchEvent(new Event("keyup", { bubbles: true }));
      el.dispatchEvent(new Event("blur", { bubbles: true }));
      markFilled(el);
      return true;
    } catch (err) {
      console.warn("Set value error on element:", el, err);
      try { el.value = val; markFilled(el); } catch(e){}
      return false;
    }
  }

  // ---------------------------------------------------------------------
  // Resume file upload
  // ---------------------------------------------------------------------
  // A script CAN set an <input type="file">'s files: build a File, put it in
  // a DataTransfer, assign dataTransfer.files to input.files, then fire
  // input/change so React/Vue dropzones pick it up. (automation_engine.py
  // says this is impossible -- it is not; Chrome has allowed it since v62.)
  // The Playwright desktop path keeps using set_input_files through
  // window.__ezmatchAutoFill, which does NOT call this, so a file is never
  // attached twice.
  const RESUME_INPUT_RE = /resume|résumé|\bcv\b|curriculum vitae/;
  const NON_RESUME_UPLOAD_RE = /cover.?letter|transcript|portfolio|photo|picture|headshot|certificat|writing sample|work sample|passport|identity|\bid proof/;

  // The active resume version's uploaded file, as { base64, name } or null.
  function getActiveResumeFile(prof) {
    const resumes = (prof && Array.isArray(prof.resumes)) ? prof.resumes : [];
    const active = resumes.find((r) => r && r.id === prof.activeResumeId && r.pdfBase64) ||
                   resumes.find((r) => r && r.pdfBase64);
    return active ? { base64: active.pdfBase64, name: active.name || "" } : null;
  }

  function base64ToResumeFile(resume) {
    const b64 = (resume.base64 || "").replace(/^data:[^;]+;base64,/, "");
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    // Sniff the real format from the magic bytes rather than trusting a name.
    const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
    const isDocx = !isPdf && bytes[0] === 0x50 && bytes[1] === 0x4b; // PK zip
    const type = isDocx
      ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : "application/pdf";
    let name = (resume.name || "").trim();
    if (!/\.(pdf|docx?)$/i.test(name)) {
      const base = (CANDIDATE_PROFILE.fullName || "Candidate").trim().replace(/\s+/g, "_");
      name = `${base}_Resume${isDocx ? ".docx" : ".pdf"}`;
    }
    return new File([bytes], name, { type });
  }

  // Which file inputs should receive the resume. Hidden inputs count on
  // purpose: most dropzones hide the real <input> behind a styled button.
  function findResumeFileInputs() {
    const inputs = Array.from(deepQueryAll('input[type="file"]'))
      // Ashby's "Autofill from resume" helper runs its own parse pipeline;
      // it is not the application's resume field.
      .filter((el) => !el.closest('[class*="autofill" i]'))
      .filter((el) => !(el.files && el.files.length)); // never replace a user's own choice
    const keyed = inputs.map((el) => ({ el, key: `${getFieldTextKey(el)} ${uploadContextText(el)} ${(el.accept || "").toLowerCase()}` }));
    const explicit = keyed.filter(({ key }) => RESUME_INPUT_RE.test(key) && !/cover.?letter/.test(key));
    if (explicit.length) return explicit.map(({ el }) => el);
    // Nothing says "resume": a single remaining generic upload ("Attach a
    // file") is the resume on every real form seen so far.
    const generic = keyed.filter(({ key }) => !NON_RESUME_UPLOAD_RE.test(key));
    return generic.length === 1 ? [generic[0].el] : [];
  }

  // The text of the largest ancestor (up to 5 levels) that holds no form
  // field other than THIS upload. Dropzones often show only "Drop or select
  // (.pdf)" near the input, with the real "Résumé" / "Cover letter" heading a
  // few levels up (seen on Rippling). Stopping before any ancestor with
  // another field keeps a neighbour's label out (on Ashby, the "Cover
  // letter" textarea next to the resume upload).
  function uploadContextText(el) {
    const FIELDS = 'input:not([type="hidden"]), textarea, select';
    let text = "";
    let node = el.parentElement;
    for (let i = 0; i < 5 && node && node !== document.body; i++, node = composedParent(node)) {
      if (Array.from(node.querySelectorAll(FIELDS)).some((f) => f !== el)) break;
      text = (node.innerText || "").slice(0, 300);
    }
    return text.toLowerCase();
  }

  function attachResumeFiles() {
    if (!CANDIDATE_PROFILE.resumeFile) return 0;
    let attached = 0;
    for (const input of findResumeFileInputs()) {
      try {
        const dt = new DataTransfer();
        dt.items.add(base64ToResumeFile(CANDIDATE_PROFILE.resumeFile));
        input.files = dt.files;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        markFilled(input);
        attached++;
      } catch (err) {
        console.warn("[EzMatch Engine] Could not attach resume:", err);
      }
    }
    if (attached) console.log(`⚡ [EzMatch Engine] Attached resume to ${attached} upload field(s).`);
    return attached;
  }

  // Cover Letter & Summary Generators
  function getTailoredCoverLetter(jobTitle = "Position", companyName = "Hiring Team") {
    return `Dear Hiring Manager at ${companyName},

I am writing to express my strong interest in the ${jobTitle} role. ${CANDIDATE_PROFILE.summary}

My background in full-stack engineering, AI automation, and scalable architecture aligns directly with your team's goals. I look forward to discussing how my experience can contribute to ${companyName}'s success.

Sincerely,
${CANDIDATE_PROFILE.fullName}
${CANDIDATE_PROFILE.email} | ${CANDIDATE_PROFILE.phone}`;
  }

  // Builds the same searchable text blob scanAndFillAllFields uses to
  // classify a field, shared by handlePlusButtons's block-counting pass so
  // the two never disagree about what counts as a "company" or "school" field.
  function getFieldTextKey(el) {
    const id = (el.id || "").toLowerCase();
    const name = (el.name || "").toLowerCase();
    const placeholder = (el.placeholder || "").toLowerCase();
    const labelText = (el.labels && el.labels[0] ? el.labels[0].innerText : "").toLowerCase();
    const parentText = (el.closest('label, div, p, td, th')?.innerText || "").toLowerCase();
    const ariaLabel = (el.getAttribute('aria-label') || "").toLowerCase();
    // Some ATS platforms (confirmed on Ashby) don't put the question label
    // inside the nearest wrapping <div> -- it sits 2 levels up, outside what
    // the plain `closest('div')` above reaches, so fields like "Location"
    // never matched anything and silently stayed blank. Climbing further up
    // generically is risky (the more ancestor levels you sweep, the more
    // likely you pull in sibling fields' text too -- that's exactly how the
    // "employment agreement" question got misfilled with a company name
    // earlier). Instead, target known per-field container classes these
    // platforms use, which are scoped to exactly one field's own label +
    // input already, not a whole section of them. MuiFormControl-root is
    // the same kind of per-field-scoped container for Material-UI forms
    // (confirmed real on Dover, which builds its application forms with
    // MUI) -- MUI's InputLabel isn't linked via a native <label for>, so
    // el.labels above is empty and the label text is otherwise
    // unreachable. But MuiFormControl-root's OWN innerText turned out to
    // still be empty (confirmed real on Dover) -- MUI's custom label
    // layout there renders the visible "First Name" text as a SEPARATE
    // sibling of the form control, one level further up, not inside it.
    // Climbing from there, bounded and stopping at the first level with
    // real content (the same approach getQuestionLabel/getGroupQuestionText
    // already use safely elsewhere in this file) reaches it -- and
    // crucially stops BEFORE the next level up, which on this exact form
    // wraps First Name AND Last Name together in one shared row container.
    // Placeholder/empty-selection junk some sites render as a sibling
    // widget's own text ("-None-", "N/A", "Select...") -- confirmed real
    // on Zoho Recruit: the closest-matching container for the First Name
    // field had exactly this as its ONLY text (from an unrelated nearby
    // dropdown), 6 characters, not remotely the real "First Name" label.
    // A bare non-empty check missed this (there WAS text, just not a real
    // signal); a bare length floor instead broke a genuinely short,
    // correct, real label elsewhere ("Degree", also 6 characters, on the
    // local sandbox fixture) by rejecting it too and over-climbing into a
    // shared ancestor that also contains the neighboring "School /
    // University" field's own label, cross-contaminating both. Matching
    // the known-junk SHAPE, not just a length cutoff, is what tells these
    // two 6-character strings apart correctly.
    const isPlaceholderJunk = (t) => /^-*\s*(none|n\/a|select\.*|choose\.*|please select)\s*-*$/i.test(t);
    // Upper bound, not just a lower one -- confirmed real on Dover: a field
    // whose own name/id/placeholder/label are all empty (a raw UUID name,
    // no native <label>) sat right next to a long disclaimer paragraph
    // ("...please follow the company page on Linkedin and reach out to our
    // founding recruiter...") that happened to mention "Linkedin" -- with
    // no length cap, that whole paragraph became this field's ENTIRE
    // classification signal, and the plain textKey.includes("linkedin")
    // check elsewhere in this file matched it, filling a field that isn't
    // asking for a LinkedIn URL at all with one anyway. A genuine field
    // label/short custom question is essentially never this long --
    // disclaimers and instructional blocks are what run this long, so
    // above the cap this text is treated as unreliable rather than
    // trusted the way a short, real label is.
    const isUsableFieldText = (t) => t.length >= 3 && t.length <= 150 && !isPlaceholderJunk(t);
    // Confirmed real and much more damaging on a live JazzHR/Resumator
    // form: this SAME length cap must ALSO apply to the primary selector
    // match below, not just the climb fallback further down. The site's
    // own whole-form wrapper is literally classed "job-form-fields" --
    // plural, one wrapper for every field on the page -- which still
    // matches `[class*="form-field"]` (meant for a single field's own
    // per-field container, like Ashby's) via plain substring matching.
    // That match returned real, non-junk text (every field's label
    // concatenated, 1000+ characters), so the old "non-empty and not
    // junk" check alone accepted it immediately and never fell through to
    // climb from a better, more precisely-scoped ancestor -- with EVERY
    // field's classification signal becoming literally every other
    // field's label too, "First Name" (the very first, unguarded
    // classification branch in this file) won for nearly every field on
    // the page: email, phone, address, city, state, postal, referral
    // source, desired salary, even a g-recaptcha-response input, all
    // wrongly filled with the candidate's first name.
    let fieldContainerText = (el.closest('[class*="field-entry"], [class*="fieldEntry"], [class*="form-field"]')?.innerText || "").trim();
    if (!isUsableFieldText(fieldContainerText)) {
      // Always starts fresh from the immediate DOM parent -- confirmed
      // real this must NOT reuse the same closest()-matched node that was
      // just rejected above as the climb's starting point (an earlier
      // version of this did, preferring `el.closest('[class*="
      // MuiFormControl"]')` as a "known scoped" anchor): on the JazzHR
      // form above, that reused the SAME over-broad "job-form-fields"
      // wrapper as the starting point, which is already 2 levels past the
      // correctly-scoped ".form-group" container sitting right at
      // el.parentElement -- by the time the climb started from there, it
      // could only go further up into equally- or more-polluted
      // ancestors, never back down to the one level that actually had the
      // right, narrowly-scoped text. Starting plain from el.parentElement
      // reaches the right level in both this case and Dover's (2 hops up
      // from there).
      let climbNode = el.parentElement;
      fieldContainerText = "";
      for (let i = 0; i < 4 && climbNode; i++) {
        const t = (climbNode.innerText || "").trim();
        if (isUsableFieldText(t)) { fieldContainerText = t; break; }
        climbNode = composedParent(climbNode);
      }
    }
    fieldContainerText = fieldContainerText.toLowerCase();
    return `${id} ${name} ${placeholder} ${labelText} ${parentText} ${fieldContainerText} ${ariaLabel}`;
  }

  // Accounts on platforms other than the ATS itself -- a "username" field
  // naming one of these is asking for that account, not the ATS login.
  const OTHER_PLATFORM_RE = /\b(github|gitlab|bitbucket|twitter|x\.com|discord|slack|telegram|kaggle|leetcode|hackerrank|codeforces|stack ?overflow|dribbble|behance|figma|instagram|tiktok|reddit|medium|skype)\b/;

  // Yes/No style questions that mention a location without asking for one.
  const LOCATION_QUESTION_EXCLUDE_RE = /sponsor|visa|relocat|authori[sz]ed|willing|commut|travel/;
  // Ways a form asks where the candidate lives besides "location".
  // ("\bcity\b" does not match "citizenship".)
  const LOCATION_PHRASE_RE = /current city|city, state|\bcity\b|where do you live|where are you based|place of residence|home address|residential address/;
  // A start date for THIS job (when the candidate could join), not a past one.
  const FUTURE_START_RE = /desired|earliest|expect|salary|notice|(can|could) you (start|join)/;

  // The ongoing job: an end date of "Present"/"Current"/"Now", else the first listed.
  const CURRENT_JOB_RE = /\b(current|present|most recent)\b/;
  function currentJobIndex() {
    const i = (CANDIDATE_PROFILE.experience || []).findIndex((e) => /present|current|now/i.test(e.endDate || ""));
    return i === -1 ? 0 : i;
  }

  function formHasPasswordField(el) {
    const scope = el.form || document;
    return !!scope.querySelector('input[type="password"]');
  }

  // "https://github.com/octocat/" -> "octocat"; a bare handle passes through.
  function githubHandle(url) {
    const m = /github\.com\/([^\/?#\s]+)/i.exec(url || "");
    return m ? m[1] : (url || "").replace(/^@/, "").trim();
  }

  function countFieldsMatching(predicate) {
    let count = 0;
    deepQueryAll('input, textarea, select').forEach((el) => {
      if (predicate(getFieldTextKey(el))) count++;
    });
    return count;
  }

  const BACKEND_BASE_URL =
    (typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"))
      ? "http://127.0.0.1:5005"
      : "https://ai-apply-backend-6qcy7wtvma-uc.a.run.app";

  // Returns the best human-readable question text for a field, for sending
  // to the AI -- NOT the lowercased keyword-soup blob getFieldTextKey builds
  // for classification. Falls through the same sources in roughly the same
  // priority order, but keeps original casing/punctuation since this becomes
  // part of an actual prompt, not a substring-match target.
  function getQuestionLabel(el) {
    if (el.labels && el.labels[0] && el.labels[0].innerText.trim()) {
      return el.labels[0].innerText.trim();
    }
    // A single fixed-class container match isn't enough -- confirmed real:
    // Lever wraps custom-question textareas in `.application-field`, which
    // none of these class-substring selectors match (it doesn't contain the
    // literal substring "form-field"), so this fell straight through to the
    // placeholder ("Type your response") and sent that to the AI as if it
    // were the actual question. Falling back to the nearest div and
    // climbing a few ancestor levels (same approach getGroupQuestionText
    // already uses for radio/select questions) finds the real question
    // text instead.
    let node = el.closest('[class*="field-entry"], [class*="fieldEntry"], [class*="form-field"], fieldset') || el.closest("div");
    for (let i = 0; i < 6 && node; i++) {
      // A react-select-style combobox (not a native <select>, so the
      // optionLabels-stripping trick getGroupQuestionText's <select> callers
      // use doesn't apply) renders its own "Select..." placeholder as real
      // visible text in EVERY wrapper div around the input -- confirmed real
      // on a live GitLab/Greenhouse posting, where that made this loop return
      // "Select..." as the "question" for every one of 5 required comboboxes
      // instead of climbing the extra level or two to their real question
      // text (which itself often has "Select..." appended right after it,
      // e.g. "What is your current country of residence?*\nSelect...").
      // Stripping the placeholder phrase (not just checking full-string
      // equality) handles both: skip pure-placeholder ancestors entirely,
      // and clean the placeholder suffix off the real question once found.
      const text = (node.innerText || "")
        .replace(/select\.\.\.|choose one\.\.\.|please select\.\.\./gi, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (text.length >= 8 && text.length < 500) return text;
      node = composedParent(node);
    }
    const ariaLabel = el.getAttribute("aria-label");
    if (ariaLabel && ariaLabel.trim()) return ariaLabel.trim();
    if (el.placeholder && el.placeholder.trim() && el.placeholder !== "Start typing...") return el.placeholder.trim();
    return "";
  }

  // Self-identification / protected-class questions must NEVER be answered
  // by AI guess -- not "guessed conservatively", not answered at all. There
  // is no resume-derivable correct answer to "what is your gender", and a
  // previous version of the SELECT-dropdown handler below silently defaulted
  // gender to "Male" and veteran/disability to "No" for every candidate,
  // which is exactly the kind of wrong-by-default behavior this list exists
  // to prevent now that radio groups and selects share one answering path.
  const IDENTITY_QUESTION_PATTERNS = [
    "gender", "race", "ethnicity", "hispanic", "latino", "veteran",
    "disability", "disabled", "sexual orientation", "pronoun",
    "protected class", "transgender",
  ];
  function isIdentityQuestion(text) {
    const t = text.toLowerCase();
    return IDENTITY_QUESTION_PATTERNS.some((p) => t.includes(p));
  }

  // Consent is likewise never auto-answered -- not just marketing opt-ins,
  // but data-processing/privacy consent too (seen as a real radio group,
  // "Yes, I consent" / "No, I do not consent", on a real Palantir posting).
  // Whether to agree to something is the candidate's decision to make, not
  // a fact to infer from their resume the way "years of experience" is.
  function isConsentQuestion(text) {
    return text.toLowerCase().includes("consent");
  }

  // Consent phrasing often lives in the OPTION labels themselves ("Yes, I
  // consent" / "No, I do not consent" -- confirmed real, Palantir's AI
  // notetaker question) rather than the question text. getGroupQuestionText
  // strips option labels out of the question before isConsentQuestion(question)
  // ever sees them, so that check alone misses exactly the phrasing it exists
  // to catch -- options must be checked too.
  function isConsentGroup(question, optionLabels) {
    return isConsentQuestion(question) || optionLabels.some((o) => isConsentQuestion(o));
  }

  // Best-effort question text for a GROUP of inputs (a radio group or a
  // select's own label): starts at `startEl` (typically the nearest
  // field-container ancestor already found via `closest()`) and climbs up
  // to 4 levels, at each level computing that node's full text minus each
  // option's own label. Stops at the first level whose remainder actually
  // looks like a question (>= 8 chars). A single fixed level isn't enough --
  // confirmed on a real Lever posting where the immediate
  // `.application-field` container wraps ONLY the Yes/No option labels
  // (remainder is empty after stripping them) and the actual question text
  // ("Are you legally authorized to work...") lives one level further up.
  function getGroupQuestionText(startEl, optionLabels) {
    // A <fieldset>'s own <legend> is the group's real, precise question --
    // semantically exactly what the climb-and-strip logic below is trying
    // to approximate. Checking it first avoids a real failure mode: a short
    // legend ("Gender", 6 chars) fails the >= 8 char threshold below, so
    // the climb skips the fieldset entirely and matches against a much
    // larger, unrelated ancestor instead -- on a real multi-section form,
    // that ancestor's text can contain an EARLIER section's question (e.g.
    // "...legally authorized to work...") and get misclassified as THAT
    // question instead of this one, silently resolving the wrong stored
    // Application Defaults value (or none at all) for this field.
    if (startEl.tagName === "FIELDSET") {
      const legend = startEl.querySelector(":scope > legend");
      const legendText = legend ? (legend.innerText || "").trim() : "";
      if (legendText.length >= 3) return legendText;
    }
    let node = startEl;
    for (let i = 0; i < 4 && node; i++) {
      let text = (node.innerText || "").trim();
      optionLabels.forEach((label) => { text = text.split(label).join(" "); });
      text = text.replace(/\s+/g, " ").trim();
      if (text.length >= 8) return text;
      node = composedParent(node);
    }
    return "";
  }

  function findUnansweredRadioGroups() {
    const byName = {};
    deepQueryAll('input[type="radio"]').forEach((r) => {
      if (!r.name) return;
      (byName[r.name] = byName[r.name] || []).push(r);
    });
    return Object.values(byName).filter((group) => group.length >= 2 && !group.some((r) => r.checked));
  }

  // Maps a question's text to the matching Application Defaults field the
  // candidate has explicitly, previously stated about themselves (see
  // ProfileEditor.jsx's ApplicationDefaultsSection). This is NOT a guess --
  // every value here came directly from the candidate's own profile input,
  // the same "state it once, reuse it everywhere" pattern real competitors
  // use, completing (not relaxing) the isIdentityQuestion/isConsentGroup
  // never-guess principle below: identity questions with no stored default
  // still fall through to that exclusion exactly as before.
  const APPLICATION_DEFAULT_RULES = [
    // Confirmed real: a live Greenhouse posting phrased this "legally
    // ELIGIBLE to work" instead of "authorized" -- the narrower pattern
    // this replaced matched neither that combobox nor got the question
    // resolved at all, leaving work authorization silently blank.
    { pattern: /legally (authorized|eligible) to work/i, get: (d) => d.workAuthorization?.authorizedToWork },
    { pattern: /require.*sponsorship|sponsorship.*visa|need.*sponsorship/i, get: (d) => d.workAuthorization?.needsSponsorship },
    { pattern: /citizenship/i, get: (d) => d.citizenship },
    { pattern: /relocat/i, get: (d) => d.workPreferences?.canRelocate },
    { pattern: /start.*immediat|available.*start|notice period|earliest.*start/i, get: (d) => d.workPreferences?.startImmediately },
    { pattern: /reliable transportation|have.*transport/i, get: (d) => d.workPreferences?.hasTransport },
    { pattern: /in.?person|on.?site|willing to work.*office/i, get: (d) => d.workPreferences?.inPersonOk },
    { pattern: /accommodation/i, get: (d) => d.workPreferences?.needsAccommodations },
    { pattern: /previously (worked|employed)|prior employee|former employee/i, get: (d) => d.background?.priorEmployee },
    // Deliberately narrow: "do you currently hold/have/possess a clearance"
    // is the fact govClearance actually stores. A DIFFERENT real question --
    // "are you ELIGIBLE to obtain a clearance" -- asks something we have no
    // stored answer for (someone can be eligible without currently holding
    // one), and the bare /security clearance/i pattern this replaced
    // matched both, giving the eligibility question a governClearance-based
    // answer that wasn't actually answering what it asked. Confirmed real on
    // a live Palantir posting that asks both questions back to back.
    { pattern: /(currently hold|do you have|possess)[^.?]{0,25}security clearance/i, get: (d) => d.background?.govClearance },
    { pattern: /government (agency|ties|relationship)/i, get: (d) => d.background?.govTies },
    { pattern: /gender/i, get: (d) => d.voluntarySelfId?.gender },
    { pattern: /race|ethnicity/i, get: (d) => d.voluntarySelfId?.race },
    { pattern: /veteran/i, get: (d) => d.voluntarySelfId?.veteranStatus },
    { pattern: /disabilit/i, get: (d) => d.voluntarySelfId?.disabilityStatus },
  ];

  // Every Application Defaults value is a plain string (see
  // EMPTY_APPLICATION_DEFAULTS in ProfileEditor.jsx) -- resolving it against
  // THIS specific field's real option text needs exact match first, loose
  // substring match second, and only for values that are themselves clearly
  // yes/no-shaped, a negation-word bucket match last. Never bucket-match
  // open-ended values (citizenship, gender, race, veteran/disability
  // phrasing) -- a wrong bucket guess there would be worse than leaving the
  // field blank, so those rely on exact/substring matching only.
  function matchOptionForDefault(storedValue, optionLabels) {
    if (!storedValue) return null;
    const normalized = storedValue.trim().toLowerCase();
    const exact = optionLabels.find((o) => o.trim().toLowerCase() === normalized);
    if (exact) return exact;
    const partial = optionLabels.find((o) => {
      const t = o.trim().toLowerCase();
      return t.includes(normalized) || normalized.includes(t);
    });
    if (partial) return partial;
    const NEGATION = /\b(not|no|never|cannot|can't|won't|n't|unable|decline|prefer not)\b/i;
    const storedIsPositive = /^yes\b/i.test(normalized);
    const storedIsNegative = /^no\b/i.test(normalized);
    if ((storedIsPositive || storedIsNegative) && optionLabels.length === 2) {
      const positive = optionLabels.find((o) => !NEGATION.test(o));
      const negative = optionLabels.find((o) => NEGATION.test(o));
      if (positive && negative) return storedIsPositive ? positive : negative;
    }
    return null;
  }

  // Runs BEFORE scanAndFillAllFields/fillQuestionsWithAI: fields it fills
  // become "already answered" for free by the time the AI pass looks at the
  // page, saving a token call and -- for identity questions specifically --
  // meaning they get the candidate's own real answer instead of staying
  // blank forever.
  // Same normalization the Complete-Your-Profile modal uses when saving a
  // one-off answer (e.g. "University") that doesn't fit any structured
  // Application Defaults slot -- must match exactly or a saved answer would
  // never be found again on a later application.
  function normalizeQuestionLabel(text) {
    return (text || "").toLowerCase().replace(/\s+/g, " ").trim();
  }

  // Structured Application Defaults rules first; a candidate-saved one-off
  // answer (CompleteProfileModal's savedFieldAnswers, keyed by normalized
  // question text) second -- this is what makes a field like "Which
  // university..." get remembered after being answered once, even though
  // it has no dedicated schema slot the way work authorization does.
  function resolveApplicationDefaultValue(question, defaults, savedAnswers) {
    const rule = APPLICATION_DEFAULT_RULES.find((r) => r.pattern.test(question));
    if (rule) {
      const value = rule.get(defaults);
      if (value) return value;
    }
    if (savedAnswers) {
      const saved = savedAnswers[normalizeQuestionLabel(question)];
      if (saved) return saved;
    }
    return null;
  }

  async function fillFromApplicationDefaults() {
    const profile = CANDIDATE_PROFILE.rawProfile;
    if (!profile) return;
    const defaults = profile.applicationDefaults || {};
    // The profile's own saved answers win over ones learned from corrections.
    const savedAnswers = { ...learnedChoiceAnswers(), ...(profile.savedFieldAnswers || {}) };

    findUnansweredRadioGroups().forEach((group) => {
      const optionLabels = group.map((r) => (r.labels && r.labels[0] ? r.labels[0].innerText : r.value || "").trim()).filter(Boolean);
      if (optionLabels.length < 2) return;
      const container = group[0].closest('[class*="field-entry"], [class*="fieldEntry"], [class*="form-field"], fieldset') || group[0].closest("div");
      const question = getGroupQuestionText(container, optionLabels);
      // getGroupQuestionText already enforces its own quality bar per source
      // (>= 3 chars for a real <fieldset> legend, >= 8 for the generic
      // climbed-ancestor fallback, "" if neither found anything) -- a second,
      // flat >= 8 check here would reject a short-but-precise legend like
      // "Gender" (6 chars) right back out again.
      if (!question) return;
      const storedValue = resolveApplicationDefaultValue(question, defaults, savedAnswers);
      const match = matchOptionForDefault(storedValue, optionLabels);
      if (!match) return;
      const idx = optionLabels.indexOf(match);
      if (idx !== -1) { group[idx].click(); markFilled(group[idx]); recordIntent(group[idx], match, "radio", question); }
    });

    deepQueryAll("select").forEach((sel) => {
      if (sel.disabled) return;
      const firstOptText = (sel.options[0] && sel.options[0].text || "").trim();
      const looksUnanswered = sel.selectedIndex <= 0 && /^$|select|choose|please|--/i.test(firstOptText);
      if (!looksUnanswered) return;
      const optionLabels = Array.from(sel.options).map((o) => o.text.trim()).filter(Boolean).filter((t) => !/^$|select|choose|please|--/i.test(t));
      if (optionLabels.length < 2) return;
      const allOptionTexts = Array.from(sel.options).map((o) => o.text.trim()).filter(Boolean);
      const question = (sel.labels && sel.labels[0] && sel.labels[0].innerText.trim()) || getGroupQuestionText(sel, allOptionTexts);
      if (!question || question.length < 4) return;
      const storedValue = resolveApplicationDefaultValue(question, defaults, savedAnswers);
      const match = matchOptionForDefault(storedValue, optionLabels);
      if (!match) return;
      const opt = Array.from(sel.options).find((o) => o.text.trim() === match);
      if (opt) {
        sel.value = opt.value;
        sel.dispatchEvent(new Event("change", { bubbles: true }));
        markFilled(sel);
        recordIntent(sel, match, "choice", question);
      }
    });

    // "Yes"/"No" button-toggle widgets (confirmed real on Ashby: eligibility
    // questions like "Are you legally authorized to work..." render as two
    // <button data-option="yes|no"> elements plus a hidden, tabindex=-1
    // <input type="checkbox"> that only mirrors their state for form
    // submission -- NOT a real radio group and NOT a checkbox a user would
    // ever click directly). Confirmed real bug: since this doesn't match the
    // native-radio-group or <select> handling above, these questions were
    // silently going unanswered on every Ashby application, including
    // work-authorization -- exactly the kind of question that must never be
    // left blank by mistake. Programmatically checking the hidden checkbox
    // doesn't work here (Ashby's React state is bound to the buttons'
    // onClick, not the checkbox's checked property) -- the actual visible
    // button must be clicked, same as a real applicant would.
    deepQueryAll('button[data-option="yes"]').forEach((yesBtn) => {
      const container = yesBtn.parentElement;
      const noBtn = container && container.querySelector('button[data-option="no"]');
      if (!noBtn) return;
      if (yesBtn.getAttribute("aria-pressed") === "true" || noBtn.getAttribute("aria-pressed") === "true") return;
      const fieldEntry = yesBtn.closest('[class*="field-entry"], [class*="fieldEntry"], [class*="form-field"], fieldset');
      const labelEl = fieldEntry && fieldEntry.querySelector("label, legend");
      const rawQuestion = (labelEl && labelEl.innerText.trim()) || getFieldTextKey(yesBtn).slice(0, 200);
      if (!rawQuestion) return;
      // Confirmed real: some of these labels carry a leading legal/policy
      // disclaimer sentence ahead of the actual question -- e.g. an ADA
      // accommodation notice ("If you need an accommodation, we'll partner
      // with you...") sitting in front of an unrelated "can you commit to
      // office days" question, both containing the word "accommodation".
      // Matching the whole blob let the disclaimer's keyword hijack the
      // wrong Application Default rule. The real question is reliably the
      // last sentence, so match against just that.
      const questionSentences = rawQuestion.split(/(?<=[.?!])\s+/).filter(Boolean);
      const question = questionSentences.length ? questionSentences[questionSentences.length - 1] : rawQuestion;
      const storedValue = resolveApplicationDefaultValue(question, defaults, savedAnswers);
      if (!storedValue) return;
      const normalized = storedValue.trim().toLowerCase();
      const isYes = /^yes\b/i.test(normalized);
      const isNo = /^no\b/i.test(normalized);
      if (!isYes && !isNo) return;
      (isYes ? yesBtn : noBtn).click();
      const hiddenCheckbox = container.querySelector('input[type="checkbox"]');
      if (hiddenCheckbox) markFilled(hiddenCheckbox);
    });

    // Custom dropdowns (react-select, Workday's button + listbox, any
    // WAI-ARIA combobox) and <div role="radio"> groups: see the widget
    // drivers below. Each is opened, resolved and closed before the next
    // one is touched -- react-select closes its menu on blur, so leaving
    // the pick to a later pass loses the race (confirmed on Greenhouse).
    await driveDropdownWidgets(defaults, savedAnswers);
    await driveAriaRadioGroups(defaults, savedAnswers);

    // Free-text fields with a saved one-off answer (e.g. a previously-typed
    // "Preferred Name" or similar) -- structured Application Defaults don't
    // apply here since there's no fixed option set to match against, only
    // an exact remembered answer for this exact question.
    if (savedAnswers) {
      deepQueryAll('input[type="text"], input:not([type]), textarea').forEach((el) => {
        if (el.value && el.value.trim()) return;
        if (el.disabled || el.readOnly) return;
        const label = getQuestionLabel(el);
        if (label.length < 12) return;
        const saved = savedAnswers[normalizeQuestionLabel(label)];
        if (saved) setElementValue(el, saved);
      });
    }
  }

  // ---------------------------------------------------------------------
  // Widget drivers and fill verification
  // ---------------------------------------------------------------------
  // Custom widgets (react-select comboboxes, Workday's button+listbox
  // dropdowns, <div role="radio"> groups, location type-aheads) are driven
  // the way a person uses them: open, wait for the options, click one.
  // Every value this file sets is recorded as an intent; verifyFills() re-
  // reads each one after the page has had time to re-render, retries a
  // reverted text field once by real typing, and reports what still does
  // not hold, so a "filled" badge never claims more than the page shows.

  const FILL_INTENTS = new Map(); // element -> { label, expected, kind }

  // Inputs a person types text into. A file input, checkbox or button
  // given a text value by a wrong match is not an intent to verify, and
  // must never be "retyped" (execCommand would type into another field).
  const TEXT_ENTRY_TYPES = new Set(["", "text", "email", "tel", "url", "search", "number", "password"]);
  function isTextEntry(el) {
    return el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && TEXT_ENTRY_TYPES.has((el.getAttribute("type") || "").toLowerCase()));
  }

  function recordIntent(el, expected, kind, label) {
    if (!el || expected == null || expected === "") return;
    if ((kind === "text" || kind === "location") && el.tagName !== "SELECT" && !isTextEntry(el)) return;
    FILL_INTENTS.set(el, { expected: String(expected), kind, label: label || getQuestionLabel(el) || el.name || "" });
  }

  const looseText = (s) => (s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const digitsOf = (s) => (s || "").replace(/\D/g, "");

  // What a widget currently shows, for comparison with what was intended.
  function readWidgetValue(el, kind) {
    if (kind === "radio") return el.checked || el.getAttribute("aria-checked") === "true" ? "__checked__" : "";
    if (el.tagName === "SELECT") {
      if (kind !== "choice") return el.value;
      return el.selectedIndex >= 0 ? el.options[el.selectedIndex].text.trim() : "";
    }
    if (kind === "combobox") {
      const vc = el.closest('[class*="value-container"], [class*="ValueContainer"]');
      const chip = vc && vc.querySelector('[class*="singleValue"], [class*="single-value"]');
      if (chip) return chip.innerText.trim();
      if (el.tagName === "BUTTON" || el.getAttribute("role") === "combobox" && el.tagName !== "INPUT") return (el.innerText || "").trim();
    }
    return (el.value || "").toString().trim();
  }

  function valueHolds(actual, expected, kind) {
    if (kind === "radio") return actual === "__checked__";
    if (!actual) return false;
    const e = digitsOf(expected);
    if (e.length >= 7 && digitsOf(actual).endsWith(e)) return true; // masked phone: "(555) 000-1234"
    const a = looseText(actual), x = looseText(expected);
    return a === x || (x.length >= 3 && a.includes(x)) || (kind === "location" && a.length >= 2 && x.startsWith(a.split(" ")[0]));
  }

  // Types like a person: execCommand's input event is trusted, which masked
  // inputs that ignore a script-made "input" event do accept.
  //
  // execCommand types into WHATEVER has focus. If el cannot take focus
  // (hidden, disabled, inert), the text would land in the previously
  // focused field -- confirmed in the harness: a hidden location field's
  // city got appended to "LinkedIn Profile". So it only types once el
  // itself is the focused element, with exactly its own text selected.
  function typeLikeUser(el, text) {
    try {
      if (!isTextEntry(el) || !isRendered(el) || el.disabled || el.readOnly) return false;
      el.focus();
      const root = el.getRootNode();
      if ((root.activeElement || document.activeElement) !== el) return false;
      try {
        el.setSelectionRange(0, (el.value || "").length);
      } catch (e) {
        if (typeof el.select === "function") el.select(); // types without selection ranges (email)
      }
      return document.execCommand("insertText", false, text);
    } catch (e) {
      return false;
    }
  }

  function fullClick(el) {
    const rect = el.getBoundingClientRect();
    const base = { bubbles: true, cancelable: true, composed: true, view: window,
                   clientX: rect.x + Math.min(5, rect.width / 2), clientY: rect.y + Math.min(5, rect.height / 2), button: 0 };
    el.dispatchEvent(new PointerEvent("pointerdown", { ...base, buttons: 1 }));
    el.dispatchEvent(new MouseEvent("mousedown", { ...base, buttons: 1 }));
    if (typeof el.focus === "function") el.focus();
    el.dispatchEvent(new PointerEvent("pointerup", { ...base, buttons: 0 }));
    el.dispatchEvent(new MouseEvent("mouseup", { ...base, buttons: 0 }));
    el.dispatchEvent(new MouseEvent("click", { ...base, buttons: 0 }));
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function visibleListboxes() {
    return deepQueryAll('[role="listbox"]').filter(isRendered);
  }

  // Options belonging to THIS trigger only: its aria-controls/aria-owns
  // listbox, react-select's id-scoped options, or else a listbox that was
  // not on screen before the trigger was opened (Workday renders its list
  // at the end of <body>, with no link back) -- and only if exactly one
  // appeared. Never a page-wide [role=option] scan: confirmed real that a
  // page can hold another, already-open list (Greenhouse's ~200-option
  // phone-country picker next to the eligibility questions), and clicking
  // whatever string-matched there would corrupt an unrelated field.
  async function waitForOwnOptions(trigger, listboxesBefore, maxMs = 3000) {
    const start = Date.now();
    while (Date.now() - start < maxMs) {
      const ids = [trigger.getAttribute("aria-controls"), trigger.getAttribute("aria-owns")]
        .filter(Boolean).join(" ").split(/\s+/).filter(Boolean);
      for (const id of ids) {
        const box = document.getElementById(id);
        const opts = box ? [...box.querySelectorAll('[role="option"]')].filter(isRendered) : [];
        if (opts.length) return opts;
      }
      if (trigger.id) {
        const rs = deepQueryAll(`[id^="react-select-${CSS.escape(trigger.id)}-option"]`).filter(isRendered);
        if (rs.length) return rs;
      }
      const fresh = visibleListboxes().filter((b) => !listboxesBefore.includes(b));
      if (fresh.length === 1) {
        const opts = [...fresh[0].querySelectorAll('[role="option"]')].filter(isRendered);
        if (opts.length) return opts;
      }
      await sleep(100);
    }
    return [];
  }

  function closePopup(trigger) {
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
  }

  // Dropdown-like custom widgets that still show no answer.
  const DROPDOWN_SELECTOR = [
    'input[role="combobox"]', 'input[aria-autocomplete="list"]',
    'button[aria-haspopup="listbox"]', '[role="combobox"]:not(input):not(select)',
  ].join(", ");
  const PLACEHOLDER_RE = /^(|select( one| an option)?\.*|choose( one)?\.*|please select\.*|--.*|—+)$/i;

  function dropdownQuestion(el) {
    const ids = (el.getAttribute("aria-labelledby") || "").split(/\s+/).filter(Boolean);
    const byIds = ids.map((id) => document.getElementById(id)).filter((n) => n && n !== el)
      .map((n) => n.innerText.trim()).filter(Boolean).join(" ");
    if (byIds) return byIds;
    if (el.labels && el.labels[0]) return el.labels[0].innerText.trim();
    return el.getAttribute("aria-label") || getQuestionLabel(el) || "";
  }

  function dropdownIsAnswered(el) {
    if (el.tagName === "INPUT") {
      const vc = el.closest('[class*="value-container"], [class*="ValueContainer"]');
      if (vc && vc.querySelector('[class*="singleValue"], [class*="single-value"]')) return true;
      return Boolean(el.value && el.value.trim());
    }
    return !PLACEHOLDER_RE.test((el.innerText || "").trim());
  }

  async function driveDropdownWidgets(defaults, savedAnswers) {
    const triggers = deepQueryAll(DROPDOWN_SELECTOR).filter((el) => isRendered(el) && !el.disabled
      && el.getAttribute("aria-disabled") !== "true" && !el.closest("#ezmatch-floating-widget"));
    for (const trigger of triggers) {
      // A role=combobox wrapper around an input that is itself a combobox: drive the input only.
      if (trigger.tagName !== "INPUT" && trigger.querySelector('input[role="combobox"], input[aria-autocomplete="list"]')) continue;
      if (trigger.getAttribute("aria-expanded") === "true" || dropdownIsAnswered(trigger)) continue;
      const question = dropdownQuestion(trigger);
      if (!question) continue;
      if (/location|city|where do you live|address/i.test(question) && !/sponsor|visa|relocat|authori/i.test(question)) continue; // type-ahead, see driveTypeaheads
      const storedValue = resolveApplicationDefaultValue(question, defaults, savedAnswers);
      if (!storedValue) continue; // never guess
      const before = visibleListboxes();
      fullClick(trigger);
      const optionEls = await waitForOwnOptions(trigger, before);
      if (!optionEls.length) { closePopup(trigger); continue; }
      const labels = optionEls.map((o) => o.innerText.trim());
      const match = matchOptionForDefault(storedValue, labels);
      const idx = labels.indexOf(match);
      if (idx === -1) { closePopup(trigger); continue; }
      fullClick(optionEls[idx]);
      markFilled(trigger);
      recordIntent(trigger, match, "combobox", question);
      await sleep(50);
    }
  }

  // <div role="radiogroup"><div role="radio" aria-checked="false">Yes</div>...
  async function driveAriaRadioGroups(defaults, savedAnswers) {
    for (const group of deepQueryAll('[role="radiogroup"]')) {
      const radios = [...group.querySelectorAll('[role="radio"]')].filter(isRendered);
      if (radios.length < 2 || radios.some((r) => r.getAttribute("aria-checked") === "true")) continue;
      const labels = radios.map((r) => (r.innerText || r.getAttribute("aria-label") || "").trim());
      const question = dropdownQuestion(group) || getGroupQuestionText(group, labels);
      if (!question) continue;
      const storedValue = resolveApplicationDefaultValue(question, defaults, savedAnswers);
      const match = matchOptionForDefault(storedValue, labels);
      const idx = labels.indexOf(match);
      if (idx === -1) continue;
      fullClick(radios[idx]);
      markFilled(radios[idx]);
      recordIntent(radios[idx], match, "radio", question);
    }
  }

  function isTypeahead(el) {
    const ac = (el.getAttribute("aria-autocomplete") || "").toLowerCase();
    return el.getAttribute("role") === "combobox" || ac === "list" || ac === "both"
      || el.getAttribute("aria-haspopup") === "listbox";
  }

  // Location fields that only keep a value picked from their suggestion
  // list (Lever, Ashby, Google Places widgets clear free text on blur).
  // scanAndFillAllFields writes the location without focusing; for a
  // type-ahead, this then types the city, waits for the suggestions and
  // picks the one that matches the stored location.
  async function driveTypeaheads() {
    const location = CANDIDATE_PROFILE.location;
    if (!location) return;
    const city = location.split(",")[0].trim();
    for (const [el, intent] of FILL_INTENTS) {
      if (intent.kind !== "location" || !el.isConnected || !isTypeahead(el)) continue;
      const before = visibleListboxes();
      if (!typeLikeUser(el, city)) continue;
      const optionEls = await waitForOwnOptions(el, before, 2500);
      const wanted = looseText(location);
      const scored = optionEls.map((o) => {
        const t = looseText(o.innerText);
        const score = t === wanted ? 3 : t.startsWith(wanted) || wanted.startsWith(t) ? 2 : t.startsWith(looseText(city)) ? 1 : 0;
        return { o, score };
      }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
      if (scored.length && (scored[0].score >= 2 || scored.length === 1)) {
        fullClick(scored[0].o);
        await sleep(50);
        intent.expected = scored[0].o.innerText.trim();
      } else {
        closePopup(el);
        typeLikeUser(el, location); // no confident suggestion: leave the full text for review
      }
    }
  }

  // Re-reads every recorded fill. Returns [{ label, expected, actual, status }]
  // where status is "verified", "repaired" (held after retyping) or
  // "needs_review" (the page did not keep it).
  let LAST_FILL_REPORT = [];
  async function verifyFills(settleMs = 400) {
    await sleep(settleMs);
    const report = [];
    const retry = [];
    for (const [el, intent] of FILL_INTENTS) {
      if (!el.isConnected) continue;
      const actual = readWidgetValue(el, intent.kind);
      if (valueHolds(actual, intent.expected, intent.kind)) {
        report.push({ label: intent.label, expected: intent.expected, actual, status: "verified" });
      } else if ((intent.kind === "text" || intent.kind === "location") && isTextEntry(el)) {
        retry.push([el, intent]);
      } else {
        report.push({ label: intent.label, expected: intent.expected, actual, status: "needs_review" });
      }
    }
    for (const [el, intent] of retry) {
      typeLikeUser(el, intent.expected);
      if (intent.kind !== "location") el.blur();
    }
    if (retry.length) await sleep(settleMs);
    for (const [el, intent] of retry) {
      const actual = readWidgetValue(el, intent.kind);
      report.push({ label: intent.label, expected: intent.expected, actual,
                    status: valueHolds(actual, intent.expected, intent.kind) ? "repaired" : "needs_review" });
    }
    LAST_FILL_REPORT = report;
    const problems = report.filter((r) => r.status === "needs_review");
    const el = document.getElementById("ezmatch-verify-status");
    if (el && report.length) {
      el.textContent = problems.length
        ? `${problems.length} field${problems.length === 1 ? "" : "s"} did not keep the value: check ${problems.slice(0, 3).map((p) => `"${p.label.slice(0, 30)}"`).join(", ")}`
        : `All ${report.length} filled values checked and holding`;
      el.style.color = problems.length ? "#b45309" : "#059669";
    }
    return report;
  }

  // The whole fill, in the order the steps depend on each other.
  async function runFullFill() {
    await loadLearned();
    fillRunning++;
    try {
      await fillFromApplicationDefaults();
      attachResumeFiles();
      scanAndFillAllFields();
      await driveTypeaheads();
      await mapFieldsWithAI();
      await fillQuestionsWithAI();
      return await verifyFills();
    } finally {
      fillRunning--;
      flushCorrections();
    }
  }

  // ---------------------------------------------------------------------
  // Learning from the candidate's own corrections
  // ---------------------------------------------------------------------
  // When the candidate changes or clears a value EzMatch filled, or fills a
  // field EzMatch left alone, that is the best training signal there is.
  //   mappings  label -> profile attribute ("Mobile" -> phone, or "other"
  //             when they cleared what was put there). Used on every site,
  //             ahead of the keyword rules.
  //   answers   a choice question's chosen option (every site), or a short
  //             typed answer (THIS site only: "Why do you want to work
  //             here?" means a different answer per company).
  // All of it stays in the extension's storage. The backend is sent only
  // labels and attribute names (never a value) to build a training set
  // for the field classifier; see backend/learning/.
  const LEARNED_KEY = "ezmatch_learned_v1";
  const CORRECTION_QUEUE_KEY = "ezmatch_corrections_queue_v1";
  const MAX_QUEUED_CORRECTIONS = 500;
  const NEVER_LEARN_RE = /password|passcode|\bssn\b|social security|national (id|insurance)|passport|aadhaa?r|\bpan\b|card number|credit|debit|\bcvv\b|\bcvc\b|iban|routing|account number|bank|captcha|signature|sign here|today'?s date|date of birth|birth ?date|\bdob\b|one.time|otp|verification code/i;
  let LEARNED = { mappings: {}, answers: {} };
  let learnedLoad = null;
  let fillRunning = 0; // EzMatch's own writes: not the candidate's corrections
  const LEARNED_SKIP = new WeakSet(); // fields the candidate wants left alone

  function loadLearned() {
    if (!learnedLoad) {
      learnedLoad = storageGet(LEARNED_KEY).then((v) => {
        if (v && typeof v === "object") LEARNED = { mappings: v.mappings || {}, answers: v.answers || {} };
      });
    }
    return learnedLoad;
  }
  const saveLearned = () => storageSet(LEARNED_KEY, LEARNED);

  function fieldLabelFor(el) {
    return (getQuestionLabel(el) || el.getAttribute("aria-label") || el.placeholder || "").trim();
  }
  function radioGroupQuestion(radio) {
    const root = radio.getRootNode();
    const group = Array.from(root.querySelectorAll('input[type="radio"]')).filter((r) => r.name === radio.name);
    const optionLabels = group.map((r) => (r.labels && r.labels[0] ? r.labels[0].innerText : r.value || "").trim()).filter(Boolean);
    const container = radio.closest('[class*="field-entry"], [class*="fieldEntry"], [class*="form-field"], fieldset') || radio.closest("div");
    return getGroupQuestionText(container, optionLabels);
  }
  function selectQuestion(sel) {
    const allOptionTexts = Array.from(sel.options).map((o) => o.text.trim()).filter(Boolean);
    return (sel.labels && sel.labels[0] && sel.labels[0].innerText.trim()) || getGroupQuestionText(sel, allOptionTexts);
  }

  // Which profile attribute a value is, if it is one.
  function profileKeyForValue(value) {
    const v = (value || "").trim();
    if (!v) return null;
    for (const [key, get] of Object.entries(FIELD_MAP_VALUES)) {
      const p = get();
      if (!p) continue;
      if (looseText(p) === looseText(v)) return key;
      if (key === "phone" && digitsOf(p).length >= 7 && digitsOf(v).length >= 7 && digitsOf(v).endsWith(digitsOf(p))) return key;
    }
    // A past employer or title is still "a company"/"a job title".
    const same = (s) => s && looseText(s) === looseText(v);
    if ((CANDIDATE_PROFILE.experience || []).some((e) => same(e.company))) return "current_company";
    if ((CANDIDATE_PROFILE.experience || []).some((e) => same(e.title))) return "current_title";
    return null;
  }

  async function queueCorrection(el, label, from, to) {
    const queue = (await storageGet(CORRECTION_QUEUE_KEY)) || [];
    queue.push({
      label: label.slice(0, 200), type: (el.getAttribute("type") || el.tagName).toLowerCase().slice(0, 20),
      name: (el.name || "").slice(0, 80), placeholder: (el.placeholder || "").slice(0, 80),
      host: location.hostname, from: from || null, to, at: new Date().toISOString(),
    });
    await storageSet(CORRECTION_QUEUE_KEY, queue.slice(-MAX_QUEUED_CORRECTIONS));
  }

  function rememberMapping(el, label, key, fromKey) {
    const norm = normalizeFieldLabel(label);
    const prev = LEARNED.mappings[norm];
    LEARNED.mappings[norm] = { key, n: prev && prev.key === key ? prev.n + 1 : 1, at: Date.now() };
    saveLearned();
    if (key !== fromKey) queueCorrection(el, label, fromKey, key);
    console.log(`🎓 [EzMatch Engine] Learned: "${label.slice(0, 60)}" -> ${key}`);
  }
  function rememberAnswer(scopeKey, value, kind) {
    LEARNED.answers[scopeKey] = { value: value.slice(0, 500), kind, at: Date.now() };
    saveLearned();
  }

  function onCandidateChange(event) {
    if (!event.isTrusted || fillRunning) return;
    const el = event.target;
    if (!el || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
    const type = (el.getAttribute("type") || "").toLowerCase();
    if (["password", "file", "hidden", "checkbox", "date", "submit", "button"].includes(type)) return;
    const intent = FILL_INTENTS.get(el);

    if (type === "radio" || el.tagName === "SELECT") {
      const question = type === "radio" ? radioGroupQuestion(el) : selectQuestion(el);
      if (!question || NEVER_LEARN_RE.test(question) || isIdentityQuestion(question)) return;
      const chosen = type === "radio"
        ? (el.checked ? ((el.labels && el.labels[0] ? el.labels[0].innerText : el.value) || "").trim() : "")
        : (el.selectedIndex > 0 ? el.options[el.selectedIndex].text.trim() : "");
      if (!chosen) return;
      if (intent && valueHolds(chosen, intent.expected, "choice")) return; // kept what EzMatch chose
      rememberAnswer(normalizeQuestionLabel(question), chosen, "choice");
      console.log(`🎓 [EzMatch Engine] Learned answer for "${question.slice(0, 60)}"`);
      return;
    }

    const label = fieldLabelFor(el);
    if (!label || label.length > 300 || NEVER_LEARN_RE.test(label) || HONEYPOT_RE.test(label)) return;
    const value = (el.value || "").trim();
    if (intent && value && valueHolds(value, intent.expected, intent.kind)) return; // kept what EzMatch put
    const fromKey = intent ? profileKeyForValue(intent.expected) || "other" : null;
    const key = profileKeyForValue(value);
    if (key) return rememberMapping(el, label, key, fromKey);
    if (!value) {
      if (intent) rememberMapping(el, label, "other", fromKey); // cleared: leave it empty next time
      return;
    }
    // Their own answer: not a profile value. Reused on this site only.
    if (value.length <= 500) rememberAnswer(`${location.hostname}|${normalizeFieldLabel(label)}`, value, "text");
    if (intent) rememberMapping(el, label, "other", fromKey);
  }
  document.addEventListener("change", onCandidateChange, true);
  loadLearned();

  // Learned choice answers, in the shape fillFromApplicationDefaults reads.
  function learnedChoiceAnswers() {
    const out = {};
    for (const [q, a] of Object.entries(LEARNED.answers)) if (a.kind === "choice") out[q] = a.value;
    return out;
  }

  // Called for each text field before the keyword rules: true when what
  // was learned decided this field (filled, or deliberately left empty).
  function applyLearned(el) {
    if (el.tagName === "SELECT" || !isTextEntry(el) || (el.getAttribute("type") || "").toLowerCase() === "password") return false;
    const label = fieldLabelFor(el);
    if (!label || NEVER_LEARN_RE.test(label)) return false;
    const norm = normalizeFieldLabel(label);
    const answer = LEARNED.answers[`${location.hostname}|${norm}`];
    const mapping = LEARNED.mappings[norm];
    if (!answer && !mapping) return false;
    if ((el.value || "").trim()) return true;
    if (answer) {
      setElementValue(el, answer.value);
      return true;
    }
    if (mapping.key === "other") {
      LEARNED_SKIP.add(el);
      return true;
    }
    const value = FIELD_MAP_VALUES[mapping.key] && FIELD_MAP_VALUES[mapping.key]();
    if (!value) return false;
    setElementValue(el, value, mapping.key === "location" ? { skipBlur: true } : undefined);
    return true;
  }

  // Sends queued corrections (labels and attribute names only) to the
  // local backend's training set. Kept queued when it is not running.
  async function flushCorrections() {
    const queue = (await storageGet(CORRECTION_QUEUE_KEY)) || [];
    if (!queue.length) return 0;
    try {
      const res = await fetch(`${BACKEND_BASE_URL}/api/learning/corrections`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ corrections: queue }),
      });
      if (!res.ok) return 0;
      const sent = new Set(queue.map((c) => c.at + c.label));
      const now = (await storageGet(CORRECTION_QUEUE_KEY)) || [];
      await storageSet(CORRECTION_QUEUE_KEY, now.filter((c) => !sent.has(c.at + c.label)));
      return queue.length;
    } catch (e) {
      return 0;
    }
  }

  async function forgetLearned() {
    LEARNED = { mappings: {}, answers: {} };
    await saveLearned();
    await storageSet(CORRECTION_QUEUE_KEY, []);
  }


  // ---------------------------------------------------------------------
  // Multi-step applications (Workday, iCIMS, SmartRecruiters, ...)
  // ---------------------------------------------------------------------
  // advanceSteps() fills the current step, verifies it, and clicks only a
  // Next-type button ("Next", "Continue", "Save and Continue"), repeating
  // until something needs the candidate. It NEVER clicks the final submit:
  // it stops on the step that has one and says so. It also stops when a
  // value did not hold, a required field is still empty, the site shows
  // validation errors, the step does not change, or after maxSteps.
  // Steps that load a new page continue through a short-lived marker in
  // the extension's own storage (never the site's, which its scripts read).

  const NEXT_RE = /^(next|continue|save (and|&) continue|save (and|&) next|next step|proceed|continue to\b)/i;
  const FINAL_RE = /\b(submit|send (my )?application|apply now|finish|complete (my )?application)\b/i;
  const NOT_NAV_RE = /\b(back|previous|prev|cancel|save (as )?draft|save for later|sign ?out|log ?out|upload|add|remove|delete)\b/i;
  const STEP_RESUME_KEY = "ezmatch_step_run_v1";

  function buttonText(el) {
    return (el.innerText || el.value || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
  }

  function stepButtons() {
    const next = [], final = [];
    const all = deepQueryAll('button, input[type="submit"], input[type="button"], a[role="button"], [role="button"]');
    for (const el of all) {
      if (!isRendered(el) || el.disabled || el.getAttribute("aria-disabled") === "true") continue;
      if (el.closest("#ezmatch-floating-widget")) continue;
      const text = buttonText(el);
      const auto = el.getAttribute("data-automation-id") || "";
      if (!text || text.length > 40) continue;
      if (FINAL_RE.test(text) || /submit/i.test(auto)) final.push(el);
      else if (NOT_NAV_RE.test(text)) continue;
      else if (NEXT_RE.test(text) || /next-?button|continue-?button/i.test(auto)) next.push(el);
    }
    return { next, final };
  }

  function stepInfo() {
    const m = (document.body.innerText || "").match(/\bstep\s+(\d+)\s*(?:of|\/)\s*(\d+)\b/i);
    const current = deepQueryAll('[aria-current="step"]').filter(isRendered)[0];
    const heading = deepQueryAll("h1, h2, h3, legend").filter(isRendered)
      .map((h) => h.innerText.trim()).find((t) => t && t.length < 80) || "";
    return {
      index: m ? Number(m[1]) : null,
      total: m ? Number(m[2]) : null,
      title: (current ? current.innerText.trim() : heading).slice(0, 80),
    };
  }

  // Changes when the form moves to another step (SPA or page load).
  function stepFingerprint() {
    const fields = deepQueryAll("input, textarea, select").filter(isRendered)
      .map((el) => el.name || el.id || getFieldTextKey(el).slice(0, 40));
    const s = stepInfo();
    return JSON.stringify([s.index, s.title, location.pathname + location.hash, fields.slice(0, 40)]);
  }

  function visibleErrors() {
    const sel = '[role="alert"], [aria-invalid="true"], [data-automation-id*="error" i], [class*="error" i]:not(input):not(select):not(textarea)';
    const texts = deepQueryAll(sel).filter(isRendered).map((e) =>
      e.getAttribute("aria-invalid") === "true" && /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)
        ? `${getQuestionLabel(e) || e.name || "a field"} is marked invalid`
        : (e.innerText || "").replace(/\s+/g, " ").trim());
    return [...new Set(texts.filter((t) => t && t.length < 200))].slice(0, 6);
  }

  async function goToNextStep(timeoutMs = 10000) {
    const { next, final } = stepButtons();
    if (!next.length) return { status: final.length ? "final_step" : "no_next_button" };
    const btn = next[next.length - 1]; // the form's own, usually last, Next
    const label = buttonText(btn);
    const before = stepFingerprint();
    const errorsBefore = new Set(visibleErrors());
    let leaving = false;
    window.addEventListener("pagehide", () => { leaving = true; }, { once: true });
    btn.click();
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      await sleep(250);
      if (leaving) return { status: "navigating", button: label };
      if (stepFingerprint() !== before) {
        await sleep(500); // let the new step finish rendering
        return { status: "advanced", button: label, step: stepInfo() };
      }
      const errors = visibleErrors().filter((e) => !errorsBefore.has(e));
      if (errors.length && Date.now() - start > 750) return { status: "errors", button: label, errors };
    }
    return { status: "unchanged", button: label };
  }

  const STEP_MESSAGES = {
    ready_to_submit: () => "Last step reached: review the application and click Submit yourself.",
    needs_review: (r) => `Stopped: ${r.fields.length} field(s) did not keep their value (${r.fields.slice(0, 2).join(", ")}).`,
    needs_input: (r) => `Stopped: answer ${r.fields.slice(0, 2).map((f) => `"${f.slice(0, 40)}"`).join(", ")}${r.fields.length > 2 ? ` and ${r.fields.length - 2} more` : ""}, then run again.`,
    errors: (r) => `Stopped: the site reported ${r.errors.slice(0, 2).join("; ")}.`,
    unchanged: (r) => `Stopped: clicking "${r.button}" did not move to another step.`,
    no_next_button: () => "Stopped: no Next or Continue button found on this step.",
    final_step: () => "Last step reached: review the application and click Submit yourself.",
    step_limit: () => "Stopped after the maximum number of steps.",
  };

  function showStepStatus(result) {
    const el = document.getElementById("ezmatch-verify-status");
    const msg = (STEP_MESSAGES[result.status] || (() => result.status))(result);
    if (el) {
      el.textContent = `${result.stepsAdvanced ? `${result.stepsAdvanced} step(s) completed. ` : ""}${msg}`;
      el.style.color = result.status === "ready_to_submit" || result.status === "final_step" ? "#059669" : "#b45309";
    }
    return msg;
  }

  async function advanceSteps(maxSteps = 12, alreadyAdvanced = 0) {
    let advanced = alreadyAdvanced;
    const finish = async (status, extra = {}) => {
      await storageSet(STEP_RESUME_KEY, null);
      const result = { status, stepsAdvanced: advanced, step: stepInfo(), ...extra };
      result.message = showStepStatus(result);
      return result;
    };
    for (let i = 0; i < maxSteps; i++) {
      const report = await runFullFill();
      const notKept = report.filter((r) => r.status === "needs_review");
      if (notKept.length) return finish("needs_review", { fields: notKept.map((r) => r.label) });
      const missing = getUnfilledRequiredFields();
      if (missing.length) return finish("needs_input", { fields: missing.map((f) => f.label || "") });
      const { next, final } = stepButtons();
      if (!next.length) return finish(final.length ? "ready_to_submit" : "no_next_button");
      // Survives a full page load: the next page's content script resumes.
      await storageSet(STEP_RESUME_KEY, { origin: location.origin, until: Date.now() + 60000,
                                          remaining: maxSteps - i - 1, advanced: advanced + 1 });
      const r = await goToNextStep();
      if (r.status === "navigating") return { status: "navigating", stepsAdvanced: advanced + 1 };
      if (r.status !== "advanced") return finish(r.status, r);
      advanced++;
    }
    return finish("step_limit");
  }

  // A multi-step run that clicked Next on a page-loading form continues here.
  async function resumeStepRunIfAny() {
    const marker = await storageGet(STEP_RESUME_KEY);
    if (!marker || marker.origin !== location.origin || marker.until < Date.now()) return;
    if (deepQueryAll("input, textarea, select").filter(isRendered).length < 1) return; // not the form's frame
    await storageSet(STEP_RESUME_KEY, null);
    const [profile, apiKey] = await Promise.all([storageGet("userProfile"), storageGet("apiKey")]);
    if (!profile) return;
    if (apiKey) CANDIDATE_PROFILE.apiKey = apiKey;
    applyRealProfile(profile);
    await sleep(800); // first render of the new step
    if (marker.remaining > 0) return advanceSteps(marker.remaining, marker.advanced || 0);
  }

  // Radio groups and <select> dropdowns are the same underlying pattern --
  // "pick exactly one of a small, known set of options" -- so they're
  // collected and answered together. Checkboxes are deliberately NOT
  // included here: a group of checkboxes is usually a genuine multi-select
  // (e.g. "which languages do you speak") with no resume-derivable answer,
  // and a lone checkbox is often a marketing/consent opt-in that should stay
  // the candidate's own choice, not an AI guess. That needs a different,
  // more careful pass than "pick one of these options" -- not implemented
  // yet, deliberately, rather than risk the same over-eager-autofill problem
  // this file has already had to walk back once (see handlePlusButtons).
  function collectChoiceGroupCandidates() {
    const candidates = [];

    findUnansweredRadioGroups().forEach((group) => {
      const optionLabels = group.map((r) => (r.labels && r.labels[0] ? r.labels[0].innerText : r.value || "").trim()).filter(Boolean);
      if (optionLabels.length < 2) return;
      const container = group[0].closest('[class*="field-entry"], [class*="fieldEntry"], [class*="form-field"], fieldset') || group[0].closest("div");
      const question = getGroupQuestionText(container, optionLabels);
      // See the matching comment in fillFromApplicationDefaults above --
      // getGroupQuestionText already enforces its own per-source quality bar.
      if (!question || isIdentityQuestion(question) || isConsentGroup(question, optionLabels)) return;
      candidates.push({ type: "radio", elements: group, optionLabels, question });
    });

    deepQueryAll("select").forEach((sel) => {
      if (sel.disabled) return;
      // A native <select> always reports SOME value (defaulting to its first
      // option), so `!sel.value` can't tell "unanswered" from "genuinely the
      // first real choice" -- treat it as unanswered only if that first
      // option itself reads like a placeholder ("Select...", "Choose one", a
      // blank string, etc.), the same signal a human relies on visually.
      const firstOptText = (sel.options[0] && sel.options[0].text || "").trim();
      const looksUnanswered = sel.selectedIndex <= 0 && /^$|select|choose|please|--/i.test(firstOptText);
      if (!looksUnanswered) return;
      const optionLabels = Array.from(sel.options).map((o) => o.text.trim()).filter(Boolean).filter((t) => !/^$|select|choose|please|--/i.test(t));
      // A genuine single-choice question (yes/no, work auth, EEO category)
      // has a handful of options. A large option count means this is really
      // an autocomplete-backed picker (school name, country, timezone --
      // confirmed real: a university-search <select> with 300+ options on
      // Palantir's Lever posting) where "the answer" isn't a fixed choice
      // the AI should pick blind -- it's a search the candidate types into.
      if (optionLabels.length < 2 || optionLabels.length > 20) return;
      // Not getQuestionLabel(sel): a <select>'s own innerText includes every
      // <option> (placeholder included), so the FIRST ancestor container
      // getQuestionLabel would fall back to almost always "succeeds" with
      // that option-list text itself rather than the real question one level
      // further up -- confirmed real on Lever's "how did you hear about
      // this opportunity" select, whose closest field-entry container's text
      // is just "Select...\nAgency or Non-Palantir Recruiter\n...". Stripping
      // ALL option text (including the placeholder, which optionLabels
      // itself deliberately excludes) while climbing from the <select>
      // itself is what actually isolates the question.
      const allOptionTexts = Array.from(sel.options).map((o) => o.text.trim()).filter(Boolean);
      const question = (sel.labels && sel.labels[0] && sel.labels[0].innerText.trim()) || getGroupQuestionText(sel, allOptionTexts);
      if (!question || question.length < 4 || isIdentityQuestion(question) || isConsentGroup(question, optionLabels)) return;
      candidates.push({ type: "select", element: sel, optionLabels, question });
    });

    return candidates;
  }

  // Answers genuinely open-ended screening questions (e.g. "Describe your
  // experience with X", "Why do you want to work here?") AND single-choice
  // radio/select questions (e.g. "Are you authorized to work in the US?")
  // that the field heuristics above correctly leave blank/unanswered, since
  // no keyword match can know what to put there. Runs AFTER the heuristic
  // pass, only on fields still empty/unanswered, and only once per page --
  // this batches everything into one Gemini call (not one per field:
  // /api/solve-questions takes the whole list of questions -- and, for
  // choice questions, their exact option text -- and returns answers in the
  // same order), and there's no point retrying every 2s on the same
  // still-unanswered fields once the first attempt already ran (succeeded,
  // failed, or found nothing to do).
  // ---------------------------------------------------------------------
  // AI field mapping: profile fields the keyword rules don't recognise
  // ---------------------------------------------------------------------
  // The rules above only know the wordings they were written for; a site
  // asking for "Surname", "Given name(s)", "Mobile" or "Town" gets nothing,
  // and fillQuestionsWithAI ignores labels under 12 characters. This asks
  // the backend which profile attribute each leftover field wants (labels
  // only -- no candidate data leaves the browser for this), then fills the
  // candidate's EXACT stored value. Answers are cached per site, so a repeat
  // visit makes no AI call. Keys match FIELD_MAP_KEYS in backend/ai_engine.py.
  const FIELD_MAP_VALUES = {
    first_name: () => CANDIDATE_PROFILE.firstName,
    last_name: () => CANDIDATE_PROFILE.lastName,
    full_name: () => CANDIDATE_PROFILE.fullName,
    email: () => CANDIDATE_PROFILE.email,
    phone: () => CANDIDATE_PROFILE.phone,
    linkedin: () => CANDIDATE_PROFILE.linkedin,
    github: () => CANDIDATE_PROFILE.github,
    website: () => CANDIDATE_PROFILE.website || CANDIDATE_PROFILE.github,
    location: () => CANDIDATE_PROFILE.location,
    current_company: () => (CANDIDATE_PROFILE.experience[currentJobIndex()] || {}).company,
    current_title: () => (CANDIDATE_PROFILE.experience[currentJobIndex()] || {}).title,
    school: () => (CANDIDATE_PROFILE.education[0] || {}).school,
    degree: () => (CANDIDATE_PROFILE.education[0] || {}).degree,
    summary: () => CANDIDATE_PROFILE.summary,
  };
  const FIELD_MAP_CACHE_KEY = "ezmatch_fieldmap_v1";
  const HONEYPOT_RE = /for robots|bots only|leave.{0,10}blank|do not (enter|fill)|don't (enter|fill)/i;

  function storageGet(key) {
    return new Promise((resolve) => {
      try { chrome.storage.local.get([key], (r) => resolve((r && r[key]) || null)); }
      catch (e) { resolve(null); }
    });
  }
  function storageSet(key, value) {
    return new Promise((resolve) => {
      try { chrome.storage.local.set({ [key]: value }, () => resolve()); }
      catch (e) { resolve(); }
    });
  }

  function isRendered(el) {
    return !!(el.offsetParent || el.getClientRects().length);
  }

  // "First name *" and "first name:" are the same question on one site.
  function normalizeFieldLabel(label) {
    return label.toLowerCase().replace(/[*✱:]+/g, " ").replace(/\s+/g, " ").trim();
  }

  // Empty, visible, editable text-like fields nothing has filled yet.
  function collectUnmappedFields() {
    const selector = 'input:not([type]), input[type="text"], input[type="email"], input[type="tel"], input[type="url"], textarea';
    return Array.from(deepQueryAll(selector))
      .filter((el) => !el.disabled && !el.readOnly && !(el.value || "").trim())
      .filter((el) => isRendered(el) && !EZMATCH_FILLED_ELEMENTS.has(el) && !LEARNED_SKIP.has(el))
      .map((el) => ({
        el,
        label: (getQuestionLabel(el) || el.getAttribute("aria-label") || el.placeholder || "").trim(),
      }))
      // Long labels are open-ended questions: fillQuestionsWithAI's job.
      .filter((c) => c.label && c.label.length <= 120 && !HONEYPOT_RE.test(c.label));
  }

  let aiMappingAttempted = false;
  async function mapFieldsWithAI() {
    // No Gemini key is fine: the backend's local classifier still answers.
    if (aiMappingAttempted) return 0;
    const candidates = collectUnmappedFields();
    if (!candidates.length) return 0;
    aiMappingAttempted = true;

    const host = location.hostname;
    const cache = (await storageGet(FIELD_MAP_CACHE_KEY)) || {};
    const siteCache = cache[host] || {};
    const unknown = candidates.filter((c) => !(normalizeFieldLabel(c.label) in siteCache));

    if (unknown.length) {
      const fields = unknown.map((c, i) => ({
        id: `m${i}`,
        label: c.label,
        type: c.el.type || c.el.tagName.toLowerCase(),
        placeholder: c.el.placeholder || "",
        name: c.el.name || "",
      }));
      try {
        const res = await fetch(`${BACKEND_BASE_URL}/api/map-dom`, {
          method: "POST",
          headers: { "Content-Type": "application/json",
                     ...(CANDIDATE_PROFILE.apiKey ? { "X-Gemini-Key": CANDIDATE_PROFILE.apiKey } : {}) },
          body: JSON.stringify({ fields }),
        });
        if (res.ok) {
          const body = await res.json();
          const mappings = body.mappings || {};
          // Only cache a SUCCESSFUL answer; "other" is a real answer too. A
          // partial answer (no Gemini key) says nothing about the fields it
          // left out, so those are asked again next time.
          unknown.forEach((c, i) => {
            const key = mappings[`m${i}`];
            if (key || !body.partial) siteCache[normalizeFieldLabel(c.label)] = key || "other";
          });
          cache[host] = siteCache;
          await storageSet(FIELD_MAP_CACHE_KEY, cache);
        } else {
          console.warn("[EzMatch Engine] AI field mapping request failed:", res.status);
        }
      } catch (err) {
        console.warn("[EzMatch Engine] AI field mapping failed:", err);
      }
    }

    let filled = 0;
    for (const c of candidates) {
      const getValue = FIELD_MAP_VALUES[siteCache[normalizeFieldLabel(c.label)]];
      const value = getValue && getValue();
      if (value && !(c.el.value || "").trim()) {
        setElementValue(c.el, value, siteCache[normalizeFieldLabel(c.label)] === "location" ? { skipBlur: true } : undefined);
        filled++;
      }
    }
    console.log(`⚡ [EzMatch Engine] AI field mapping: ${filled}/${candidates.length} field(s) filled (${unknown.length} looked up, ${candidates.length - unknown.length} from cache).`);
    return filled;
  }

  let aiAnsweringAttempted = false;
  let aiAnsweringInProgress = false;
  async function fillQuestionsWithAI() {
    if (aiAnsweringAttempted || aiAnsweringInProgress) return;
    if (!CANDIDATE_PROFILE.apiKey || !CANDIDATE_PROFILE.rawProfile) return;

    const textCandidates = [];
    deepQueryAll('input[type="text"], input:not([type]), textarea').forEach((el) => {
      if (el.value && el.value.trim()) return;
      if (el.disabled || el.readOnly || LEARNED_SKIP.has(el)) return;
      const label = getQuestionLabel(el);
      // Require a real question-shaped label (short labels are almost always
      // a mis-detected decorative/structural field, not an actual question,
      // and would just waste a slot in the batch for a junk "question").
      if (label.length < 12) return;
      // Honeypot guard -- see the matching comment in scanAndFillAllFields.
      // Belt-and-suspenders here too: an AI given this exact label might
      // recognize "do not enter if you're human" and decline on its own,
      // but a deterministic skip shouldn't depend on that.
      if (/for robots|bots only|leave.{0,10}blank|do not (enter|fill)|don't (enter|fill)/i.test(label.toLowerCase())) return;
      textCandidates.push({ el, label });
    });

    const choiceCandidates = collectChoiceGroupCandidates();

    if (!textCandidates.length && !choiceCandidates.length) { aiAnsweringAttempted = true; return; }

    aiAnsweringAttempted = true;
    aiAnsweringInProgress = true;
    const allQuestions = [...textCandidates.map((c) => c.label), ...choiceCandidates.map((c) => c.question)];
    const allOptions = [...textCandidates.map(() => null), ...choiceCandidates.map((c) => c.optionLabels)];
    console.log(`⚡ [EzMatch Engine] Sending ${allQuestions.length} question(s) to AI (${choiceCandidates.length} multiple-choice):`, allQuestions);
    try {
      const res = await fetch(`${BACKEND_BASE_URL}/api/solve-questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Gemini-Key": CANDIDATE_PROFILE.apiKey },
        body: JSON.stringify({
          resumeData: CANDIDATE_PROFILE.rawProfile,
          questions: allQuestions,
          options: allOptions,
        }),
      });
      if (!res.ok) {
        console.warn("[EzMatch Engine] AI question-answering request failed:", res.status);
        return;
      }
      const data = await res.json();
      const answers = data.answers || [];

      textCandidates.forEach((c, i) => {
        if (answers[i]) setElementValue(c.el, answers[i]);
      });

      let choiceFilled = 0;
      choiceCandidates.forEach((c, i) => {
        const answer = answers[textCandidates.length + i];
        if (!answer) return;
        if (c.type === "radio") {
          const idx = c.optionLabels.indexOf(answer);
          if (idx !== -1) { c.elements[idx].click(); markFilled(c.elements[idx]); choiceFilled++; }
        } else if (c.type === "select") {
          const opt = Array.from(c.element.options).find((o) => o.text.trim() === answer);
          if (opt) {
            c.element.value = opt.value;
            c.element.dispatchEvent(new Event("change", { bubbles: true }));
            markFilled(c.element);
            choiceFilled++;
          }
        }
      });
      console.log(`⚡ [EzMatch Engine] AI answered ${answers.filter(Boolean).length}/${allQuestions.length} question(s) (${choiceFilled}/${choiceCandidates.length} multiple-choice applied).`);
    } catch (err) {
      console.warn("[EzMatch Engine] AI question-answering failed:", err);
    } finally {
      aiAnsweringInProgress = false;
    }
  }

  // "Help me write" -- an on-demand, per-field version of fillQuestionsWithAI
  // above, styled after Edge's own built-in text-field assist popup. That
  // batched pass answers every open-ended question it finds automatically,
  // once, with no way to ask for just one field or to re-run it; this is
  // for the case where the candidate wants AI help with ONE specific
  // question, on their own terms -- shown as a small chip near whichever
  // eligible field currently has focus, not something that fires itself.
  let helpMeWriteChip = null;
  let helpMeWriteHideTimer = null;
  let helpMeWriteTargetEl = null;

  function isHelpMeWriteEligible(el) {
    if (!el || !CANDIDATE_PROFILE.apiKey || !CANDIDATE_PROFILE.rawProfile) return false;
    const isTextField = el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && (el.type === "text" || !el.type));
    if (!isTextField) return false;
    if (el.disabled || el.readOnly) return false;
    if (el.value && el.value.trim()) return false;
    const label = getQuestionLabel(el);
    if (label.length < 12) return false;
    if (isIdentityQuestion(label) || isConsentQuestion(label)) return false;
    return true;
  }

  function ensureHelpMeWriteChip() {
    if (helpMeWriteChip) return helpMeWriteChip;
    const chip = document.createElement("div");
    chip.id = "ezmatch-help-write-chip";
    chip.style.cssText = `
      position: fixed;
      display: none;
      align-items: center;
      gap: 6px;
      background: #1f1f1f;
      color: #e5e7eb;
      padding: 7px 12px;
      border-radius: 8px;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 6px 16px rgba(0,0,0,0.35);
      z-index: 2147483647;
      user-select: none;
      transition: opacity 0.12s ease;
    `;
    chip.innerHTML = `<span style="font-size: 13px;">✨</span><span id="ezmatch-help-write-label">Help me write</span>`;
    document.body.appendChild(chip);
    // Clicking the chip blurs the target field before the click handler
    // runs (focusout fires first) -- without suppressing the hide timer
    // here, the chip would already be gone by the time the click lands.
    chip.addEventListener("mousedown", (e) => {
      e.preventDefault();
      clearTimeout(helpMeWriteHideTimer);
    });
    chip.addEventListener("click", onHelpMeWriteClick);
    helpMeWriteChip = chip;
    return chip;
  }

  function positionHelpMeWriteChip(el) {
    const chip = ensureHelpMeWriteChip();
    const rect = el.getBoundingClientRect();
    chip.style.left = `${Math.max(8, rect.right - 150)}px`;
    chip.style.top = `${rect.bottom + 6}px`;
    chip.style.display = "flex";
    chip.style.opacity = "1";
  }

  function hideHelpMeWriteChip() {
    if (helpMeWriteChip) helpMeWriteChip.style.display = "none";
  }

  async function onHelpMeWriteClick() {
    const el = helpMeWriteTargetEl;
    const chip = helpMeWriteChip;
    if (!el || !chip) return;
    const label = getQuestionLabel(el);
    if (!label) { hideHelpMeWriteChip(); return; }

    const labelSpan = document.getElementById("ezmatch-help-write-label");
    chip.style.cursor = "default";
    if (labelSpan) labelSpan.textContent = "Thinking...";

    try {
      const res = await fetch(`${BACKEND_BASE_URL}/api/solve-questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Gemini-Key": CANDIDATE_PROFILE.apiKey },
        body: JSON.stringify({
          resumeData: CANDIDATE_PROFILE.rawProfile,
          questions: [label],
          options: [null],
        }),
      });
      const data = res.ok ? await res.json() : null;
      const answer = data && data.answers && data.answers[0];
      if (answer) {
        setElementValue(el, answer);
        el.focus();
      } else if (labelSpan) {
        labelSpan.textContent = "Couldn't write an answer";
        setTimeout(hideHelpMeWriteChip, 1800);
        return;
      }
    } catch (err) {
      console.warn("[EzMatch Engine] Help me write failed:", err);
      if (labelSpan) labelSpan.textContent = "Something went wrong";
      setTimeout(hideHelpMeWriteChip, 1800);
      return;
    } finally {
      chip.style.cursor = "pointer";
    }
    hideHelpMeWriteChip();
  }

  document.addEventListener("focusin", (e) => {
    const el = e.target;
    if (!isHelpMeWriteEligible(el)) return;
    helpMeWriteTargetEl = el;
    positionHelpMeWriteChip(el);
    const labelSpan = document.getElementById("ezmatch-help-write-label");
    if (labelSpan) labelSpan.textContent = "Help me write";
  });

  document.addEventListener("focusout", (e) => {
    if (e.target !== helpMeWriteTargetEl) return;
    // Short grace period: the chip's own mousedown handler cancels this
    // timer, so a real click on the chip survives the field's focusout;
    // any other blur (tabbing away, clicking elsewhere on the page) hides
    // it as normal.
    helpMeWriteHideTimer = setTimeout(hideHelpMeWriteChip, 150);
  });

  window.addEventListener("scroll", () => {
    if (helpMeWriteTargetEl && helpMeWriteChip && helpMeWriteChip.style.display !== "none") {
      positionHelpMeWriteChip(helpMeWriteTargetEl);
    }
  }, true);

  // Dynamic '+' Button Handler for Work Experience & Education History.
  // scanAndFillAllFields() re-runs every 2s (to catch newly-rendered fields
  // on dynamic forms), so this must only ever add as many extra entries as
  // the candidate actually HAS -- otherwise it clicks the same "+" again on
  // every tick forever, creating unbounded blank entries.
  //
  // This counts how many company/school fields are ALREADY on the page and
  // compares that to the real profile's entry count -- rather than tracking
  // "have I clicked this button before" on the button element itself (a
  // prior version of this function did that via a dataset attribute). That
  // approach breaks on real ATS forms: React-based ones (Greenhouse, Lever,
  // Workday, etc.) commonly replace the "+" button with a brand-new DOM node
  // after each click as part of re-rendering the section, which silently
  // resets any state stored on the old node -- so the click count was
  // effectively always zero and it kept adding blocks forever. Counting the
  // page's actual current state instead is correct regardless of whether the
  // button node survives across renders.
  function handlePlusButtons() {
    const expTarget = (CANDIDATE_PROFILE.experience || []).length || 1;
    const eduTarget = (CANDIDATE_PROFILE.education || []).length || 1;
    const currentExpBlocks = countFieldsMatching((tk) => tk.includes("company") || tk.includes("employer") || tk.includes("organization"));
    const currentEduBlocks = countFieldsMatching((tk) => tk.includes("school") || tk.includes("university") || tk.includes("college"));

    let expSatisfied = currentExpBlocks >= expTarget;
    let eduSatisfied = currentEduBlocks >= eduTarget;
    if (expSatisfied && eduSatisfied) return;

    const btns = Array.from(deepQueryAll('button, a, div[role="button"], span[role="button"]'));
    for (const b of btns) {
      if (expSatisfied && eduSatisfied) break;
      const txt = (b.innerText || b.getAttribute('aria-label') || "").trim().toLowerCase();
      // Short control labels only, and "add" as a word: substring matching
      // also hit "address", "additional information" and "network".
      if (txt.length > 40 || !(/\badd\b/.test(txt) || txt.startsWith("+"))) continue;

      if (!expSatisfied && /\b(experience|work|position|employment|job)\b/.test(txt)) {
        console.log("⚡ [EzMatch Engine] Clicking '+' experience button (have", currentExpBlocks, "/ need", expTarget, "):", b);
        if (safeClick(b)) expSatisfied = true; // one click per pass; re-count on the next 2s tick once the DOM updates
      } else if (!eduSatisfied && /\b(education|school|degree)\b/.test(txt)) {
        console.log("⚡ [EzMatch Engine] Clicking '+' education button (have", currentEduBlocks, "/ need", eduTarget, "):", b);
        if (safeClick(b)) eduSatisfied = true;
      }
    }
  }

  // Clicks a page control for its in-page effect only: never navigates away
  // and never submits a form. Found by the tests/autofill harness on
  // BreezyHR, whose "Add Education" is <a href="" ng-click="...">: if the
  // page's own handler isn't bound yet, a plain click reloads the page and
  // throws away everything filled so far. Returns false if it refused.
  function safeClick(el) {
    if (el.tagName === "A") {
      const href = (el.getAttribute("href") || "").trim();
      if (href && href !== "#" && !href.startsWith("#") && !/^javascript:/i.test(href)) return false;
    }
    const blockDefault = (e) => e.preventDefault();
    const form = el.closest("form");
    // preventDefault stops navigation/submission without stopping the
    // page's own click handlers, which still run and add the new block.
    if (el.tagName === "A") el.addEventListener("click", blockDefault, { once: true });
    if (form) form.addEventListener("submit", blockDefault, { capture: true });
    try {
      el.click();
      return true;
    } catch (e) {
      return false;
    } finally {
      if (form) form.removeEventListener("submit", blockDefault, { capture: true });
    }
  }

  // Core Robust Form Scanner & Filler
  function scanAndFillAllFields() {
    handlePlusButtons();

    let filledCount = 0;
    const filledStatus = {
      name: false,
      email: false,
      phone: false,
      resume: false,
      coverLetter: false,
      experience: false,
      education: false,
      eeo: false,
      totalCount: 0
    };

    // Find all inputs, select dropdowns, textareas across document
    const elements = Array.from(deepQueryAll('input, textarea, select'));
    filledStatus.totalCount = elements.length;

    // Repeated "Add another experience/education" blocks render their fields
    // in DOM order: company/school field first, then that same block's
    // title/dates/degree. Tracking a "current block" index -- advanced each
    // time a new company/school field is seen -- lets each block bind to its
    // OWN entry instead of every block repeating experience[0]/education[0].
    let currentExpIdx = -1;
    let currentEduIdx = -1;

    elements.forEach(el => {
      if (el.type === "hidden" || el.type === "submit" || el.type === "button") return;

      const id = (el.id || "").toLowerCase();
      const name = (el.name || "").toLowerCase();
      const placeholder = (el.placeholder || "").toLowerCase();
      const textKey = getFieldTextKey(el);
      // The field's OWN directly-associated <label> text, trimmed -- used
      // where an EXACT match is needed (see "Name" below) instead of the
      // broader textKey substring blob, which would also match inside
      // "Company Name"/"School Name"/etc. (different, unrelated fields).
      const directLabelText = (el.labels && el.labels[0] ? el.labels[0].innerText : "").trim().toLowerCase();

      // Honeypot fields: deliberately hidden or visually-hidden inputs some
      // ATS forms include purely to trap bots (their label -- read by
      // screen readers/scrapers, never seen by a real applicant -- says as
      // much: "for robots only, do not enter if you're human"). Confirmed
      // real on Workday: a field labeled exactly that way got filled with
      // the candidate's GitHub URL because its wording also happened to
      // contain "website", which the portfolio/website matcher elsewhere
      // in this function otherwise treats as a legitimate field. Filling a
      // honeypot is exactly the tell an anti-bot system is designed to
      // catch -- a real 'auto'-mode submission with this filled in would
      // likely get flagged or silently rejected. Skip before any other
      // classification runs, regardless of what else the label matches.
      if (/for robots|bots only|leave.{0,10}blank|do not (enter|fill)|don't (enter|fill)/i.test(textKey)) return;

      // What the candidate's own corrections taught comes before the rules.
      if (applyLearned(el)) return;

      // First/Last/Full Name, Email, and Phone are all real, short-answer
      // ATS fields -- never a <textarea> on any real platform seen so far.
      // Without this guard, a genuinely open-ended <textarea> question whose
      // wording happens to mention one of these words in passing (confirmed
      // real: "please provide their full name and relationship to them" on
      // a relative-at-company question) gets misclassified and steals the
      // field away from fillQuestionsWithAI() below -- which only answers
      // fields still empty by the time it runs -- with the candidate's own
      // name/email/phone instead of a real answer to the actual question.
      const isTextarea = el.tagName === "TEXTAREA";
      // First Name -- excludes "referred"/"referral"/"reference" text:
      // confirmed real on a live JazzHR posting, "Who referred you to this
      // position? Enter their first and last name here." is a real,
      // correctly-scoped, single field's own label (asking about a
      // REFERRER, not the candidate) that still legitimately contains the
      // substring "last name" as part of its own genuine wording, not
      // pollution from a neighboring field -- so the length-cap/container-
      // scoping fix elsewhere in this file doesn't (and structurally
      // can't) catch this one. Candidates' own name fields are never
      // themselves phrased around a third party being referred/referenced.
      if (!isTextarea && !textKey.includes("referred") && !textKey.includes("referral") && !textKey.includes("reference") && (textKey.includes("first name") || textKey.includes("given name") || id.includes("first_name") || name.includes("first_name") || name.includes("fname"))) {
        if (!el.value) { setElementValue(el, CANDIDATE_PROFILE.firstName); filledStatus.name = true; filledCount++; }
      }
      // Last Name -- same referral/reference exclusion as First Name above.
      else if (!isTextarea && !textKey.includes("referred") && !textKey.includes("referral") && !textKey.includes("reference") && (textKey.includes("last name") || textKey.includes("family name") || id.includes("last_name") || name.includes("last_name") || name.includes("lname"))) {
        if (!el.value) { setElementValue(el, CANDIDATE_PROFILE.lastName); filledStatus.name = true; filledCount++; }
      }
      // Full Name -- directLabelText === "name" (confirmed real: Ashby just
      // labels this field "Name", no "full"/"legal" qualifier at all, which
      // none of the substring checks below ever matched) is an EXACT match
      // on the field's own direct label, so it's safe from the "Company
      // Name"/"School Name" collision risk a broader textKey.includes("name")
      // would have -- those have different exact label text entirely.
      else if (!isTextarea && el.type !== "email" && (
        // The field's OWN direct attributes (never shared/polluted by a
        // sibling field's text) -- trusted unconditionally.
        id === "name" || name === "name" || placeholder.includes("full name") || directLabelText === "name" ||
        // The broader textKey blob, which climbs to the nearest ancestor
        // div and so CAN pick up sibling fields' text when a site doesn't
        // wrap each field individually -- confirmed real on a live
        // BreezyHR posting, where the nearest div for ALL THREE of Full
        // Name/Email/Phone was one shared "Personal Details" section
        // ("Full Name / Email Address / Phone Number" all concatenated),
        // so the EMAIL and PHONE inputs' own blobs also contained "full
        // name" and got claimed by this branch -- entering it (even though
        // the inner guard below then correctly refused to overwrite them)
        // meant they never fell through to their own correct Email/Phone
        // branches either, since only one else-if branch runs per field.
        // Requiring the blob NOT also look like an email/phone field in
        // the outer condition (not just the inner guard) is what lets them
        // actually reach those branches now.
        ((textKey.includes("full name") || textKey.includes("legal name")) && !textKey.includes("email") && !textKey.includes("phone"))
      )) {
        if (!el.value && !textKey.includes("company") && !textKey.includes("first") && !textKey.includes("last") && !textKey.includes("school") && !textKey.includes("university")) {
          setElementValue(el, CANDIDATE_PROFILE.fullName);
          filledStatus.name = true;
          filledCount++;
        }
      }
      // Email
      else if (!isTextarea && (
        // Own attributes, trusted unconditionally -- see the Full Name
        // branch's comment above for why that distinction matters.
        el.type === "email" || id.includes("email") || name.includes("email") ||
        (textKey.includes("email") && !textKey.includes("phone"))
      )) {
        if (!el.value) { setElementValue(el, CANDIDATE_PROFILE.email); filledStatus.email = true; filledCount++; }
      }
      // Phone
      else if (!isTextarea && (
        el.type === "tel" || id.includes("phone") || name.includes("phone") ||
        ((textKey.includes("phone") || textKey.includes("telephone")) && !textKey.includes("email"))
      )) {
        // A phone widget pre-filled with just a dial code ("+31", "+1 US",
        // intl-tel-input style; seen on Recruitee) still counts as empty --
        // it was being skipped as "already filled". Keep the dial code when
        // the profile number has none of its own.
        const dial = /^\s*(\+\d{1,4})\b[\sA-Z]*$/.exec(el.value || "");
        if (!el.value || dial) {
          const phone = CANDIDATE_PROFILE.phone || "";
          setElementValue(el, dial && phone && !phone.trim().startsWith("+") ? `${dial[1]} ${phone}` : phone);
          filledStatus.phone = true; filledCount++;
        }
      }
      // ATS account password -- el.type === "password" is the reliable
      // signal (works regardless of label wording, e.g. UltiPro/UKG's
      // login-gate page before the real application form). Excludes
      // "portfolio" so a password-protected-portfolio field (real, seen on
      // Ashby) doesn't get the candidate's ATS account password stuffed
      // into it -- we have no data for that separate credential, so it's
      // correctly left unfilled rather than filled wrong. Naturally also
      // fills "confirm password" fields the same way, since those are
      // password-type inputs too.
      else if ((el.type === "password" || textKey.includes("password")) && !textKey.includes("portfolio")) {
        if (!el.value && CANDIDATE_PROFILE.atsAccountPassword) {
          setElementValue(el, CANDIDATE_PROFILE.atsAccountPassword);
          filledCount++;
        }
      }
      // GitHub -- checked BEFORE the ATS-username branch below. Ashby's
      // "Github: Please provide your GitHub username" (caught by the
      // tests/autofill harness) otherwise matched "username" first and got
      // the candidate's ATS LOGIN username. When the field asks for a
      // username rather than a URL, fill the handle taken from the profile's
      // GitHub URL.
      else if (textKey.includes("github")) {
        if (!el.value) {
          const asksForHandle = textKey.includes("username") && !/\b(url|link)\b/.test(textKey);
          setElementValue(el, asksForHandle ? githubHandle(CANDIDATE_PROFILE.github) : CANDIDATE_PROFILE.github);
          filledCount++;
        }
      }
      // ATS account username -- same login/account-creation pages as the
      // password field above, but some (e.g. the real UltiPro/UKG page this
      // was built from) ask for a username distinct from email. Checked
      // after Email above, so a combined "Username or email" field already
      // matched there and gets the email instead, a reasonable default.
      // Only on a real account form (one with a password field) and never
      // for a username on some OTHER platform: GitLab's "What is your GitLab
      // username?" screening question was getting the ATS login username.
      else if ((textKey.includes("username") || textKey.includes("user name")) &&
               formHasPasswordField(el) && !OTHER_PLATFORM_RE.test(textKey)) {
        if (!el.value && CANDIDATE_PROFILE.username) {
          setElementValue(el, CANDIDATE_PROFILE.username);
          filledCount++;
        }
      }
      // LinkedIn
      else if (textKey.includes("linkedin")) {
        if (!el.value) { setElementValue(el, CANDIDATE_PROFILE.linkedin); filledCount++; }
      }
      // Portfolio / personal website -- kept separate from GitHub (see the
      // applyRealProfile comment above); falls back to GitHub only if no
      // distinct website was ever provided, rather than always duplicating it.
      // Excludes "password" (confirmed real: Ashby's "Portfolio Password"
      // field -- for password-protected portfolios -- was getting the
      // website URL stuffed into it, not a password).
      else if ((textKey.includes("portfolio") || textKey.includes("website")) && !textKey.includes("password")) {
        if (!el.value) { setElementValue(el, CANDIDATE_PROFILE.website || CANDIDATE_PROFILE.github); filledCount++; }
      }
      // Current location / city -- excludes radio/checkbox/select rather
      // than "contains a ?", which used to also exclude a real, genuine
      // open-ended text question ("Where are you located?", confirmed on a
      // real Ashby posting) just for ending in a question mark. The actual
      // risk this was guarding against is a relocate-style Yes/No radio or
      // dropdown mentioning "location" in its surrounding text -- those are
      // covered by their element type here instead, which doesn't also
      // block a real free-text question phrased as a question.
      // Also excludes yes/no questions that merely MENTION a location --
      // GitLab's "Will you ... require sponsorship for a visa to remain in
      // your current location?" (a react-select dropdown) was getting the
      // candidate's city typed into it.
      else if ((textKey.includes("location") || textKey.includes("located") || LOCATION_PHRASE_RE.test(textKey)) && !LOCATION_QUESTION_EXCLUDE_RE.test(textKey) && el.tagName !== "SELECT" && el.type !== "radio" && el.type !== "checkbox") {
        if (!el.value) { setElementValue(el, CANDIDATE_PROFILE.location, { skipBlur: true }); filledCount++; }
      }
      // Cover Letter
      else if (textKey.includes("cover letter") || textKey.includes("coverletter") || textKey.includes("letter to manager")) {
        if (!el.value) { setElementValue(el, getTailoredCoverLetter()); filledStatus.coverLetter = true; filledCount++; }
      }
      // Professional Summary. Deliberately narrow: a generic catch-all like
      // "tell us about..." matches many unrelated open-ended questions
      // (e.g. "tell us about a challenge you faced"), which previously all
      // received the identical canned summary text. Only match phrasings
      // that are actually asking for a professional summary/bio.
      else if (textKey.includes("professional summary") || textKey.includes("career summary") || textKey.includes("summary of qualifications") || textKey.includes("about yourself") || (textKey.includes("summary") && !textKey.includes("experience") && !textKey.includes("education") && !textKey.includes("compensation"))) {
        if (!el.value) { setElementValue(el, CANDIDATE_PROFILE.summary); filledStatus.coverLetter = true; filledCount++; }
      }
      // School / University -- start of a new education block. Same
      // question-shaped-text guard as Company/Employer below: a real field
      // label is a short noun phrase, not a sentence ending in "?".
      else if ((textKey.includes("school") || textKey.includes("university") || textKey.includes("college")) && !textKey.includes("?")) {
        if (!el.value) {
          currentEduIdx = Math.min(currentEduIdx + 1, CANDIDATE_PROFILE.education.length - 1);
          const edu = CANDIDATE_PROFILE.education[Math.max(currentEduIdx, 0)];
          if (edu) {
            setElementValue(el, edu.school);
            filledStatus.education = true;
            filledCount++;
          }
        }
      }
      // Degree -- belongs to whichever education block we most recently entered
      else if (textKey.includes("degree") && !textKey.includes("?")) {
        const edu = CANDIDATE_PROFILE.education[Math.max(currentEduIdx, 0)];
        if (!el.value && edu) {
          setElementValue(el, edu.degree);
          filledStatus.education = true;
          filledCount++;
        }
      }
      // Company / Employer -- start of a new experience block. Deliberately
      // excludes question-shaped text: a real "Company" field label is a
      // short noun phrase, never a sentence ending in "?" -- but plenty of
      // legal/screening questions ("Are you subject to any employment
      // agreements... with your current employer or a past employer?")
      // contain "employer"/"employment" as a substring while asking something
      // completely different. Without this guard, that question was getting
      // filled with the candidate's company name instead of left for a real
      // yes/no answer.
      else if (
        (textKey.includes("company") || textKey.includes("employer") || textKey.includes("organization")) &&
        !textKey.includes("?") &&
        !textKey.includes("agreement") &&
        !textKey.includes("restrict")
      ) {
        if (!el.value) {
          // "Current company" is the ongoing job, wherever it sits in the
          // profile; repeated "Work Experience N" blocks follow profile order.
          currentExpIdx = CURRENT_JOB_RE.test(textKey)
            ? currentJobIndex()
            : Math.min(currentExpIdx + 1, CANDIDATE_PROFILE.experience.length - 1);
          const exp = CANDIDATE_PROFILE.experience[Math.max(currentExpIdx, 0)];
          if (exp) {
            setElementValue(el, exp.company);
            filledStatus.experience = true;
            filledCount++;
          }
        }
      }
      // Job Title -- belongs to whichever experience block we most recently
      // entered. `role` and bare `title` are dangerously common substrings
      // in unrelated screening questions (confirmed on a real GitLab posting:
      // "...experience in a sales development... or outbound sales role
      // within the technology industry?" was getting filled with the
      // candidate's job title). Same question-shaped-text guard as the
      // Company/School/Degree matchers above.
      else if ((textKey.includes("job title") || textKey.includes("role") || (textKey.includes("title") && !textKey.includes("prefix"))) && !textKey.includes("?")) {
        const exp = CANDIDATE_PROFILE.experience[CURRENT_JOB_RE.test(textKey) ? currentJobIndex() : Math.max(currentExpIdx, 0)];
        if (!el.value && exp) {
          setElementValue(el, exp.title);
          filledStatus.experience = true;
          filledCount++;
        }
      }
      // Start Date (MM/YYYY) of a work-history entry -- NOT the same thing
      // as "Available to Start"/"Date available to start work", a distinct,
      // common real-world question asking when the CANDIDATE could start
      // THIS job, not when a PAST job began. Confirmed real on a live
      // Paylocity posting: that field's own id/name attribute literally
      // contained "startdate" (a common internal ATS field-naming
      // convention for any start-date-shaped input, reused across both
      // meanings), which the keyword match below can't otherwise tell
      // apart from a genuine work-history start-date field -- it was
      // getting filled with the candidate's most recent past job's start
      // year, which is simply wrong. There's no real "available to start"
      // date in the profile schema (only a Yes/No startImmediately flag,
      // handled separately via APPLICATION_DEFAULT_RULES for radio/select
      // questions), so leaving this phrasing blank is more honest than a
      // fabricated wrong date.
      // Also not "desired/earliest starting date" or anything bundled with
      // salary expectations -- Teamtailor's "Please provide your salary
      // expectations and desired starting date" got a PAST job's start date.
      else if ((textKey.includes("start date") || id.includes("start_date") || name.includes("start_date") || (textKey.includes("start") && textKey.includes("date"))) && !textKey.includes("?") && !textKey.includes("available") && !FUTURE_START_RE.test(textKey)) {
        const exp = CANDIDATE_PROFILE.experience[Math.max(currentExpIdx, 0)];
        if (!el.value && exp) {
          const startDateVal = exp.startDate || "01/2024";
          setElementValue(el, startDateVal.includes("-") ? startDateVal.replace("-", "/") : startDateVal);
          filledCount++;
        }
      }
      // End Date (MM/YYYY)
      else if ((textKey.includes("end date") || id.includes("end_date") || name.includes("end_date") || (textKey.includes("end") && textKey.includes("date"))) && !textKey.includes("?")) {
        const exp = CANDIDATE_PROFILE.experience[Math.max(currentExpIdx, 0)];
        if (!el.value && exp) {
          const endDateVal = exp.endDate || "Present";
          if (endDateVal !== "Present") setElementValue(el, endDateVal.includes("-") ? endDateVal.replace("-", "/") : endDateVal);
          filledCount++;
        }
      }
      // Currently Work Here Checkbox
      else if (el.type === "checkbox" && (textKey.includes("currently work") || textKey.includes("current job") || textKey.includes("presently"))) {
        if (!el.checked) {
          el.click();
          el.checked = true;
          el.dispatchEvent(new Event('change', { bubbles: true }));
          markFilled(el);
          filledCount++;
        }
      }
      // Dropdowns (gender/race/veteran/disability/sponsorship, etc.) used to
      // be auto-guessed right here -- unconditionally defaulting gender to
      // "Male" and veteran/disability/sponsorship to "No" for every
      // candidate, with no way to know if that was ever correct. Removed:
      // these are now handled (or, for identity questions, deliberately
      // left alone) by fillQuestionsWithAI() below, which reasons from the
      // real resume via Gemini instead of a blind hardcoded default, and
      // categorically refuses to guess on identity questions at all rather
      // than picking a "safe-sounding" default that's still just a guess.
    });

    // Resume counts as done only when a file is actually attached -- this
    // used to report true whenever ANY file input merely existed.
    filledStatus.resume = Array.from(deepQueryAll('input[type="file"]'))
      .some((el) => el.files && el.files.length > 0);

    // Cumulative (not pass-relative) status for the widget's category
    // badges -- filledStatus.name/email/phone/coverLetter/experience/
    // education above only reflect fields filled THIS pass (the `if
    // (!el.value)` guards above correctly skip re-filling already-filled
    // fields, but that also means those flags silently go back to false on
    // every scan after the first one that actually wrote something). This
    // read-only pass checks current DOM state directly instead, so the
    // widget stays accurate across every repeat scan (it re-runs every
    // 2s), not just the first.
    const hasValue = (el) => (el.value || "").toString().trim().length > 0;
    if (elements.some((el) => { const k = getFieldTextKey(el); return (k.includes("first name") || k.includes("last name") || k.includes("full name") || k.includes("legal name")) && hasValue(el); })) filledStatus.name = true;
    if (elements.some((el) => getFieldTextKey(el).includes("email") && hasValue(el))) filledStatus.email = true;
    if (elements.some((el) => getFieldTextKey(el).includes("phone") && hasValue(el))) filledStatus.phone = true;
    if (elements.some((el) => { const k = getFieldTextKey(el); return (k.includes("cover letter") || k.includes("professional summary") || k.includes("career summary")) && hasValue(el); })) filledStatus.coverLetter = true;
    if (elements.some((el) => { const k = getFieldTextKey(el); return (k.includes("school") || k.includes("university") || k.includes("college")) && hasValue(el); })) filledStatus.education = true;
    if (elements.some((el) => { const k = getFieldTextKey(el); return (k.includes("company") || k.includes("employer")) && hasValue(el); })) filledStatus.experience = true;

    filledStatus.filledCount = filledCount;
    // A true snapshot of how many fields currently hold a value (ours or
    // the candidate's own manual edits), not just this pass's incremental
    // fill count -- filledCount alone drops to ~0 on repeat scans once
    // everything's already filled (the !el.value guards correctly skip
    // re-filling), which would make the widget's summary look like nothing
    // had been filled at all by the second 2s re-scan.
    filledStatus.currentlyFilledCount = elements.filter((el) => {
      if (el.type === "checkbox" || el.type === "radio") return el.checked;
      return (el.value || "").toString().trim().length > 0;
    }).length;

    console.log(`⚡ [EzMatch Engine] Scan complete. Filled ${filledCount} elements.`);

    // Report back to parent workspace iframe
    try {
      window.parent.postMessage({
        type: "EZMATCH_SCAN_RESULTS",
        data: filledStatus
      }, "*");
    } catch(e){}

    // Retried on every scan (idempotent -- no-ops if already created or if
    // there's still nothing to fill), not just once at page load: a
    // dynamic React/Vue ATS form can still be empty at the very first
    // 500ms check and only render its real fields a second or two later.
    createEzMatchFloatingWidget();
    updateInjectedWidgetUI(filledStatus);
    return filledStatus;
  }

  let widgetDismissedForThisPage = false;

  // Finds the real submit/apply button on the page for the widget's Submit
  // button -- document.querySelector has no text-matching pseudo-class (the
  // :has-text() used elsewhere in this file is a Playwright-only extension,
  // not real CSS), so this walks visible buttons/links and matches on their
  // actual text instead.
  function findRealSubmitButton() {
    const explicit = document.querySelector("button[data-ui='apply-button']");
    if (explicit) return explicit;
    const textMatch = /^submit(\s+application)?$|^apply(\s+now)?$|^send application$/i;
    const candidates = Array.from(deepQueryAll("button, input[type='submit'], a[role='button']"));
    return candidates.find((el) => {
      if (!(el.offsetParent !== null || el.getClientRects().length > 0)) return false;
      const text = (el.innerText || el.value || "").trim();
      return text && textMatch.test(text);
    }) || null;
  }

  // Manual, user-initiated submit (the widget's button, not the automated
  // backend flow) -- finds the real submit button and actually clicks it,
  // after an explicit confirm since this is a real, consequential action on
  // whatever real site the extension is running on. Replaces the previous
  // version of this button, which only showed a fake "submitted!" alert and
  // never touched the real page at all.
  function attemptRealSubmit() {
    const btn = findRealSubmitButton();
    if (!btn) {
      alert("Couldn't find a Submit button on this page -- you may need to submit it manually.");
      return;
    }
    const label = (btn.innerText || btn.value || "Submit").trim();
    if (!confirm(`This will click "${label}" and submit the real application on this page. Continue?`)) return;
    btn.click();
  }

  function refreshWidgetHeader() {
    const avatar = document.getElementById("ezmatch-avatar");
    if (!avatar) return;
    const name = (CANDIDATE_PROFILE.fullName || "").trim();
    avatar.textContent = name ? name.charAt(0).toUpperCase() : "?";
    const nameEl = document.getElementById("ezmatch-name");
    const emailEl = document.getElementById("ezmatch-email");
    if (nameEl) nameEl.textContent = name || "No profile loaded yet";
    if (emailEl) emailEl.textContent = CANDIDATE_PROFILE.email || "Open the extension popup to load your profile";
  }

  const WIDGET_BADGE_STYLES = {
    pending: { color: "#94a3b8", icon: "○" },
    done: { color: "#059669", icon: "✓" },
    warn: { color: "#d97706", icon: "⚠" },
    none: { color: "#94a3b8", icon: "—" },
  };

  // "Attached" once a file is really in an upload field (the extension
  // attaches the resume itself now); "Upload manually" only when there is a
  // field but no stored resume file to attach.
  function updateResumeBadge() {
    const fileInputs = deepQueryAll('input[type="file"]');
    if (!fileInputs.length) return setWidgetBadge("ezmatch-badge-resume", "none", "No resume field");
    if (fileInputs.some((el) => el.files && el.files.length)) return setWidgetBadge("ezmatch-badge-resume", "done", "Attached");
    setWidgetBadge("ezmatch-badge-resume", "warn", CANDIDATE_PROFILE.resumeFile ? "Not attached" : "Upload manually");
  }

  function setWidgetBadge(id, state, label) {
    const el = document.getElementById(id);
    if (!el) return;
    const s = WIDGET_BADGE_STYLES[state] || WIDGET_BADGE_STYLES.pending;
    el.textContent = `${s.icon} ${label}`;
    el.style.color = s.color;
  }

  // Create EzMatch Injected Floating Widget DOM. Only appears on pages that
  // actually have form fields -- previously showed on every page the
  // extension was active on, including ones with nothing to fill.
  function createEzMatchFloatingWidget() {
    if (widgetDismissedForThisPage) return;
    if (document.getElementById("ezmatch-floating-widget")) return;
    if (deepQueryAll("input, textarea, select").length === 0) return;

    const container = document.createElement("div");
    container.id = "ezmatch-floating-widget";
    container.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      width: 300px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      box-shadow: 0 12px 32px -8px rgba(15, 23, 42, 0.22), 0 4px 10px -4px rgba(15, 23, 42, 0.1);
      z-index: 2147483647;
      font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
      color: #0f172a;
      overflow: hidden;
      transition: opacity 0.2s ease, transform 0.2s ease;
    `;

    container.innerHTML = `
      <div style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 12px 14px; display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="background: #10b981; color: #ffffff; border-radius: 50%; width: 20px; height: 20px; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 900;">⚡</span>
          <span style="font-size: 12px; font-weight: 800; letter-spacing: 0.4px; color: #f8fafc;">EZMATCH AUTO-APPLY</span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="background: rgba(16,185,129,0.18); color: #6ee7b7; border: 1px solid rgba(110,231,183,0.3); font-size: 9.5px; padding: 2px 7px; border-radius: 10px; font-weight: 700;">ACTIVE</span>
          <button id="ezmatch-close-btn" title="Dismiss" style="background: none; border: none; color: #94a3b8; font-size: 15px; line-height: 1; cursor: pointer; padding: 0 2px;">×</button>
        </div>
      </div>

      <div style="padding: 12px 14px; background: #ffffff; border-bottom: 1px solid #f1f5f9; display: flex; align-items: center; gap: 10px;">
        <div id="ezmatch-avatar" style="flex-shrink: 0; width: 34px; height: 34px; border-radius: 50%; background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 14px; color: #fff;"></div>
        <div style="min-width: 0;">
          <div id="ezmatch-name" style="font-size: 12.5px; font-weight: 700; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;"></div>
          <div id="ezmatch-email" style="font-size: 10.5px; color: #64748b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;"></div>
        </div>
      </div>

      <div style="padding: 12px 14px; display: flex; flex-direction: column; gap: 7px; background: #ffffff;">
        <div style="font-size: 10.5px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 2px;">
          Auto-Fill Status
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; color: #334155;">
          <span>Contact info</span>
          <span id="ezmatch-badge-contact" style="font-weight: 700;">○ Not yet</span>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; color: #334155;">
          <span>Resume upload</span>
          <span id="ezmatch-badge-resume" style="font-weight: 700;">○ Checking...</span>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; color: #334155;">
          <span>Cover letter / summary</span>
          <span id="ezmatch-badge-cover" style="font-weight: 700;">○ Not yet</span>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; color: #334155;">
          <span>Work &amp; education</span>
          <span id="ezmatch-badge-exp" style="font-weight: 700;">○ Not yet</span>
        </div>
        <div id="ezmatch-summary-count" style="font-size: 10.5px; color: #94a3b8; margin-top: 2px;"></div>
        <div id="ezmatch-verify-status" style="font-size: 10.5px; font-weight: 600; margin-top: 2px;"></div>
      </div>

      <div style="padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; background: #f8fafc; border-top: 1px solid #e2e8f0;">
        <button id="ezmatch-autofill-btn" style="width: 100%; padding: 10px; font-size: 12px; font-weight: 700; background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: #ffffff; border: none; border-radius: 7px; cursor: pointer; box-shadow: 0 2px 4px rgba(16, 185, 129, 0.25);">
          ⚡ Auto-Fill This Page Now
        </button>
        <button id="ezmatch-steps-btn" title="Fills this step, then clicks Next/Continue and fills the following steps. Stops before the final Submit." style="width: 100%; padding: 9px; font-size: 12px; font-weight: 700; background: #ffffff; color: #047857; border: 1px solid #6ee7b7; border-radius: 7px; cursor: pointer;">
          ⏭ Fill All Steps (stops before Submit)
        </button>
        <button id="ezmatch-submit-btn" style="width: 100%; padding: 10px; font-size: 12px; font-weight: 700; background: #ffffff; color: #334155; border: 1px solid #cbd5e1; border-radius: 7px; cursor: pointer;">
          🚀 Submit Application
        </button>
        <button id="ezmatch-forget-btn" title="EzMatch remembers the corrections you make to its fills and uses them next time. This clears them." style="width: 100%; padding: 4px; font-size: 11px; background: none; color: #64748b; border: none; text-decoration: underline; cursor: pointer;">
          Forget what EzMatch learned from my corrections
        </button>
      </div>
    `;

    document.body.appendChild(container);

    // The panel's own buttons: load the synced profile first if this page
    // has not been sent one by the popup yet.
    const withProfile = (fn) => async function() {
      if (!CANDIDATE_PROFILE.rawProfile) {
        const [profile, apiKey] = await Promise.all([storageGet("userProfile"), storageGet("apiKey")]);
        if (!profile) {
          alert("Open the EzMatch dashboard once so your profile syncs to the extension, then try again.");
          return;
        }
        if (apiKey) CANDIDATE_PROFILE.apiKey = apiKey;
        applyRealProfile(profile);
      }
      return fn();
    };
    document.getElementById("ezmatch-autofill-btn").onclick = withProfile(() => runFullFill());
    document.getElementById("ezmatch-steps-btn").onclick = withProfile(() => advanceSteps());
    document.getElementById("ezmatch-forget-btn").onclick = async () => {
      if (!window.confirm("Forget every field mapping and answer EzMatch learned from your corrections?")) return;
      await forgetLearned();
      const el = document.getElementById("ezmatch-verify-status");
      if (el) el.textContent = "Forgot what was learned from your corrections.";
    };
    document.getElementById("ezmatch-submit-btn").onclick = function() {
      attemptRealSubmit();
    };
    document.getElementById("ezmatch-close-btn").onclick = function() {
      widgetDismissedForThisPage = true;
      container.remove();
    };

    refreshWidgetHeader();
    updateResumeBadge();
  }

  // Every badge here reflects the most recent real scan result -- nothing
  // is shown as done until it actually is. Resume is deliberately never
  // shown as "Attached": browsers block scripts (extension or page-
  // injected) from setting an <input type="file">'s files, so this content
  // script genuinely cannot attach a resume itself -- only Playwright's
  // CDP-backed automation (automation_engine.py) can. Claiming otherwise
  // here would be a real, misleading status for anyone using the extension
  // standalone, without that backend.
  function updateInjectedWidgetUI(st) {
    if (!document.getElementById("ezmatch-floating-widget")) return;

    // setElementValue() (used throughout the scan below) returns false for
    // an empty/falsy value without touching the DOM, but several call sites
    // set their filledStatus.X = true flag unconditionally regardless of
    // that return value -- true even on a no-op fill attempt. That's only
    // ever visible while CANDIDATE_PROFILE itself is still empty (the
    // ~500ms window between page load and real profile data arriving), but
    // during that window it would show every badge as done. Gating on
    // "is there a real profile loaded at all" avoids trusting those flags
    // for that narrow no-profile-yet case without needing to touch every
    // one of the ~30 individual fill branches to fix the flag itself.
    const hasRealProfile = Boolean(CANDIDATE_PROFILE.fullName || CANDIDATE_PROFILE.email);

    const contactFilled = hasRealProfile && (st.name || st.email || st.phone);
    setWidgetBadge("ezmatch-badge-contact", contactFilled ? "done" : "pending", contactFilled ? "Filled" : "Not yet");

    updateResumeBadge();

    const coverFilled = hasRealProfile && st.coverLetter;
    setWidgetBadge("ezmatch-badge-cover", coverFilled ? "done" : "pending", coverFilled ? "Written" : "Not yet");

    const workEduFilled = hasRealProfile && (st.experience || st.education);
    setWidgetBadge("ezmatch-badge-exp", workEduFilled ? "done" : "pending", workEduFilled ? "Filled" : "Not yet");

    const countEl = document.getElementById("ezmatch-summary-count");
    if (countEl) countEl.textContent = `${st.currentlyFilledCount || 0} of ${st.totalCount || 0} field${st.totalCount === 1 ? "" : "s"} filled`;
  }

  // Origins allowed to drive this content script via window.postMessage --
  // i.e. the live-workspace parent window (Workspace.jsx), never "*". Without
  // this, any origin that ends up able to reach this frame could post a
  // SET_CANDIDATE_PROFILE/TRIGGER_AUTO_FILL message and this script would
  // have acted on it unquestioningly.
  const TRUSTED_WORKSPACE_ORIGINS = [
    "https://ai-apply-pro.web.app",
    "https://ai-apply-pro.firebaseapp.com",
    "https://ai-apply-dashboard.web.app",
    "https://recruit-edge-e0d1b.web.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5005",
    "http://127.0.0.1:5005",
  ];

  // Listen for message commands from the live-workspace parent window.
  window.addEventListener("message", function(event) {
    if (!TRUSTED_WORKSPACE_ORIGINS.includes(event.origin)) return;
    if (event.data && event.data.type === "SET_CANDIDATE_PROFILE") {
      if (event.data.apiKey) CANDIDATE_PROFILE.apiKey = event.data.apiKey;
      applyRealProfile(event.data.profile);
      runFullFill();
    } else if (event.data && event.data.type === "TRIGGER_AUTO_FILL") {
      runFullFill();
    }
  });

  // Listen for the real extension popup's "Autofill" action. This was
  // previously never wired up at all -- popup.js has always sent the actual
  // saved profile via chrome.tabs.sendMessage({action: 'autofill', profile}),
  // but nothing in this file listened for chrome.runtime messages, so real
  // usage through the extension silently fell back to this file's hardcoded
  // placeholder CANDIDATE_PROFILE (wrong name, wrong school, wrong everything)
  // no matter what was in the user's actual profile.
  if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
      if (message && message.action === "autofill") {
        if (message.apiKey) CANDIDATE_PROFILE.apiKey = message.apiKey;
        applyRealProfile(message.profile);
        // fillFromApplicationDefaults() became async (it needs to wait for
        // react-select-style dropdowns to actually open before it can read
        // their options -- see the Greenhouse combobox fix). Calling it
        // without awaiting meant scanAndFillAllFields/fillQuestionsWithAI
        // started immediately afterward regardless, and sendResponse({
        // success: true}) fired before ANY of the three had actually
        // finished -- the popup's "Autofill request processed
        // successfully" message could show before the page was done being
        // filled. Not a total failure (all three still ran, just not in
        // the intended order/timing), but real enough to fix properly now
        // that it's been noticed.
        (async () => {
          const report = await runFullFill();
          sendResponse && sendResponse({ success: true, fillReport: report });
        })();
        return true; // keep the message channel open for the async sendResponse above
      }
      if (message && message.action === "autofillAllSteps") {
        if (message.apiKey) CANDIDATE_PROFILE.apiKey = message.apiKey;
        applyRealProfile(message.profile);
        advanceSteps(message.maxSteps || 12).then((result) => sendResponse && sendResponse({ success: true, ...result }));
        return true;
      }
      return true;
    });
  }

  // Every required field still empty after a fill pass. This DOES include
  // required identity/consent questions -- those are supposed to stay blank
  // (this file will never guess at them), but a required field we refuse
  // to guess on is exactly the case that should force human review before
  // submission, not be silently skipped: submitting with it blank could
  // fail the ATS's own validation, or (worse) submit with an unintended
  // default. Used by the native automation engine as a pre-submit safety
  // gate: it should never auto-click Submit while ANY required field --
  // answerable or not -- is still empty.
  // Returns { label, type: "text"|"radio"|"select", options: string[]|null }
  // per unfilled field rather than a bare label string -- the richer shape
  // is what lets the "Complete Your Profile" modal render the right input
  // (a toggle for a real 2-3 option radio, free text for a huge autocomplete
  // select where dumping thousands of options into the dashboard makes no
  // sense -- matching how the reference design handles this exact University
  // field with a plain text box, not a giant dropdown).
  function getUnfilledRequiredFields() {
    const unresolved = [];
    const seenRadioGroups = new Set();
    deepQueryAll("input, textarea, select").forEach((el) => {
      // Checkboxes are excluded entirely, not just when unchecked: a
      // "required" checkbox almost always means one of a genuine multi-select
      // group (confirmed real: a 44-option "which languages do you speak"
      // field on Lever where EVERY checkbox independently carries
      // `required`) which this file already deliberately never fills in
      // (see collectChoiceGroupCandidates's comment on why checkboxes are
      // out of scope). Treating each one as its own blocking field would
      // mean 'auto' mode could never submit a form that has one at all.
      if (el.disabled || ["hidden", "submit", "button", "file", "checkbox"].includes(el.type)) return;
      // react-select-style combobox libraries (Greenhouse's own custom
      // questions included) commonly render an invisible sibling input
      // purely so the browser's native `required` validation has something
      // to attach to -- confirmed real on a live GitLab posting: a
      // `class="...-requiredInput"` text input next to every combobox,
      // itself carrying `required`, with no id/name of its own. It isn't a
      // second real question -- without this, every such combobox reported
      // as TWO unfilled required fields sharing the same climbed label text.
      if (/-requiredInput\b/.test(el.className || "")) return;
      const isRequired = el.required || el.getAttribute("aria-required") === "true";
      if (!isRequired) return;

      let label, type = "text", options = null;
      if (el.type === "radio") {
        if (!el.name || seenRadioGroups.has(el.name)) return;
        seenRadioGroups.add(el.name);
        const group = [...deepQueryAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`)];
        if (group.some((r) => r.checked)) return;
        // getQuestionLabel(el) would return THIS radio's own option label
        // ("Yes") rather than the group's actual question -- confirmed real,
        // this returned a bare "Yes" for every Lever Yes/No question before
        // this fix. Need the same ancestor-climbing group-question extractor
        // collectChoiceGroupCandidates already uses.
        const optionLabels = group.map((r) => (r.labels && r.labels[0] ? r.labels[0].innerText : r.value || "").trim()).filter(Boolean);
        const container = el.closest('[class*="field-entry"], [class*="fieldEntry"], [class*="form-field"], fieldset') || el.closest("div");
        label = getGroupQuestionText(container, optionLabels) || getFieldTextKey(el).slice(0, 60);
        type = "radio";
        options = optionLabels;
      } else if (el.tagName === "SELECT") {
        if (el.value && el.value.trim()) return;
        // Same reason as collectChoiceGroupCandidates's select branch: a
        // <select>'s own innerText includes every <option> (confirmed real,
        // this returned "Click Here...Aalborg University...Aalto
        // University..." for a university-search field before this fix), so
        // getQuestionLabel's container fallback almost always "succeeds"
        // with the option-list text itself instead of the real question.
        const allOptionTexts = Array.from(el.options).map((o) => o.text.trim()).filter(Boolean);
        if (allOptionTexts.length > 20) {
          // Stripping 300+ option strings out of the container's innerText
          // to isolate the question is exactly the >20-option autocomplete
          // case collectChoiceGroupCandidates already excludes from fill
          // candidates -- and at this scale the stripping itself is
          // unreliable (confirmed real: a university-search select produced
          // a multi-thousand-character garbled leftover-fragment label
          // instead of failing cleanly, likely from innerText/option.text
          // mismatches on accented names). It should still block auto-submit
          // if required and empty, with an honest short label -- and, since
          // there's no sane way to present 3000+ options in a dashboard
          // modal, treated as free text (the saved answer still gets
          // matched back against the real option list at fill time, when
          // the full list is available again).
          label = `Large selection field (${allOptionTexts.length} options)${el.name ? " - " + el.name : ""}`;
          type = "text";
        } else {
          label = (el.labels && el.labels[0] && el.labels[0].innerText.trim()) || getGroupQuestionText(el, allOptionTexts) || getFieldTextKey(el).slice(0, 60);
          type = "select";
          options = allOptionTexts.filter((t) => !/^$|select|choose|please|--/i.test(t));
        }
      } else if (el.getAttribute("aria-autocomplete") === "list" && el.getAttribute("aria-haspopup") === "true") {
        // ARIA-combobox widgets (react-select etc) never reflect a chosen
        // option in the input's own .value -- see the matching comment in
        // getAllFormFieldsSnapshot. Without this, a genuinely-answered
        // question here would still count as unfilled and could wrongly
        // block auto-submit forever.
        const container = el.closest('[class*="value-container"]');
        const hasValue = container && container.querySelector('[class*="single-value"]');
        if (hasValue) return;
        label = getQuestionLabel(el) || getFieldTextKey(el).slice(0, 60);
        type = "text";
      } else {
        if (el.value && el.value.trim()) return;
        label = getQuestionLabel(el) || getFieldTextKey(el).slice(0, 60);
        type = "text";
      }

      unresolved.push({ label: label || "(unlabeled required field)", type, options });
    });
    // Some real forms genuinely have several distinct required fields that
    // all carry the identical label text (confirmed real: a LinkedIn-style
    // "Email or phone" contact-method block with multiple required inputs,
    // each with that exact placeholder as its only label) -- without this,
    // CompleteProfileModal renders several indistinguishable rows with the
    // same caption and no way to tell which answer goes where. Number only
    // the labels that actually repeat, leaving every uniquely-labeled field
    // untouched.
    const labelCounts = {};
    unresolved.forEach((f) => { labelCounts[f.label] = (labelCounts[f.label] || 0) + 1; });
    const seenSoFar = {};
    unresolved.forEach((f) => {
      if (labelCounts[f.label] > 1) {
        seenSoFar[f.label] = (seenSoFar[f.label] || 0) + 1;
        f.label = `${f.label} (${seenSoFar[f.label]} of ${labelCounts[f.label]})`;
      }
    });
    return unresolved;
  }

  // Full form snapshot for the post-submit Application Review page: unlike
  // getUnfilledRequiredFields() above, this captures EVERY field regardless
  // of fill state (blanks are reported as null, not omitted -- the review
  // page renders them as "--") and does NOT exclude checkboxes, since a
  // genuine review of what was submitted needs to show checkbox/multi-select
  // answers too. Only markFilled()-marked elements/groups get to report a
  // non-null value here -- a value present on the page that WE never set
  // (a site's own geo-detected filter default, a pre-checked box, etc.)
  // is reported as unfilled rather than credited to this product. See the
  // markFilled() comment above for why this distinction matters.
  function getAllFormFieldsSnapshot() {
    const snapshot = [];
    const seenGroupNames = new Set();
    deepQueryAll("input, textarea, select").forEach((el) => {
      if (el.disabled || ["hidden", "submit", "button", "file"].includes(el.type)) return;

      let label, type, value, options = null;
      if (el.type === "radio") {
        if (!el.name || seenGroupNames.has("radio:" + el.name)) return;
        seenGroupNames.add("radio:" + el.name);
        const group = [...deepQueryAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`)];
        const optionLabels = group.map((r) => (r.labels && r.labels[0] ? r.labels[0].innerText : r.value || "").trim()).filter(Boolean);
        const container = el.closest('[class*="field-entry"], [class*="fieldEntry"], [class*="form-field"], fieldset') || el.closest("div");
        label = getGroupQuestionText(container, optionLabels) || getFieldTextKey(el).slice(0, 60);
        type = "radio";
        options = optionLabels;
        const weFilledThis = EZMATCH_FILLED_GROUP_NAMES.has("radio:" + el.name);
        const checked = weFilledThis ? group.find((r) => r.checked) : null;
        value = checked ? (checked.labels && checked.labels[0] ? checked.labels[0].innerText.trim() : checked.value) : null;
      } else if (el.type === "checkbox") {
        // Unnamed checkboxes can't be grouped/deduped, so each is treated
        // as its own standalone field; named ones dedupe by name so a
        // multi-select group is reported once, not once per option.
        if (el.name && seenGroupNames.has("checkbox:" + el.name)) return;
        const group = el.name ? [...deepQueryAll(`input[type="checkbox"][name="${CSS.escape(el.name)}"]`)] : [el];
        if (el.name) seenGroupNames.add("checkbox:" + el.name);
        if (group.length > 1) {
          const optionLabels = group.map((c) => (c.labels && c.labels[0] ? c.labels[0].innerText : c.value || "").trim()).filter(Boolean);
          const container = el.closest('[class*="field-entry"], [class*="fieldEntry"], [class*="form-field"], fieldset') || el.closest("div");
          label = getGroupQuestionText(container, optionLabels) || getFieldTextKey(el).slice(0, 60);
          type = "checkboxGroup";
          options = optionLabels;
          const weFilledThis = el.name && EZMATCH_FILLED_GROUP_NAMES.has("checkbox:" + el.name);
          value = weFilledThis ? group.filter((c) => c.checked).map((c) => (c.labels && c.labels[0] ? c.labels[0].innerText.trim() : c.value)) : [];
        } else {
          label = getQuestionLabel(el) || getFieldTextKey(el).slice(0, 60);
          type = "checkbox";
          // Unlike the other branches, a standalone checkbox's "off" state is
          // indistinguishable from "untouched" by looking at .checked alone
          // (both are false) -- so an untouched box must report null (honest
          // "unanswered"), not "No" (which would claim we affirmatively
          // determined and set that answer). Confirmed real: Ashby's Yes/No
          // button-toggle widgets (see fillFromApplicationDefaults above)
          // bind to a hidden checkbox that's correctly left unchecked AND
          // unmarked when no Application Default matches the question --
          // without this distinction that showed as a fabricated "No".
          value = EZMATCH_FILLED_ELEMENTS.has(el) ? (el.checked ? "Yes" : "No") : null;
        }
      } else if (el.tagName === "SELECT") {
        const allOptionTexts = Array.from(el.options).map((o) => o.text.trim()).filter(Boolean);
        const weFilledThis = EZMATCH_FILLED_ELEMENTS.has(el);
        if (allOptionTexts.length > 20) {
          label = `Large selection field (${allOptionTexts.length} options)${el.name ? " - " + el.name : ""}`;
          type = "text";
          value = (weFilledThis && el.value && el.value.trim()) ? (el.options[el.selectedIndex] || {}).text || el.value : null;
        } else {
          label = (el.labels && el.labels[0] && el.labels[0].innerText.trim()) || getGroupQuestionText(el, allOptionTexts) || getFieldTextKey(el).slice(0, 60);
          type = "select";
          options = allOptionTexts.filter((t) => !/^$|select|choose|please|--/i.test(t));
          const selectedText = (weFilledThis && el.selectedIndex >= 0) ? el.options[el.selectedIndex].text.trim() : "";
          value = (selectedText && !/^$|select|choose|please|--/i.test(selectedText)) ? selectedText : null;
        }
      } else if (el.getAttribute("aria-autocomplete") === "list" && el.getAttribute("aria-haspopup") === "true") {
        // ARIA-combobox widgets (react-select etc, see fillFromApplicationDefaults
        // above) never reflect a chosen option in the input's own .value --
        // the selection instead renders as a separate "single value" chip
        // elsewhere in the widget. Report from that chip so a real,
        // successfully-answered question doesn't show as blank here just
        // because this element type doesn't work like a normal text input.
        label = getQuestionLabel(el) || getFieldTextKey(el).slice(0, 60);
        type = "text";
        // See the matching comment in fillFromApplicationDefaults above --
        // "value-container" is the minimal real ancestor containing both
        // the input and its sibling chosen-value chip.
        const container = el.closest('[class*="value-container"]');
        const singleValue = container && container.querySelector('[class*="single-value"]');
        value = (EZMATCH_FILLED_ELEMENTS.has(el) && singleValue && singleValue.innerText.trim()) ? singleValue.innerText.trim() : null;
      } else {
        label = getQuestionLabel(el) || getFieldTextKey(el).slice(0, 60);
        type = "text";
        value = (EZMATCH_FILLED_ELEMENTS.has(el) && el.value && el.value.trim()) ? el.value.trim() : null;
      }

      snapshot.push({ label: label || "(unlabeled field)", type, value, options });
    });
    return snapshot;
  }

  // "Save this form as a test case": snapshots this frame's application form
  // in the auto-fill harness's fixture format (tests/autofill), for forms the
  // harness cannot reach on its own (behind a login or a CAPTCHA). Called by
  // the popup in every frame; the frame with the most fields wins.
  //
  // Never carries what the user typed: every value/checked/selected attribute
  // and all textarea text are stripped from the copy (the popup additionally
  // redacts the user's own profile strings from the page text). Scripts,
  // iframes, event handlers and image URLs are dropped. The live page is
  // only touched to set and then remove data-harness-id tags.
  function captureFormSnapshot() {
    const visibleText = (n) => ((n && n.innerText) || "").replace(/\s+/g, " ").trim();
    const fields = deepQueryAll("input, textarea, select").filter(
      (el) => !["hidden", "submit", "button", "image", "reset"].includes(el.type)
    );
    if (!fields.some(isRendered)) return null;

    const described = fields.map((el, i) => {
      const hid = "f" + i;
      el.setAttribute("data-harness-id", hid);
      let label = el.labels && el.labels[0] ? visibleText(el.labels[0]) : "";
      if (!label) label = el.getAttribute("aria-label") || "";
      for (let n = composedParent(el), k = 0; !label && n && k < 5; n = composedParent(n), k++) {
        const t = visibleText(n);
        if (t.length >= 2 && t.length <= 200) label = t;
      }
      return {
        id: hid,
        tag: el.tagName.toLowerCase(),
        type: el.type || "",
        name: el.name || "",
        html_id: el.id || "",
        placeholder: el.placeholder || "",
        label: label.slice(0, 200),
        options: el.tagName === "SELECT"
          ? Array.from(el.options).slice(0, 6).map((o) => o.text.trim())
          : undefined,
        expected: null,
      };
    });

    let html;
    try {
      html = document.documentElement.getHTML({ shadowRoots: openShadowRoots() });
    } finally {
      fields.forEach((el) => el.removeAttribute("data-harness-id"));
    }

    // Same-origin stylesheets only; cross-origin ones throw on cssRules.
    let css = "";
    const sheets = [...document.styleSheets];
    openShadowRoots().forEach((r) => sheets.push(...(r.adoptedStyleSheets || [])));
    for (const sheet of sheets) {
      try {
        for (const rule of sheet.cssRules) css += rule.cssText + "\n";
      } catch (e) { /* cross-origin */ }
      if (css.length > 2000000) break;
    }

    // DOMParser leaves <template shadowrootmode> as plain templates, so the
    // shadow trees are reachable (and cleaned) through template.content.
    const doc = new DOMParser().parseFromString("<!DOCTYPE html><html>" + html + "</html>", "text/html");
    const clean = (root) => {
      root.querySelectorAll(
        "script, noscript, iframe, frame, object, embed, link, base, meta[http-equiv], meta[name*=csrf i], meta[name*=token i]"
      ).forEach((n) => n.remove());
      root.querySelectorAll("*").forEach((el) => {
        for (const a of [...el.attributes]) {
          if (/^on/i.test(a.name) || a.name === "nonce" || a.name === "integrity") el.removeAttribute(a.name);
        }
      });
      root.querySelectorAll("input").forEach((el) => {
        const type = (el.getAttribute("type") || "text").toLowerCase();
        if (type === "checkbox" || type === "radio") el.removeAttribute("checked");
        else if (!["submit", "button", "reset", "image"].includes(type)) el.removeAttribute("value");
      });
      root.querySelectorAll("textarea").forEach((el) => { el.textContent = ""; });
      root.querySelectorAll("option").forEach((el) => el.removeAttribute("selected"));
      root.querySelectorAll("img, source, video, picture").forEach((el) => {
        el.removeAttribute("src");
        el.removeAttribute("srcset");
      });
      root.querySelectorAll("template").forEach((t) => clean(t.content));
    };
    clean(doc);
    const style = doc.createElement("style");
    style.textContent = css;
    doc.head.appendChild(style);

    return {
      format: "ezmatch-form-capture/1",
      source_url: location.origin + location.pathname, // no query: it can carry tokens
      title: document.title,
      captured_at: new Date().toISOString(),
      in_iframe: window.top !== window,
      html: "<!DOCTYPE html>\n" + doc.documentElement.outerHTML,
      fields: described,
    };
  }
  window.__ezmatchCaptureForm = captureFormSnapshot;

  // Explicit programmatic entry point for non-extension drivers -- namely
  // the native Playwright automation engine, which injects this exact file
  // into a real (non-extension) browser page rather than loading it as a
  // content script. Purely additive: the postMessage/chrome.runtime paths
  // above are untouched. This exists so a direct driver doesn't need a fake
  // trusted-origin postMessage or a chrome.runtime shim just to reuse the
  // same field-filling + safety logic the extension uses.
  window.__ezmatchAutoFill = {
    setApiKey: (key) => { CANDIDATE_PROFILE.apiKey = key; },
    applyProfile: (prof) => applyRealProfile(prof),
    fillFromApplicationDefaults: () => fillFromApplicationDefaults(),
    scanAndFill: () => scanAndFillAllFields(),
    mapFieldsWithAI: () => mapFieldsWithAI(),
    fillQuestionsWithAI: () => fillQuestionsWithAI(),
    driveTypeaheads: () => driveTypeaheads(),
    verifyFills: (settleMs) => verifyFills(settleMs),
    getFillReport: () => LAST_FILL_REPORT,
    runFullFill: () => runFullFill(),
    advanceSteps: (maxSteps) => advanceSteps(maxSteps),
    goToNextStep: (timeoutMs) => goToNextStep(timeoutMs),
    getLearned: () => loadLearned().then(() => JSON.parse(JSON.stringify(LEARNED))),
    forgetLearned: () => forgetLearned(),
    flushCorrections: () => flushCorrections(),
    getStepState: () => {
      const { next, final } = stepButtons();
      return { ...stepInfo(), hasNext: next.length > 0, hasFinal: final.length > 0,
               nextLabel: next.length ? buttonText(next[next.length - 1]) : null };
    },
    getUnfilledRequiredFields: () => getUnfilledRequiredFields(),
    getAllFormFieldsSnapshot: () => getAllFormFieldsSnapshot(),
  };

  // Execute auto-fill immediately on load & periodically scan for dynamic fields
  setTimeout(() => {
    createEzMatchFloatingWidget();
    scanAndFillAllFields();
    resumeStepRunIfAny();
  }, 500);

  setInterval(scanAndFillAllFields, 2000);

})();
