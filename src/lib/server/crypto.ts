import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

function key(): Buffer {
  const value = Buffer.from(process.env.INTEGRATION_ENCRYPTION_KEY ?? "", "base64");
  if (value.length !== 32) throw new Error("INTEGRATION_ENCRYPTION_KEY must be 32 bytes, base64 encoded.");
  return value;
}

export const hasEncryptionKey = () => Buffer.from(process.env.INTEGRATION_ENCRYPTION_KEY ?? "", "base64").length === 32;

/** AES-256-GCM. Output is iv.tag.ciphertext, base64url. */
export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64url")).join(".");
}

export function decrypt(token: string): string {
  const [iv, tag, data] = token.split(".").map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", key(), iv!);
  decipher.setAuthTag(tag!);
  return Buffer.concat([decipher.update(data!), decipher.final()]).toString("utf8");
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Short-lived signed payload for the OAuth round trip. */
export function sign(payload: Record<string, string | number>): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${createHmac("sha256", key()).update(body).digest("base64url")}`;
}

export function verify<T>(token: string): T | null {
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  if (!safeEqual(signature, createHmac("sha256", key()).update(body).digest("base64url"))) return null;
  return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
}
