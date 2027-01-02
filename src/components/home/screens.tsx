"use client";

import Image, { type StaticImageData } from "next/image";
import { Tabs } from "radix-ui";
import adminDark from "./screens/admin-dark.webp";
import adminLight from "./screens/admin-light.webp";
import dashboardDark from "./screens/dashboard-dark.webp";
import dashboardLight from "./screens/dashboard-light.webp";
import developerDark from "./screens/developer-dark.webp";
import developerLight from "./screens/developer-light.webp";
import managementDark from "./screens/management-dark.webp";
import managementLight from "./screens/management-light.webp";
import projectManagerDark from "./screens/project-manager-dark.webp";
import projectManagerLight from "./screens/project-manager-light.webp";
import requestDark from "./screens/request-dark.webp";
import requestLight from "./screens/request-light.webp";
import requesterDark from "./screens/requester-dark.webp";
import requesterLight from "./screens/requester-light.webp";
import requestsDark from "./screens/requests-dark.webp";
import requestsLight from "./screens/requests-light.webp";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/domain/constants";

/*
 * Real screens of the app, filled with the data of scripts/seed-local.ts. To renew them, run
 * npm run dev:local and npm run seed:local, and take them at 1280 by 800 in both themes.
 */

interface Screen {
    name: string;
    text: string;
    /** What is on the picture, for people who cannot see it. */
    alt: string;
    light: StaticImageData;
    dark: StaticImageData;
}

const PRODUCT: Screen[] = [
    {
        name: "One request",
        text: "Status, people and hours, with every earlier change to the same thing.",
        alt: "A change request with the four changes made to the homepage banner, their hours and their status",
        light: requestLight,
        dark: requestDark,
    },
    {
        name: "All requests",
        text: "Search and filter by status, priority, project or source.",
        alt: "A table of fifteen change requests with project, requester, developer, priority, status and hours",
        light: requestsLight,
        dark: requestsDark,
    },
    {
        name: "Dashboard",
        text: "What is new, what is moving and what keeps coming back.",
        alt: "The dashboard with counts by status, recent change requests, repeated changes and recent activity",
        light: dashboardLight,
        dark: dashboardDark,
    },
];

/** What each role can do. Follows lib/domain/permissions.ts. */
const ROLE_SCREENS: Record<Role, Omit<Screen, "name">> = {
    ADMIN: {
        text: "Sees and manages everything. Adds people, sets their roles and changes the settings.",
        alt: "The admin’s list of team members with role, department, open requests and hours logged",
        light: adminLight,
        dark: adminDark,
    },
    PROJECT_MANAGER: {
        text: "Checks what came in, turns it into change requests and assigns developers in their projects.",
        alt: "The project manager’s inbox with two incoming requests to review",
        light: projectManagerLight,
        dark: projectManagerDark,
    },
    DEVELOPER: {
        text: "Updates the status of assigned requests and logs the hours. Sees their projects, but no reports.",
        alt: "The developer’s work logs with date, request, work done and hours",
        light: developerLight,
        dark: developerDark,
    },
    REQUESTER: {
        text: "Submits requests and follows their own. Does not see work logs, reports or the team.",
        alt: "The requester’s own six change requests and their status",
        light: requesterLight,
        dark: requesterDark,
    },
    MANAGEMENT: {
        text: "Reads the dashboard and every report. Cannot change anything.",
        alt: "The reports for management with hours on repeated changes and requests per month",
        light: managementLight,
        dark: managementDark,
    },
};

const picture = "h-full w-full object-cover object-[38%_0] sm:h-auto";

function Screens({ label, items }: { label: string; items: Screen[] }) {
    return (
        <Tabs.Root
            defaultValue={items[0]!.name}
            className="mt-10"
        >
            <Tabs.List
                aria-label={label}
                className="-mx-5 flex gap-1 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
            >
                {items.map(({ name }) => (
                    <Tabs.Trigger
                        key={name}
                        value={name}
                        className="h-9 shrink-0 rounded-md px-3.5 text-base font-medium text-muted transition-colors hover:text-fg data-[state=active]:bg-hover data-[state=active]:text-fg"
                    >
                        {name}
                    </Tabs.Trigger>
                ))}
            </Tabs.List>
            {items.map(({ name, text, alt, light, dark }) => (
                <Tabs.Content
                    key={name}
                    value={name}
                    className="animate-[screen-in_500ms_cubic-bezier(0.16,1,0.3,1)] outline-offset-8"
                >
                    <p className="mt-3 max-w-[38rem] text-[1.0625rem] leading-relaxed text-pretty text-muted">
                        {text}
                    </p>
                    <div className="screen mt-6 h-[26rem] overflow-hidden rounded-lg border bg-bg sm:h-auto">
                        <Image
                            src={light}
                            alt={alt}
                            sizes="(min-width: 1600px) 1150px, (min-width: 640px) 90vw, 700px"
                            className={`${picture} dark:hidden`}
                        />
                        <Image
                            src={dark}
                            alt={alt}
                            sizes="(min-width: 1600px) 1150px, (min-width: 640px) 90vw, 700px"
                            className={`${picture} hidden dark:block`}
                        />
                    </div>
                </Tabs.Content>
            ))}
        </Tabs.Root>
    );
}

export const ProductScreens = () => (
    <Screens
        label="Screens"
        items={PRODUCT}
    />
);
export const RoleScreens = () => (
    <Screens
        label="Roles"
        items={ROLES.map((role) => ({
            name: ROLE_LABELS[role],
            ...ROLE_SCREENS[role],
        }))}
    />
);
