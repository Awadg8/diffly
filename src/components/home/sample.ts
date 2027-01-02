/** The example data that the homepage tells its story with. Free of 3D, so the page text can use it too. */

/** Requests, the same ones that scripts/seed-local.ts adds to a local copy of Diffly. */
export const ASKS = [
  { icon: "mail", source: "Email", lines: ["Change the", "banner image"], by: "Priya Shah, Marketing" },
  { icon: "chat", source: "WhatsApp", lines: ["Restore the", "previous layout"], by: "Priya Shah, Marketing" },
  { icon: "phone", source: "Phone call", lines: ["Order export", "is failing"], by: "Jonas Weber, Sales" },
  { icon: "pen", source: "Figma", lines: ["Simplify the", "application form"], by: "Nadia Karim, HR" },
  { icon: "people", source: "Meeting", lines: ["Show partner", "prices by region"], by: "Jonas Weber, Sales" },
  { icon: "mail", source: "Email", lines: ["Update our", "office address"], by: "Omar Haddad, Legal" },
  { icon: "chat", source: "Verbal", lines: ["New banner", "text and button"], by: "Priya Shah, Marketing" },
  { icon: "people", source: "Meeting", lines: ["Filter the", "news by year"], by: "Priya Shah, Marketing" },
] as const;

export const TASKS = [
  { title: "Application form", by: "Nadia Karim, HR", developer: "Lena Fischer", hours: "No hours yet" },
  { title: "Office address", by: "Omar Haddad, Legal", developer: "Tomas Ortiz", hours: "0.5 h" },
  { title: "Cookie consent", by: "Omar Haddad, Legal", developer: "Tomas Ortiz", hours: "3 h" },
  { title: "Newsroom filter", by: "Priya Shah, Marketing", developer: "Tomas Ortiz", hours: "4 h" },
  { title: "Broken links", by: "Nadia Karim, HR", developer: "Lena Fischer", hours: "1 h" },
  { title: "Order export", by: "Jonas Weber, Sales", developer: "Tomas Ortiz", hours: "4 h" },
  { title: "Sign-in session", by: "Jonas Weber, Sales", developer: "Tomas Ortiz", hours: "No hours yet" },
  { title: "Press contact", by: "Priya Shah, Marketing", developer: "Not assigned", hours: "No hours yet" },
  { title: "Currency switch", by: "Jonas Weber, Sales", developer: "Tomas Ortiz", hours: "5.5 h" },
  { title: "Partner prices", by: "Jonas Weber, Sales", developer: "Tomas Ortiz", hours: "19 h" },
] as const;

/** One banner, changed five times. Newest first, like the versions in the scene. */
export const CHAIN = [
  { id: "CR-0087", nth: "5th", lines: ["Change", "image"], source: "Email", hours: "3 h", done: "New image, cropped for phones" },
  { id: "CR-0063", nth: "4th", lines: ["Restore", "layout"], source: "WhatsApp", hours: "3 h", done: "Back to the old layout, with the new text" },
  { id: "CR-0041", nth: "3rd", lines: ["New text", "and button"], source: "Verbal", hours: "2 h", done: "New text and button style" },
  { id: "CR-0026", nth: "2nd", lines: ["Change", "image"], source: "Email", hours: "1.5 h", done: "Swapped and optimised the image" },
  { id: "CR-0012", nth: "1st", lines: ["Banner", "redesign"], source: "Figma", hours: "7 h", done: "Built the new banner" },
] as const;

