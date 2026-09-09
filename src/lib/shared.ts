import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  Auth,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  Firestore,
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

let app: FirebaseApp | null = null;
let firestoreDb: Firestore | null = null;
let authInstance: Auth | null = null;

export function initFirebase(_appName?: string): FirebaseApp {
  if (!app) {
    app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
    const configWithDbId = firebaseConfig as typeof firebaseConfig & { firestoreDatabaseId?: string };
    firestoreDb = configWithDbId.firestoreDatabaseId
      ? getFirestore(app, configWithDbId.firestoreDatabaseId)
      : getFirestore(app);
    authInstance = getAuth(app);
  }
  return app;
}

export function getDb(): Firestore {
  if (!firestoreDb) {
    initFirebase();
  }
  return firestoreDb!;
}

export function getDatabase(): Firestore {
  return getDb();
}

export function getAuthInstance(): Auth {
  if (!authInstance) {
    initFirebase();
  }
  return authInstance!;
}

export const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/documents.readonly',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.readonly',
];

let cachedAccessToken: string | null = null;

export function getCachedAccessToken(): string | null {
  return cachedAccessToken;
}

export function setCachedAccessToken(token: string | null): void {
  cachedAccessToken = token;
}

export async function signInWithGoogle(): Promise<{ user: User; accessToken: string | null }> {
  const currentAuth = getAuthInstance();
  const provider = new GoogleAuthProvider();
  GOOGLE_WORKSPACE_SCOPES.forEach(scope => provider.addScope(scope));
  const result = await signInWithPopup(currentAuth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  cachedAccessToken = credential?.accessToken || null;
  return { user: result.user, accessToken: cachedAccessToken };
}

export async function requestWorkspaceAccessToken(): Promise<string> {
  const currentAuth = getAuthInstance();
  const provider = new GoogleAuthProvider();
  GOOGLE_WORKSPACE_SCOPES.forEach(scope => provider.addScope(scope));
  provider.setCustomParameters({ prompt: 'consent' });
  const result = await signInWithPopup(currentAuth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Não foi possível obter o token de acesso do Google Workspace.');
  }
  cachedAccessToken = credential.accessToken;
  return cachedAccessToken;
}

export async function logout(): Promise<void> {
  const currentAuth = getAuthInstance();
  await signOut(currentAuth);
  cachedAccessToken = null;
}

export { onAuthStateChanged, doc, getDoc, setDoc, serverTimestamp };
