import type { Metadata } from "next";
import { NewRequest } from "@/components/requests/request-pages";

export const metadata: Metadata = { title: "New change request" };

export default function Page() {
  return <NewRequest />;
}
