import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getDatabase, Database } from 'firebase/database';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.databaseURL &&
      firebaseConfig.projectId
  );
}

let app: FirebaseApp | null = null;
let database: Database | null = null;

if (isFirebaseConfigured()) {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  database = getDatabase(app);
}

export { app, database, database as db };

const SESSION_UID_KEY = 'kuno_local_player_uid_v1';
let memoryFallbackUid: string | null = null;

export function getLocalPlayerUid(): string {
  if (typeof window === 'undefined') {
    return 'player_0';
  }
  try {
    let uid = window.sessionStorage.getItem(SESSION_UID_KEY);
    if (!uid) {
      const randomPart =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID().slice(0, 12)
          : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      uid = `u_${randomPart}`;
      window.sessionStorage.setItem(SESSION_UID_KEY, uid);
    }
    return uid;
  } catch {
    if (!memoryFallbackUid) {
      memoryFallbackUid = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    }
    return memoryFallbackUid;
  }
}
