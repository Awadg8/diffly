"use client";

import { firebase } from "./firebase";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

export const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : "Something went wrong. Check your connection and try again.";

async function authorized(path: string, init: RequestInit): Promise<Response> {
  const token = await firebase().auth.currentUser?.getIdToken();
  if (!token) throw new ApiError("Please sign in.", 401);
  const response = await fetch(`/api/${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
  if (response.ok) return response;
  const body = (await response.json().catch(() => ({}))) as { error?: string; fields?: Record<string, string> };
  throw new ApiError(body.error ?? "Something went wrong. Please try again.", response.status, body.fields);
}

export async function api<T = { id: string }>(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<T> {
  const response = await authorized(path, {
    method,
    ...(body !== undefined && { body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
  });
  return (await response.json()) as T;
}

/** Fetches a protected file and hands it to the browser to save. */
export async function downloadAttachment(id: string, fileName: string): Promise<void> {
  const response = await authorized(`attachments/${encodeURIComponent(id)}`, { method: "GET" });
  saveBlob(await response.blob(), fileName);
}

export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
