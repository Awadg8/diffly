import { Wordmark } from "./brand";

const VARIABLES = [
  "NEXT_PUBLIC_FIREBASE_API_KEY",
  "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_APP_ID",
];

/** Shown until Firebase is configured, so a fresh checkout explains itself. */
export const SetupScreen = () => (
  <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-12">
    <Wordmark className="text-xl" />
    <h1 className="mt-6 text-xl font-medium">Connect Firebase to start</h1>
    <p className="mt-2 text-muted">
      Copy <code className="font-mono text-sm">.env.example</code> to <code className="font-mono text-sm">.env.local</code>, fill in the
      values from your Firebase project and restart the server.
    </p>
    <ul className="mt-4 space-y-1 border-y py-3 font-mono text-xs">
      {VARIABLES.map((name) => (
        <li key={name}>{name}</li>
      ))}
    </ul>
    <p className="mt-4 text-muted">
      No Firebase project yet? Run <code className="font-mono text-sm">npm run dev:local</code> to use the local emulators. The README covers
      both.
    </p>
  </main>
);
