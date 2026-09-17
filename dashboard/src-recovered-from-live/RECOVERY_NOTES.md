# Recovery Notes — reconstructed from the live production bundle

Source of truth for this recovery: `index-<hash>.js` served live at
`https://ai-apply-dashboard.web.app` (1.4MB minified, no source map — a `.map` request
404s / falls through to the SPA). Beautified with `js-beautify`, then de-minified with a
combination of manual reading (UI copy strings survive minification and were used as
anchors) and scope-safe AST renaming (Babel `scope.rename`, which — unlike a blind
find/replace — respects lexical scope, so renaming a hook variable in the `App`
component cannot accidentally clobber an unrelated same-letter variable in a different
closure elsewhere in the bundle).

## What's in this directory

- `App.jsx` — the entire top-level application component (landing page, sidebar,
  overview/dashboard, job board, tailoring workspace, career templates, mock
  interview coach, settings, and all modals), plus a couple of small local helpers
  (`LandingPageDemoWidget`, `buildLatexResumeSource`, `formatUrl`).
- `components/ProfileEditor.jsx` — the tabbed "Personal Profile" editor (Personal /
  Summary / Experience / Education / Skills / Projects / Languages), including its
  own rich-text editor and skills-tag-input sub-components. This is a fully separate
  component in the live bundle (not part of `App.jsx`'s own JSX tree until it's
  rendered on the "profile" tab), so it was split out into its own file.
- `components/AuthPage.jsx` — **not included here.** I decompiled it too (it's the
  first ~350 lines of app-specific code in the bundle) and it is a **byte-for-byte
  logical match** to the current `dashboard/src/components/AuthPage.jsx` already in
  the repo (same strings, same handlers, same structure, only variable names differ,
  which is expected from minification). No recovery needed there — it's already
  correct. I did not duplicate it into this folder.

Both files were validated by parsing with `@babel/parser` (`sourceType: 'module'`) —
they are syntactically valid, self-contained modern JS/JSX-call modules. They use
the "automatic JSX runtime" call form (`x.jsx(Type, props)` / `x.jsxs(...)`) rather
than `<Type ... />` angle-bracket syntax, because that's literally what the compiled
bundle contains — there is no way to recover the original angle-bracket spelling from
compiled output. A tiny shim at the top of each file (`const x = { jsx, jsxs, Fragment }`)
makes them run as-is; converting to angle-bracket JSX is optional, purely cosmetic
follow-up (a mechanical AST transform, not attempted here to keep risk low).

## Confidence levels

- **High confidence / verbatim recovery**: all UI copy (button labels, headings,
  placeholder text, toast messages), all CSS class names and inline `style` objects,
  all API endpoint paths + request/response field names, all `localStorage` key names,
  all conditional branching structure and JSX nesting. These come directly from the
  bundle text and were not guessed.
- **High confidence / renamed with strong contextual evidence**: the ~90 `useState`
  pairs and ~30 handler functions in `App()` — each was renamed by tracing what it
  reads/writes (e.g. a setter called inside a `.then()` of `fetch('/api/ats-score')`
  that stores into a variable later rendered as `{result.score}%` is unambiguously
  `atsScoreResult`/`setAtsScoreResult`). Cross-referenced against `backend/app.py` for
  the request/response shape of each endpoint.
- **Medium confidence**: two `useState` pairs in `App()` I could not find any reader
  for in the code paths I traced (`unusedState1_str`/`setUnusedState1_str` and
  `unusedState2_bool`/`setUnusedState2_bool` — original minified names `hu`/`xa` and
  `g1`/`Vh`). They're declared but I never found where they're read, so either they're
  genuinely dead state left over from a removed feature, or their one usage is inside
  a code path I didn't fully unwind. Search for `hu`/`xa`/`g1`/`Vh` in
  `../../.scratch-not-included/` isn't shippable — if you want to chase this further,
  the original minified variable names are noted here so you can grep the live bundle
  yourself.
