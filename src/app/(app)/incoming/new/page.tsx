import type { Metadata } from "next";
import { NewIncoming } from "@/components/incoming/incoming-form";

export const metadata: Metadata = { title: "New incoming request" };

export default function Page() {
  return <NewIncoming />;
}
