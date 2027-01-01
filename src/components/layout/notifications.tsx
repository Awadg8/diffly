"use client";

import { doc, writeBatch } from "firebase/firestore";
import { Bell } from "lucide-react";
import Link from "next/link";
import { Popover } from "radix-ui";
import { useState } from "react";
import { toast } from "sonner";
import { useData } from "@/components/providers/data-provider";
import { Button } from "@/components/ui/button";
import { popStyles } from "@/components/ui/menu";
import { firebase } from "@/lib/client/firebase";
import { formatRelative } from "@/lib/domain/format";
import { cn } from "@/lib/cn";

/** The one thing the browser writes directly: rules allow changing only `read`. */
async function markRead(ids: string[]) {
  const { db } = firebase();
  const batch = writeBatch(db);
  for (const id of ids) batch.update(doc(db, "notifications", id), { read: true });
  await batch.commit();
}

export function NotificationCenter() {
  const { notifications } = useData();
  const [open, setOpen] = useState(false);
  const unread = notifications.filter((n) => !n.read);
  const read = (ids: string[]) => void markRead(ids).catch(() => toast.error("Couldn't update notifications."));

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={unread.length ? `Notifications, ${unread.length} unread` : "Notifications"}>
          <Bell />
          {unread.length > 0 && <span aria-hidden className="absolute top-1.5 right-1.5 size-2 rounded-full bg-accent ring-2 ring-bg" />}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={4} collisionPadding={8} className={cn(popStyles, "w-[min(22rem,calc(100vw-1rem))] p-0")}>
          <div className="flex h-10 items-center justify-between border-b pr-1 pl-3">
            <h2 className="text-sm font-medium">Notifications</h2>
            {unread.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => read(unread.map((n) => n.id))}>
                Mark all as read
              </Button>
            )}
          </div>
          <ul className="max-h-96 overflow-y-auto p-1">
            {notifications.map((n) => (
              <li key={n.id}>
                <Link
                  href={n.link}
                  onClick={() => {
                    setOpen(false);
                    if (!n.read) read([n.id]);
                  }}
                  className="flex gap-2.5 rounded-md px-2 py-2 text-sm hover:bg-hover"
                >
                  <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", !n.read && "bg-accent")} />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block", !n.read && "font-medium")}>
                      {n.title}
                      {!n.read && <span className="sr-only"> (unread)</span>}
                    </span>
                    <span className="block truncate text-muted">{n.body}</span>
                    <span className="text-xs text-muted">{formatRelative(n.createdAt)}</span>
                  </span>
                </Link>
              </li>
            ))}
            {!notifications.length && <li className="px-3 py-8 text-center text-sm text-muted">You’re up to date.</li>}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
