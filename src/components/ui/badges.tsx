import { CircleAlert, SignalHigh, SignalLow, SignalMedium } from "lucide-react";
import {
  INCOMING_STATUS_LABELS,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  STATUS_LABELS,
  type IncomingStatus,
  type Priority,
  type ProjectStatus,
  type RequestStatus,
} from "@/lib/domain/constants";
import { initials } from "@/lib/domain/format";
import { cn } from "@/lib/cn";

type Tone = "neutral" | "info" | "success" | "warning" | "danger";
const dots: Record<Tone, string> = {
  neutral: "border border-muted",
  info: "bg-accent",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
};

/** A dot carries the colour; the label carries the meaning. */
const DotLabel = ({ tone, children }: { tone: Tone; children: string }) => (
  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
    <span aria-hidden className={cn("size-2 shrink-0 rounded-full", dots[tone])} />
    {children}
  </span>
);

const statusTones: Record<RequestStatus, Tone> = {
  NEW: "neutral",
  UNDER_REVIEW: "warning",
  ASSIGNED: "neutral",
  IN_PROGRESS: "info",
  ON_HOLD: "warning",
  COMPLETED: "success",
  REJECTED: "danger",
  CANCELLED: "neutral",
  REOPENED: "warning",
};
export const StatusBadge = ({ status }: { status: RequestStatus }) => (
  <DotLabel tone={statusTones[status]}>{STATUS_LABELS[status]}</DotLabel>
);

const projectTones: Record<ProjectStatus, Tone> = {
  PLANNING: "neutral",
  IN_DEVELOPMENT: "info",
  LIVE: "success",
  ON_HOLD: "warning",
  COMPLETED: "success",
};
export const ProjectStatusBadge = ({ status }: { status: ProjectStatus }) => (
  <DotLabel tone={projectTones[status]}>{PROJECT_STATUS_LABELS[status]}</DotLabel>
);

const incomingTones: Record<IncomingStatus, Tone> = { PENDING: "warning", CONVERTED: "success", DISMISSED: "neutral" };
export const IncomingStatusBadge = ({ status }: { status: IncomingStatus }) => (
  <DotLabel tone={incomingTones[status]}>{INCOMING_STATUS_LABELS[status]}</DotLabel>
);

const priorityIcons = { LOW: SignalLow, MEDIUM: SignalMedium, HIGH: SignalHigh, URGENT: CircleAlert };
export function PriorityBadge({ priority }: { priority: Priority }) {
  const Icon = priorityIcons[priority];
  return (
    <span className="inline-flex items-center gap-1.5 align-middle whitespace-nowrap">
      <Icon aria-hidden className={cn("size-3.5 text-muted", priority === "URGENT" && "text-danger")} />
      {PRIORITY_LABELS[priority]}
    </span>
  );
}

export const Avatar = ({ name, className }: { name: string; className?: string }) => (
  <span
    aria-hidden
    className={cn("grid size-6 shrink-0 place-items-center rounded-full border bg-subtle text-[10px] font-medium text-muted", className)}
  >
    {initials(name)}
  </span>
);

export function People({ people, empty = "Unassigned" }: { people: { id: string; name: string }[]; empty?: string }) {
  if (!people.length) return <span className="text-muted">{empty}</span>;
  return (
    <span className="block max-w-44 truncate" title={people.map((p) => p.name).join(", ")}>
      {people[0]!.name}
      {people.length > 1 && <span className="text-muted"> +{people.length - 1}</span>}
    </span>
  );
}
