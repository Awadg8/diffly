"use client";

import { ref, uploadBytes } from "firebase/storage";
import { ALLOWED_UPLOAD_TYPES, MAX_UPLOAD_BYTES } from "@/lib/domain/constants";
import type { AttachmentParentType } from "@/lib/domain/types";
import { api, ApiError } from "./api";
import { firebase } from "./firebase";

/** Browsers leave the type blank or use aliases for some files, so fall back to the extension. */
function resolveType(file: File): string | null {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (ALLOWED_UPLOAD_TYPES[file.type]?.includes(extension)) return file.type;
  return Object.entries(ALLOWED_UPLOAD_TYPES).find(([, extensions]) => extensions.includes(extension))?.[0] ?? null;
}

export function fileProblem(file: File): string | null {
  if (!resolveType(file)) return `${file.name}: this file type isn't supported.`;
  if (file.size > MAX_UPLOAD_BYTES) return `${file.name}: files must be smaller than 15 MB.`;
  if (file.size === 0) return `${file.name}: this file is empty.`;
  return null;
}

export async function uploadAttachment(file: File, parentType: AttachmentParentType, parentId: string): Promise<void> {
  const problem = fileProblem(file);
  if (problem) throw new ApiError(problem, 400);
  const { auth, storage } = firebase();
  const uploadPath = `uploads/${auth.currentUser!.uid}/${crypto.randomUUID()}/${file.name.replace(/[^\w.-]+/g, "_")}`;
  await uploadBytes(ref(storage, uploadPath), file, { contentType: resolveType(file)! });
  await api("POST", "attachments", { parentType, parentId, uploadPath, fileName: file.name.slice(-200) });
}

/** Uploads one by one and returns the names that failed, so one bad file doesn't lose the rest. */
export async function uploadAll(files: File[], parentType: AttachmentParentType, parentId: string): Promise<string[]> {
  const failed: string[] = [];
  for (const file of files) {
    try {
      await uploadAttachment(file, parentType, parentId);
    } catch {
      failed.push(file.name);
    }
  }
  return failed;
}
