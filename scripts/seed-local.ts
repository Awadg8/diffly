/**
 * Fills the local emulators with example data: npm run seed:local
 * Goes through the same services as the app. Never touches a real Firebase project.
 */
import { Timestamp } from "firebase-admin/firestore";
import type { ChangeType, Priority, RequestSource, RequestStatus, Role } from "@/lib/domain/constants";
import { createChangeRequestSchema, incomingSchema, projectSchema, workLogSchema } from "@/lib/domain/schemas";
import { adminAuth, db } from "@/lib/server/firebase-admin";
import { addComment, createChangeRequest, updateStatus } from "@/lib/server/services/change-requests";
import { createIncoming } from "@/lib/server/services/incoming";
import { createProject } from "@/lib/server/services/projects";
import { provisionUser, updateSettings } from "@/lib/server/services/users";
import { createWorkLog } from "@/lib/server/services/work-logs";
import type { ServerActor } from "@/lib/server/store";

const PASSWORD = "diffly-local";

if (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== "demo-diffly" || !process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("This only runs against the local emulators. Use: npm run seed:local");
  process.exit(1);
}

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

async function person(name: string, role: Role, department: string, jobTitle: string): Promise<ServerActor> {
  const email = `${name.split(" ")[0]!.toLowerCase()}@diffly.test`;
  const { id } = await provisionUser({ email, displayName: name, role, department, jobTitle });
  await adminAuth().updateUser(id, { password: PASSWORD });
  return { id, role, name, email };
}

interface Seed {
  title: string;
  page: string;
  source: RequestSource;
  type: ChangeType;
  priority?: Priority;
  requester: [name: string, department: string];
  ago: number;
  dev?: ServerActor;
  /** [days after the request, hours, what was done] */
  work?: [number, number, string][];
  path?: RequestStatus[];
  doneAfter?: number;
  follows?: string;
  estimate?: number;
}

