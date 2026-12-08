export const API_BASE_URL =
    typeof window !== "undefined" && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") ? "http://localhost:5005" : "https://ai-apply-backend-6qcy7wtvma-uc.a.run.app",
  formatUrl = (url) => {
    if (!url) return "";
    const trimmed = url.trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  };
