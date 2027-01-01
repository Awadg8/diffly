import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

/** .env.emulator wins over the shell and .env.local, so local scripts can never reach a real project. */
export const localEnv = (extra = {}) => ({ ...process.env, ...parseEnv(readFileSync(".env.emulator", "utf8")), ...extra });
