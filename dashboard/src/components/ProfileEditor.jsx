/**
 * components/ProfileEditor.jsx — RECOVERED from the live production bundle at
 * https://ai-apply-dashboard.web.app (no source map available). See
 * dashboard/src-recovered-from-live/RECOVERY_NOTES.md before merging into dashboard/src/.
 *
 * This is the tabbed "Personal Profile" editor (Personal / Summary / Experience /
 * Education / Skills / Projects / Languages) rendered from the App's "profile" tab.
 * It is a genuinely separate, high-value component found in the live bundle:
 * a rich-text (tiptap) editor is used for Summary/Experience/Project descriptions,
 * and there's a dedicated tag-style Skills input.
 *
 * JSX is expressed as `x.jsx(Type, props)` / `x.jsxs(...)` calls (the compiled
 * "automatic JSX runtime" form) — see the note at the top of App.jsx for why, and
 * the shim below that makes this runnable as-is.
 */
import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import LinkExtension from "@tiptap/extension-link";
import PlaceholderExtension from "@tiptap/extension-placeholder";
import {
  Award as IconAward,
  BookOpen as IconBookOpen,
  Bold as IconBold,
  Briefcase as IconBriefcase,
  FileText as IconFileText,
  FolderGit2 as IconFolderGit2,
  Globe as IconGlobe,
  GraduationCap as IconGraduationCap,
  Italic as IconItalic,
  Link as IconLink,
  List as IconList,
  ListOrdered as IconListOrdered,
  Plus as IconPlus,
  Trash2 as IconTrash2,
  User as IconUser,
  X as IconX,
  Zap as IconZap,
  Sparkles as IconSparkles
} from "lucide-react";

// Application Defaults: facts the candidate states about themselves ONCE,
// explicitly, so real applications never have to guess at them. This is
// the completion of a safety principle already enforced in
// extension/content.js (isIdentityQuestion/isConsentGroup never let AI
// guess at identity questions) -- it doesn't relax that principle, it gives
// it a truthful source to draw from instead of leaving these fields blank
// on every single application forever. Every field here defaults to "" and
// the UI must never pre-select a value -- the candidate opts in per field,
// including explicitly choosing a "decline to answer"-style option.
export const WORK_AUTH_BASIS_OPTIONS = [
    "US Citizen", "Permanent Resident (Green Card)", "Temporary work authorization", "Other",
  ],
  SPONSORSHIP_OPTIONS = ["No", "Yes, now", "Yes, in the future"],
  YES_NO_OPTIONS = ["Yes", "No"],
  // Exact EEO-1 race/ethnicity category language (US federal standard,
  // confirmed matching real ATS forms) -- using the real, standardized
  // phrasing here is what makes verbatim-match auto-fill against a real
  // ATS's own option text actually work.
  RACE_OPTIONS = [
    "Hispanic or Latino",
    "White (Not Hispanic or Latino)",
    "Black or African American (Not Hispanic or Latino)",
    "Native Hawaiian or Other Pacific Islander (Not Hispanic or Latino)",
    "Asian (Not Hispanic or Latino)",
    "American Indian or Alaska Native (Not Hispanic or Latino)",
    "Two or More Races (Not Hispanic or Latino)",
    "Decline to self-identify",
  ],
  GENDER_OPTIONS = ["Male", "Female", "Decline to self-identify"],
  // Standard VEVRAA veteran self-identification language.
  VETERAN_STATUS_OPTIONS = [
    "I identify as one or more of the classifications of protected veteran listed above",
    "I am not a protected veteran",
    "I decline to self-identify for protected veteran status",
  ],
  // Standard OFCCP disability self-identification language.
  DISABILITY_STATUS_OPTIONS = [
    "Yes, I have a disability, or have had one in the past",
    "No, I do not have a disability and have not had one in the past",
    "I do not want to answer",
  ],
  EMPTY_APPLICATION_DEFAULTS = {
    workAuthorization: { country: "United States", authorizationBasis: "", visaType: "", authorizedToWork: "", needsSponsorship: "" },
    citizenship: "",
    // Multi-select companion to the legacy flat `citizenship` string above --
    // additive, not a replacement, so anything still reading `citizenship`
    // (kept comma-joined in sync) never breaks.
    citizenshipCountries: [],
    workPreferences: { inPersonOk: "", canRelocate: "", startImmediately: "", hasTransport: "", needsAccommodations: "" },
    background: { priorEmployee: "", govClearance: "", govTies: "" },
    voluntarySelfId: { gender: "", race: "", veteranStatus: "", disabilityStatus: "" },
    // Onboarding-wizard-only fields (Step 5/6) -- stored and synced exactly
    // like the rest of applicationDefaults (same precedent as apiKey: plain
    // value in the same Firestore payload, no separate secrets handling).
    atsAccountPassword: "",
    resumeOptimizationLevel: "off",
    reviewBeforeSubmit: true,
    onboardingCompleted: false,
  },
  // Fills in any missing keys with blanks rather than assuming shape --
  // safe against older saved profiles that predate this section entirely.
  mergeApplicationDefaults = (partial) => ({
    workAuthorization: { ...EMPTY_APPLICATION_DEFAULTS.workAuthorization, ...(partial?.workAuthorization || {}) },
    citizenship: partial?.citizenship || "",
    citizenshipCountries: partial?.citizenshipCountries || [],
    workPreferences: { ...EMPTY_APPLICATION_DEFAULTS.workPreferences, ...(partial?.workPreferences || {}) },
    background: { ...EMPTY_APPLICATION_DEFAULTS.background, ...(partial?.background || {}) },
    voluntarySelfId: { ...EMPTY_APPLICATION_DEFAULTS.voluntarySelfId, ...(partial?.voluntarySelfId || {}) },
    atsAccountPassword: partial?.atsAccountPassword || "",
    resumeOptimizationLevel: partial?.resumeOptimizationLevel || "off",
    reviewBeforeSubmit: partial?.reviewBeforeSubmit !== undefined ? partial.reviewBeforeSubmit : true,
    onboardingCompleted: !!partial?.onboardingCompleted,
  });

// Weighted fill-percentage across the profile's canonical top-level keys --
// not every field is equally "does this profile work," so structural
// sections (work history / education / skills) count for more than a
// single optional contact field.
export function computeProfileCompleteness(profile) {
  if (!profile) return 0;
  const p = profile.personal || {};
  const ad = profile.applicationDefaults;
  const applicationDefaultsTouched = !!ad && [
    ad.workAuthorization?.authorizationBasis, ad.workAuthorization?.authorizedToWork, ad.workAuthorization?.needsSponsorship,
    ad.citizenship,
    ad.workPreferences?.canRelocate, ad.workPreferences?.startImmediately, ad.workPreferences?.inPersonOk,
    ad.background?.priorEmployee, ad.background?.govClearance,
    ad.voluntarySelfId?.gender, ad.voluntarySelfId?.race, ad.voluntarySelfId?.veteranStatus, ad.voluntarySelfId?.disabilityStatus,
  ].some((v) => v !== undefined && v !== null && v !== "");

  const checks = [
    { pass: !!p.name, weight: 10 },
    { pass: !!p.email, weight: 10 },
    { pass: !!p.phone, weight: 5 },
    { pass: !!p.location, weight: 5 },
    { pass: !!(profile.summary && profile.summary.trim()), weight: 15 },
    { pass: (profile.work_history || []).length > 0, weight: 15 },
    { pass: (profile.education || []).length > 0, weight: 15 },
    { pass: (profile.skills || []).length > 0, weight: 15 },
    { pass: applicationDefaultsTouched, weight: 10 },
  ];
  const totalWeight = checks.reduce((sum, c) => sum + c.weight, 0);
  const earnedWeight = checks.reduce((sum, c) => sum + (c.pass ? c.weight : 0), 0);
  return Math.round((earnedWeight / totalWeight) * 100);
}