/** The requests on the pages of the opening scene, front to back. All but the first are in scripts/seed-local.ts too. */
export const DECK = [
  {
    title: "Homepage banner", project: "Corporate website", page: "Home", tag: "Follow-up",
    top: "5th change", lines: ["Change", "image"], source: "Email", art: "picture",
    people: ["LF", "PS", "MB"], developer: "Lena Fischer",
    hours: "3 h", share: 0.67, logs: [0.5, 1, 0.5, 1], activity: [0.52, 0.43, 0.34], latest: "Image replaced",
    note: "Every edit is recorded, with who made it and when.", changes: 5,
  },
  {
    title: "Partner prices", project: "Partner portal", page: "Price list", tag: "Completed",
    top: "High priority", lines: ["Prices", "by region"], source: "Meeting", art: "prices",
    people: ["TO", "JW", "MB"], developer: "Tomas Ortiz",
    hours: "19 h", share: 0.95, logs: [7, 8, 4], activity: [0.4, 0.52, 0.3], latest: "Tested and done",
    note: "Asked for by Jonas Weber, Sales, in a meeting.", changes: 2,
  },
  {
    title: "Newsroom filter", project: "Corporate website", page: "Newsroom", tag: "Completed",
    top: "Medium priority", lines: ["Filter", "by year"], source: "Meeting", art: "filter",
    people: ["TO", "PS"], developer: "Tomas Ortiz",
    hours: "4 h", share: 0.8, logs: [1, 2, 1], activity: [0.3, 0.46, 0.5], latest: "Filter added",
    note: "Estimated at 5 hours, done in 4.", changes: 1,
  },
  {
    title: "Order export", project: "Partner portal", page: "Orders", tag: "In progress",
    top: "Urgent", lines: ["Fix the", "export"], source: "Phone call", art: "export",
    people: ["TO", "JW", "MB"], developer: "Tomas Ortiz",
    hours: "4 h", share: 0.45, logs: [1.5, 2.5], activity: [0.48, 0.3, 0.42], latest: "Cause found",
    note: "Large orders could not be exported.", changes: 1,
  },
  {
    title: "Office address", project: "Corporate website", page: "Contact", tag: "Completed",
    top: "Medium priority", lines: ["Update", "address"], source: "Email", art: "place",
    people: ["TO", "OH"], developer: "Tomas Ortiz",
    hours: "0.5 h", share: 0.3, logs: [0.5], activity: [0.44, 0.34, 0.5], latest: "Address and map",
    note: "Asked for by Omar Haddad, Legal.", changes: 1,
  },
] as const;

/** The number that a request typed in by the reader gets. */
export const OWN_ID = "CR-0088";

/** What a block tells when it is opened. */
export interface Detail {
  label: string;
  title: string;
  rows?: [name: string, value: string][];
  text?: string;
}

const PARTS: Record<string, Detail> = {
  "page:3": { label: "Title", title: "Homepage banner", text: "What is being changed, in a few words. Requests for the same thing are easy to find and link." },
  "page:4": { label: "Project", title: "Corporate website", text: "Every request belongs to a project, and the project decides who can see it." },
  "page:5": { label: "Affected page", title: "Home", text: "Naming the page shows later which pages change most." },
  "page:6": { label: "Follow-up", title: "Linked to earlier work", text: "This request changes something that was finished before, so it is linked to that request." },
  "page:7": { label: "Assigned to", title: "Who does the work", text: "Assigned developers see the request in their own list and are told when something changes." },
  "page:8": { label: "Work logs", title: "Hours and what was done", text: "Developers log their time on the request itself. Reports add it up." },
  "page:9": { label: "Activity", title: "Everything that happened", text: "Status changes, comments, files and edits, in the order they happened." },
  "page:10": { label: "History", title: "Permanent", text: "Nobody can change or delete an entry, admins included." },
  "page:11": { label: "Repeated changes", title: "The whole chain", text: "Each dot is one change to this banner. The blue one is the request you are looking at." },
};

const change = (index: number): Detail => {
  const { id, nth, lines, source, hours, done } = CHAIN[index]!;
  return {
    label: `${id}, ${nth} change`,
    title: lines.join(" "),
    rows: [
      ["Asked by", "Priya Shah, Marketing"],
      ["Came in by", source],
      ["Worked on by", "Lena Fischer"],
      ["Time spent", hours],
      ["Result", done],
    ],
  };
};

/** The details behind a block, by what is printed on it. Blocks without any cannot be opened. */
export function describe(face: string | undefined, own: string | null): Detail | null {
  if (!face) return null;
  const [kind, number] = face.split(":");
  const index = Number(number);
  if (own && (kind === "lead" || face === "ask:0"))
    return { label: OWN_ID, title: own, rows: [["Asked by", "You"], ["Came in by", "This page"]], text: "It only exists in this tab. Nothing was sent." };
  if (kind === "lead") return change(0);
  if (kind === "feature" || kind === "nth" || kind === "id") return change(index);
  if (kind === "ask") {
    const ask = ASKS[index]!;
    return {
      label: "Waiting in the inbox",
      title: ask.lines.join(" "),
      rows: [["Asked by", ask.by], ["Came in by", ask.source]],
      text: "A draft until an admin or project manager has checked it.",
    };
  }
  if (kind === "task") {
    const task = TASKS[index]!;
    return { label: "Change request", title: task.title, rows: [["Asked by", task.by], ["Worked on by", task.developer], ["Time spent", task.hours]] };
  }
  // Some parts are printed differently on each version, which is the third part of the name.
  return PARTS[`${kind}:${number}`] ?? null;
}