async function main() {
  if (!(await db().collection("users").limit(1).get()).empty) {
    console.log("The emulators already hold data, so nothing was added. Restart them without .emulator-data for a clean start.");
    return;
  }
  const admin = await person("Asha Rao", "ADMIN", "Digital", "Digital lead");
  const pm = await person("Marcus Bell", "PROJECT_MANAGER", "Digital", "Project manager");
  const lena = await person("Lena Fischer", "DEVELOPER", "Digital", "Frontend developer");
  const tom = await person("Tomas Ortiz", "DEVELOPER", "Digital", "Full-stack developer");
  const priya = await person("Priya Shah", "REQUESTER", "Marketing", "Campaign manager");
  await person("Helen Moore", "MANAGEMENT", "Leadership", "Operations director");
  await updateSettings(admin, { departments: ["Marketing", "Sales", "HR", "Product", "Legal", "Digital"], frequentChangeThreshold: 3 });

  const project = async (name: string, client: string, pages: string[], status: "LIVE" | "IN_DEVELOPMENT" | "PLANNING", start: number) =>
    (
      await createProject(
        pm,
        projectSchema.parse({
          name, client, pages, status, description: `${name} for ${client}.`, websiteUrl: "https://example.com", figmaUrl: "",
          ownerId: pm.id, developerIds: [lena.id, tom.id], startDate: daysAgo(start), targetDate: status === "LIVE" ? "" : daysAgo(-60),
        }),
      )
    ).id;
  const corporate = await project("Corporate website", "Marketing", ["Home", "About", "Careers", "Contact", "Newsroom"], "LIVE", 400);
  const shop = await project("Partner portal", "Sales", ["Login", "Orders", "Price list", "Support"], "IN_DEVELOPMENT", 220);
  const careers = await project("Careers microsite", "HR", ["Home", "Open roles", "Apply"], "PLANNING", 40);

  const add = async (projectId: string, s: Seed): Promise<string> => {
    const { id } = await createChangeRequest(
      pm,
      createChangeRequestSchema.parse({
        projectId, title: s.title, description: `${s.title} on the ${s.page} page, as described by ${s.requester[0]}.`, affectedPage: s.page,
        source: s.source, changeType: s.type, priority: s.priority ?? "MEDIUM", requesterName: s.requester[0], requesterDepartment: s.requester[1],
        requesterEmail: s.requester[0] === priya.name ? priya.email : "", requestDate: daysAgo(s.ago), estimatedHours: s.estimate ?? null,
        figmaUrl: "", figmaFrame: "", assigneeIds: s.dev ? [s.dev.id] : [], relatedRequestId: s.follows ?? null,
      }),
    );
    for (const [after, hours, description] of s.work ?? [])
      await createWorkLog(
        s.dev!,
        workLogSchema.parse({ changeRequestId: id, workDate: daysAgo(Math.max(0, s.ago - after)), hours, description, category: "DEVELOPMENT" }),
      );
    for (const status of s.path ?? []) await updateStatus(pm, id, status, "");
    if (s.doneAfter !== undefined)
      await db().doc(`changeRequests/${id}`).update({ completedAt: Timestamp.fromDate(new Date(daysAgo(s.ago - s.doneAfter))) });
    return id;
  };

  const DONE: RequestStatus[] = ["IN_PROGRESS", "COMPLETED"];
  const PRIYA: Seed["requester"] = ["Priya Shah", "Marketing"];
  const JONAS: Seed["requester"] = ["Jonas Weber", "Sales"];
  const NADIA: Seed["requester"] = ["Nadia Karim", "HR"];

  // One banner changed four times: the chain Diffly exists to make visible.
  const banner = await add(corporate, { title: "Homepage banner redesign", page: "Home", source: "FIGMA", type: "FUNCTIONALITY", priority: "HIGH", requester: PRIYA, ago: 210, dev: lena, estimate: 8, work: [[3, 5, "Built the new banner layout"], [5, 2, "Responsive fixes"]], path: DONE, doneAfter: 8 });
  const banner2 = await add(corporate, { title: "Change banner image", page: "Home", source: "EMAIL", type: "DESIGN", requester: PRIYA, ago: 160, dev: lena, work: [[2, 1.5, "Swapped and optimised the image"]], path: DONE, doneAfter: 3, follows: banner });
  const banner3 = await add(corporate, { title: "Update banner text and button", page: "Home", source: "VERBAL", type: "DESIGN", requester: PRIYA, ago: 95, dev: lena, work: [[1, 2, "New copy and button style"]], path: DONE, doneAfter: 2, follows: banner2 });
  await add(corporate, { title: "Restore the previous banner layout", page: "Home", source: "WHATSAPP", type: "DESIGN", priority: "URGENT", requester: PRIYA, ago: 6, dev: lena, estimate: 3, work: [[2, 3, "Reverting layout, keeping new copy"]], path: ["IN_PROGRESS"], follows: banner3 });

  const prices = await add(shop, { title: "Show partner prices per region", page: "Price list", source: "MEETING", type: "FUNCTIONALITY", priority: "HIGH", requester: JONAS, ago: 130, dev: tom, estimate: 20, work: [[4, 7, "Region lookup"], [6, 8, "Price list view"], [9, 4, "Fixes after testing"]], path: DONE, doneAfter: 12 });
  await add(shop, { title: "Add currency switch to the price list", page: "Price list", source: "PHONE", type: "FUNCTIONALITY", requester: JONAS, ago: 45, dev: tom, estimate: 6, work: [[3, 5.5, "Currency switch"]], path: DONE, doneAfter: 6, follows: prices });

  await add(corporate, { title: "Update registered office address", page: "Contact", source: "EMAIL", type: "CONTENT", requester: ["Omar Haddad", "Legal"], ago: 300, dev: tom, work: [[1, 0.5, "Address and map"]], path: DONE, doneAfter: 1 });
  await add(corporate, { title: "Add cookie consent text", page: "Home", source: "EMAIL", type: "CONTENT", priority: "HIGH", requester: ["Omar Haddad", "Legal"], ago: 250, dev: tom, work: [[2, 3, "Consent text in all languages"]], path: DONE, doneAfter: 4 });
  await add(corporate, { title: "Newsroom filter by year", page: "Newsroom", source: "MEETING", type: "FUNCTIONALITY", requester: PRIYA, ago: 75, dev: tom, estimate: 5, work: [[5, 4, "Filter and URL state"]], path: DONE, doneAfter: 9 });
  await add(corporate, { title: "Broken links on the About page", page: "About", source: "OTHER", type: "BUG_FIX", priority: "HIGH", requester: NADIA, ago: 30, dev: lena, work: [[1, 1, "Fixed four links"]], path: [...DONE, "REOPENED"] });
  await add(shop, { title: "Order export fails for large orders", page: "Orders", source: "PHONE", type: "BUG_FIX", priority: "URGENT", requester: JONAS, ago: 9, dev: tom, work: [[1, 4, "Reproduced and profiled the export"]], path: ["IN_PROGRESS"] });
  await add(shop, { title: "Longer sign-in session", page: "Login", source: "EMAIL", type: "FUNCTIONALITY", priority: "LOW", requester: JONAS, ago: 25, dev: tom, path: ["ON_HOLD"] });
  await add(careers, { title: "Simplify the application form", page: "Apply", source: "FIGMA", type: "DESIGN", requester: NADIA, ago: 14, dev: lena, estimate: 10, path: ["UNDER_REVIEW"] });
  await add(careers, { title: "Add department filter to open roles", page: "Open roles", source: "MEETING", type: "FUNCTIONALITY", requester: NADIA, ago: 5, estimate: 6 });
  const press = await add(corporate, { title: "New press contact", page: "Newsroom", source: "EMAIL", type: "CONTENT", priority: "LOW", requester: PRIYA, ago: 1 });
  await addComment(pm, press, "Waiting for the photo from the press team.");

  const incoming = (actor: ServerActor, values: Record<string, unknown>) =>
    createIncoming(
      actor,
      incomingSchema.parse({
        projectId: null, requesterEmail: "", requesterDepartment: "", requestDate: daysAgo(0), receivedBy: actor.name, notes: "", figmaUrl: "",
        figmaFrame: "", designVersionNotes: "", meetingName: "", participants: [], ...values,
      }),
    );
  await incoming(pm, {
    source: "MEETING", projectId: careers, requesterName: "Nadia Karim", requesterDepartment: "HR", meetingName: "Careers site review",
    participants: ["Nadia Karim", "Marcus Bell", "Lena Fischer"], notes: "Agreed to simplify the page before the spring campaign.",
    items: [
      { title: "Shorten the intro text", description: "Two sentences at most.", affectedPage: "Home" },
      { title: "Add salary range to open roles", description: "Show the range under the job title.", affectedPage: "Open roles" },
    ],
  });
  await incoming(priya, {
    source: "OTHER", projectId: corporate, requesterName: priya.name, requesterEmail: priya.email, requesterDepartment: "Marketing",
    items: [{ title: "Add the spring campaign to the homepage", description: "Below the banner, linking to the campaign page.", affectedPage: "Home" }],
  });

  console.log("\nExample data added. Sign in with any of these addresses and the PASSWORD set in scripts/seed-local.ts:");
  for (const name of ["asha (admin)", "marcus (project manager)", "lena (developer)", "tomas (developer)", "priya (requester)", "helen (management)"])
    console.log(`  ${name.replace(/^(\S+)/, "$1@diffly.test")}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
