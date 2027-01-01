// Usage: node scripts/run-local.mjs <script.ts>   Runs a script against the emulators only.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { localEnv } from "./local-env.mjs";

const tsx = createRequire(import.meta.url).resolve("tsx/cli");
const child = spawn(process.execPath, [tsx, "--conditions=react-server", ...process.argv.slice(2)], { stdio: "inherit", env: localEnv() });
child.on("exit", (code) => process.exit(code ?? 1));
