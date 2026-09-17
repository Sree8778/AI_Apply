import { useState, useRef, useEffect } from "react";
import { Sparkles as IconSparkles, Send as IconSend, ChevronLeft as IconChevronLeft, ChevronRight as IconChevronRight, Undo2 as IconUndo } from "lucide-react";

const TAB_PROMPTS = {
  "job-board": ["What would it apply to for me?", "Is my resume ready for it?", "Find me more matches"],
  profile: ["Improve this resume", "Tailor it for a role", "What's missing from my profile?"],
  DEFAULT: ["Where are my applications?", "Apply to my top matches", "How does Auto Apply work?"],
};

// Persistent, page-context-aware AI chat panel (docked, not a popup). The
// backend (POST /api/assistant/chat, ai_engine.py's generate_assistant_reply)
// only ever proposes actions from a small fixed vocabulary -- this component
// is what actually EXECUTES them, and only after the user clicks Approve for
// anything that changes real state. `navigate` is the one exception: it's
// read-only, so it fires immediately without a preview step.
export default function AssistantPanel({
  apiBaseUrl,
  apiKey,
  activeTab,
  autoApplyQueue,
  setAutoApplyQueue,
  applications,
  setApplications,
  activeProfile,
  onSetApplicationDefaults,
  onNavigate,
  onApplyToJob,
  open,
  setOpen,
}) {
  const [messages, setMessages] = useState([]); // {role: "user"|"assistant", text, actions?: []}
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  const prompts = TAB_PROMPTS[activeTab] || TAB_PROMPTS.DEFAULT;

  const sendMessage = async (text) => {
    const userMsg = { role: "user", text };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput("");
    setSending(true);
    try {
      const res = await fetch(`${apiBaseUrl}/api/assistant/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Gemini-Key": apiKey || "" },
        body: JSON.stringify({
          message: text,
          conversation: nextMessages.map((m) => ({ role: m.role, text: m.text })),
          pageContext: {
            activeTab,
            readyCount: (autoApplyQueue || []).filter((q) => q.status === "Ready" || !q.status).length,
            submittedCount: (autoApplyQueue || []).filter((q) => q.status === "Submitted").length,
          },
          apiKey: apiKey || "",
        }),
      });
      const data = await res.json();
      setMessages((prev) => [...prev, { role: "assistant", text: data.reply || "", actions: (data.actions || []).map((a) => ({ ...a, status: "pending" })) }]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: "assistant", text: "Sorry, I couldn't reach the assistant just now.", actions: [] }]);
    } finally {
      setSending(false);
    }
  };

  const updateActionStatus = (msgIndex, actionIndex, patch) => {
    setMessages((prev) =>
      prev.map((m, i) =>
        i !== msgIndex ? m : { ...m, actions: m.actions.map((a, j) => (j !== actionIndex ? a : { ...a, ...patch })) }
      )
    );
  };

  const executeAction = async (msgIndex, actionIndex, action) => {
    const queueSnapshot = autoApplyQueue ? [...autoApplyQueue] : [];
    const applicationsSnapshot = applications ? [...applications] : [];
    const defaultsSnapshot = activeProfile ? JSON.parse(JSON.stringify(activeProfile.applicationDefaults || {})) : {};

    updateActionStatus(msgIndex, actionIndex, { status: "running" });
    try {
      if (action.type === "apply_to_job") {
        const item = (autoApplyQueue || []).find((q) => q.id === action.params.queueItemId);
        if (item) await onApplyToJob(item);
      } else if (action.type === "apply_to_matches") {
        const ready = (autoApplyQueue || []).filter((q) => q.status === "Ready" || !q.status);
        const count = Math.min(action.params.count || 3, ready.length, 5);
        for (let i = 0; i < count; i++) {
          await onApplyToJob(ready[i]);
        }
      } else if (action.type === "skip_job") {
        setAutoApplyQueue((prev) => prev.map((q) => (q.id === action.params.queueItemId ? { ...q, status: "Skipped" } : q)));
      } else if (action.type === "add_job_from_url" && action.params.url) {
        // Same shape buildQueueItemFromUrl produces (App.jsx) -- kept
        // minimal here since this panel doesn't have direct access to that
        // module-level helper's ATS-guessing logic; callers with a real URL
        // typically use the dedicated "Add URL to Queue" input for that.
        setAutoApplyQueue((prev) => [{ id: `chat-${Date.now()}`, jobTitle: "Added via Assistant", company: "Target Employer", ats: "Custom ATS", score: 90, status: "Ready", url: action.params.url }, ...prev]);
      } else if (action.type === "update_application_defaults" && action.params.patch) {
        const merged = { ...(activeProfile?.applicationDefaults || {}), ...action.params.patch };
        onSetApplicationDefaults(merged);
      }
      updateActionStatus(msgIndex, actionIndex, {
        status: "done",
        undoSnapshot: { queueSnapshot, applicationsSnapshot, defaultsSnapshot },
      });
    } catch (err) {
      updateActionStatus(msgIndex, actionIndex, { status: "pending" });
    }
  };

  const undoAction = (msgIndex, actionIndex, action) => {
    const snap = action.undoSnapshot;
    if (!snap) return;
    if (action.type === "update_application_defaults") {
      onSetApplicationDefaults(snap.defaultsSnapshot);
    } else {
      setAutoApplyQueue(snap.queueSnapshot);
      setApplications(snap.applicationsSnapshot);
    }
    updateActionStatus(msgIndex, actionIndex, { status: "undone" });
  };

  // Docked below the top nav bar (60px tall, see .topnav in index.css) --
  // there's no left sidebar anymore, so this always starts at left: 0.
  const TOPNAV_HEIGHT = 60;

  if (!open) {
    return (
      <div
        style={{
          position: "fixed",
          top: `${TOPNAV_HEIGHT}px`,
          left: 0,
          height: `calc(100vh - ${TOPNAV_HEIGHT}px)`,
          width: "40px",
          borderRight: "1px solid var(--border-color)",
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "center",
          paddingTop: "16px",
          background: "var(--bg-secondary, #fafafa)",
          zIndex: 95,
        }}
      >
        <button onClick={() => setOpen(true)} className="btn btn-secondary" style={{ padding: "6px" }} title="Open assistant">
          <IconChevronRight size={16} />
        </button>
      </div>
    );
  }

  return (
    <div
      style={{
        position: "fixed",
        top: `${TOPNAV_HEIGHT}px`,
        left: 0,
        width: "360px",
        borderRight: "1px solid var(--border-color)",
        display: "flex",
        flexDirection: "column",
        height: `calc(100vh - ${TOPNAV_HEIGHT}px)`,
        background: "var(--bg-secondary, #fafafa)",
        zIndex: 95,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderBottom: "1px solid var(--border-color)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: "700", fontSize: "14px" }}>
          <IconSparkles size={16} style={{ color: "var(--primary)" }} />
          {"Assistant"}
        </div>
        <button onClick={() => setOpen(false)} className="btn btn-secondary" style={{ padding: "4px 8px" }} title="Collapse assistant">
          <IconChevronLeft size={16} />
        </button>
      </div>

      <div ref={listRef} style={{ flex: 1, overflowY: "auto", padding: "16px", display: "flex", flexDirection: "column", gap: "14px" }}>
        {messages.length === 0 && (
          <div style={{ textAlign: "center", marginTop: "24px" }}>
            <div style={{ fontWeight: "700", fontSize: "16px", marginBottom: "8px" }}>{"How can I help?"}</div>
            <div style={{ fontSize: "12.5px", color: "var(--text-muted)", marginBottom: "20px", lineHeight: "1.5" }}>
              {"Ask about your feed, applications, or anything about this app. Every change is previewed, approved by you, and undoable."}
            </div>
            {prompts.map((p) => (
              <button
                key={p}
                onClick={() => sendMessage(p)}
                className="btn btn-secondary"
                style={{ display: "block", width: "100%", textAlign: "left", padding: "10px 14px", marginBottom: "8px", fontSize: "13px" }}
              >
                {p}
              </button>
            ))}
          </div>
        )}

        {messages.map((m, mi) => (
          <div key={mi} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "88%" }}>
            <div
              style={{
                padding: "10px 14px",
                borderRadius: "12px",
                fontSize: "13.5px",
                lineHeight: "1.5",
                background: m.role === "user" ? "var(--primary)" : "var(--bg-primary, #fff)",
                color: m.role === "user" ? "#fff" : "var(--text-primary)",
                border: m.role === "user" ? "none" : "1px solid var(--border-color)",
              }}
            >
              {m.text}
            </div>
            {m.actions && m.actions.length > 0 && (
              <div style={{ marginTop: "8px", display: "flex", flexDirection: "column", gap: "6px" }}>
                {m.actions.map((a, ai) => (
                  <div key={ai} className="glass-panel" style={{ padding: "10px 12px" }}>
                    <div style={{ fontSize: "12.5px", fontWeight: "600", marginBottom: "8px" }}>{a.label}</div>
                    {a.type === "navigate" ? (
                      <button onClick={() => onNavigate(a.params.tab)} className="btn btn-primary" style={{ padding: "5px 12px", fontSize: "12px" }}>
                        {"Go"}
                      </button>
                    ) : a.status === "pending" ? (
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button onClick={() => executeAction(mi, ai, a)} className="btn btn-primary" style={{ padding: "5px 12px", fontSize: "12px" }}>
                          {"Approve"}
                        </button>
                        <button onClick={() => updateActionStatus(mi, ai, { status: "rejected" })} className="btn btn-secondary" style={{ padding: "5px 12px", fontSize: "12px" }}>
                          {"Reject"}
                        </button>
                      </div>
                    ) : a.status === "running" ? (
                      <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{"Working..."}</span>
                    ) : a.status === "rejected" ? (
                      <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{"Rejected"}</span>
                    ) : a.status === "undone" ? (
                      <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>{"Undone"}</span>
                    ) : (
                      <div>
                        <button
                          onClick={() => undoAction(mi, ai, a)}
                          className="btn btn-secondary"
                          style={{ padding: "5px 12px", fontSize: "12px", display: "flex", alignItems: "center", gap: "5px" }}
                        >
                          <IconUndo size={12} />
                          {"Undo"}
                        </button>
                        {(a.type === "apply_to_job" || a.type === "apply_to_matches") && (
                          <div style={{ fontSize: "10.5px", color: "var(--text-muted)", marginTop: "4px" }}>
                            {"Removes it from your tracker -- the real application already went out and can't be un-submitted."}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {sending && <div style={{ fontSize: "12px", color: "var(--text-muted)" }}>{"Thinking..."}</div>}
      </div>

      <div style={{ padding: "12px", borderTop: "1px solid var(--border-color)", display: "flex", gap: "8px" }}>
        <input
          className="form-control"
          placeholder="Ask about your feed, applications, or anything..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && input.trim() && !sending) sendMessage(input.trim());
          }}
          style={{ flex: 1, fontSize: "13px" }}
        />
        <button
          onClick={() => input.trim() && !sending && sendMessage(input.trim())}
          className="btn btn-primary"
          disabled={sending || !input.trim()}
          style={{ padding: "8px 12px" }}
        >
          <IconSend size={14} />
        </button>
      </div>
    </div>
  );
}
