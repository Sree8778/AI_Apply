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
import { jsx, jsxs, Fragment } from "react/jsx-runtime";
const x = { jsx, jsxs, Fragment };
import { toast } from "sonner";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import LinkExtension from "@tiptap/extension-link";
import PlaceholderExtension from "@tiptap/extension-placeholder";
import {
  Award as IconAward,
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
} from "lucide-react";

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
              "prose prose-sm max-w-none text-white focus:outline-none min-h-[120px] p-3 rounded-md border border-white/20 bg-white/5",
          },
        },
        injectCSS: !1,
        immediatelyRender: !1,
      },
      [value],
    );
    return !mounted || !editor
      ? x.jsx("div", {
          className:
            "min-h-[120px] p-3 rounded-md border border-white/20 bg-white/5 text-white placeholder-gray-400",
          children: placeholder || "Loading editor...",
        })
      : x.jsxs("div", {
          className: "tiptap-editor-wrapper",
          style: {
            marginTop: "4px",
          },
          children: [
            x.jsxs("div", {
              className:
                "flex items-center gap-1 p-1 rounded-t-md border-t border-x border-white/20 bg-white/5 text-white",
              children: [
                x.jsx("button", {
                  onClick: () => editor.chain().focus().toggleBold().run(),
                  className: editor.isActive("bold")
                    ? "p-1.5 rounded bg-white/20"
                    : "p-1.5 rounded hover:bg-white/10",
                  type: "button",
                  children: x.jsx(IconBold, {
                    size: 14,
                  }),
                }),
                x.jsx("button", {
                  onClick: () => editor.chain().focus().toggleItalic().run(),
                  className: editor.isActive("italic")
                    ? "p-1.5 rounded bg-white/20"
                    : "p-1.5 rounded hover:bg-white/10",
                  type: "button",
                  children: x.jsx(IconItalic, {
                    size: 14,
                  }),
                }),
                x.jsx("button", {
                  onClick: () =>
                    editor.chain().focus().toggleBulletList().run(),
                  className: editor.isActive("bulletList")
                    ? "p-1.5 rounded bg-white/20"
                    : "p-1.5 rounded hover:bg-white/10",
                  type: "button",
                  children: x.jsx(IconList, {
                    size: 14,
                  }),
                }),
                x.jsx("button", {
                  onClick: () =>
                    editor.chain().focus().toggleOrderedList().run(),
                  className: editor.isActive("orderedList")
                    ? "p-1.5 rounded bg-white/20"
                    : "p-1.5 rounded hover:bg-white/10",
                  type: "button",
                  children: x.jsx(IconListOrdered, {
                    size: 14,
                  }),
                }),
                x.jsx("button", {
                  onClick: () => {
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
                  },
                  className: editor.isActive("link")
                    ? "p-1.5 rounded bg-white/20"
                    : "p-1.5 rounded hover:bg-white/10",
                  type: "button",
                  children: x.jsx(IconLink, {
                    size: 14,
                  }),
                }),
              ],
            }),
            x.jsx(EditorContent, {
              editor: editor,
            }),
          ],
        });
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
    return x.jsx("div", {
      className: "relative",
      style: {
        marginTop: "4px",
      },
      children: x.jsxs("div", {
        className:
          "min-h-[52px] flex flex-wrap gap-1.5 items-center p-2.5 rounded-lg border border-white/20 bg-white/5 cursor-text focus-within:border-indigo-500/60 transition-colors",
        onClick: () => {
          var b;
          return (b = inputRef.current) == null ? void 0 : b.focus();
        },
        children: [
          tags.map((b) =>
            x.jsxs(
              "span",
              {
                className:
                  "inline-flex items-center gap-1 bg-indigo-500/20 border border-indigo-500/40 text-indigo-200 text-xs font-medium IconZap-2.5 py-1 rounded-full",
                children: [
                  b,
                  x.jsx("button", {
                    type: "button",
                    onClick: (E) => {
                      (E.stopPropagation(), removeTag(b));
                    },
                    className: "hover:text-rose-400 transition-colors ml-0.5",
                    children: x.jsx(IconX, {
                      size: 10,
                      strokeWidth: 3,
                    }),
                  }),
                ],
              },
              b,
            ),
          ),
          x.jsx("input", {
            ref: inputRef,
            value: inputValue,
            onChange: (b) => setInputValue(b.target.value),
            onKeyDown: handleKeyDown,
            onFocus: () => setFocused(!0),
            onBlur: () => setTimeout(() => setFocused(!1), 150),
            placeholder:
              tags.length === 0
                ? "Type a skill and press Enter or comma…"
                : "Add more…",
            className:
              "flex-1 min-w-[120px] bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none",
          }),
        ],
      }),
    });
  },
  FieldLabel = ({ children: n }) =>
    x.jsx("label", {
      className:
        "text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-1 block",
      children: n,
    }),
  TextInput = (n) =>
    x.jsx("input", {
      ...n,
      style: {
        background: "rgba(15,23,42,0.4)",
      },
      className:
        "flex h-10 w-full rounded-md border border-white/10 IconZap-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-indigo-500/60 transition-colors",
    }),
  SelectInput = ({ children: n, ...e }) =>
    x.jsx("select", {
      ...e,
      style: {
        background: "rgba(15,23,42,0.4)",
      },
      className:
        "flex h-10 w-full rounded-md border border-white/10 IconZap-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500/60 transition-colors",
      children: n,
    }),
  PersonalInfoSection = ({ data: data, onChange: onFieldChange }) =>
    x.jsxs("div", {
      className: "space-y-4",
      children: [
        x.jsxs("div", {
          className: "grid grid-cols-1 md:grid-cols-2 gap-4",
          children: [
            x.jsxs("div", {
              children: [
                x.jsx(FieldLabel, {
                  children: "Full Name",
                }),
                x.jsx(TextInput, {
                  value: data.name || "",
                  onChange: (t) => onFieldChange("name", t.target.value),
                }),
              ],
            }),
            x.jsxs("div", {
              children: [
                x.jsx(FieldLabel, {
                  children: "Email",
                }),
                x.jsx(TextInput, {
                  type: "email",
                  value: data.email || "",
                  onChange: (t) => onFieldChange("email", t.target.value),
                }),
              ],
            }),
            x.jsxs("div", {
              children: [
                x.jsx(FieldLabel, {
                  children: "Phone",
                }),
                x.jsx(TextInput, {
                  value: data.phone || "",
                  onChange: (t) => onFieldChange("phone", t.target.value),
                }),
              ],
            }),
            x.jsxs("div", {
              children: [
                x.jsx(FieldLabel, {
                  children: "Location",
                }),
                x.jsx(TextInput, {
                  value: data.location || "",
                  onChange: (t) => onFieldChange("location", t.target.value),
                }),
              ],
            }),
            x.jsxs("div", {
              children: [
                x.jsx(FieldLabel, {
                  children: "LinkedIn URL (optional)",
                }),
                x.jsx(TextInput, {
                  value: data.linkedin || "",
                  placeholder: "linkedin.com/in/username",
                  onChange: (t) => onFieldChange("linkedin", t.target.value),
                }),
              ],
            }),
            x.jsxs("div", {
              children: [
                x.jsx(FieldLabel, {
                  children: "GitHub URL (optional)",
                }),
                x.jsx(TextInput, {
                  value: data.github || "",
                  placeholder: "github.com/username",
                  onChange: (t) => onFieldChange("github", t.target.value),
                }),
              ],
            }),
            x.jsxs("div", {
              className: "md:col-span-2",
              children: [
                x.jsx(FieldLabel, {
                  children: "Website / Portfolio (optional)",
                }),
                x.jsx(TextInput, {
                  value: data.website || "",
                  placeholder: "yoursite.com",
                  onChange: (t) => onFieldChange("website", t.target.value),
                }),
              ],
            }),
          ],
        }),
        x.jsxs("div", {
          children: [
            x.jsx(FieldLabel, {
              children: "Legal Status",
            }),
            x.jsxs(SelectInput, {
              value: data.legalStatus || "Prefer not to say",
              onChange: (t) => onFieldChange("legalStatus", t.target.value),
              children: [
                x.jsx("option", {
                  children: "Prefer not to say",
                }),
                x.jsx("option", {
                  children: "U.S. Citizen",
                }),
                x.jsx("option", {
                  children: "Permanent Resident",
                }),
                x.jsx("option", {
                  children: "Work Visa (H-1B)",
                }),
                x.jsx("option", {
                  children: "OPT / CPT",
                }),
                x.jsx("option", {
                  children: "EU Citizen",
                }),
              ],
            }),
          ],
        }),
      ],
    }),
  SummarySection = ({ value: value, onChange: onChange }) =>
    x.jsx("div", {
      className: "space-y-4",
      children: x.jsxs("div", {
        children: [
          x.jsx(FieldLabel, {
            children: "Professional Summary",
          }),
          x.jsx(RichTextEditor, {
            value: value || "",
            onChange: onChange,
            placeholder:
              "A concise summary of your professional experience and goals...",
          }),
        ],
      }),
    }),
  DynamicListSection = ({
    sectionKey: sectionKey,
    data: data,
    onChange: onChange,
    onAdd: onAdd,
    onRemove: onRemove,
    fields: fields,
    addPayload: addPayload,
  }) =>
    x.jsxs("div", {
      className: "space-y-4",
      children: [
        (data || []).map((c, h) =>
          x.jsxs(
            "div",
            {
              className:
                "p-4 border border-white/10 bg-white/[0.02] rounded-lg relative space-y-3",
              children: [
                x.jsx("button", {
                  type: "button",
                  onClick: () => onRemove(sectionKey, c.id),
                  className:
                    "absolute top-2 right-2 text-rose-400 hover:text-rose-300 p-1.5 rounded hover:bg-rose-500/10 transition-colors",
                  children: x.jsx(IconTrash2, {
                    size: 16,
                  }),
                }),
                x.jsx("div", {
                  className: "grid grid-cols-1 md:grid-cols-2 gap-4",
                  children: fields.map((d) => {
                    const p = d.colSpan === 2 ? "md:col-span-2" : "";
                    let g = {
                      value: c[d.key] || "",
                      onChange: (b) =>
                        onChange(sectionKey, h, d.key, b.target.value),
                      placeholder: `Enter ${d.label.toLowerCase()}...`,
                    };
                    return d.type === "textarea"
                      ? x.jsxs(
                          "div",
                          {
                            className: p,
                            children: [
                              x.jsx(FieldLabel, {
                                children: d.label,
                              }),
                              x.jsx(RichTextEditor, {
                                value: c[d.key] || "",
                                onChange: (b) =>
                                  onChange(sectionKey, h, d.key, b),
                                placeholder: g.placeholder,
                              }),
                            ],
                          },
                          d.key,
                        )
                      : d.type === "skill_tags"
                        ? x.jsxs(
                            "div",
                            {
                              className: p,
                              children: [
                                x.jsx(FieldLabel, {
                                  children: d.label,
                                }),
                                x.jsx(SkillTagsInput, {
                                  value: c[d.key] || "",
                                  onChange: (b) =>
                                    onChange(sectionKey, h, d.key, b),
                                }),
                              ],
                            },
                            d.key,
                          )
                        : x.jsxs(
                            "div",
                            {
                              className: p,
                              children: [
                                x.jsx(FieldLabel, {
                                  children: d.label,
                                }),
                                x.jsx(TextInput, {
                                  ...g,
                                }),
                              ],
                            },
                            d.key,
                          );
                  }),
                }),
              ],
            },
            c.id,
          ),
        ),
        x.jsxs("button", {
          type: "button",
          onClick: () => onAdd(sectionKey, addPayload),
          className:
            "flex items-center justify-center gap-2 w-full py-2.5 border border-dashed border-white/20 rounded-lg text-sm text-zinc-400 hover:text-white hover:border-white/40 bg-white/[0.01] hover:bg-white/[0.03] transition-colors",
          children: [
            x.jsx(IconPlus, {
              size: 16,
            }),
            " Add Entry",
          ],
        }),
      ],
    }),
  LanguagesSection = ({
    data: data,
    onChange: onChange,
    onAdd: onAdd,
    onRemove: onRemove,
  }) =>
    x.jsxs("div", {
      className: "space-y-4",
      children: [
        (data || []).map((i, s) =>
          x.jsxs(
            "div",
            {
              className:
                "flex items-center gap-3 p-3 border border-white/10 bg-white/[0.02] rounded-lg relative",
              children: [
                x.jsxs("div", {
                  className: "flex-1 grid grid-cols-1 md:grid-cols-2 gap-3",
                  children: [
                    x.jsxs("div", {
                      children: [
                        x.jsx(FieldLabel, {
                          children: "Language",
                        }),
                        x.jsx(TextInput, {
                          value: i.language || "",
                          placeholder: "e.g. Spanish",
                          onChange: (o) =>
                            onChange(
                              "languages",
                              s,
                              "language",
                              o.target.value,
                            ),
                        }),
                      ],
                    }),
                    x.jsxs("div", {
                      children: [
                        x.jsx(FieldLabel, {
                          children: "Proficiency",
                        }),
                        x.jsx(SelectInput, {
                          value: i.proficiency || "Conversational",
                          onChange: (o) =>
                            onChange(
                              "languages",
                              s,
                              "proficiency",
                              o.target.value,
                            ),
                          children: LANGUAGE_PROFICIENCY_LEVELS.map((o) =>
                            x.jsx(
                              "option",
                              {
                                value: o,
                                children: o,
                              },
                              o,
                            ),
                          ),
                        }),
                      ],
                    }),
                  ],
                }),
                x.jsx("button", {
                  type: "button",
                  onClick: () => onRemove("languages", i.id),
                  className:
                    "text-rose-400 hover:text-rose-300 p-1.5 rounded hover:bg-rose-500/10 transition-colors",
                  children: x.jsx(IconTrash2, {
                    size: 16,
                  }),
                }),
              ],
            },
            i.id,
          ),
        ),
        x.jsxs("button", {
          type: "button",
          onClick: () =>
            onAdd("languages", {
              language: "",
              proficiency: "Conversational",
            }),
          className:
            "flex items-center justify-center gap-2 w-full py-2.5 border border-dashed border-white/20 rounded-lg text-sm text-zinc-400 hover:text-white hover:border-white/40 bg-white/[0.01] hover:bg-white/[0.03] transition-colors",
          children: [
            x.jsx(IconPlus, {
              size: 16,
            }),
            " Add Language",
          ],
        }),
      ],
    }),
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
    };
  },
  resumeDataToProfileEditorState = (resumeData) => {
    var p1, p2, p3, p4, p5, p6, p7, p8;
    return resumeData
      ? {
          personal: {
            name: ((p1 = resumeData.personal) == null ? void 0 : p1.name) || "",
            email:
              ((p2 = resumeData.personal) == null ? void 0 : p2.email) || "",
            phone:
              ((p3 = resumeData.personal) == null ? void 0 : p3.phone) || "",
            location:
              ((p4 = resumeData.personal) == null ? void 0 : p4.location) || "",
            legalStatus:
              ((p5 = resumeData.personal) == null ? void 0 : p5.legalStatus) ||
              "Prefer not to say",
            linkedin:
              ((p6 = resumeData.personal) == null ? void 0 : p6.linkedin) || "",
            github:
              ((p7 = resumeData.personal) == null ? void 0 : p7.github) || "",
            website:
              ((p8 = resumeData.personal) == null ? void 0 : p8.website) || "",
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
          publications: [],
          certifications: [],
          languages: [],
          volunteer: [],
          awards: [],
        }
      : null;
  };
function ProfileEditor({ profile: profile, onProfileUpdate: onProfileUpdate }) {
  const [activeSection, setActiveSection] = useState("personal"),
    [formData, setFormData] = useState(() =>
      resumeDataToProfileEditorState(profile),
    );
  useEffect(() => {
    if (profile) {
      const E = resumeDataToProfileEditorState(profile);
      setFormData((S) => {
        var w, k, N, K;
        return JSON.stringify(S == null ? void 0 : S.personal) !==
          JSON.stringify(E.personal) ||
          ((w = S == null ? void 0 : S.experience) == null
            ? void 0
            : w.length) !== ((k = E.experience) == null ? void 0 : k.length) ||
          ((N = S == null ? void 0 : S.projects) == null
            ? void 0
            : N.length) !== ((K = E.projects) == null ? void 0 : K.length)
          ? E
          : S;
      });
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
    },
    sidebarGroups = [
      {
        label: "Content Sections",
        items: [
          {
            id: "personal",
            name: "Personal",
            icon: x.jsx(IconUser, {
              size: 16,
            }),
          },
          {
            id: "summary",
            name: "Summary",
            icon: x.jsx(IconFileText, {
              size: 16,
            }),
          },
          {
            id: "experience",
            name: "Experience",
            icon: x.jsx(IconBriefcase, {
              size: 16,
            }),
          },
          {
            id: "education",
            name: "Education",
            icon: x.jsx(IconGraduationCap, {
              size: 16,
            }),
          },
          {
            id: "skills",
            name: "Skills",
            icon: x.jsx(IconAward, {
              size: 16,
            }),
          },
          {
            id: "projects",
            name: "Projects",
            icon: x.jsx(IconFolderGit2, {
              size: 16,
            }),
          },
          {
            id: "languages",
            name: "Languages",
            icon: x.jsx(IconGlobe, {
              size: 16,
            }),
          },
        ],
      },
    ];
  return formData
    ? x.jsxs("div", {
        className: "flex flex-col lg:flex-row gap-6 min-h-0",
        children: [
          x.jsx("div", {
            className: "w-full lg:w-64 flex-shrink-0 space-y-4",
            children: sidebarGroups.map((E, S) =>
              x.jsxs(
                "div",
                {
                  className: "glass-panel p-4 space-y-2",
                  children: [
                    x.jsx("h4", {
                      className:
                        "text-[10px] font-bold uppercase tracking-wider text-zinc-500 IconZap-2 mb-2",
                      children: E.label,
                    }),
                    x.jsx("div", {
                      className:
                        "flex flex-row lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible pb-2 lg:pb-0",
                      children: E.items.map((w) => {
                        const k = activeSection === w.id;
                        return x.jsxs(
                          "button",
                          {
                            type: "button",
                            onClick: () => setActiveSection(w.id),
                            style: {
                              background: k
                                ? "var(--primary)"
                                : "rgba(255,255,255,0.02)",
                              borderColor: k
                                ? "var(--primary)"
                                : "rgba(255,255,255,0.05)",
                            },
                            className:
                              "flex items-center gap-2.5 IconZap-3 py-2 rounded-lg text-sm text-white border hover:bg-white/[0.05] transition-all whitespace-nowrap lg:w-full",
                            children: [
                              w.icon,
                              x.jsx("span", {
                                children: w.name,
                              }),
                            ],
                          },
                          w.id,
                        );
                      }),
                    }),
                  ],
                },
                S,
              ),
            ),
          }),
          x.jsxs("div", {
            className: "flex-1 glass-panel p-6 overflow-y-auto max-h-[80vh]",
            children: [
              activeSection === "personal" &&
                x.jsx(PersonalInfoSection, {
                  data: formData.personal,
                  onChange: updatePersonalField,
                }),
              activeSection === "summary" &&
                x.jsx(SummarySection, {
                  value: formData.summary,
                  onChange: updateSummary,
                }),
              activeSection === "experience" &&
                x.jsx(DynamicListSection, {
                  sectionKey: "experience",
                  data: formData.experience,
                  onChange: updateListItemField,
                  onAdd: addListItem,
                  onRemove: removeListItem,
                  addPayload: {
                    jobTitle: "",
                    company: "",
                    dates: "",
                    description: "<p></p>",
                  },
                  fields: [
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
                      label: "Dates",
                    },
                    {
                      key: "description",
                      label: "Description",
                      type: "textarea",
                      colSpan: 2,
                    },
                  ],
                }),
              activeSection === "education" &&
                x.jsx(DynamicListSection, {
                  sectionKey: "education",
                  data: formData.education,
                  onChange: updateListItemField,
                  onAdd: addListItem,
                  onRemove: removeListItem,
                  addPayload: {
                    degree: "",
                    institution: "",
                    graduationYear: "",
                  },
                  fields: [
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
                      label: "Graduation Year / Dates",
                    },
                  ],
                }),
              activeSection === "skills" &&
                x.jsx(DynamicListSection, {
                  sectionKey: "skills",
                  data: formData.skills,
                  onChange: updateListItemField,
                  onAdd: addListItem,
                  onRemove: removeListItem,
                  addPayload: {
                    category: "Technical Skills",
                    skills_list: "",
                  },
                  fields: [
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
                  ],
                }),
              activeSection === "projects" &&
                x.jsx(DynamicListSection, {
                  sectionKey: "projects",
                  data: formData.projects,
                  onChange: updateListItemField,
                  onAdd: addListItem,
                  onRemove: removeListItem,
                  addPayload: {
                    title: "",
                    date: "",
                    description: "<p></p>",
                  },
                  fields: [
                    {
                      key: "title",
                      label: "Project Title",
                    },
                    {
                      key: "date",
                      label: "Date / Duration",
                    },
                    {
                      key: "description",
                      label: "Description",
                      type: "textarea",
                      colSpan: 2,
                    },
                  ],
                }),
              activeSection === "languages" &&
                x.jsx(LanguagesSection, {
                  data: formData.languages,
                  onChange: updateListItemField,
                  onAdd: addListItem,
                  onRemove: removeListItem,
                }),
            ],
          }),
        ],
      })
    : null;
}

export default ProfileEditor;
