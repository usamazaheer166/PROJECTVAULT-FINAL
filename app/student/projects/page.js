"use client";

import { FilePlus2 } from "lucide-react";
import { PageHeader } from "@/components/dashboard/Widgets";
import { ProjectsBrowser } from "@/components/dashboard/views/ProjectsBrowser";
import { Button } from "@/components/ui/Button";
import { useData } from "@/components/workspace/WorkspaceProvider";

export default function StudentProjects() {
  const { getCurrentUser, getProjectsForStudent } = useData();
  const projects = getProjectsForStudent(getCurrentUser().id);
  return (
    <>
      <PageHeader
        title="My projects"
        description="Your current project and earlier proposals from your team."
        actions={<Button href="/student/projects/new"><FilePlus2 className="h-4 w-4" aria-hidden="true" />New proposal</Button>}
      />
      <ProjectsBrowser projects={projects} basePath="/student/projects" />
    </>
  );
}
