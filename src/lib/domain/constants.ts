/** Fixed vocabularies. The arrays drive Zod enums, forms, filters and reports. */

export const ROLES = ["ADMIN", "PROJECT_MANAGER", "DEVELOPER", "REQUESTER", "MANAGEMENT"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Admin",
  PROJECT_MANAGER: "Project manager",
  DEVELOPER: "Developer",
  REQUESTER: "Requester",
  MANAGEMENT: "Management",
};
export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  ADMIN: "Full access, including users and settings",
  PROJECT_MANAGER: "Manages their projects and change requests",
  DEVELOPER: "Updates assigned requests and logs work",
  REQUESTER: "Submits requests and follows their progress",
  MANAGEMENT: "Read-only dashboard and reports",
};

export const PROJECT_STATUSES = ["PLANNING", "IN_DEVELOPMENT", "LIVE", "ON_HOLD", "COMPLETED"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  PLANNING: "Planning",
  IN_DEVELOPMENT: "In development",
  LIVE: "Live",
  ON_HOLD: "On hold",
  COMPLETED: "Completed",
};

export const REQUEST_SOURCES = ["EMAIL", "VERBAL", "MEETING", "WHATSAPP", "FIGMA", "PHONE", "OTHER"] as const;
export type RequestSource = (typeof REQUEST_SOURCES)[number];
export const SOURCE_LABELS: Record<RequestSource, string> = {
  EMAIL: "Email",
  VERBAL: "Verbal",
  MEETING: "Meeting",
  WHATSAPP: "WhatsApp",
  FIGMA: "Figma",
  PHONE: "Phone call",
  OTHER: "Other",
};

export const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABELS: Record<Priority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

export const REQUEST_STATUSES = [
  "NEW",
  "UNDER_REVIEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "ON_HOLD",
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
  "REOPENED",
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const STATUS_LABELS: Record<RequestStatus, string> = {
  NEW: "New",
  UNDER_REVIEW: "Under review",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In progress",
  ON_HOLD: "On hold",
  COMPLETED: "Completed",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  REOPENED: "Reopened",
};

export const CHANGE_TYPES = [
  "CONTENT",
  "DESIGN",
  "LAYOUT",
  "FUNCTIONALITY",
  "BUG_FIX",
  "PERFORMANCE",
  "SEO",
  "OTHER",
] as const;
export type ChangeType = (typeof CHANGE_TYPES)[number];
export const CHANGE_TYPE_LABELS: Record<ChangeType, string> = {
  CONTENT: "Content",
  DESIGN: "Visual design",
  LAYOUT: "Layout",
  FUNCTIONALITY: "Functionality",
  BUG_FIX: "Bug fix",
  PERFORMANCE: "Performance",
  SEO: "SEO",
  OTHER: "Other",
};

export const WORK_CATEGORIES = [
  "DEVELOPMENT",
  "DESIGN_ADJUSTMENT",
  "BUG_FIXING",
  "TESTING",
  "DEPLOYMENT",
  "RESEARCH",
  "OTHER",
] as const;
export type WorkCategory = (typeof WORK_CATEGORIES)[number];
export const WORK_CATEGORY_LABELS: Record<WorkCategory, string> = {
  DEVELOPMENT: "Development",
  DESIGN_ADJUSTMENT: "Design adjustment",
  BUG_FIXING: "Bug fixing",
  TESTING: "Testing",
  DEPLOYMENT: "Deployment",
  RESEARCH: "Research",
  OTHER: "Other",
};

export const HISTORY_ACTIONS = [
  "REQUEST_CREATED",
  "REQUEST_EDITED",
  "DESCRIPTION_MODIFIED",
  "PRIORITY_CHANGED",
  "STATUS_CHANGED",
  "DEVELOPER_ASSIGNED",
  "DEVELOPER_REMOVED",
  "COMMENT_ADDED",
  "ATTACHMENT_UPLOADED",
  "RELATED_LINKED",
  "RELATED_UNLINKED",
  "FOLLOW_UP_CREATED",
  "REQUEST_COMPLETED",
  "REQUEST_REOPENED",
  "REQUEST_ARCHIVED",
  "REQUEST_RESTORED",
  "WORK_LOGGED",
  "WORK_LOG_EDITED",
  "WORK_LOG_DELETED",
] as const;
export type HistoryAction = (typeof HISTORY_ACTIONS)[number];
export const HISTORY_ACTION_LABELS: Record<HistoryAction, string> = {
  REQUEST_CREATED: "Request created",
  REQUEST_EDITED: "Request edited",
  DESCRIPTION_MODIFIED: "Description modified",
  PRIORITY_CHANGED: "Priority changed",
  STATUS_CHANGED: "Status changed",
  DEVELOPER_ASSIGNED: "Developer assigned",
  DEVELOPER_REMOVED: "Developer removed",
  COMMENT_ADDED: "Comment added",
  ATTACHMENT_UPLOADED: "Attachment uploaded",
  RELATED_LINKED: "Related request linked",
  RELATED_UNLINKED: "Related request unlinked",
  FOLLOW_UP_CREATED: "Follow-up created",
  REQUEST_COMPLETED: "Request completed",
  REQUEST_REOPENED: "Request reopened",
  REQUEST_ARCHIVED: "Request archived",
  REQUEST_RESTORED: "Request restored",
  WORK_LOGGED: "Work logged",
  WORK_LOG_EDITED: "Work log edited",
  WORK_LOG_DELETED: "Work log deleted",
};

export const INCOMING_STATUSES = ["PENDING", "CONVERTED", "DISMISSED"] as const;
export type IncomingStatus = (typeof INCOMING_STATUSES)[number];
export const INCOMING_STATUS_LABELS: Record<IncomingStatus, string> = {
  PENDING: "To review",
  CONVERTED: "Converted",
  DISMISSED: "Dismissed",
};

/** Uploads. The same limits are repeated in storage.rules; change both together. */
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const ALLOWED_UPLOAD_TYPES: Record<string, string[]> = {
  "image/png": ["png"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/webp": ["webp"],
  "image/gif": ["gif"],
  "application/pdf": ["pdf"],
  "text/plain": ["txt"],
  "application/msword": ["doc"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ["docx"],
  "application/vnd.ms-excel": ["xls"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ["xlsx"],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": ["pptx"],
  "audio/mpeg": ["mp3"],
  "audio/mp4": ["m4a"],
  "audio/x-m4a": ["m4a"],
  "audio/wav": ["wav"],
  "audio/ogg": ["ogg", "opus"],
  "audio/webm": ["webm"],
  "video/mp4": ["mp4"],
};
export const UPLOAD_ACCEPT = [
  ...Object.keys(ALLOWED_UPLOAD_TYPES),
  ...Object.values(ALLOWED_UPLOAD_TYPES).flat().map((ext) => `.${ext}`),
].join(",");
