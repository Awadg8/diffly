import type { Metadata } from "next";
import { IncomingDetail } from "@/components/incoming/incoming-detail";

export const metadata: Metadata = { title: "Incoming request" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <IncomingDetail id={(await params).id} />;
}
