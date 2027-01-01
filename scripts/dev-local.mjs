// Usage: npm run dev:local [-- -p 3100]   Starts the emulators if needed, then Next.js against them.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { connect } from "node:net";
import { localEnv } from "./local-env.mjs";

const isUp = (port) =>
  new Promise((resolve) => {
    const socket = connect(port, "127.0.0.1");
    socket.once("connect", () => resolve(!!socket.destroy()));
    socket.once("error", () => resolve(false));
  });

const args = process.argv.slice(2);
const flag = args.findIndex((arg) => arg === "-p" || arg === "--port");
const env = localEnv(flag >= 0 ? { APP_URL: `http://localhost:${args[flag + 1]}` } : {});

// Ctrl+C reaches the children directly. Stay until they finish saving.
process.on("SIGINT", () => {});

const ready = async () => (await Promise.all([8080, 9099, 9199].map(isUp))).every(Boolean);
const startEmulators = !(await ready());
if (startEmulators) {
  const emulators = spawn(process.execPath, ["scripts/emulators.mjs"], { stdio: "inherit" });
  emulators.on("exit", (code) => process.exit(code ?? 1));
  while (!(await ready())) await new Promise((resolve) => setTimeout(resolve, 500));
}
const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
const child = spawn(process.execPath, [next, "dev", ...args], { stdio: "inherit", env });
child.on("exit", (code) => {
  if (startEmulators) console.log("\nThe app has stopped. Press Ctrl+C to stop the emulators too.");
  else process.exit(code ?? 0);
});
