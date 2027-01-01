import type {
  ChangeType,
  HistoryAction,
  IncomingStatus,
  Priority,
  ProjectStatus,
  RequestSource,
  RequestStatus,
  Role,
  WorkCategory,
} from "./constants";

/** Satisfied by both the web SDK and the Admin SDK Timestamp classes. */
export interface Timestamp {
  readonly seconds: number;
  readonly nanoseconds: number;
  toDate(): Date;
  toMillis(): number;
}

export interface PersonRef {
  id: string;
  name: string;
}

/** users/{uid} */
export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  department: string;
  jobTitle: string;
  active: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** projects/{projectId}. Document ID is the project ID, e.g. PRJ-001. */
export interface Project {
  id: string;
  number: number;
  name: string;
  description: string;
  websiteUrl: string;
  figmaUrl: string;
  /** Client or department the site is built for. */
  client: string;
  owner: PersonRef;
  developers: PersonRef[];
  /** Owner plus developers. Grants project-level visibility. */
  memberIds: string[];
  /** Known pages, offered as suggestions on request forms. */
  pages: string[];
  startDate: Timestamp | null;
  targetDate: Timestamp | null;
  status: ProjectStatus;
  archived: boolean;
  createdBy: PersonRef;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** changeRequests/{changeId}. Document ID is the change ID, e.g. CR-0001. */
export interface ChangeRequest {
  id: string;
  number: number;
  projectId: string;
  projectName: string;
  title: string;
  description: string;
  affectedPage: string;
  /** Normalised page name, so "Home Page" and "home page" count as one. */
  affectedPageKey: string;
  source: RequestSource;
  requesterName: string;
  requesterEmail: string;
  requesterDepartment: string;
  requestDate: Timestamp;
  priority: Priority;
  status: RequestStatus;
  changeType: ChangeType;
  assignees: PersonRef[];
  assigneeIds: string[];
  estimatedHours: number | null;
  /** Derived: sum of workLogs.hours. Written only by the work log service. */
  actualHours: number;
  figmaUrl: string;
  figmaFrame: string;
  /** The earlier request this one repeats or follows up. */
  relatedRequestId: string | null;
  /** ID of the first request in the chain. Shared by every related request. */
  changeGroupId: string;
  incomingRequestId: string | null;
  completionNotes: string;
  completedAt: Timestamp | null;
  reopenCount: number;
  commentCount: number;
  attachmentCount: number;
  archived: boolean;
  /** Matched from requesterEmail, so requesters can follow requests logged for them. */
  requesterUserId: string | null;
  /** Who submitted the incoming request this came from. */
  submitterId: string | null;
  /**
   * Users outside ADMIN/MANAGEMENT who may read this request: project members,
   * assignees, creator, submitter and requester. Server-maintained, and copied to
   * the request's history, comments, attachments and work logs so rules can check it.
   */
  viewerIds: string[];
  createdBy: PersonRef;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type HistoryValue = string | number | string[] | null;

/** changeHistory/{historyId}. Append-only; no client can write it. */
export interface ChangeHistoryEntry {
  id: string;
  changeRequestId: string;
  projectId: string;
  projectName: string;
  requestTitle: string;
  action: HistoryAction;
  previousValue: HistoryValue;
  newValue: HistoryValue;
  description: string;
  performedBy: PersonRef;
  createdAt: Timestamp;
  viewerIds: string[];
}

/** comments/{commentId} */
export interface Comment {
  id: string;
  changeRequestId: string;
  body: string;
  author: PersonRef;
  createdAt: Timestamp;
  viewerIds: string[];
}

/** workLogs/{logId} */
export interface WorkLog {
  id: string;
  changeRequestId: string;
  requestTitle: string;
  projectId: string;
  projectName: string;
  developer: PersonRef;
  workDate: Timestamp;
  hours: number;
  description: string;
  category: WorkCategory;
  viewerIds: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type AttachmentParentType = "changeRequest" | "incomingRequest";

/** attachments/{attachmentId} */
export interface Attachment {
  id: string;
  parentType: AttachmentParentType;
  parentId: string;
  fileName: string;
  contentType: string;
  size: number;
  storagePath: string;
  uploadedBy: PersonRef;
  viewerIds: string[];
  createdAt: Timestamp;
}

export interface IncomingItem {
  title: string;
  description: string;
  affectedPage: string;
  /** Set once this item has become a change request. */
  convertedRequestId: string | null;
}

export interface EmailMeta {
  provider: "gmail";
  messageId: string;
  threadId: string;
  from: string;
  subject: string;
  /** Original text, kept as received. */
  body: string;
  receivedAt: Timestamp;
  /** Attachments present on the original email. Files stay in Gmail. */
  attachments: { fileName: string; contentType: string; size: number }[];
}

export interface MeetingMeta {
  name: string;
  date: Timestamp;
  participants: string[];
}

/** AI output is a suggestion only; a person always confirms it. */
export interface ExtractionMeta {
  status: "SUGGESTED" | "NOT_CONFIGURED" | "FAILED";
  model: string | null;
  isChangeRequest: boolean | null;
  note: string;
}

/** incomingRequests/{id}. Imported email uses gmail_{messageId} as its ID. */
export interface IncomingRequest {
  id: string;
  source: RequestSource;
  status: IncomingStatus;
  projectId: string | null;
  projectName: string;
  requesterName: string;
  requesterEmail: string;
  requesterDepartment: string;
  requestDate: Timestamp;
  /** Employee who took the request. */
  receivedBy: string;
  notes: string;
  figmaUrl: string;
  figmaFrame: string;
  designVersionNotes: string;
  items: IncomingItem[];
  email: EmailMeta | null;
  meeting: MeetingMeta | null;
  extraction: ExtractionMeta | null;
  attachmentCount: number;
  dismissReason: string;
  submittedBy: PersonRef;
  viewerIds: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type NotificationType = "ASSIGNED" | "STATUS" | "COMMENT" | "INCOMING" | "FOLLOW_UP";

/** notifications/{id} */
export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt: Timestamp;
}

/** counters/{changeRequests|projects}. Server only. */
export interface Counter {
  current: number;
}

/** settings/general */
export interface GeneralSettings {
  departments: string[];
  /** Pages changed at least this many times are flagged as frequently modified. */
  frequentChangeThreshold: number;
}

export const DEFAULT_SETTINGS: GeneralSettings = {
  departments: [],
  frequentChangeThreshold: 3,
};
