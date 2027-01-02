"use client";

import { useState } from "react";
import { FolderPlus, Layers } from "lucide-react";
import { ProjectCollaborationWorkspace } from "@/components/collaboration/ProjectCollaborationWorkspace";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";

export default function StudentWorkspacePage() {
  const { getCurrentUser, getProjectsForStudent } = useData();
  const me = getCurrentUser();
  const projects = me ? getProjectsForStudent(me.id) : [];
  const [selectedId, setSelectedId] = useState(null);

  if (!projects.length) {
    return (
      <EmptyState
        icon={Layers}
        title="No project workspace yet"
        description="Create your team and submit a project proposal first. Once your project exists, your dedicated Kanban board, files, calendar, discussions, notes, meetings, and analytics workspace activates automatically."
        action={
          <Button href="/student/projects/new">
            <FolderPlus className="h-4 w-4" aria-hidden="true" /> Create project proposal
          </Button>
        }
      />
    );
  }

  const activeId = projects.some((p) => p.id === selectedId) ? selectedId : projects[0].id;

  return (
    <div className="space-y-4">
      {projects.length > 1 && (
        <div className="surface flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-mist">
            <Layers className="h-4 w-4 text-glow" aria-hidden="true" />
            <span>Active workspace project</span>
          </div>
          <select
            aria-label="Select project workspace"
            value={activeId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="input-base max-w-md py-1.5 text-sm"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
        </div>
      )}
      <ProjectCollaborationWorkspace
        key={activeId}
        projectId={activeId}
        backHref={`/student/projects/${activeId}`}
      />
    </div>
  );
}
