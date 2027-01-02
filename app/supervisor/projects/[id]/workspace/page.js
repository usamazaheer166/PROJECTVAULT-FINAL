"use client";

import { useParams } from "next/navigation";
import { ProjectCollaborationWorkspace } from "@/components/collaboration/ProjectCollaborationWorkspace";

export default function SupervisorProjectWorkspacePage() {
  const { id } = useParams();
  return <ProjectCollaborationWorkspace projectId={id} backHref={`/supervisor/projects/${id}`} />;
}
