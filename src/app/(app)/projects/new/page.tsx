import type { Metadata } from "next";
import { NewProject } from "@/components/projects/project-form";

export const metadata: Metadata = { title: "New project" };

export default function Page() {
  return <NewProject />;
}
