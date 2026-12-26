"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FolderSearch, LayoutGrid, List } from "lucide-react";
import { DataTable, ProjectCard } from "@/components/dashboard/Widgets";
import { FilterDropdown, SearchBar, Tabs } from "@/components/ui/Controls";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { EmptyState, LoadingSkeleton } from "@/components/ui/States";
import { Pagination, usePagination } from "@/components/ui/Pagination";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { PROJECT_CATEGORIES, PROJECT_STATUSES } from "@/lib/ui-constants";
import { titleCase } from "@/lib/utils";

const STATUS_OPTIONS = [{ value: "all", label: "All" }, ...PROJECT_STATUSES.map((s) => ({ value: s, label: titleCase(s) }))];
const CATEGORY_OPTIONS = [{ value: "all", label: "All" }, ...PROJECT_CATEGORIES.map((c) => ({ value: c, label: c }))];

/**
 * Search + status/category filters + card/table toggle for any project list.
 * `renderActions(project)` lets admin pages add row actions.
 */
export function ProjectsBrowser(props) {
  // useSearchParams needs a Suspense boundary for static prerendering.
  return (
    <Suspense fallback={<LoadingSkeleton variant="table" />}>
      <ProjectsBrowserInner {...props} />
    </Suspense>
  );
}

function ProjectsBrowserInner({ projects, basePath, renderActions, defaultView = "cards", emptyAction }) {
  const { getTeam, getUser } = useData();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") || "");
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("all");
  const [view, setView] = useState(defaultView);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      const team = getTeam(p.teamId);
      const text = `${p.title} ${p.abstract} ${team?.name || ""}`.toLowerCase();
      return (!q || text.includes(q)) && (status === "all" || p.status === status) && (category === "all" || p.category === category);
    });
  }, [projects, query, status, category, getTeam]);

  const pager = usePagination(filtered, 9);

  const columns = [
    { key: "title", header: "Project", render: (p) => (
      <Link href={`${basePath}/${p.id}`} className="block max-w-xs font-semibold hover:text-aqua md:max-w-sm">
        <span className="line-clamp-1">{p.title}</span>
        <span className="mt-0.5 block text-xs font-normal text-mist">{p.category}</span>
      </Link>
    ) },
    { key: "team", header: "Team", render: (p) => <span className="text-mist">{getTeam(p.teamId)?.name}</span> },
    { key: "supervisor", header: "Supervisor", hideOnMobile: true, render: (p) => <span className="text-mist">{getUser(p.supervisorId)?.name || "Unassigned"}</span> },
    { key: "status", header: "Status", render: (p) => <StatusBadge status={p.status} /> },
    { key: "progress", header: "Progress", className: "w-40", render: (p) => <ProgressBar value={p.progress} size="sm" showValue={false} label={`${p.progress}%`} className="min-w-28" /> },
    ...(renderActions ? [{ key: "actions", header: "Actions", className: "text-right", render: renderActions }] : []),
  ];

  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 xl:flex-row xl:items-center">
        <SearchBar value={query} onChange={setQuery} placeholder="Search by title, abstract or team" className="xl:flex-1" label="Search projects" />
        <div className="flex flex-wrap items-center gap-3">
        <div className="grid flex-1 grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:flex sm:flex-none">
          <FilterDropdown label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} className="sm:w-52" />
          <FilterDropdown label="Category" value={category} onChange={setCategory} options={CATEGORY_OPTIONS} className="sm:w-60" />
        </div>
        <Tabs
          layoutId={`view-${basePath}`}
          value={view}
          onChange={setView}
          tabs={[
            { value: "cards", label: <span className="sr-only sm:not-sr-only">Cards</span>, icon: <LayoutGrid className="h-4 w-4" aria-hidden="true" /> },
            { value: "table", label: <span className="sr-only sm:not-sr-only">Table</span>, icon: <List className="h-4 w-4" aria-hidden="true" /> },
          ]}
        />
        </div>
      </div>
      <p className="mb-4 text-xs text-mist" aria-live="polite">{filtered.length} of {projects.length} projects</p>
      {filtered.length === 0 ? (
        <EmptyState icon={FolderSearch} title="No projects match these filters" description="Try a different search term or reset the status and category filters." action={emptyAction} />
      ) : view === "cards" ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {pager.items.map((p) => (
              <ProjectCard key={p.id} project={p} href={`${basePath}/${p.id}`} />
            ))}
          </div>
          <Pagination page={pager.page} pageSize={pager.pageSize} total={pager.total} onPageChange={pager.setPage} />
        </>
      ) : (
        <div className="surface rounded-2xl p-5">
          <DataTable columns={columns} rows={filtered} caption="Projects" />
        </div>
      )}
    </div>
  );
}
