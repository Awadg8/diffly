"use client";

import { PanelLeft } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useActor } from "@/components/providers/auth-provider";
import { useData } from "@/components/providers/data-provider";
import { Button } from "@/components/ui/button";
import { canReviewIncoming } from "@/lib/domain/permissions";
import { cn } from "@/lib/cn";
import { BrandMark, Wordmark } from "./brand";
import { isActivePath, NAV_GROUPS } from "./navigation";

export function NavLinks({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const actor = useActor();
  const { incoming } = useData();
  const toReview = canReviewIncoming(actor) ? incoming.filter((i) => i.status === "PENDING").length : 0;

  return (
    <nav aria-label="Main" className="flex-1 space-y-4 overflow-y-auto px-2 py-2">
      {NAV_GROUPS.map((group) => {
        const items = group.items.filter((item) => item.visible?.(actor) ?? true);
        if (!items.length) return null;
        return (
          <div key={group.label}>
            {!collapsed && <p className="px-2 pb-1 text-xs text-muted">{group.label}</p>}
            <ul className="space-y-px">
              {items.map(({ href, label, icon: Icon }) => {
                const active = isActivePath(pathname, href);
                const count = href === "/incoming" ? toReview : 0;
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      aria-label={collapsed ? label : undefined}
                      title={collapsed ? label : undefined}
                      className={cn(
                        "flex h-8 items-center gap-2.5 rounded-md px-2 text-sm text-muted transition-colors hover:bg-hover hover:text-fg max-lg:h-10",
                        active && "bg-hover font-medium text-fg",
                        collapsed && "justify-center",
                      )}
                    >
                      <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
                      {!collapsed && <span className="flex-1 truncate">{label}</span>}
                      {!collapsed && count > 0 && (
                        <span className="tabular text-xs text-muted" aria-label={`${count} to review`}>
                          {count}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-subtle transition-[width] duration-150 lg:flex print:hidden",
        collapsed ? "w-14" : "w-56",
      )}
    >
      <div className={cn("flex h-13 items-center px-4", collapsed && "justify-center px-0")}>
        <Link href="/dashboard">{collapsed ? <BrandMark /> : <Wordmark />}</Link>
      </div>
      <NavLinks collapsed={collapsed} />
      <div className={cn("p-2", collapsed && "flex justify-center")}>
        <Button variant="ghost" size="icon" onClick={onToggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
          <PanelLeft />
        </Button>
      </div>
    </aside>
  );
}
