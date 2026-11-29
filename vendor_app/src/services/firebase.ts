// ─────────────────────────────────────────────────────────────────────────────
// Urban Captain Vendor App — Firebase
// Uses initializeAuth with AsyncStorage persistence so vendor sessions survive
// app restarts. The vendor won't be pushed to login every time they reopen.
// ─────────────────────────────────────────────────────────────────────────────

import { getApp, getApps, initializeApp } from "firebase/app";
import { initializeAuth, getAuth, Auth, signInAnonymously } from "firebase/auth";
// @ts-expect-error - React Native persistence types
import { getReactNativePersistence } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import AsyncStorage from "@react-native-async-storage/async-storage";

const firebaseConfig = {
  apiKey:            "AIzaSyDhkD-wS-wCc2ZlMbHSNTEp3MFxSrLIUQY",
  authDomain:        "urban-helpers-admin.firebaseapp.com",
  projectId:         "urban-helpers-admin",
  storageBucket:     "urban-helpers-admin.firebasestorage.app",
  messagingSenderId: "843343743619",
  appId:             "1:843343743619:web:a0c09ea15fa85780d6a9b6",
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// Use initializeAuth with AsyncStorage persistence, with robust fallback
let _auth: Auth;
try {
  _auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
} catch (_) {
  try {
    _auth = getAuth(app);
  } catch (e) {
    console.warn("[Firebase] Auth fallback init:", e);
    _auth = {} as any;
  }
}

let _db: any = null;
try {
  _db = getFirestore(app);
} catch (e) {
  console.warn("[Firebase] getFirestore init error:", e);
}

let _storage: any = null;
try {
  _storage = getStorage(app);
} catch (e) {
  console.warn("[Firebase] getStorage init error:", e);
}

export const auth    = _auth;
export const db      = _db;
export const storage = _storage;

/**
 * Ensures the vendor device has an authenticated session before Firestore operations.
 */
export async function ensureAuthenticated(): Promise<any> {
  if (auth && auth.currentUser) return auth.currentUser;
  try {
    if (auth && typeof signInAnonymously === 'function') {
      const cred = await signInAnonymously(auth);
      return cred.user;
    }
  } catch (e) {
    console.warn("[Firebase] Vendor anonymous auth fallback:", e);
  }
  return null;
}


