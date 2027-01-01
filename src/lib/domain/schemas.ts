import { z } from "zod";
import {
  CHANGE_TYPES,
  PRIORITIES,
  PROJECT_STATUSES,
  REQUEST_SOURCES,
  REQUEST_STATUSES,
  ROLES,
  WORK_CATEGORIES,
} from "./constants";

/** Shared by forms (React Hook Form) and API routes. The server always re-validates. */

const line = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters`);
const requiredLine = (label: string, max: number) => line(max).min(1, `${label} is required`);
const text = (max: number) => z.string().trim().max(max, `Keep this under ${max.toLocaleString("en")} characters`);

const isWebUrl = (value: string) => {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};
const isFigmaUrl = (value: string) => {
  if (!isWebUrl(value)) return false;
  const host = new URL(value).hostname;
  return host === "figma.com" || host.endsWith(".figma.com");
};
const optionalUrl = line(2000).refine((v) => v === "" || isWebUrl(v), "Enter a full URL starting with https://");
const optionalFigmaUrl = line(2000).refine((v) => v === "" || isFigmaUrl(v), "Enter a figma.com link");

const isCalendarDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) && value >= "2000-01-01" && value <= "2100-12-31";
};
const requiredDate = z.string().refine(isCalendarDate, "Choose a valid date");
const optionalDate = z.string().refine((v) => v === "" || isCalendarDate(v), "Choose a valid date");
const optionalEmail = line(254).refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address");
const id = z.string().trim().min(1).max(200).regex(/^[^/]+$/, "Invalid reference");
const ids = z.array(id).max(50).transform((list) => [...new Set(list)]);

const hours = z.number({ error: "Enter a number of hours" }).multipleOf(0.25, "Use quarter-hour steps, such as 1.25");
const estimatedHours = hours.min(0, "Hours cannot be negative").max(2000, "That estimate looks too large").nullable();

export const projectSchema = z
  .object({
    name: requiredLine("Project name", 120),
    description: text(5000),
    websiteUrl: optionalUrl,
    figmaUrl: optionalFigmaUrl,
    client: requiredLine("Client or department", 120),
    ownerId: z.string().trim().min(1, "Choose a project owner").max(200),
    developerIds: ids,
    pages: z.array(requiredLine("Page", 120)).max(200),
    startDate: optionalDate,
    targetDate: optionalDate,
    status: z.enum(PROJECT_STATUSES),
  })
  .refine((v) => !v.startDate || !v.targetDate || v.targetDate >= v.startDate, {
    path: ["targetDate"],
    message: "Target date must be on or after the start date",
  });
export type ProjectInput = z.infer<typeof projectSchema>;

const changeRequestFields = z.object({
  projectId: z.string().trim().min(1, "Choose a project").max(200),
  title: requiredLine("Title", 160),
  description: text(10000).min(1, "Describe what should change"),
  affectedPage: requiredLine("Affected page", 120),
  source: z.enum(REQUEST_SOURCES),
  requesterName: requiredLine("Requester", 120),
  requesterEmail: optionalEmail,
  requesterDepartment: line(120),
  requestDate: requiredDate,
  priority: z.enum(PRIORITIES),
  changeType: z.enum(CHANGE_TYPES),
  estimatedHours,
  figmaUrl: optionalFigmaUrl,
  figmaFrame: line(200),
});

export const createChangeRequestSchema = changeRequestFields.extend({
  assigneeIds: ids,
  relatedRequestId: id.nullable(),
});
export type CreateChangeRequestInput = z.infer<typeof createChangeRequestSchema>;

/** Project is fixed after creation, so the ID, history and hours stay with one project. */
export const editChangeRequestSchema = changeRequestFields.omit({ projectId: true });
export type EditChangeRequestInput = z.infer<typeof editChangeRequestSchema>;

export const statusSchema = z.object({
  status: z.enum(REQUEST_STATUSES),
  note: text(5000).default(""),
});
export const assignSchema = z.object({ assigneeIds: ids });
export const relatedSchema = z.object({ relatedRequestId: id.nullable() });
export const archiveSchema = z.object({ archived: z.boolean() });
export const commentSchema = z.object({ body: text(5000).min(1, "Write a comment first") });
export type CommentInput = z.infer<typeof commentSchema>;

export const workLogSchema = z.object({
  changeRequestId: z.string().trim().min(1, "Choose a change request").max(200).regex(/^[^/]+$/, "Invalid reference"),
  workDate: requiredDate,
  hours: hours.min(0.25, "Log at least 0.25 hours").max(24, "A single day has 24 hours"),
  description: requiredLine("Work description", 2000),
  category: z.enum(WORK_CATEGORIES),
});
export type WorkLogInput = z.infer<typeof workLogSchema>;
export const editWorkLogSchema = workLogSchema.omit({ changeRequestId: true });

const incomingItem = z.object({
  title: requiredLine("Title", 160),
  description: text(10000).min(1, "Describe what should change"),
  affectedPage: line(120),
});

export const incomingSchema = z
  .object({
    source: z.enum(REQUEST_SOURCES),
    projectId: id.nullable(),
    requesterName: requiredLine("Requester", 120),
    requesterEmail: optionalEmail,
    requesterDepartment: line(120),
    requestDate: requiredDate,
    receivedBy: line(120),
    notes: text(20000),
    figmaUrl: optionalFigmaUrl,
    figmaFrame: line(200),
    designVersionNotes: text(5000),
    meetingName: line(200),
    participants: z.array(requiredLine("Participant", 120)).max(100),
    items: z.array(incomingItem).min(1, "Add at least one change").max(50),
  })
  .superRefine((v, ctx) => {
    if (v.source === "MEETING" && !v.meetingName)
      ctx.addIssue({ code: "custom", path: ["meetingName"], message: "Meeting name is required" });
    if (v.source === "FIGMA" && !v.figmaUrl)
      ctx.addIssue({ code: "custom", path: ["figmaUrl"], message: "Figma link is required" });
  });
export type IncomingInput = z.infer<typeof incomingSchema>;

export const dismissSchema = z.object({ reason: text(1000).min(1, "Say why this is being dismissed") });
export const convertSchema = z.object({
  itemIndex: z.number().int().min(0).max(49),
  request: createChangeRequestSchema,
});
export type ConvertInput = z.infer<typeof convertSchema>;

export const attachmentSchema = z.object({
  parentType: z.enum(["changeRequest", "incomingRequest"]),
  parentId: id,
  uploadPath: z.string().min(1).max(1000),
  fileName: requiredLine("File name", 200),
});

export const createUserSchema = z.object({
  email: z.email("Enter a valid email address").max(254).transform((v) => v.toLowerCase()),
  displayName: requiredLine("Name", 120),
  role: z.enum(ROLES),
  department: line(120),
  jobTitle: line(120),
});
export type CreateUserInput = z.infer<typeof createUserSchema>;
export const updateUserSchema = createUserSchema.omit({ email: true }).extend({ active: z.boolean() });
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export const profileSchema = z.object({
  displayName: requiredLine("Name", 120),
  department: line(120),
  jobTitle: line(120),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const settingsSchema = z.object({
  departments: z
    .array(requiredLine("Department", 120))
    .max(100)
    .transform((list) => [...new Set(list)]),
  frequentChangeThreshold: z.number({ error: "Enter a number" }).int("Use a whole number").min(2, "Use 2 or more").max(100),
});
export type SettingsInput = z.infer<typeof settingsSchema>;