- **Lower confidence**: loop-body variable names a few levels deep inside `.map()`
  callbacks (e.g. inside `DynamicListSection`) — some are still short (`item`, `idx`,
  `field` etc. were applied at the outer level, but a few nested one-off callback
  params inside further-nested closures were left as their original single-letter
  minified names because renaming them safely requires per-closure scope analysis I
  didn't fully exhaust for every nesting level). These are self-contained and
  low-risk to read even unrenamed (small scope, obvious from context).

## High-value finds — functionality in the live bundle not (or not fully) present locally

These are the things most worth double-checking against `dashboard/src/App.jsx`
before you decide what to merge:

1. **Multi-profile + multi-resume-version system.** `profiles` is an array of
   candidate profiles (e.g. "Backend Engineer", "ML Specialist"), each of which can
   itself hold multiple named **resume versions** (`resumes: [...]`, switched via
   `activeResumeId`). Uploading a new PDF via "Import Details from PDF" *adds a new
   resume version* to the active profile rather than overwriting it. There's a
   version switcher + rename/delete UI on the Profile tab.
2. **Inline-editable visual resume preview.** In the Tailoring Workspace → "Resume &
   Match" sub-tab, the live preview of the resume (education/experience/projects/
   skills rendered as an actual resume sheet) has `contentEditable` bullet points —
   clicking directly into a rendered achievement bullet on the preview and editing it
   in place writes back into the active resume version's data. This is a distinct
   editing surface from the form-based `ProfileEditor`.
3. **LaTeX resume studio.** A full Jake's-Resume-style LaTeX template is generated
   client-side (`buildLatexResumeSource`) and can be POSTed to
   `/api/generate-latex-resume` for AI tailoring against a job description, with its
   own passcode field (`ai_apply_latex_passcode` in localStorage) and a
   view/download-`.tex` flow, separate from the plain-text cover letter LaTeX export.
4. **Outreach Studio.** A third tab alongside Resume and Cover Letter in the Tailoring
   Workspace: generates a LinkedIn connection request message *and* a cold email
   (subject + body) tailored to a named contact/title/bio, via `/api/generate-outreach`.
5. **Career Templates Studio.** Six template types (STAR story, LinkedIn cold message,
   salary negotiation, professional bio, subject-line generator, JD keyword finder)
   compiled via `/api/career-write`.
6. **Voice AI mock-interview room ("Alex").** Beyond the written mock-interview mode,
   there's a full voice-conversation state machine (`setup` → `room` → `results`)
   using `webkitSpeechRecognition` + `speechSynthesis`, hitting
   `/api/practice-interview/ai-turn` and `/api/practice-interview/final-feedback`,
   with an animated "AI speaking / listening / processing" avatar UI.
7. **Auto-Apply execution console.** A modal with a live-scrolling monospace log feed
   (`autoApplyLogs`) styled like a terminal, driven by `/api/auto-apply/submit`,
   showing real-time Playwright automation progress.
8. **Applications CSV export** and an **AI follow-up generator** modal per tracked
   application (reuses `/api/career-write` with a synthesized "LinkedIn Outreach"
   prompt).

**However** — see the important caveat below: most of this already appears to exist
in `dashboard/src/App.jsx` in some form. Treat the list above as "what to specifically
diff," not "what's 100% absent."

## Important: the bigger problem may not be missing code — it's a build-breaking syntax error

Before assuming large amounts of functionality are missing, I compared the live
bundle's `App()` against the three existing local candidates and found they're
**much closer in scope than the task brief suggested**:

- `dashboard/src/App.jsx` already declares **86 `useState` hooks** (the live bundle's
  `App()` has ~90) and already references **all the same `/api/...` endpoints** found
  in the live bundle (`ats-score`, `auto-apply/submit`, `career-write`,
  `generate-cover-letter[-pdf]`, `generate-latex-resume`, `generate-latex-tex`,
  `generate-outreach`, `mock-coach[/grade]`, `parse-resume`,
  `practice-interview/ai-turn`, `practice-interview/final-feedback`, `search-jobs`,
  `solve-questions`, `tailor-resume`). It also already has the voice-interview state
  machine (`setVoiceRoomState('ai-speaking')` etc.), the same tab names
  (`overview`, `job-board`, `profile`, `tailoring-workspace`, `career-templates`,
  `mock-coach`, `settings`, plus some current local ones I couldn't find named
  identically in the bundle — `optimizer`, `studio`, `outreach-studio`,
  `latex-resume-studio` — which may just be older/renamed sub-tab ids).
