import "server-only";
import { applicationDefault, cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, type Transaction } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

const usingEmulators = !!process.env.FIRESTORE_EMULATOR_HOST;

function createApp(): App {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const storageBucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  if (!projectId) throw new Error("NEXT_PUBLIC_FIREBASE_PROJECT_ID is not set. See .env.example.");
  if (usingEmulators) return initializeApp({ projectId, storageBucket });

  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replaceAll("\\n", "\n");
  const credential = clientEmail && privateKey ? cert({ projectId, clientEmail, privateKey }) : applicationDefault();
  return initializeApp({ projectId, storageBucket, credential });
}

const app = () => getApps()[0] ?? createApp();

/** Lazy, so `next build` does not need credentials. */
export const adminAuth = () => getAuth(app());
export const db = () => getFirestore(app());
export const bucket = () => getStorage(app()).bucket();

/**
 * Runs a transaction, retrying when others write the same documents. The default of
 * five attempts is too few when several people save against one counter or request.
 */
export const transact = <T>(work: (tx: Transaction) => Promise<T>) => db().runTransaction(work, { maxAttempts: 12 });
