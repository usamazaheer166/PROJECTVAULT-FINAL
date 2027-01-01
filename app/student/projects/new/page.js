"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { toast } from "sonner";
import { AnalyticsCard, PageHeader } from "@/components/dashboard/Widgets";
import { FormField } from "@/components/ui/FormField";
import { FileUpload } from "@/components/ui/FileUpload";
import { Button } from "@/components/ui/Button";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { PROJECT_CATEGORIES } from "@/lib/ui-constants";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";
import { fieldErrors, uploadFiles } from "@/lib/api-client/uploads";
import { useRouter } from "next/navigation";

const EMPTY = { title: "", abstract: "", description: "", category: "", teamId: "" };

/**
 * Proposal form. Real flow: POST /api/projects (draft) -> upload the proposal file to the private bucket -> optionally
 * POST /api/projects/:id/submit. The draft is kept on retry so a failed upload never creates a duplicate project.
 */
export default function NewProposal() {
  const { getCurrentUser, getTeams, refresh } = useData();
  const router = useRouter();
  const me = getCurrentUser();
  const myTeams = getTeams().filter((t) => t.memberIds.includes(me.id));
  const leaderTeams = myTeams.filter((t) => t.leaderId === me.id);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(null); // { id, uploaded } once the draft row exists
  const [values, setValues] = useState({ ...EMPTY, teamId: leaderTeams[0]?.id || myTeams[0]?.id || "" });
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [confirm, setConfirm] = useState(false);

  const onChange = (e) => {
    const { name, value } = e.target;
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((er) => ({ ...er, [name]: undefined }));
  };

  const validate = () => {
    const e = {};
    if (values.title.trim().length < 10) e.title = "Use a descriptive title (at least 10 characters).";
    if (values.abstract.trim().length < 50) e.abstract = "The abstract should be at least 50 characters.";
    if (values.abstract.length > 600) e.abstract = "Keep the abstract under 600 characters.";
    if (values.description.trim().length < 80) e.description = "Describe the scope and approach (at least 80 characters).";
    if (!values.category) e.category = "Choose a category.";
    if (!values.teamId) e.teamId = "Choose the team submitting this proposal.";
    if (!files.length) e.file = "Attach your proposal document.";
    setErrors(e);
    if (Object.keys(e).length) toast.error("Please fix the highlighted fields.");
    return Object.keys(e).length === 0;
  };

  const save = async (andSubmit) => {
    setBusy(true);
    try {
      let id = draft?.id; let uploaded = draft?.uploaded || false;
      if (!id) {
        try {
          const { data } = await api.post("/projects", { title: values.title.trim(), abstract: values.abstract.trim(), description: values.description.trim(), category: values.category, teamId: values.teamId });
          id = data.id; setDraft({ id, uploaded: false });
        } catch (error) {
          setErrors((er) => ({ ...er, ...fieldErrors(error) }));
          const rawMsg = error?.message || "";
          if (error?.status === 403 || rawMsg.includes("active member of the team")) {
            toast.error("Session or permission mismatch: please sign in as this team's student leader (use a separate Incognito window when testing multiple roles) and reload.");
          } else {
            toast.error(rawMsg || "The proposal could not be saved");
          }
          return;
        }
      }
      if (!uploaded) {
        const { failed } = await uploadFiles({ files, projectId: id, categoryFor: () => "proposal" });
        if (failed.length) {
          toast.error(`The proposal file didn't upload: ${failed[0].error?.message || "upload error"}. Your draft is saved; try again.`);
          await refresh();
          return;
        }
        uploaded = true; setDraft({ id, uploaded: true });
      }
      if (andSubmit) {
        try { await api.post(`/projects/${id}/submit`); } catch (error) {
          toast.error(error.message || "The proposal was saved as a draft but could not be submitted");
          await refresh();
          return;
        }
      }
      toast.success(andSubmit ? "Proposal submitted for review." : "Draft saved.");
      await refresh();
      router.push(`/student/projects/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const run = (andSubmit) => { if (validate()) { if (andSubmit) setConfirm(true); else save(false); } };

  return (
    <>
      <PageHeader title="New project proposal" description="Your proposal goes to the FYP office first, then to an assigned supervisor." />
      <form noValidate onSubmit={(e) => { e.preventDefault(); run(true); }} className="grid gap-6 xl:grid-cols-[1.5fr_minmax(0,1fr)]">
        <AnalyticsCard title="Proposal details">
          <div className="space-y-4">
            <FormField label="Project title" name="title" value={values.title} onChange={onChange} error={errors.title} required />
            <FormField as="textarea" label="Abstract" name="abstract" rows={4} value={values.abstract} onChange={onChange} error={errors.abstract} hint={`${values.abstract.length}/600 characters`} required />
            <FormField as="textarea" label="Description" name="description" rows={6} value={values.description} onChange={onChange} error={errors.description} hint="Problem, objectives, scope and proposed approach." required />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField as="select" label="Category" name="category" value={values.category} onChange={onChange} error={errors.category} required>
                <option value="" className="bg-panel">Select category</option>
                {PROJECT_CATEGORIES.map((c) => <option key={c} value={c} className="bg-panel">{c}</option>)}
              </FormField>
              <FormField as="select" label="Team" name="teamId" hint={!myTeams.length ? "Create a team first (Team page)." : !leaderTeams.length ? "Only the team leader can submit a proposal on behalf of the team." : undefined} value={values.teamId} onChange={onChange} error={errors.teamId} required>
                <option value="" className="bg-panel">Select team</option>
                {myTeams.map((t) => <option key={t.id} value={t.id} className="bg-panel">{t.name}</option>)}
              </FormField>
            </div>
          </div>
        </AnalyticsCard>
        <div className="space-y-6">
          <AnalyticsCard title="Proposal document">
            <FileUpload label="Proposal (PDF or Word)" accept=".pdf,.doc,.docx" maxSizeMB={10} files={files} onChange={(f) => { setFiles(f); setErrors((er) => ({ ...er, file: undefined })); }} error={errors.file} />
          </AnalyticsCard>
          <div className="flex gap-3 rounded-2xl border border-glow/25 bg-electric/10 p-4 text-sm text-mist">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-glow" aria-hidden="true" />
            Your proposal file is stored privately and visible only to your team, your supervisor and the FYP office.
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="lg" className="flex-1" disabled={busy}>{busy ? "Working…" : "Submit proposal"}</Button>
            <Button type="button" size="lg" variant="secondary" disabled={busy} onClick={() => run(false)}>Save draft</Button>
          </div>
        </div>
      </form>
      <ConfirmationDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Submit this proposal?"
        description={`"${values.title}" will be sent to the FYP office for review. You can't edit it while it's under review.`}
        confirmLabel="Submit proposal"
        onConfirm={() => { setConfirm(false); save(true); }}
      />
    </>
  );
}
