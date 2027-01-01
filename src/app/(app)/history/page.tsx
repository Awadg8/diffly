import type { Metadata } from "next";
import { HistoryPage } from "@/components/requests/history-page";

export const metadata: Metadata = { title: "Change history" };

export default function Page() {
  return <HistoryPage />;
}
