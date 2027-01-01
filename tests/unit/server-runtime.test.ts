import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";

// Vercel runs functions with require() of ES modules turned off. If a dependency relies
// on it, every API route there fails with an empty 500 while working everywhere else.
// See the jwks-rsa override in package.json.
it("loads Firebase Admin without require(esm)", () => {
  const script = `for (const m of ["app", "auth", "firestore", "storage"]) require("firebase-admin/" + m); console.log("ok")`;
  expect(execFileSync(process.execPath, ["--no-experimental-require-module", "-e", script], { encoding: "utf8" }).trim()).toBe("ok");
}, 30_000);
