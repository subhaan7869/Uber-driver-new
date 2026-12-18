import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const customAuthDomain =
  typeof import.meta !== 'undefined' &&
  typeof import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN === 'string' &&
  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN.trim().length > 0
    ? import.meta.env.VITE_FIREBASE_AUTH_DOMAIN.trim()
    : firebaseConfig.authDomain;

export const effectiveFirebaseConfig = {
  ...firebaseConfig,
  authDomain: customAuthDomain,
};

export const app = initializeApp(effectiveFirebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: {
          timeoutSeconds: 20,
        },
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function isHostnameAuthorized(hostname: string, authorizedDomains: string[]): boolean {
  const cleanHost = hostname.trim().toLowerCase();
  if (!cleanHost) return false;
  return authorizedDomains.some((domain) => {
    const cleanDomain = domain.trim().toLowerCase();
    if (!cleanDomain) return false;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(cleanDomain)) {
      return cleanHost === cleanDomain;
    }
    return cleanHost === cleanDomain || cleanHost.endsWith(`.${cleanDomain}`);
  });
}

export async function fetchAuthorizedDomains(): Promise<string[] | null> {
  if (!firebaseConfig.apiKey) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      { method: 'GET', cache: 'no-store' }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { authorizedDomains?: unknown };
    if (Array.isArray(data?.authorizedDomains)) {
      return data.authorizedDomains.filter((d): d is string => typeof d === 'string');
    }
    return null;
  } catch {
    return null;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
let onlineRetryAttached = false;

async function probeFirestoreRestReachability(): Promise<boolean> {
  if (!firebaseConfig.projectId || !firebaseConfig.firestoreDatabaseId || !firebaseConfig.apiKey) {
    return false;
  }
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    firebaseConfig.firestoreDatabaseId
  )}/documents/test/connection?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  try {
    const res = await fetch(url, { method: 'GET', cache: 'no-store' });
    // 200, 403 (PERMISSION_DENIED), or 404 confirm the named Firestore database is live & reachable.
    return res.status === 200 || res.status === 403 || res.status === 404;
  } catch {
    return false;
  }
}

export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    if (!onlineRetryAttached && typeof window !== 'undefined') {
      onlineRetryAttached = true;
      window.addEventListener(
        'online',
        () => {
          onlineRetryAttached = false;
          void testConnection();
        },
        { once: true }
      );
    }
    return;
  }
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      const reachable = await probeFirestoreRestReachability();
      if (!reachable) {
        console.error('Please check your Firebase configuration — the Firestore client is offline.');
      } else {
        // Database is live and reachable; allow a future retry once transient network settles.
        connectionTested = false;
        if (!onlineRetryAttached && typeof window !== 'undefined') {
          onlineRetryAttached = true;
          window.addEventListener(
            'online',
            () => {
              onlineRetryAttached = false;
              void testConnection();
            },
            { once: true }
          );
        }
      }
    }
    // Expected permission/not-found errors on test/connection verify network connectivity succeeded.
  }
}
