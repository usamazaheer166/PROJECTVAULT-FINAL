"use client";

import { PageHeader } from "@/components/dashboard/Widgets";
import { ProjectsBrowser } from "@/components/dashboard/views/ProjectsBrowser";
import { useData } from "@/components/workspace/WorkspaceProvider";

export default function SupervisorProjects() {
  const { getCurrentUser, getProjectsForSupervisor } = useData();
  const projects = getProjectsForSupervisor(getCurrentUser().id);
  return (
    <>
      <PageHeader title="Assigned projects" description="Projects and proposals assigned to you by the FYP office." />
      <ProjectsBrowser projects={projects} basePath="/supervisor/projects" defaultView="table" />
    </>
  );
}
