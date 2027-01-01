import type { Timestamp } from "./types";

/**
 * Calendar dates (request date, work date) are stored as UTC midnight and always
 * formatted in UTC, so they never shift by a day between time zones. Event
 * timestamps (createdAt, completedAt) are formatted in the viewer's zone.
 */
const dateOnlyFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export const formatDateOnly = (value: Timestamp | null | undefined) => (value ? dateOnlyFormat.format(value.toDate()) : "—");
export const formatDate = (value: Timestamp | null | undefined) => (value ? dateFormat.format(value.toDate()) : "—");
export const formatDateTime = (value: Timestamp | null | undefined) => (value ? dateTimeFormat.format(value.toDate()) : "—");

/** Timestamp to the YYYY-MM-DD an <input type="date"> expects. */
export const toDateInput = (value: Timestamp | null | undefined) => (value ? value.toDate().toISOString().slice(0, 10) : "");

/** Today's calendar date in the viewer's zone, as YYYY-MM-DD. */
export function todayInput(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function formatRelative(value: Timestamp | null | undefined, now = Date.now()): string {
  if (!value) return "just now";
  const seconds = Math.round((now - value.toMillis()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(value);
}

/** Avoids binary float residue such as 0.30000000000000004. */
export const roundHours = (hours: number) => Math.round(hours * 100) / 100;
export const formatHours = (hours: number | null | undefined) => (hours == null ? "—" : `${roundHours(hours)}h`);

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** "Home Page", "home page " and "/home-page/" all become "home page". */
export const pageKey = (page: string) =>
  page
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export const formatChangeId = (n: number) => `CR-${String(n).padStart(4, "0")}`;
export const formatProjectId = (n: number) => `PRJ-${String(n).padStart(3, "0")}`;

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
