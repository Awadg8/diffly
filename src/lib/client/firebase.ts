"use client";

import { getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";
import { connectStorageEmulator, getStorage, type FirebaseStorage } from "firebase/storage";
import { uploadsEnabled } from "@/lib/domain/features";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
export const isFirebaseConfigured = Object.entries(config).every(
  ([name, value]) => value || (name === "storageBucket" && !uploadsEnabled()),
);

let services: { auth: Auth; db: Firestore; storage: FirebaseStorage } | undefined;

/** Lazy, so the app can still render its setup screen without configuration. */
export function firebase() {
  if (services) return services;
  const app = getApps()[0] ?? initializeApp(config);
  services = { auth: getAuth(app), db: getFirestore(app), storage: getStorage(app) };
  if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true") {
    connectAuthEmulator(services.auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(services.db, "127.0.0.1", 8080);
    connectStorageEmulator(services.storage, "127.0.0.1", 9199);
  }
  return services;
}
