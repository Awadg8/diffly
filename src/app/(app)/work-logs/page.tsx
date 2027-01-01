import type { Metadata } from "next";
import { WorkLogsPage } from "@/components/work-logs/work-logs-page";

export const metadata: Metadata = { title: "Work logs" };

export default function Page() {
  return <WorkLogsPage />;
}
