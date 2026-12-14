import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

function sanitizeEnv(value?: string): string | undefined {
  if (!value) return undefined;
  // Strip quotes, trailing commas, and whitespace from accidental formatting errors
  const cleaned = value.trim().replace(/^["']|["',]+$/g, '').trim();
  return cleaned || undefined;
}

// Default project configuration for Hotel Insight Dashboard
const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDv2jQeEVPD30InuBcU3bwvQPKdgin8_00',
  authDomain: 'hotel-insight-dashboard.firebaseapp.com',
  projectId: 'hotel-insight-dashboard',
  messagingSenderId: '867872444696',
  appId: '1:867872444696:web:25d7fb4ed5e38d99174e6d',
};

const apiKey =
  sanitizeEnv(process.env.NEXT_PUBLIC_FIREBASE_API_KEY) || DEFAULT_FIREBASE_CONFIG.apiKey;
const authDomain =
  sanitizeEnv(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN) || DEFAULT_FIREBASE_CONFIG.authDomain;
const projectId =
  sanitizeEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) || DEFAULT_FIREBASE_CONFIG.projectId;
const messagingSenderId =
  sanitizeEnv(process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID) ||
  DEFAULT_FIREBASE_CONFIG.messagingSenderId;
const appId =
  sanitizeEnv(process.env.NEXT_PUBLIC_FIREBASE_APP_ID) || DEFAULT_FIREBASE_CONFIG.appId;

const firebaseConfig = {
  apiKey,
  authDomain,
  projectId,
  messagingSenderId,
  appId,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  app = getApps().some((a) => a.name === '[DEFAULT]')
    ? getApp()
    : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

/**
 * Returns an isolated secondary Auth instance so a logged-in system_admin can
 * create new staff accounts without signing out their own session.
 */
export function getSecondaryAuth(): Auth {
  if (!isFirebaseConfigured) {
    throw new Error('Firebase is not configured.');
  }
  const SECONDARY_NAME = 'secondary-user-creator';
  const existing = getApps().find((a) => a.name === SECONDARY_NAME);
  const secondaryApp = existing ?? initializeApp(firebaseConfig, SECONDARY_NAME);
  return getAuth(secondaryApp);
}

export { app, auth, db };
