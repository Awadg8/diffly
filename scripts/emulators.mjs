// Usage: node scripts/emulators.mjs [command to run while the emulators are up]
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { envWithJava } from "./java.mjs";

const cli = createRequire(import.meta.url).resolve("firebase-tools/lib/bin/firebase.js");
const command = process.argv.slice(2).join(" ");
const base = ["--project", "demo-diffly", "--only", "auth,firestore,storage"];
const args = command
  ? ["emulators:exec", ...base, command]
  : ["emulators:start", ...base, "--import", ".emulator-data", "--export-on-exit", ".emulator-data"];

// Ctrl+C reaches the children directly. Stay until they finish saving.
process.on("SIGINT", () => {});

const child = spawn(process.execPath, [cli, ...args], { stdio: "inherit", env: envWithJava() });
child.on("exit", (code) => process.exit(code ?? 1));
