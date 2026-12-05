import { initializeApp, getApps } from 'firebase/app';
import { getFirestore, doc, setDoc, getDoc } from 'firebase/firestore';
import { 
  getAuth, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged 
} from 'firebase/auth';

let firebaseApp = null;
let firestoreDb = null;
let firebaseAuth = null;
let currentConfigStr = "";

export function getFirebaseApp(configJsonStr) {
  if (!configJsonStr) return null;
  if (firebaseApp && currentConfigStr === configJsonStr) {
    return firebaseApp;
  }
  
  try {
    const config = JSON.parse(configJsonStr);
    if (!config.apiKey || !config.projectId) {
      throw new Error("Invalid config format: missing apiKey or projectId.");
    }
    
    const apps = getApps();
    if (apps.length > 0) {
      firebaseApp = apps[0];
    } else {
      firebaseApp = initializeApp(config);
    }
    
    firestoreDb = getFirestore(firebaseApp);
    firebaseAuth = getAuth(firebaseApp);
    currentConfigStr = configJsonStr;
    console.log("[Firebase] Successfully initialized cloud services.");
    return firebaseApp;
  } catch (err) {
    console.error("[Firebase] Initialization error: ", err);
    return null;
  }
}

export function getFirebaseDb(configJsonStr) {
  getFirebaseApp(configJsonStr);
  return firestoreDb;
}

export function getFirebaseAuth(configJsonStr) {
  getFirebaseApp(configJsonStr);
  return firebaseAuth;
}

export async function signUpWithEmail(configJsonStr, email, password) {
  const auth = getFirebaseAuth(configJsonStr);
  if (!auth) throw new Error("Firebase Auth is not initialized.");
  const userCredential = await createUserWithEmailAndPassword(auth, email, password);
  return userCredential.user;
}

export async function signInWithEmail(configJsonStr, email, password) {
  const auth = getFirebaseAuth(configJsonStr);
  if (!auth) throw new Error("Firebase Auth is not initialized.");
  const userCredential = await signInWithEmailAndPassword(auth, email, password);
  return userCredential.user;
}

export async function signOutUser(configJsonStr) {
  const auth = getFirebaseAuth(configJsonStr);
  if (!auth) return;
  await signOut(auth);
}

export function subscribeToAuthChanges(configJsonStr, callback) {
  const auth = getFirebaseAuth(configJsonStr);
  if (!auth) return () => {};
  return onAuthStateChanged(auth, callback);
}

// auth.currentUser is a synchronous snapshot -- it can read null for a
// split second right after page load (or in a route like Workspace.jsx's
// "/workspace", which deliberately reads state before any hooks/effects
// run) even for a genuinely signed-in user, because Firebase hasn't
// finished restoring the persisted session from IndexedDB yet.
// onAuthStateChanged fires with the real, resolved value as soon as that
// restore completes (immediately, if it already had) -- waiting for its
// first callback is what makes this reliable instead of racy.
function resolveCurrentUser(auth) {
  return new Promise((resolve) => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      unsubscribe();
      resolve(user);
    });
  });
}

// Attaches a real Firebase ID token to a backend request. The backend
// routes that read/write per-user data (watchlist, discovered-job feed,
// inbox) now verify this token server-side (backend/auth.py) instead of
// trusting whatever userId a caller puts in the request -- so every call to
// one of those routes needs to go through this instead of a plain fetch().
// getIdToken() with no arguments returns the SDK's already-cached token,
// auto-refreshing only when it's actually expired -- cheap to call on every
// request.
export async function authedFetch(configJsonStr, url, options = {}) {
  const auth = getFirebaseAuth(configJsonStr);
  const user = auth && (await resolveCurrentUser(auth));
  if (!user) {
    throw new Error("Not signed in -- this action requires a signed-in user.");
  }
  const token = await user.getIdToken();
  const headers = { ...(options.headers || {}), Authorization: `Bearer ${token}` };
  return fetch(url, { ...options, headers });
}

// Same as authedFetch above, for components that already receive the
// Firebase Auth `user` object as a prop (it carries its own getIdToken(),
// so there's no need to also thread firebaseConfig through just for this).
export async function authedFetchAsUser(user, url, options = {}) {
  if (!user) {
    throw new Error("Not signed in -- this action requires a signed-in user.");
  }
  const token = await user.getIdToken();
  const headers = { ...(options.headers || {}), Authorization: `Bearer ${token}` };
  return fetch(url, { ...options, headers });
}

export async function saveToCloud(configJsonStr, collection, docId, data) {
  const db = getFirebaseDb(configJsonStr);
  if (!db) return false;
  
  try {
    const docRef = doc(db, collection, docId);
    await setDoc(docRef, {
      ...data,
      updatedAt: new Date().toISOString()
    }, { merge: true });
    return true;
  } catch (err) {
    console.error("[Firebase Cloud Sync] Failed to save: ", err);
    return false;
  }
}

export async function loadFromCloud(configJsonStr, collection, docId) {
  const db = getFirebaseDb(configJsonStr);
  if (!db) return null;
  
  try {
    const docRef = doc(db, collection, docId);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return snap.data();
    }
    return null;
  } catch (err) {
    console.error("[Firebase Cloud Sync] Failed to load: ", err);
    return null;
  }
}
