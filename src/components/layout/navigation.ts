import {
  ChartNoAxesColumn,
  Clock,
  FolderClosed,
  GitPullRequestArrow,
  History,
  Inbox,
  LayoutDashboard,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import { canConfigure, canViewReports, canViewTeam, canViewWorkLogs, type Actor } from "@/lib/domain/permissions";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  visible?: (actor: Actor) => boolean;
}

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Work",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/projects", label: "Projects", icon: FolderClosed },
      { href: "/change-requests", label: "Change requests", icon: GitPullRequestArrow },
      { href: "/incoming", label: "Incoming requests", icon: Inbox },
    ],
  },
  {
    label: "Records",
    items: [
      { href: "/history", label: "Change history", icon: History },
      { href: "/work-logs", label: "Work logs", icon: Clock, visible: canViewWorkLogs },
      { href: "/reports", label: "Reports & analytics", icon: ChartNoAxesColumn, visible: canViewReports },
    ],
  },
  {
    label: "Manage",
    items: [
      { href: "/team", label: "Team members", icon: Users, visible: canViewTeam },
      { href: "/settings", label: "Settings", icon: Settings, visible: canConfigure },
    ],
  },
];

export const isActivePath = (pathname: string, href: string) =>
  href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

const LABELS: Record<string, string> = {
  ...Object.fromEntries(NAV_GROUPS.flatMap((g) => g.items.map((i) => [i.href.slice(1), i.label]))),
  new: "New",
  edit: "Edit",
  profile: "Profile",
};

export function breadcrumbs(pathname: string): { label: string; href: string }[] {
  const segments = pathname.split("/").filter(Boolean);
  if (!segments.length) return [{ label: "Dashboard", href: "/" }];
  return segments.map((segment, index) => ({
    label: LABELS[segment] ?? (/^(CR|PRJ)-/.test(segment) ? segment : "Details"),
    href: `/${segments.slice(0, index + 1).join("/")}`,
  }));
}
