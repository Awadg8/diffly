"use client";

import { ChevronRight, LogOut, Menu as MenuIcon, Monitor, Moon, Sun, User, X } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Dialog as Radix } from "radix-ui";
import { Fragment, useState } from "react";
import { logOut, useActor } from "@/components/providers/auth-provider";
import { Avatar } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { ROLE_LABELS } from "@/lib/domain/constants";
import { Wordmark } from "./brand";
import { breadcrumbs } from "./navigation";
import { NotificationCenter } from "./notifications";
import { GlobalSearch } from "./search";
import { NavLinks } from "./sidebar";

function MobileNav() {
  const [open, setOpen] = useState(false);
  return (
    <Radix.Root open={open} onOpenChange={setOpen}>
      <Radix.Trigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation">
          <MenuIcon />
        </Button>
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-40 animate-[fade-in_120ms_ease-out] bg-black/30 lg:hidden dark:bg-black/60" />
        <Radix.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r bg-subtle focus:outline-none lg:hidden"
        >
          <Radix.Title className="sr-only">Navigation</Radix.Title>
          <div className="flex h-13 items-center justify-between pr-2 pl-4">
            <Wordmark />
            <Radix.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close navigation">
                <X />
              </Button>
            </Radix.Close>
          </div>
          <NavLinks onNavigate={() => setOpen(false)} />
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

function UserMenu() {
  const { profile } = useActor();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  return (
    <Menu
      trigger={
        <button className="ml-1 rounded-full" aria-label="Account menu">
          <Avatar name={profile.displayName} className="size-7" />
        </button>
      }
    >
      <div className="px-2 py-1.5">
        <p className="max-w-52 truncate text-sm font-medium">{profile.displayName}</p>
        <p className="text-xs text-muted">{ROLE_LABELS[profile.role]}</p>
      </div>
      <MenuSeparator />
      <MenuItem onSelect={() => router.push("/profile")}>
        <User /> Profile
      </MenuItem>
      <MenuSeparator />
      {THEMES.map(({ value, label, icon: Icon }) => (
        <MenuItem key={value} onSelect={() => setTheme(value)} aria-current={theme === value || undefined}>
          <Icon /> {label}
          {theme === value && <span className="ml-auto text-xs text-muted">Current</span>}
        </MenuItem>
      ))}
      <MenuSeparator />
      <MenuItem onSelect={() => void logOut()}>
        <LogOut /> Sign out
      </MenuItem>
    </Menu>
  );
}

export function Topbar() {
  const crumbs = breadcrumbs(usePathname());
  return (
    <header className="sticky top-0 z-30 flex h-13 items-center gap-2 border-b bg-bg px-4 sm:px-6 print:hidden">
      <MobileNav />
      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex items-center gap-1 text-sm text-muted">
          {crumbs.map((crumb, index) => {
            const last = index === crumbs.length - 1;
            return (
              <Fragment key={crumb.href}>
                {index > 0 && <ChevronRight aria-hidden className="size-3.5 shrink-0" />}
                <li className="truncate">
                  {last ? (
                    <span aria-current="page" className="text-fg">
                      {crumb.label}
                    </span>
                  ) : (
                    <Link href={crumb.href} className="hover:text-fg">
                      {crumb.label}
                    </Link>
                  )}
                </li>
              </Fragment>
            );
          })}
        </ol>
      </nav>
      <GlobalSearch />
      <NotificationCenter />
      <UserMenu />
    </header>
  );
}
