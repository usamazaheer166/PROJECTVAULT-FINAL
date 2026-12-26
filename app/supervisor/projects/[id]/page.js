"use client";

import { useParams } from "next/navigation";
import { ProjectDetail, ReviewPanel } from "@/components/dashboard/views/ProjectDetail";
import { MilestonePlanner } from "@/components/dashboard/views/MilestonePlanner";
import { useData } from "@/components/workspace/WorkspaceProvider";

export default function SupervisorProjectReview() {
  const { id } = useParams();
  const { getProject } = useData();
  const project = getProject(id);
  const reviewable = project && project.status === "pending";
  const plannable = project && ["approved", "in_progress"].includes(project.status);
  return (
    <>
      <ProjectDetail projectId={id} backHref="/supervisor/projects" reviewSlot={reviewable ? <ReviewPanel projectId={id} /> : null} />
      {plannable && <div className="mt-6"><MilestonePlanner projectId={id} /></div>}
    </>
  );
}
