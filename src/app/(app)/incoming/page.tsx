import type { Metadata } from "next";
import { IncomingList } from "@/components/incoming/incoming-list";

export const metadata: Metadata = { title: "Incoming requests" };

export default function Page() {
  return <IncomingList />;
}
