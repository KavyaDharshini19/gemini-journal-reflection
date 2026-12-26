import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  query,
  orderBy,
  Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { JournalInteraction, AuthUserProfile, VaultSecuritySettings } from './types';
import { sanitizeForFirestore } from './utils/helpers';

// Initialize Firebase App and Services
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const authInstance = getAuth(app);
// CRITICAL: Connect directly to the provisioned database ID
export const firestoreInstance: Firestore = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errMessage = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: errMessage,
    operationType,
    path,
    authInfo: {
      userId: authInstance?.currentUser?.uid || null,
      email: authInstance?.currentUser?.email || null,
      emailVerified: authInstance?.currentUser?.emailVerified || null,
      isAnonymous: authInstance?.currentUser?.isAnonymous || null,
      tenantId: authInstance?.currentUser?.tenantId || null,
      providerInfo:
        authInstance?.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  if (errMessage.includes('permission') || errMessage.includes('PERMISSION_DENIED')) {
    throw new Error(JSON.stringify(errInfo));
  }
}

// In-Memory & LocalStorage Mock Fallback for local preview if network or auth simulation is active
const LOCAL_STORAGE_KEY_PREFIX = 'gemini_journal_users_';

function getLocalUserInteractions(userId: string): JournalInteraction[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_STORAGE_KEY_PREFIX}${userId}`);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveLocalUserInteractions(userId: string, interactions: JournalInteraction[]) {
  try {
    localStorage.setItem(`${LOCAL_STORAGE_KEY_PREFIX}${userId}`, JSON.stringify(interactions));
  } catch (e) {
    console.error('Failed to save to local store fallback:', e);
  }
}

export const auth = {
  isConfigured: true,

  /** Real Firebase Auth state only. No mock or demo sessions. */
  subscribe(callback: (user: AuthUserProfile | null) => void): () => void {
    // Clear any leftover demo session from older versions of the app
    try { localStorage.removeItem('gemini_journal_active_session'); } catch {}
    return onAuthStateChanged(authInstance, (user: User | null) => {
      if (user) {
        callback({
          uid: user.uid,
          email: user.email,
          displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'Journaler'),
          photoURL: user.photoURL,
        });
      } else {
        callback(null);
      }
    });
  },

  /** Google sign-in. Errors are thrown so the UI can show them. */
  async signInWithGoogle(): Promise<AuthUserProfile> {
    const result = await signInWithPopup(authInstance, googleProvider);
    const user = result.user;
    return {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || user.email?.split('@')[0] || 'Journaler',
      photoURL: user.photoURL,
    };
  },

  async getIdToken(): Promise<string> {
    if (authInstance?.currentUser) {
      return await authInstance.currentUser.getIdToken();
    }
    return '';
  },

  async signOut(): Promise<void> {
    await firebaseSignOut(authInstance);
  },
};

export const database = {
  /**
   * Save or update an interaction under /users/{userId}/interactions/{interactionId}
   * Enforces zero-crash payload hygiene by stripping undefined values.
   */
  async saveInteraction(userId: string, interaction: JournalInteraction): Promise<void> {
    if (!userId) throw new Error('User ID is required for saving interaction.');

    const cleanPayload = sanitizeForFirestore(interaction);
    const docPath = `users/${userId}/interactions/${interaction.id}`;

    // Attempt persistent Firestore write first
    try {
      const interactionDocRef = doc(firestoreInstance, 'users', userId, 'interactions', interaction.id);
      await setDoc(interactionDocRef, cleanPayload, { merge: true });
      return;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, docPath);
      console.warn('Firestore write warning, persisting locally:', err);
    }

    // Local resilient store for preview or offline persistence
    const existing = getLocalUserInteractions(userId);
    const index = existing.findIndex((item) => item.id === interaction.id);
    if (index >= 0) {
      existing[index] = cleanPayload;
    } else {
      existing.unshift(cleanPayload);
    }
    saveLocalUserInteractions(userId, existing);
  },

  /**
   * Fetch all interactions for a specific user.
   * Strictly filtered to the authenticated userId.
   */
  async getUserInteractions(userId: string): Promise<JournalInteraction[]> {
    if (!userId) return [];

    const collectionPath = `users/${userId}/interactions`;

    try {
      const userInteractionsCol = collection(firestoreInstance, 'users', userId, 'interactions');
      const q = query(userInteractionsCol, orderBy('updatedAt', 'desc'));
      const querySnapshot = await getDocs(q);
      const list: JournalInteraction[] = [];
      querySnapshot.forEach((docSnap) => {
        list.push(docSnap.data() as JournalInteraction);
      });
      if (list.length > 0) return list;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, collectionPath);
      console.warn('Firestore query fallback, loading from local store:', err);
    }

    // Local resilient store fallback
    const items = getLocalUserInteractions(userId);
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  },

  /**
   * Delete an interaction strictly owned by the user.
   */
  async deleteInteraction(userId: string, interactionId: string): Promise<void> {
    if (!userId || !interactionId) return;

    const docPath = `users/${userId}/interactions/${interactionId}`;

    try {
      const interactionDocRef = doc(firestoreInstance, 'users', userId, 'interactions', interactionId);
      await deleteDoc(interactionDocRef);
      return;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, docPath);
      console.warn('Firestore delete fallback, removing from local store:', err);
    }

    const items = getLocalUserInteractions(userId).filter((item) => item.id !== interactionId);
    saveLocalUserInteractions(userId, items);
  },

  /**
   * Fetch user's vault security settings (pinHash, pinSalt).
   */
  async getVaultSecurity(userId: string): Promise<VaultSecuritySettings> {
    if (!userId) return { hasPin: false };
    const docPath = `users/${userId}/settings/vault`;

    try {
      const secDocRef = doc(firestoreInstance, 'users', userId, 'settings', 'vault');
      const docSnap = await getDoc(secDocRef);
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.pinHash && data.pinSalt) {
          return {
            hasPin: true,
            pinHash: data.pinHash,
            pinSalt: data.pinSalt,
            updatedAt: data.updatedAt,
          };
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, docPath);
      console.warn('Firestore vault security get fallback, reading local store:', err);
    }

    try {
      const raw = localStorage.getItem(`gemini_journal_vault_sec_${userId}`);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return { hasPin: false };
  },

  /**
   * Save or update the user's vault PIN credentials.
   */
  async saveVaultSecurity(userId: string, pinHash: string, pinSalt: string): Promise<void> {
    if (!userId) throw new Error('User ID is required for saving vault security.');

    const payload = {
      pinHash,
      pinSalt,
      updatedAt: Date.now(),
    };
    const cleanPayload = sanitizeForFirestore(payload);
    const docPath = `users/${userId}/settings/vault`;

    try {
      const secDocRef = doc(firestoreInstance, 'users', userId, 'settings', 'vault');
      await setDoc(secDocRef, cleanPayload, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, docPath);
      console.warn('Firestore vault security write warning, persisting locally:', err);
    }

    try {
      localStorage.setItem(`gemini_journal_vault_sec_${userId}`, JSON.stringify({ hasPin: true, ...cleanPayload }));
    } catch {
      // ignore
    }
  },

  /**
   * Delete or reset vault PIN.
   */
  async removeVaultSecurity(userId: string): Promise<void> {
    if (!userId) return;
    const docPath = `users/${userId}/settings/vault`;
    try {
      const secDocRef = doc(firestoreInstance, 'users', userId, 'settings', 'vault');
      await deleteDoc(secDocRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, docPath);
    }
    localStorage.removeItem(`gemini_journal_vault_sec_${userId}`);
  },
};
