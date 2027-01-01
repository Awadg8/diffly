import type { Metadata } from "next";
import { EditProject } from "@/components/projects/project-form";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `Edit ${id}` };
}

export default async function Page({ params }: Props) {
  return <EditProject id={(await params).id} />;
}
