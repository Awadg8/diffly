import type { Metadata } from "next";
import { ProjectDetail } from "@/components/projects/project-detail";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: id };
}

export default async function Page({ params }: Props) {
  return <ProjectDetail id={(await params).id} />;
}
