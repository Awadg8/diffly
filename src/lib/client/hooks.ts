"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { toast } from "sonner";
import { ApiError, errorMessage } from "./api";

/** Filters live in the URL, so a filtered view survives reload and can be shared. */
export function useUrlFilters<K extends string>(keys: readonly K[]) {
  const params = useSearchParams();
  const values = Object.fromEntries(keys.map((key) => [key, params.get(key) ?? ""])) as Record<K, string>;
  const set = useCallback((key: K, value: string) => {
    const next = new URLSearchParams(window.location.search);
    if (value) next.set(key, value);
    else next.delete(key);
    const query = next.toString();
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  }, []);
  const clear = useCallback(() => window.history.replaceState(null, "", window.location.pathname), []);
  return { values, set, clear, active: keys.some((key) => params.get(key)) };
}

/** Puts server validation messages on their fields, or shows a toast when there are none. */
export function showFormError<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>) {
  const fields = error instanceof ApiError ? Object.entries(error.fields) : [];
  for (const [name, message] of fields) setError(name as Path<T>, { message });
  toast.error(errorMessage(error));
}

export const nullableNumber = (value: unknown) => (value === "" || value == null ? null : Number(value));
