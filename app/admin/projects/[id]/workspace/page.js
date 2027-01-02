"use client";

import { useParams } from "next/navigation";
import { ProjectCollaborationWorkspace } from "@/components/collaboration/ProjectCollaborationWorkspace";

export default function AdminProjectWorkspacePage() {
  const { id } = useParams();
  return <ProjectCollaborationWorkspace projectId={id} backHref={`/admin/projects/${id}`} />;
}
