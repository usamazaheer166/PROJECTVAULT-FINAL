"use client";

import { useParams } from "next/navigation";
import { ProjectDetail } from "@/components/dashboard/views/ProjectDetail";

export default function StudentProjectDetail() {
  const { id } = useParams();
  return <ProjectDetail projectId={id} backHref="/student/projects" />;
}
