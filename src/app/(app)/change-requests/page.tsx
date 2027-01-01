import type { Metadata } from "next";
import { RequestList } from "@/components/requests/request-list";

export const metadata: Metadata = { title: "Change requests" };

export default function Page() {
  return <RequestList />;
}
