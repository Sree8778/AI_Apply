import { API_BASE_URL } from "./api.js";
import { authedFetch } from "../firebase.js";

// The app's own Firebase project (ai-apply-pro) -- baked in so cloud sync
// (profiles, applications, tracker inbox) works for every user out of the
// box. Firebase web config values are not secrets (they're scoped by
// Firestore security rules, not by hiding this object), so shipping them in
// the client bundle is the standard/intended pattern -- no user should ever
// need to find or paste their own Firebase project config.
export const DEFAULT_FIREBASE_CONFIG = JSON.stringify({
  apiKey: "AIzaSyCynjC-EXbWu7IkY-l4g28PiBTOcOfY0E0",
  authDomain: "ai-apply-pro.firebaseapp.com",
  projectId: "ai-apply-pro",
  storageBucket: "ai-apply-pro.firebasestorage.app",
  messagingSenderId: "519819982595",
  appId: "1:519819982595:web:15781569b4b4c2515bdb36",
});

// Shared by the load and save effects below: extracts every sensitive
// value out of the cloud-sync payload (each profile's own
// applicationDefaults.atsAccountPassword, plus the top-level Gemini
// apiKey), sends them to the backend vault in ONE batched round trip
// (encrypt on save, decrypt on load -- same shape either direction, just a
// different endpoint), and rebuilds the payload with the transformed
// values back in place. Everything else in the payload passes through
// completely untouched. Returns the original data unchanged (no network
// call at all) when there's nothing sensitive present, so an empty/fresh
// profile never pays for a round trip it doesn't need.
export async function transformSensitiveFields(firebaseConfig, data, endpointPath) {
  const fieldMap = {};
  (data.profiles || []).forEach((p, i) => {
    const pw = p?.applicationDefaults?.atsAccountPassword;
    if (pw) fieldMap[`profile_${i}_atsAccountPassword`] = pw;
  });
  if (data.apiKey) fieldMap.apiKey = data.apiKey;
  if (Object.keys(fieldMap).length === 0) return data;

  const res = await authedFetch(firebaseConfig, `${API_BASE_URL}${endpointPath}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields: fieldMap }),
  });
  if (!res.ok) {
    throw new Error(`Vault request failed (${endpointPath}): ${res.status}`);
  }
  const { fields: transformed } = await res.json();

  const newProfiles = (data.profiles || []).map((p, i) => {
    const key = `profile_${i}_atsAccountPassword`;
    if (!(key in transformed)) return p;
    return {
      ...p,
      applicationDefaults: { ...p.applicationDefaults, atsAccountPassword: transformed[key] },
    };
  });

  return {
    ...data,
    profiles: newProfiles,
    apiKey: transformed.apiKey !== undefined ? transformed.apiKey : data.apiKey,
  };
}
