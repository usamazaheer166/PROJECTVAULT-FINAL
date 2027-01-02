"use client";

import { useParams } from "next/navigation";
import { ProjectCollaborationWorkspace } from "@/components/collaboration/ProjectCollaborationWorkspace";

export default function StudentProjectWorkspacePage() {
  const { id } = useParams();
  return <ProjectCollaborationWorkspace projectId={id} backHref={`/student/projects/${id}`} />;
}