const LANGUAGE_PROFICIENCY_LEVELS = [
    "Native",
    "Fluent",
    "Professional",
    "Conversational",
    "Elementary",
  ],
  RichTextEditor = ({
    value: value,
    onChange: onChange,
    placeholder: placeholder,
  }) => {
    const [mounted, setMounted] = useState(!1);
    useEffect(() => (setMounted(!0), () => setMounted(!1)), []);
    const editor = useEditor(
      {
        extensions: [
          StarterKit.configure({
            blockquote: !1,
            code: !1,
            horizontalRule: !1,
            hardBreak: !1,
            gapcursor: !1,
            history: !1,
          }),
          LinkExtension.configure({
            openOnClick: !1,
            autolink: !0,
            linkOnPaste: !0,
          }),
          PlaceholderExtension.configure({
            placeholder: placeholder || "Write something...",
          }),
        ],
        content: value || "<p></p>",
        onUpdate: ({ editor: o }) => {
          onChange(o.getHTML());
        },
        editorProps: {
          attributes: {
            class:
              "prose prose-sm max-w-none text-slate-900 focus:outline-none min-h-[120px] p-3 rounded-md border border-slate-300 bg-slate-100",
          },
        },
        injectCSS: !1,
        immediatelyRender: !1,
      },
      [],
    );

    useEffect(() => {
      if (editor && value !== undefined && !editor.isFocused) {
        const currentHTML = editor.getHTML();
        if (currentHTML !== value) {
          editor.commands.setContent(value || "<p></p>", false);
        }
      }
    }, [value, editor]);
    return !mounted || !editor ? (
      <div className="min-h-[120px] p-3 rounded-md border border-slate-300 bg-slate-100 text-slate-900 placeholder-slate-400">
        {placeholder || "Loading editor..."}
      </div>
    ) : (
      <div
        className="tiptap-editor-wrapper"
        style={{
          marginTop: "4px",
        }}
      >
        <div className="flex items-center gap-1 p-1 rounded-t-md border-t border-x border-slate-300 bg-slate-100 text-slate-900">
          <button
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={
              editor.isActive("bold")
                ? "p-1.5 rounded bg-slate-200"
                : "p-1.5 rounded hover:bg-slate-200"
            }
            type="button"
          >
            <IconBold size={14} />
          </button>
          <button
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={
              editor.isActive("italic")
                ? "p-1.5 rounded bg-slate-200"
                : "p-1.5 rounded hover:bg-slate-200"
            }
            type="button"
          >
            <IconItalic size={14} />
          </button>
          <button
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={
              editor.isActive("bulletList")
                ? "p-1.5 rounded bg-slate-200"
                : "p-1.5 rounded hover:bg-slate-200"
            }
            type="button"
          >
            <IconList size={14} />
          </button>
          <button
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={
              editor.isActive("orderedList")
                ? "p-1.5 rounded bg-slate-200"
                : "p-1.5 rounded hover:bg-slate-200"
            }
            type="button"
          >
            <IconListOrdered size={14} />
          </button>
          <button
            onClick={() => {
              const o = editor.getAttributes("link").href,
                c = window.prompt("URL", o);
              if (c !== null) {
                if (c === "") {
                  editor
                    .chain()
                    .focus()
                    .extendMarkRange("link")
                    .unsetLink()
                    .run();
                  return;
                }
                editor
                  .chain()
                  .focus()
                  .extendMarkRange("link")
                  .setLink({
                    href: c,
                  })
                  .run();
              }
            }}
            className={
              editor.isActive("link")
                ? "p-1.5 rounded bg-slate-200"
                : "p-1.5 rounded hover:bg-slate-200"
            }
            type="button"
          >
            <IconLink size={14} />
          </button>
        </div>
        <EditorContent editor={editor} />
      </div>
    );
  },
  MonthYearRangeInput = ({ value, onChange }) => {
    const MONTHS = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun", 
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
    ];
    const currentYear = new Date().getFullYear();
    const YEARS = Array.from({ length: 45 }, (_, i) => String(currentYear - i + 5));

    const parts = (value || "").split(" - ");
    const startPart = (parts[0] || "").trim();
    const endPart = (parts[1] || "").trim();

    const startYearMatch = startPart.match(/\d{4}/);
    const initialStartYear = startYearMatch ? startYearMatch[0] : "";
    const startMonthMatch = startPart.match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i);
    const initialStartMonth = startMonthMatch ? (startMonthMatch[0].charAt(0).toUpperCase() + startMonthMatch[0].slice(1).toLowerCase()) : "";

    const initialIsPresent = endPart.toLowerCase() === "present";
    const endYearMatch = !initialIsPresent ? endPart.match(/\d{4}/) : null;
    const initialEndYear = endYearMatch ? endYearMatch[0] : "";
    const endMonthMatch = !initialIsPresent ? endPart.match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i) : null;
    const initialEndMonth = endMonthMatch ? (endMonthMatch[0].charAt(0).toUpperCase() + endMonthMatch[0].slice(1).toLowerCase()) : "";

    const [startMonth, setStartMonth] = useState(initialStartMonth);
    const [startYear, setStartYear] = useState(initialStartYear);
    const [endMonth, setEndMonth] = useState(initialEndMonth);
    const [endYear, setEndYear] = useState(initialEndYear);
    const [isPresent, setIsPresent] = useState(initialIsPresent);

    useEffect(() => {
      const p = (value || "").split(" - ");
      const sP = (p[0] || "").trim();
      const eP = (p[1] || "").trim();

      const sY = sP.match(/\d{4}/);
      setStartYear(sY ? sY[0] : "");

      const sM = sP.match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i);
      setStartMonth(sM ? sM[0].charAt(0).toUpperCase() + sM[0].slice(1).toLowerCase() : "");

      const pres = eP.toLowerCase() === "present";
      setIsPresent(pres);

      if (!pres) {
        const eY = eP.match(/\d{4}/);
        setEndYear(eY ? eY[0] : "");
        const eM = eP.match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i);
        setEndMonth(eM ? eM[0].charAt(0).toUpperCase() + eM[0].slice(1).toLowerCase() : "");
      }
    }, [value]);

    const updateRange = (sM, sY, pres, eM, eY) => {
      let startStr = sY ? (sM ? `${sM} ${sY}` : sY) : "";
      let endStr = pres ? "Present" : eY ? (eM ? `${eM} ${eY}` : eY) : "";
      
      let combined = "";
      if (startStr && endStr) combined = `${startStr} - ${endStr}`;
      else if (startStr) combined = startStr;
      else if (endStr) combined = endStr;
      
      onChange(combined);
    };

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "4px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span style={{ fontSize: "12px", fontWeight: "700", color: "#64748b", minWidth: "45px" }}>Start:</span>
          <SelectInput
            value={startMonth}
            onChange={(e) => {
              const val = e.target.value;
              setStartMonth(val);
              updateRange(val, startYear, isPresent, endMonth, endYear);
            }}
            style={{ flex: 1 }}
          >
            <option value="">Month</option>
            {MONTHS.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </SelectInput>

          <SelectInput
            value={startYear}
            onChange={(e) => {
              const val = e.target.value;
              setStartYear(val);
              updateRange(startMonth, val, isPresent, endMonth, endYear);
            }}
            style={{ flex: 1 }}
          >
            <option value="">Year</option>
            {YEARS.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </SelectInput>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span style={{ fontSize: "12px", fontWeight: "700", color: "#64748b", minWidth: "45px" }}>End:</span>
          {!isPresent ? (
            <>
              <SelectInput
                value={endMonth}
                onChange={(e) => {
                  const val = e.target.value;
                  setEndMonth(val);
                  updateRange(startMonth, startYear, false, val, endYear);
                }}
                style={{ flex: 1 }}
              >
                <option value="">Month</option>
                {MONTHS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </SelectInput>

              <SelectInput
                value={endYear}
                onChange={(e) => {
                  const val = e.target.value;
                  setEndYear(val);
                  updateRange(startMonth, startYear, false, endMonth, val);
                }}
                style={{ flex: 1 }}
              >
                <option value="">Year</option>
                {YEARS.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </SelectInput>
            </>
          ) : (
            <div style={{ flex: 2, height: "42px", display: "flex", alignItems: "center", padding: "0 14px", background: "#ecfdf5", borderRadius: "8px", border: "1px solid #a7f3d0", fontSize: "13px", fontWeight: "700", color: "#059669" }}>
              <span>Present (Current)</span>
            </div>
          )}

          <label style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "13px", fontWeight: "700", color: "#334155", cursor: "pointer", whiteSpace: "nowrap", userSelect: "none" }}>
            <input
              type="checkbox"
              checked={isPresent}
              onChange={(e) => {
                const checked = e.target.checked;
                setIsPresent(checked);
                updateRange(startMonth, startYear, checked, endMonth, endYear);
              }}
              style={{ width: "16px", height: "16px", accentColor: "#059669", cursor: "pointer" }}
            />
            Present
          </label>
        </div>
      </div>
    );
  },
  SkillTagsInput = ({ value: value, onChange: onChange }) => {
    const [inputValue, setInputValue] = useState(""),
      [focused, setFocused] = useState(!1),
      inputRef = useRef(null),
      tags = value
        ? value
            .split(",")
            .map((b) => b.trim())
            .filter(Boolean)
        : [],
      commitTags = (b) => onChange(b.join(", ")),
      addTag = (b) => {
        const E = b.trim();
        if (!E || tags.includes(E)) {
          setInputValue("");
          return;
        }
        (commitTags([...tags, E]), setInputValue(""));
      },
      removeTag = (b) => commitTags(tags.filter((E) => E !== b)),
      handleKeyDown = (b) => {
        ((b.key === "Enter" || b.key === ",") &&
          (b.preventDefault(), addTag(inputValue)),
          b.key === "Backspace" &&
            !inputValue &&
            tags.length &&
            removeTag(tags[tags.length - 1]));
      };
    return (
      <div style={{ marginTop: "6px" }}>
        <div
          style={{
            minHeight: "56px",
            display: "flex",
            flexDirection: "row",
            flexWrap: "wrap",
            gap: "8px",
            alignItems: "center",
            padding: "12px 16px",
            background: "#ffffff",
            border: "1px solid #cbd5e1",
            borderRadius: "12px",
            boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
            cursor: "text"
          }}
          onClick={() => {
            var b;
            return (b = inputRef.current) == null ? void 0 : b.focus();
          }}
        >
          {tags.map((b) => (
            <span
              key={b}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                background: "linear-gradient(135deg, #ecfdf5 0%, #eff6ff 100%)",
                color: "#047857",
                border: "1px solid #a7f3d0",
                padding: "6px 14px",
                borderRadius: "20px",
                fontSize: "13px",
                fontWeight: "700",
                boxShadow: "0 2px 4px rgba(5,150,105,0.08)",
                transition: "all 0.15s ease-in-out",
                cursor: "default"
              }}
            >
              <span>{b}</span>
              <button
                type="button"
                onClick={(E) => {
                  (E.stopPropagation(), removeTag(b));
                }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "18px",
                  height: "18px",
                  borderRadius: "50%",
                  background: "#fef2f2",
                  color: "#ef4444",
                  border: "1px solid #fecaca",
                  cursor: "pointer",
                  fontSize: "12px",
                  fontWeight: "800",
                  lineHeight: "1",
                  padding: "0"
                }}
                title="Remove skill"
              >
                ×
              </button>
            </span>
          ))}
          <input
            ref={inputRef}
            value={inputValue}
            onChange={(b) => setInputValue(b.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => setFocused(!0)}
            onBlur={() => setTimeout(() => setFocused(!1), 150)}
            placeholder={
              tags.length === 0
                ? "Type a skill (e.g. React JS, Python, SQL) and press Enter or comma..."
                : "Add more skills..."
            }
            style={{
              border: "none",
              outline: "none",
              background: "transparent",
              color: "#0f172a",
              fontSize: "13px",
              fontWeight: "600",
              minWidth: "160px",
              flex: "1",
              padding: "4px"
            }}
          />
        </div>
      </div>
    );
  },
  FieldLabel = ({ children: n }) => (
    <label style={{ display: "block", fontSize: "12px", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", color: "#475569", marginBottom: "6px" }}>
      {n}
    </label>
  ),
  TextInput = (n) => (
    <input
      {...n}
      style={{
        display: "block",
        width: "100%",
        height: "42px",
        borderRadius: "8px",
        border: "1px solid #cbd5e1",
        background: "#ffffff",
        padding: "8px 14px",
        fontSize: "14px",
        color: "#0f172a",
        outline: "none",
        boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
        boxSizing: "border-box",
        ...(n.style || {})
      }}
    />
  ),
  SelectInput = ({ children: n, ...e }) => (
    <select
      {...e}
      style={{
        display: "block",
        width: "100%",
        height: "42px",
        borderRadius: "8px",
        border: "1px solid #cbd5e1",
        background: "#ffffff",
        padding: "8px 14px",
        fontSize: "14px",
        color: "#0f172a",
        outline: "none",
        boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
        boxSizing: "border-box",
        ...(e.style || {})
      }}
    >
      {n}
    </select>
  ),
  PersonalInfoSection = ({ data: data, onChange: onFieldChange }) => (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <FieldLabel>{"Full Name"}</FieldLabel>
          <TextInput
            value={data.name || ""}
            onChange={(t) => onFieldChange("name", t.target.value)}
          />
        </div>
        <div>
          <FieldLabel>{"Email"}</FieldLabel>
          <TextInput
            type="email"
            value={data.email || ""}
            onChange={(t) => onFieldChange("email", t.target.value)}
          />
        </div>
        <div>
          <FieldLabel>{"Phone"}</FieldLabel>
          <TextInput
            value={data.phone || ""}
            onChange={(t) => onFieldChange("phone", t.target.value)}
          />
        </div>
        <div>
          <FieldLabel>{"Location"}</FieldLabel>
          <TextInput
            value={data.location || ""}
            onChange={(t) => onFieldChange("location", t.target.value)}
          />
        </div>
        <div>
          <FieldLabel>{"LinkedIn URL (optional)"}</FieldLabel>
          <TextInput
            value={data.linkedin || ""}
            placeholder="linkedin.com/in/username"
            onChange={(t) => onFieldChange("linkedin", t.target.value)}
          />
        </div>
        <div>
          <FieldLabel>{"GitHub URL (optional)"}</FieldLabel>
          <TextInput
            value={data.github || ""}
            placeholder="github.com/username"
            onChange={(t) => onFieldChange("github", t.target.value)}
          />
        </div>
        <div className="md:col-span-2">
          <FieldLabel>{"Website / Portfolio (optional)"}</FieldLabel>
          <TextInput
            value={data.website || ""}
            placeholder="yoursite.com"
            onChange={(t) => onFieldChange("website", t.target.value)}
          />
        </div>
        <div className="md:col-span-2">
          <FieldLabel>{"Header Links Display Format on Resume"}</FieldLabel>
          <SelectInput
            value={data.linkDisplayFormat || "clean"}
            onChange={(t) => onFieldChange("linkDisplayFormat", t.target.value)}
          >
            <option value="clean">{"Clean Handle (e.g. linkedin.com/in/username)"}</option>
            <option value="short">{"Short Label (e.g. LinkedIn | GitHub | Portfolio)"}</option>
            <option value="full">{"Full URL (e.g. https://linkedin.com/in/username)"}</option>
          </SelectInput>
        </div>
      </div>
      <div>
        <FieldLabel>{"Legal Status"}</FieldLabel>
        <SelectInput
          value={data.legalStatus || "Prefer not to say"}
          onChange={(t) => onFieldChange("legalStatus", t.target.value)}
        >
          <option>{"Prefer not to say"}</option>
          <option>{"U.S. Citizen"}</option>
          <option>{"Permanent Resident"}</option>
          <option>{"Work Visa (H-1B)"}</option>
          <option>{"OPT / CPT"}</option>
          <option>{"EU Citizen"}</option>
        </SelectInput>
      </div>
    </div>
  ),
  // A single "not set / option / option / ..." select -- "Not set" is
  // always the true empty value (stored as ""), never a real answer, so a
  // field the candidate hasn't touched yet reads as genuinely unanswered
  // rather than silently defaulting to whatever option happens to be first.
  DefaultChoiceField = ({ label: label, value: value, onChange: onChange, options: options }) => (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <SelectInput value={value || ""} onChange={(t) => onChange(t.target.value)}>
        <option value="">{"Not set"}</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </SelectInput>
    </div>
  ),
  ApplicationDefaultsSection = ({ data: data, onChange: onFieldChange }) => (
    <div className="space-y-6">
      <div style={{ background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "8px", padding: "12px 16px", fontSize: "13px", color: "#1e40af" }}>
        {"Answered here, filled automatically on every application -- these are never guessed. Leave anything \"Not set\" and it stays blank on real applications rather than being answered for you."}
      </div>

      <div>
        <div style={{ fontSize: "12px", fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.5px", color: "#475569", marginBottom: "10px" }}>
          {"Work Authorization"}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <FieldLabel>{"Country"}</FieldLabel>
            <TextInput
              value={data.workAuthorization.country || ""}
              onChange={(t) => onFieldChange("workAuthorization.country", t.target.value)}
            />
          </div>
          <DefaultChoiceField
            label="Authorization Basis"
            value={data.workAuthorization.authorizationBasis}
            onChange={(v) => onFieldChange("workAuthorization.authorizationBasis", v)}
            options={WORK_AUTH_BASIS_OPTIONS}
          />
          <div>
            <FieldLabel>{"Visa / Permit Type (if applicable)"}</FieldLabel>
            <TextInput
              value={data.workAuthorization.visaType || ""}
              placeholder="e.g. OPT, H-1B, CPT"
              onChange={(t) => onFieldChange("workAuthorization.visaType", t.target.value)}
            />
          </div>
          <DefaultChoiceField
            label="Are you legally authorized to work in this country?"
            value={data.workAuthorization.authorizedToWork}
            onChange={(v) => onFieldChange("workAuthorization.authorizedToWork", v)}
            options={YES_NO_OPTIONS}
          />
          <DefaultChoiceField
            label="Will you now or in the future require visa sponsorship?"
            value={data.workAuthorization.needsSponsorship}
            onChange={(v) => onFieldChange("workAuthorization.needsSponsorship", v)}
            options={SPONSORSHIP_OPTIONS}
          />
          <div>
            <FieldLabel>{"Citizenship"}</FieldLabel>
            <TextInput
              value={data.citizenship || ""}
              onChange={(t) => onFieldChange("citizenship", t.target.value)}
            />
          </div>
        </div>
      </div>

      <div>
        <div style={{ fontSize: "12px", fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.5px", color: "#475569", marginBottom: "10px" }}>
          {"Work Preferences"}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <DefaultChoiceField label="OK with in-person / on-site work?" value={data.workPreferences.inPersonOk} onChange={(v) => onFieldChange("workPreferences.inPersonOk", v)} options={YES_NO_OPTIONS} />
          <DefaultChoiceField label="Willing to relocate?" value={data.workPreferences.canRelocate} onChange={(v) => onFieldChange("workPreferences.canRelocate", v)} options={YES_NO_OPTIONS} />
          <DefaultChoiceField label="Able to start immediately?" value={data.workPreferences.startImmediately} onChange={(v) => onFieldChange("workPreferences.startImmediately", v)} options={YES_NO_OPTIONS} />
          <DefaultChoiceField label="Have reliable transportation?" value={data.workPreferences.hasTransport} onChange={(v) => onFieldChange("workPreferences.hasTransport", v)} options={YES_NO_OPTIONS} />
          <DefaultChoiceField label="Need workplace accommodations?" value={data.workPreferences.needsAccommodations} onChange={(v) => onFieldChange("workPreferences.needsAccommodations", v)} options={YES_NO_OPTIONS} />
        </div>
      </div>

      <div>
        <div style={{ fontSize: "12px", fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.5px", color: "#475569", marginBottom: "10px" }}>
          {"Background"}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <DefaultChoiceField label="Prior employee of this company?" value={data.background.priorEmployee} onChange={(v) => onFieldChange("background.priorEmployee", v)} options={YES_NO_OPTIONS} />
          <DefaultChoiceField label="Hold an active government security clearance?" value={data.background.govClearance} onChange={(v) => onFieldChange("background.govClearance", v)} options={YES_NO_OPTIONS} />
          <DefaultChoiceField label="Have government agency ties/relationships?" value={data.background.govTies} onChange={(v) => onFieldChange("background.govTies", v)} options={YES_NO_OPTIONS} />
        </div>
      </div>

      <div>
        <div style={{ fontSize: "12px", fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.5px", color: "#475569", marginBottom: "10px" }}>
          {"Voluntary Self-Identification"}
        </div>
        <div style={{ fontSize: "12px", color: "#64748b", marginBottom: "10px" }}>
          {"Entirely optional. \"Not set\" leaves this blank on every application, exactly as if you'd never answered it here."}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <DefaultChoiceField label="Gender" value={data.voluntarySelfId.gender} onChange={(v) => onFieldChange("voluntarySelfId.gender", v)} options={GENDER_OPTIONS} />
          <DefaultChoiceField label="Race / Ethnicity" value={data.voluntarySelfId.race} onChange={(v) => onFieldChange("voluntarySelfId.race", v)} options={RACE_OPTIONS} />
          <DefaultChoiceField label="Veteran Status" value={data.voluntarySelfId.veteranStatus} onChange={(v) => onFieldChange("voluntarySelfId.veteranStatus", v)} options={VETERAN_STATUS_OPTIONS} />
          <DefaultChoiceField label="Disability Status" value={data.voluntarySelfId.disabilityStatus} onChange={(v) => onFieldChange("voluntarySelfId.disabilityStatus", v)} options={DISABILITY_STATUS_OPTIONS} />
        </div>
      </div>
    </div>
  ),
  SummarySection = ({ value: value, onChange: onChange, onEnhance: onEnhance }) => (
    <div className="space-y-4">
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
          <FieldLabel>{"Professional Summary"}</FieldLabel>
          {onEnhance && (
            <button
              type="button"
              onClick={() => onEnhance('Summary', value || '', { type: 'summary' })}
              className="btn btn-secondary"
              style={{ padding: '4px 10px', fontSize: '11px', display: 'flex', gap: '5px', alignItems: 'center', color: '#a855f7', borderColor: 'rgba(168, 85, 247, 0.3)' }}
            >
              <IconSparkles size={12} /> {"✨ Enhance with AI"}
            </button>
          )}
        </div>
        <RichTextEditor
          value={value || ""}
          onChange={onChange}
          placeholder="A concise summary of your professional experience and goals..."
        />
      </div>
    </div>
  ),
  DynamicListSection = ({
    sectionKey: sectionKey,
    data: data,
    onChange: onChange,
    onAdd: onAdd,
    onRemove: onRemove,
    fields: fields,
    addPayload: addPayload,
    onEnhance: onEnhance
  }) => (
    <div className="space-y-4">
      {(data || []).map((c, h) => (
        <div
          className="p-4 border border-slate-200 bg-slate-50 rounded-lg relative space-y-3"
          key={c.id}
        >
          <button
            type="button"
            onClick={() => onRemove(sectionKey, c.id)}
            className="absolute top-2 right-2 text-rose-400 hover:text-rose-300 p-1.5 rounded hover:bg-rose-500/10 transition-colors"
          >
            <IconTrash2 size={16} />
          </button>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {fields.map((d) => {
              const p = d.colSpan === 2 ? "md:col-span-2" : "";
              let g = {
                value: c[d.key] || "",
                onChange: (b) => onChange(sectionKey, h, d.key, b.target.value),
                placeholder: `Enter ${d.label.toLowerCase()}...`,
              };
              return d.type === "textarea" ? (
                <div className={p} key={d.key}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <FieldLabel>{d.label}</FieldLabel>
                    {onEnhance && (
                      <button
                        type="button"
                        onClick={() => onEnhance(`${sectionKey === 'work_history' ? 'Work Experience' : sectionKey === 'projects' ? 'Project' : 'Education'} #${h + 1}`, c[d.key] || '', { type: sectionKey === 'work_history' ? 'work' : sectionKey === 'projects' ? 'project' : 'education', index: h, field: d.key })}
                        className="btn btn-secondary"
                        style={{ padding: '2px 8px', fontSize: '11px', display: 'flex', gap: '4px', alignItems: 'center', color: '#a855f7', borderColor: 'rgba(168, 85, 247, 0.3)' }}
                      >
                        <IconSparkles size={11} /> {"✨ Enhance"}
                      </button>
                    )}
                  </div>
                  <RichTextEditor
                    value={c[d.key] || ""}
                    onChange={(b) => onChange(sectionKey, h, d.key, b)}
                    placeholder={g.placeholder}
                  />
                </div>
              ) : d.type === "month_year_range" ? (
                <div className={p} key={d.key}>
                  <FieldLabel>{d.label}</FieldLabel>
                  <MonthYearRangeInput
                    value={c[d.key] || ""}
                    onChange={(b) => onChange(sectionKey, h, d.key, b)}
                  />
                </div>
              ) : d.type === "select" ? (
                <div className={p} key={d.key}>
                  <FieldLabel>{d.label}</FieldLabel>
                  <SelectInput
                    value={c[d.key] || (d.options ? d.options[0] : "")}
                    onChange={(b) => onChange(sectionKey, h, d.key, b.target.value)}
                  >
                    {(d.options || []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </SelectInput>
                </div>
              ) : d.type === "skill_tags" ? (
                <div className={p} key={d.key}>
                  <FieldLabel>{d.label}</FieldLabel>
                  <SkillTagsInput
                    value={c[d.key] || ""}
                    onChange={(b) => onChange(sectionKey, h, d.key, b)}
                  />
                </div>
              ) : (
                <div className={p} key={d.key}>
                  <FieldLabel>{d.label}</FieldLabel>
                  <TextInput {...g} />
                </div>
              );
            })}
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onAdd(sectionKey, addPayload)}
        className="flex items-center justify-center gap-2 w-full py-2.5 border border-dashed border-slate-300 rounded-lg text-sm text-slate-500 hover:text-slate-900 hover:border-slate-400 bg-slate-50 hover:bg-slate-100 transition-colors"
      >
        <IconPlus size={16} />
        {" Add Entry"}
      </button>
    </div>
  ),
  LanguagesSection = ({
    data: data,
    onChange: onChange,
    onAdd: onAdd,
    onRemove: onRemove,
  }) => (
    <div className="space-y-4">
      {(data || []).map((i, s) => (
        <div
          className="flex items-center gap-3 p-3 border border-slate-200 bg-slate-50 rounded-lg relative"
          key={i.id}
        >
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <FieldLabel>{"Language"}</FieldLabel>
              <TextInput
                value={i.language || ""}
                placeholder="e.g. Spanish"
                onChange={(o) =>
                  onChange("languages", s, "language", o.target.value)
                }
              />
            </div>
            <div>
              <FieldLabel>{"Proficiency"}</FieldLabel>
              <SelectInput
                value={i.proficiency || "Conversational"}
                onChange={(o) =>
                  onChange("languages", s, "proficiency", o.target.value)
                }
              >
                {LANGUAGE_PROFICIENCY_LEVELS.map((o) => (
                  <option value={o} key={o}>
                    {o}
                  </option>
                ))}
              </SelectInput>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onRemove("languages", i.id)}
            className="text-rose-400 hover:text-rose-300 p-1.5 rounded hover:bg-rose-500/10 transition-colors"
          >
            <IconTrash2 size={16} />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          onAdd("languages", {
            language: "",
            proficiency: "Conversational",
          })
        }
        className="flex items-center justify-center gap-2 w-full py-2.5 border border-dashed border-slate-300 rounded-lg text-sm text-slate-500 hover:text-slate-900 hover:border-slate-400 bg-slate-50 hover:bg-slate-100 transition-colors"
      >
        <IconPlus size={16} />
        {" Add Language"}
      </button>
    </div>
  ),
  profileEditorStateToResumeData = (state) => {
    var p1, p2, p3, p4, p5, p6, p7, p8;
    return {
      personal: {
        name: ((p1 = state.personal) == null ? void 0 : p1.name) || "",
        email: ((p2 = state.personal) == null ? void 0 : p2.email) || "",
        phone: ((p3 = state.personal) == null ? void 0 : p3.phone) || "",
        location: ((p4 = state.personal) == null ? void 0 : p4.location) || "",
        legalStatus:
          ((p5 = state.personal) == null ? void 0 : p5.legalStatus) ||
          "Prefer not to say",
        linkedin: ((p6 = state.personal) == null ? void 0 : p6.linkedin) || "",
        github: ((p7 = state.personal) == null ? void 0 : p7.github) || "",
        website: ((p8 = state.personal) == null ? void 0 : p8.website) || "",
        linkDisplayFormat: state.personal?.linkDisplayFormat || "clean",
        // Structured address (onboarding wizard Step 1) -- additive, `location`
        // above stays the single human-readable string every existing
        // consumer (resume rendering, content.js autofill) already reads.
        // Named `addressDetails` (not `address`) deliberately: the resume
        // parser's normalized output already uses `personal.address` as a
        // plain duplicate-of-location string (backend/ai_engine.py), so
        // reusing that key for this new object would collide the moment a
        // fresh parse response gets fed through here.
        addressDetails: {
          street: state.personal?.addressDetails?.street || "",
          city: state.personal?.addressDetails?.city || "",
          zip: state.personal?.addressDetails?.zip || "",
          county: state.personal?.addressDetails?.county || "",
          country: state.personal?.addressDetails?.country || "",
          state: state.personal?.addressDetails?.state || "",
        },
      },
      summary: state.summary || "",
      skills: (state.skills || []).flatMap((d) =>
        d.skills_list
          ? d.skills_list
              .split(",")
              .map((p) => p.trim())
              .filter(Boolean)
          : [],
      ),
      work_history: (state.experience || []).map((d) => ({
        position: d.jobTitle || "",
        company: d.company || "",
        dates: d.dates || "",
        achievements: d.description
          ? d.description
              .replace(
                /<[^>]*>/g,
                `
`,
              )
              .split(
                `
`,
              )
              .map((p) => p.trim().replace(/^[-•*]\s*/, ""))
              .filter(Boolean)
          : [],
      })),
      projects: (state.projects || []).map((d) => ({
        name: d.title || "",
        dates: d.date || "",
        achievements: d.description
          ? d.description
              .replace(
                /<[^>]*>/g,
                `
`,
              )
              .split(
                `
`,
              )
              .map((p) => p.trim().replace(/^[-•*]\s*/, ""))
              .filter(Boolean)
          : [],
      })),
      education: (state.education || []).map((d) => ({
        institution: d.institution || "",
        degree: d.degree || "",
        dates: d.graduationYear || "",
      })),
      certifications: (state.certifications || []).map((d) => ({
        name: d.title || d.name || "",
        authority: d.authority || d.issuer || "",
        dates: d.date || d.dates || "",
        url: d.url || "",
      })),
      publications: (state.publications || []).map((d) => ({
        name: d.title || d.name || "",
        publisher: d.publisher || "",
        dates: d.date || d.dates || "",
        url: d.url || "",
      })),
      languages: (state.languages || []).map((d) => ({
        language: d.language || "",
        proficiency: d.proficiency || "Conversational",
      })),
      applicationDefaults: mergeApplicationDefaults(state.applicationDefaults),
    };
  },
  resumeDataToProfileEditorState = (resumeData) => {
    var p1, p2, p3, p4, p5, p6, p7, p8;
    return resumeData
      ? {
          personal: {
            name: ((p1 = resumeData.personal) == null ? void 0 : p1.name) || resumeData.fullName || resumeData.name || "",
            email:
              ((p2 = resumeData.personal) == null ? void 0 : p2.email) || resumeData.email || "",
            phone:
              ((p3 = resumeData.personal) == null ? void 0 : p3.phone) || resumeData.phone || "",
            location:
              ((p4 = resumeData.personal) == null ? void 0 : p4.location) || resumeData.location || resumeData.address || "",
            legalStatus:
              ((p5 = resumeData.personal) == null ? void 0 : p5.legalStatus) || resumeData.legalStatus ||
              "Prefer not to say",
            linkedin:
              ((p6 = resumeData.personal) == null ? void 0 : p6.linkedin) || resumeData.linkedin || "",
            github:
              ((p7 = resumeData.personal) == null ? void 0 : p7.github) || resumeData.github || "",
            website:
              ((p8 = resumeData.personal) == null ? void 0 : p8.website) || resumeData.website || "",
            linkDisplayFormat: resumeData.personal?.linkDisplayFormat || resumeData.linkDisplayFormat || "clean",
            addressDetails: {
              street: resumeData.personal?.addressDetails?.street || "",
              city: resumeData.personal?.addressDetails?.city || "",
              zip: resumeData.personal?.addressDetails?.zip || "",
              county: resumeData.personal?.addressDetails?.county || "",
              country: resumeData.personal?.addressDetails?.country || "",
              state: resumeData.personal?.addressDetails?.state || "",
            },
          },
          summary: resumeData.summary || "",
          experience: (resumeData.work_history || []).map((d, p) => ({
            id: `exp-${p}-${Date.now()}`,
            jobTitle: d.position || "",
            company: d.company || "",
            dates: d.dates || "",
            description: d.achievements
              ? `<p>${d.achievements.join("</p><p>")}</p>`
              : "",
          })),
          education: (resumeData.education || []).map((d, p) => ({
            id: `edu-${p}-${Date.now()}`,
            degree: d.degree || "",
            institution: d.institution || "",
            graduationYear: d.dates || "",
            gpa: "",
            achievements: "",
          })),
          skills: [
            {
              id: `skills-0-${Date.now()}`,
              category: "Technical Skills",
              skills_list: (resumeData.skills || []).join(", "),
            },
          ],
          projects: (resumeData.projects || []).map((d, p) => ({
            id: `proj-${p}-${Date.now()}`,
            title: d.name || "",
            date: d.dates || "",
            description: d.achievements
              ? `<p>${d.achievements.join("</p><p>")}</p>`
              : "",
          })),
          certifications: (resumeData.certifications || []).map((d) => ({
            id: d.id || `cert-${Date.now()}-${Math.random()}`,
            title: d.name || d.title || "",
            authority: d.authority || d.issuer || "",
            date: d.dates || d.date || "",
            url: d.url || "",
          })),
          publications: (resumeData.publications || []).map((d) => ({
            id: d.id || `pub-${Date.now()}-${Math.random()}`,
            title: d.name || d.title || "",
            publisher: d.publisher || "",
            date: d.dates || d.date || "",
            url: d.url || "",
          })),
          languages: (resumeData.languages || []).map((d) => ({
            id: d.id || `lang-${Date.now()}-${Math.random()}`,
            language: d.language || "",
            proficiency: d.proficiency || "Conversational",
          })),
          volunteer: [],
          awards: [],
          applicationDefaults: mergeApplicationDefaults(resumeData.applicationDefaults),
        }
      : null;
  };
function ProfileEditor({ profile: profile, onProfileUpdate: onProfileUpdate, onEnhanceSection: onEnhanceSection }) {
  const [activeSection, setActiveSection] = useState("personal"),
    [formData, setFormData] = useState(() =>
      resumeDataToProfileEditorState(profile),
    );
  useEffect(() => {
    if (profile) {
      setFormData(resumeDataToProfileEditorState(profile));
    }
  }, [profile]);
  const commitChange = (E) => {
      setFormData(E);
      const S = profileEditorStateToResumeData(E);
      onProfileUpdate(S);
    },
    updatePersonalField = (E, S) => {
      const w = {
        ...formData,
        personal: {
          ...formData.personal,
          [E]: S,
        },
      };
      commitChange(w);
    },
    updateSummary = (E) => {
      const S = {
        ...formData,
        summary: E,
      };
      commitChange(S);
    },
    // Supports one level of nesting ("workAuthorization.authorizedToWork")
    // since applicationDefaults groups related fields into sub-objects --
    // "citizenship" is the one flat (ungrouped) field, handled as a
    // single-segment path.
    updateApplicationDefaultsField = (path, value) => {
      const parts = path.split(".");
      const nextDefaults =
        parts.length === 1
          ? { ...formData.applicationDefaults, [parts[0]]: value }
          : {
              ...formData.applicationDefaults,
              [parts[0]]: { ...formData.applicationDefaults[parts[0]], [parts[1]]: value },
            };
      commitChange({ ...formData, applicationDefaults: nextDefaults });
    },
    updateListItemField = (E, S, w, k) => {
      const N = [...(formData[E] || [])];
      N[S] = {
        ...N[S],
        [w]: k,
      };
      const K = {
        ...formData,
        [E]: N,
      };
      commitChange(K);
    },
    addListItem = (E, S) => {
      const w = {
        ...formData,
        [E]: [
          ...(formData[E] || []),
          {
            id: `dyn-${Date.now()}`,
            ...S,
          },
        ],
      };
      (commitChange(w), toast.success("Added new entry"));
    },
    removeListItem = (E, S) => {
      const w = {
        ...formData,
        [E]: (formData[E] || []).filter((k) => k.id !== S),
      };
      (commitChange(w), toast.error("Removed entry"));
    };

    const DEFAULT_SECTIONS = [
      { id: "personal", name: "Personal", icon: <IconUser size={15} /> },
      { id: "applicationDefaults", name: "Application Defaults", icon: <IconAward size={15} /> },
      { id: "summary", name: "Summary", icon: <IconFileText size={15} /> },
      { id: "experience", name: "Experience", icon: <IconBriefcase size={15} /> },
      { id: "education", name: "Education", icon: <IconGraduationCap size={15} /> },
      { id: "skills", name: "Skills", icon: <IconAward size={15} /> },
      { id: "projects", name: "Projects", icon: <IconFolderGit2 size={15} /> },
      { id: "certifications", name: "Certifications", icon: <IconAward size={15} /> },
      { id: "publications", name: "Publications", icon: <IconBookOpen size={15} /> },
      { id: "languages", name: "Languages", icon: <IconGlobe size={15} /> },
    ];
    const [sections, setSections] = useState(DEFAULT_SECTIONS);

    const moveSection = (idx, direction) => {
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= sections.length) return;
      const nextSections = [...sections];
      const temp = nextSections[idx];
      nextSections[idx] = nextSections[targetIdx];
      nextSections[targetIdx] = temp;
      setSections(nextSections);
      const nextOrder = nextSections.map((s) => s.id);
      const updatedData = {
        ...formData,
        sectionsOrder: nextOrder,
        customSectionsList: nextSections
      };
      commitChange(updatedData);
      toast.success(`Reordered section "${temp.name}"`);
    };

    const handleAddCustomSection = () => {
      const sectionName = prompt("Enter Custom Section Title (e.g. Certifications, Publications, Volunteering):");
      if (!sectionName || !sectionName.trim()) return;
      const cleanName = sectionName.trim();
      const customId = `custom_${cleanName.toLowerCase().replace(/[^a-z0-9]/g, "_")}_${Date.now()}`;
      const newSec = {
        id: customId,
        name: cleanName,
        isCustom: true,
        icon: <IconSparkles size={15} />
      };
      const nextSections = [...sections, newSec];
      setSections(nextSections);
      setActiveSection(customId);
      const nextOrder = nextSections.map((s) => s.id);
      const updatedData = {
        ...formData,
        sectionsOrder: nextOrder,
        customSectionsList: nextSections
      };
      commitChange(updatedData);
      toast.success(`Added new custom section: "${cleanName}"`);
    };

  return formData ? (
    <div className="flex flex-col gap-4 min-h-0 w-full">
      {/* Horizontal Top Section Navigation Bar */}
      <div className="glass-panel p-3">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "14px" }}>
          <div style={{ fontSize: "12px", fontWeight: "800", textTransform: "uppercase", letterSpacing: "0.5px", color: "#475569" }}>
            {"RESUME CONTENT SECTIONS"}
          </div>
          <button
            type="button"
            onClick={handleAddCustomSection}
            style={{ background: "#f5f3ff", color: "#7c3aed", border: "1px solid #ddd6fe", padding: "8px 14px", borderRadius: "8px", fontSize: "12px", fontWeight: "700", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "6px" }}
          >
            <IconPlus size={14} />
            <span>{"+ Add Custom Section"}</span>
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "row", flexWrap: "wrap", gap: "10px", alignItems: "center", marginBottom: "28px", background: "#ffffff", padding: "14px 18px", borderRadius: "12px", border: "1px solid #cbd5e1", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
          {sections.map((w) => {
            const k = activeSection === w.id;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => setActiveSection(w.id)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "10px 18px",
                  borderRadius: "8px",
                  fontSize: "13px",
                  fontWeight: k ? "800" : "600",
                  background: k ? "#ecfdf5" : "#ffffff",
                  color: k ? "#059669" : "#475569",
                  border: k ? "1px solid #a7f3d0" : "1px solid #cbd5e1",
                  boxShadow: k ? "0 2px 5px rgba(16, 185, 129, 0.15)" : "none",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  transition: "all 0.15s ease-in-out"
                }}
              >
                {w.icon}
                <span>{w.name}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="w-full glass-panel p-6 overflow-y-auto max-h-[80vh]">
        {activeSection === "personal" && (
          <PersonalInfoSection
            data={formData.personal}
            onChange={updatePersonalField}
          />
        )}
        {activeSection === "applicationDefaults" && (
          <ApplicationDefaultsSection
            data={formData.applicationDefaults}
            onChange={updateApplicationDefaultsField}
          />
        )}
        {activeSection === "summary" && (
          <SummarySection value={formData.summary} onChange={updateSummary} onEnhance={onEnhanceSection} />
        )}
        {activeSection === "experience" && (
          <DynamicListSection
            sectionKey="experience"
            data={formData.experience}
            onChange={updateListItemField}
            onAdd={addListItem}
            onRemove={removeListItem}
            onEnhance={onEnhanceSection}
            addPayload={{
              jobTitle: "",
              company: "",
              dates: "",
              description: "<p></p>",
            }}
            fields={[
              {
                key: "jobTitle",
                label: "Job Title",
              },
              {
                key: "company",
                label: "Company",
              },
              {
                key: "dates",
                label: "Dates / Period",
                type: "month_year_range",
                colSpan: 2,
              },
              {
                key: "description",
                label: "Description",
                type: "textarea",
                colSpan: 2,
              },
            ]}
          />
        )}
        {activeSection === "education" && (
          <DynamicListSection
            sectionKey="education"
            data={formData.education}
            onChange={updateListItemField}
            onAdd={addListItem}
            onRemove={removeListItem}
            onEnhance={onEnhanceSection}
            addPayload={{
              degree: "",
              institution: "",
              graduationYear: "",
            }}
            fields={[
              {
                key: "degree",
                label: "Degree",
              },
              {
                key: "institution",
                label: "Institution",
              },
              {
                key: "graduationYear",
                label: "Dates / Graduation Period",
                type: "month_year_range",
                colSpan: 2,
              },
            ]}
          />
        )}
        {activeSection === "skills" && (
          <DynamicListSection
            sectionKey="skills"
            data={formData.skills}
            onChange={updateListItemField}
            onAdd={addListItem}
            onRemove={removeListItem}
            addPayload={{
              category: "Technical Skills",
              skills_list: "",
            }}
            fields={[
              {
                key: "category",
                label: "Category",
              },
              {
                key: "skills_list",
                label: "Skills",
                type: "skill_tags",
                colSpan: 2,
              },
            ]}
          />
        )}
        {activeSection === "projects" && (
          <DynamicListSection
            sectionKey="projects"
            data={formData.projects}
            onChange={updateListItemField}
            onAdd={addListItem}
            onRemove={removeListItem}
            onEnhance={onEnhanceSection}
            addPayload={{
              title: "",
              date: "",
              description: "<p></p>",
            }}
            fields={[
              {
                key: "title",
                label: "Project Title",
              },
              {
                key: "date",
                label: "Project Dates / Duration",
                type: "month_year_range",
                colSpan: 2,
              },
              {
                key: "description",
                label: "Description",
                type: "textarea",
                colSpan: 2,
              },
            ]}
          />
        )}
        {activeSection === "certifications" && (
          <DynamicListSection
            sectionKey="certifications"
            data={formData.certifications || []}
            onChange={updateListItemField}
            onAdd={addListItem}
            onRemove={removeListItem}
            onEnhance={onEnhanceSection}
            addPayload={{
              title: "",
              authority: "",
              date: "",
              url: "",
            }}
            fields={[
              {
                key: "title",
                label: "Certification Name",
              },
              {
                key: "authority",
                label: "Issuing Organization",
              },
              {
                key: "date",
                label: "Date Obtained",
                type: "month_year_range",
                colSpan: 2,
              },
              {
                key: "url",
                label: "Credential Link / URL (optional)",
                colSpan: 2,
              },
            ]}
          />
        )}
        {activeSection === "publications" && (
          <DynamicListSection
            sectionKey="publications"
            data={formData.publications || []}
            onChange={updateListItemField}
            onAdd={addListItem}
            onRemove={removeListItem}
            onEnhance={onEnhanceSection}
            addPayload={{
              title: "",
              publisher: "",
              date: "",
              url: "",
            }}
            fields={[
              {
                key: "title",
                label: "Publication Title",
              },
              {
                key: "publisher",
                label: "Publisher / Journal / Conference",
              },
              {
                key: "date",
                label: "Publication Date",
                type: "month_year_range",
                colSpan: 2,
              },
              {
                key: "url",
                label: "Publication Link / URL (optional)",
                colSpan: 2,
              },
            ]}
          />
        )}
        {activeSection === "languages" && (
          <DynamicListSection
            sectionKey="languages"
            data={formData.languages || []}
            onChange={updateListItemField}
            onAdd={addListItem}
            onRemove={removeListItem}
            addPayload={{
              language: "",
              proficiency: "Conversational",
            }}
            fields={[
              {
                key: "language",
                label: "Language",
                placeholder: "e.g. English, Spanish, French",
              },
              {
                key: "proficiency",
                label: "Proficiency Level",
                type: "select",
                options: [
                  "Native / Bilingual",
                  "Full Professional",
                  "Professional Working",
                  "Conversational",
                  "Elementary"
                ],
              },
            ]}
          />
        )}
        {activeSection.startsWith("custom_") && (
          <DynamicListSection
            sectionKey={activeSection}
            data={formData[activeSection] || []}
            onChange={updateListItemField}
            onAdd={addListItem}
            onRemove={removeListItem}
            onEnhance={onEnhanceSection}
            addPayload={{
              title: "",
              subtitle: "",
              dates: "",
              description: "<p></p>",
            }}
            fields={[
              {
                key: "title",
                label: "Title / Name",
              },
              {
                key: "subtitle",
                label: "Organization / Subtitle",
              },
              {
                key: "dates",
                label: "Dates / Year",
              },
              {
                key: "description",
                label: "Description / Highlights",
                type: "textarea",
                colSpan: 2,
              },
            ]}
          />
        )}
      </div>
    </div>
  ) : null;
}
export default ProfileEditor;