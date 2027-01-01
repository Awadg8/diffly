import type { Metadata } from "next";
import { RequestDetail } from "@/components/requests/request-detail";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: id };
}

export default async function Page({ params }: Props) {
  return <RequestDetail id={(await params).id} />;
}
