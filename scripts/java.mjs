import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";

/**
 * The Firestore and Storage emulators need Java 21+. Uses PATH or JAVA_HOME, and on
 * Windows falls back to the runtime bundled with a JetBrains IDE.
 */
export function envWithJava() {
  const works = (command) => {
    try {
      execFileSync(command, ["-version"], { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  };
  const env = { ...process.env };
  if (process.platform === "win32") {
    // Java's internal sockets fail in some redirected temp folders, so give it a plain one.
    mkdirSync(".firebase", { recursive: true });
    env.JAVA_TOOL_OPTIONS = `${env.JAVA_TOOL_OPTIONS ?? ""} -Djdk.net.unixdomain.tmpdir="${resolve(".firebase")}"`.trim();
  }
  if (works("java")) return env;
  const candidates = process.env.JAVA_HOME ? [join(process.env.JAVA_HOME, "bin")] : [];
  const jetbrains = "C:/Program Files/JetBrains";
  if (process.platform === "win32" && existsSync(jetbrains))
    candidates.push(...readdirSync(jetbrains).map((ide) => join(jetbrains, ide, "jbr", "bin")));
  const bin = candidates.find((dir) => works(join(dir, "java")));
  if (!bin) {
    console.error("Java 21 or newer is required for the Firebase emulators. Install a JDK and try again.");
    process.exit(1);
  }
  const pathKey = Object.keys(env).find((key) => key.toLowerCase() === "path") ?? "PATH";
  return { ...env, [pathKey]: `${bin}${delimiter}${env[pathKey]}` };
}
