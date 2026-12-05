import { useEffect, useState } from "react";

// The dashboard and the extension's content script run in separate JS
// worlds and can't see each other's `window` properties -- content.js marks
// its presence on the shared DOM instead (a data-attribute plus a
// CustomEvent, set right after its init guard). This just watches for that
// marker so onboarding/the dashboard can show real connection status
// instead of a user finding out autofill "just doesn't work" later.
//
// Content scripts inject once per page load (document_idle) and do NOT
// retroactively inject into a tab that was already open when the extension
// was installed -- if a user installs mid-session, they need to reload this
// tab before the marker appears. Callers should surface that via `recheck`.
export function useExtensionStatus() {
  const [status, setStatus] = useState("checking"); // checking | installed | not-installed
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const checkNow = () => {
      const active = document.documentElement.hasAttribute("data-ai-apply-extension-active");
      if (active && !cancelled) setStatus("installed");
      return active;
    };
    setStatus("checking");
    if (checkNow()) return;

    const onReady = () => checkNow();
    document.addEventListener("ai-apply-extension-ready", onReady);

    // Injection is effectively immediate when the extension is present --
    // this window is generous headroom, not a real wait for most users.
    const POLL_MS = 300;
    const TIMEOUT_MS = 4000;
    const interval = setInterval(() => {
      if (checkNow()) clearInterval(interval);
    }, POLL_MS);
    const timeout = setTimeout(() => {
      clearInterval(interval);
      if (!cancelled && !checkNow()) setStatus("not-installed");
    }, TIMEOUT_MS);

    return () => {
      cancelled = true;
      document.removeEventListener("ai-apply-extension-ready", onReady);
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [attempt]);

  return { status, recheck: () => setAttempt((n) => n + 1) };
}
