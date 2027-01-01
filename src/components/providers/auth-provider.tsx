"use client";

import { onIdTokenChanged, signOut } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { errorCode } from "@/lib/client/error-code";
import { firebase, isFirebaseConfigured } from "@/lib/client/firebase";
import type { UserProfile } from "@/lib/domain/types";

type AuthState =
  | { status: "unconfigured" | "loading" | "signedOut" }
  | { status: "noAccess"; email: string }
  /** Signed in, but the profile could not be read. Says nothing about whether the person has access. */
  | { status: "profileError"; email: string; blocked: boolean }
  | { status: "ready"; profile: UserProfile };

const AuthContext = createContext<AuthState>({ status: "loading" });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: isFirebaseConfigured ? "loading" : "unconfigured" });

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    const { auth, db } = firebase();
    let stopProfile = () => {};
    let currentUid: string | null = null;
    const stopAuth = onIdTokenChanged(auth, (user) => {
      if (user && user.uid === currentUid) return;
      stopProfile();
      currentUid = user?.uid ?? null;
      if (!user) return setState({ status: "signedOut" });
      setState({ status: "loading" });
      const denied = () => setState({ status: "noAccess", email: user.email ?? "" });
      stopProfile = onSnapshot(
        doc(db, "users", user.uid),
        async (snapshot) => {
          const profile = snapshot.data() as UserProfile | undefined;
          if (!profile?.active) return denied();
          // Storage rules read the role from the token, so pick up role changes now.
          const token = await user.getIdTokenResult();
          if (token.claims.role !== profile.role) await user.getIdToken(true).catch(() => {});
          setState({ status: "ready", profile: { ...profile, id: user.uid } });
        },
        (error) => {
          console.warn("[diffly] Profile could not be read", error);
          // The rules always let people read their own profile, so a refusal means they aren't deployed.
          const blocked = errorCode(error) === "permission-denied";
          setState((current) => (current.status === "noAccess" ? current : { status: "profileError", email: user.email ?? "", blocked }));
        },
      );
    });
    return () => {
      stopProfile();
      stopAuth();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
/** A full page load clears the last person's data and doesn't hand their page to the next one. */
export async function logOut() {
  await signOut(firebase().auth);
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- the reload is the point
  window.location.assign("/login");
}

/** The signed-in person. Only for components inside the protected shell. */
export function useActor() {
  const auth = useAuth();
  if (auth.status !== "ready") throw new Error("useActor must be used inside the protected area");
  const { profile } = auth;
  return useMemo(() => ({ id: profile.id, role: profile.role, profile }), [profile]);
}