- **`dashboard/src/App.jsx` currently fails to build.** Running `npm run build` in
  `dashboard/` fails with:
  ```
  ✗ [vite:esbuild] Transform failed: Unterminated regular expression
    App.jsx:4397:10
  ```
  Re-parsing the same file with `@babel/parser` (jsx plugin) gives a more specific
  symptom at the identical location: `Adjacent JSX elements must be wrapped in an
  enclosing tag (4397:4)`. That error shape (not an actual regex, not actually two
  top-level siblings) is the classic signature of an **unbalanced/mismatched JSX tag
  earlier in the file** — most likely somewhere in the `return (...)` block of `App`
  starting at line 2576 — that only surfaces as a parse failure once the tree runs
  out of an enclosing element near line 4397 (the tail end of the "AI Follow-Up
  Generator" modal, right before the final closing `</div></div>`).
  I did not bisect the exact mismatched tag (would require a line-by-line tag-balance
  diff of ~1800 lines) — but this single syntax error is enough on its own to fully
  explain why `npm run build` currently produces a tiny/broken bundle: **the build
  never succeeds at all**, so whatever last-known bundle size was observed was from
  an earlier, different state of the file.
- `dashboard/src/App.jsx.reconstructed` **also fails to parse** (Babel: `'import'
  and 'export' may only appear at the top level (556:0)`), i.e. it has its own,
  different structural break.
- `dashboard/src/App.jsx.recovered` is the only one of the three that **parses
  cleanly**, but per the task brief it's also the most functionally incomplete (missing
  `generate-cover-letter-pdf`, `generate-latex-tex`, `generate-latex-resume`,
  `generate-outreach` entirely).

**Recommendation:** rather than wholesale-replacing `dashboard/src/App.jsx` with this
recovery, it's probably faster to (a) fix the JSX imbalance around line 2576–4397 in
the current `App.jsx` (a diff/merge tool against this recovery's `App.jsx` should
make the mismatched tag easy to spot once both are formatted the same way), then
(b) diff feature-by-feature against the 8 items listed above to pick up anything
genuinely missing (the multi-resume-version system and the inline-editable visual
preview are the two most likely to be worth porting over, since they're structurally
distinct subsystems rather than just a missing button).

## API surface cross-check against `backend/app.py`

Every `/api/...` path referenced in the live bundle's `App()` has a matching route in
`backend/app.py`. No drift found. Full list called from the frontend:

`/api/ats-score`, `/api/auto-apply/submit`, `/api/career-write`,
`/api/generate-cover-letter`, `/api/generate-cover-letter-pdf`,
`/api/generate-latex-resume`, `/api/generate-latex-tex`, `/api/generate-outreach`,
`/api/mock-coach`, `/api/mock-coach/grade`, `/api/parse-resume`,
`/api/practice-interview/ai-turn`, `/api/practice-interview/final-feedback`,
`/api/search-jobs`, `/api/solve-questions`. (`/api/tailor-resume`,
`/api/map-dom`, `/api/generate-pdf`, `/api/generate-resume-pdf`, and
`/api/parse-job-details` exist in `backend/app.py` but weren't observed called from
`App()` — they're likely called from the Chrome extension instead, which wasn't part
of this recovery scope.)

`firebase.js` in the current repo already has the exact right function signatures
(`subscribeToAuthChanges(config, cb)`, `loadFromCloud(config, collection, docId)`,
`saveToCloud(config, collection, docId, data)`, `signOutUser(config)`,
`signInWithEmail`/`signUpWithEmail`) — confirmed by matching call sites in the live
bundle 1:1. No changes needed there either.

## Method used (for reproducibility)

1. `npx js-beautify` on the raw bundle to get readable formatting.
2. Located the vendor/app boundary by grepping for `@license` banners (React, Firebase,
   ProseMirror/tiptap, lucide-react all self-identify) and for app-only UI strings
   ("AI-Apply Pro", "Resume Builder", etc.) to find where compiled vendor code ends and
   application code begins/interleaves (tiptap internals are interleaved *around* the
   `ProfileEditor`/rich-text-editor code because Rollup orders modules by the import
   graph, not by package).
3. Extracted the ~5,000-line `App()` function and the ~1,000 lines of profile-editing
   components that precede it in the bundle.
4. Built an explicit old-name → new-name map for every top-level `useState` pair,
   handler function, module-level component, and lucide icon alias, based on reading
   every call site.
5. Applied the rename with Babel's `path.scope.rename()` (not a text find/replace) so
   that renames are scope-correct — a variable named `n` in `App()`'s top scope and an
   unrelated `n` used as a `.map(n => ...)` callback parameter three closures away are
   different bindings and were not conflated.
6. Re-formatted with Prettier, hand-verified structure by spot-reading the landing
   page, dashboard tabs, and modals against the beautified source, split
   `ProfileEditor` into its own file, added imports/exports, and verified both files
   parse with `@babel/parser`.
