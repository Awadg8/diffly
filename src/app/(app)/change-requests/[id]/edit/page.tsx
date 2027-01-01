import type { Metadata } from "next";
import { EditRequest } from "@/components/requests/request-pages";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `Edit ${id}` };
}

export default async function Page({ params }: Props) {
  return <EditRequest id={(await params).id} />;
}
