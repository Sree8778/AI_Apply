# Auto-fill accuracy harness

Measures how accurately `extension/content.js` fills real ATS application
forms, and catches regressions before they reach a real application.

```powershell
backend\.venv\Scripts\python.exe tests\autofill\run.py -v        # score + list mistakes
backend\.venv\Scripts\python.exe tests\autofill\run.py --check   # fail if worse than baseline.json
```

## How it works

1. `capture.py` saves a live application form as an offline fixture
   (`fixtures/<name>.html`: scripts stripped, CSS inlined, every field tagged
   with `data-harness-id`) plus a draft `fixtures/<name>.labels.json`.
2. You fill in `expected` for each field in the labels file.
3. `run.py` opens each fixture offline in headless Chromium, injects the
   **unmodified** `content.js` with a stubbed `chrome.runtime`, and sends an
   `autofill` message with a sentinel profile in which every value is unique
   (`Zfirst`, `Zcompany0`, ...). Reading each field back tells us which
   profile attribute content.js chose, which is compared with `expected`.

All network requests are blocked, so this scores the deterministic heuristic
filler only, not the AI question answering.

Outcomes per field: **correct**, **wrong_fill** (a value that is not
acceptable: the worst case, wrong data in a real application) and **missed**
(left empty although a profile value belonged there).

## Adding a fixture

```powershell
backend\.venv\Scripts\python.exe tests\autofill\capture.py workday_acme "https://..." --click "Apply"
```

Then set `expected` on every field in the new labels file. It is a list of
acceptable outcomes, for example `["first_name"]`, or `["none", "first_name"]`
for "Preferred first name", where both leaving it empty and filling the first
name are fine.

Vocabulary: `first_name`, `last_name`, `full_name`, `email`, `phone`,
`linkedin`, `github`, `website`, `location`, `username`, `password`,
`cover_letter`, `summary`, `school`, `degree`, `company`, `job_title`,
`start_date`, `end_date`, `resume` (the resume file attached), `checked` (a
checkbox ticked), `none` (leave empty:
screening, EEO and consent questions belong to the AI or the user).

When a change legitimately improves the scores, accept them with
`run.py --update-baseline`.

## Coverage today

Greenhouse (3), Lever (1), Ashby (2), Recruitee, BreezyHR, Rippling, Teamtailor,
the two local sandbox pages and two synthetic forms (`custom_unusual_labels`,
`custom_shadow_dom`): 296 fields. All pass, which mainly shows the set is still too easy. The most
valuable next fixtures are the platforms with past bugs: Workday, iCIMS,
JazzHR, Dayforce, Rippling, Workable, Zoho Recruit, BreezyHR and Paylocity.

Labels were written by Claude as a first pass; spot-check them.

## AI field mapping

The network is blocked, so fixtures normally exercise the rules only. A
labels file may add an `ai_mock` object (normalised label -> profile key) to
stand in for the AI: the harness then sends an API key, answers the
extension's `/api/map-dom` request from that table, and fails the run if any
candidate value appears in the request (only field descriptions may be
sent). This tests collection, caching and filling, not the model's own
judgement; see `custom_unusual_labels` ("Surname", "Mobile", "Town of
residence", plus traps such as "Referee's name").

## Shadow DOM

`capture.py` also saves fields inside open shadow roots (web-component
forms): they are serialised as declarative `<template shadowrootmode="open">`,
which the browser re-attaches when the fixture loads. `custom_shadow_dom`
covers a label inside the component, question text outside it in the light
DOM, and components nested inside components. Closed shadow roots are not
reachable by any extension and are out of scope.

## Forms behind a login or CAPTCHA

`capture.py` cannot reach those (Workday and iCIMS candidate portals,
SmartRecruiters' CAPTCHA), and it must not try to get past them. Open the
form in your own browser instead and click **Save this form as a test case**
in the extension popup. It saves a JSON bundle locally (nothing is
uploaded). Every field value and selection is stripped, the profile's own
strings are redacted from the page text, and scripts, iframes, event
handlers and image URLs are dropped. Read the HTML once anyway, then:

```powershell
backend\.venv\Scripts\python.exe tests\autofill\import_capture.py $HOME\Downloads\ezmatch_form_myworkdayjobs_com.json workday_acme
```

and label it as above. `test_extension_capture.py` checks the snapshot
end to end against `sources/custom_shadow_dom.src.html`:

```powershell
backend\.venv\Scripts\python.exe -m unittest discover -s tests\autofill -p "test_*.py"
```

## Custom widgets and fill verification

The capture fixtures are static, so they cannot test widgets that react to
clicks. `widgets/widget_zoo.html` keeps its scripts and imitates how the
real widgets behave: a react-select combobox, a Workday button dropdown
whose list is appended to `<body>`, a `<div role="radio">` group, a location
type-ahead that clears text not picked from its list, a masked phone input
that ignores script-made input events, and a field that rejects anything
written to it. It also holds two traps: an always-open, unrelated list of
options, and a dropdown with no saved answer, which must stay empty.
`test_widgets.py` runs the full fill on it (through the extension message
and through the automation engine's API) and checks each widget plus the
fill report: `verified`, `repaired` (held after being retyped) or
`needs_review` (blocks auto-submit).

## Multi-step applications

"Fill All Steps" in the extension widget (message `autofillAllSteps`) and
the automation engine both fill a step, check it, click the form's own
Next / Continue / "Save and Continue", and repeat. They never click the final
Submit: in the extension the candidate always does that; in the engine only
auto mode may, after every check has passed. The walk stops on a value that
did not hold, a required field with no saved answer, the site's own
validation errors, or a click that changed nothing. When Next loads a new
page, the extension keeps a short-lived marker in `chrome.storage.local`
(`ezmatch_step_run_v1`, same site, 60 seconds), so the content script on the
next page carries on.

`test_steps.py` covers two wizards: `widgets/wizard_spa.html` (Workday-style,
one page, steps re-rendered in place, an "Add" button that is not
navigation, `?variant=salary` and `?variant=nosponsor` for the two stop
cases) and `widgets/wizard_pages/` (three pages joined by real form
submissions). Both run in the extension and in the engine.

Repeated "Work Experience N" blocks follow the profile's order; a field that
asks for the *current* company or title uses the job whose end date is
"Present".

## Learning from corrections

When the candidate changes or clears a value EzMatch filled, or fills a
field it left alone, the content script learns from it (real input only,
never its own writes; nothing from password, ID, bank or card fields):

- a label that wanted a profile attribute ("Best way to reach you" ->
  email) is used on every site, ahead of the keyword rules
- a cleared fill ("Referrer's company") is left empty from then on
- a choice question's answer is reused everywhere; a typed answer only on
  the same site, since "Why do you want to work here?" differs per company

This is kept in `chrome.storage.local` (`ezmatch_learned_v1`); the widget's
"Forget what EzMatch learned" link clears it. Label -> attribute corrections
(no values) are queued and sent to the local backend's training set.
`test_learning.py` corrects `widgets/learning_form.html` with real keyboard
and mouse input and checks the next visit.

The training set and classifier are in `backend/learning/` (run from `backend/`):

    python -m learning stats     # fixtures, seed wordings, corrections received
    python -m learning train     # leave-one-form-out evaluation, then retrain
    python -m learning eval --gemini
    python -m learning export    # incl. Gemini / Vertex AI tuning JSONL

`/api/map-dom` asks the classifier first and Gemini only for the fields it
is not sure of, so mapping also works without a Gemini key. Its threshold is
the lowest that made no wrong fill on forms it never saw (never below 0.8).
