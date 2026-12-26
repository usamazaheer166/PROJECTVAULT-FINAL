-- =============================================================================
-- 008  proposal_reviews  (append-only decision history)
-- =============================================================================
create table public.proposal_reviews (
  id               uuid        primary key default gen_random_uuid(),
  project_id       uuid        not null references public.projects (id) on delete restrict,
  revision_number  integer     not null,
  reviewer_id      uuid        not null references public.profiles (id) on delete restrict,
  review_status    text        not null,
  comments         text,
  reviewed_at      timestamptz not null default now(),
  created_at       timestamptz not null default now(),

  constraint proposal_reviews_status_check
    check (review_status in ('under_review', 'approved', 'rejected', 'revision_requested')),
  -- Rejections and revision requests must explain why.
  constraint proposal_reviews_reason_required
    check (review_status in ('under_review', 'approved') or length(btrim(coalesce(comments, ''))) > 0),
  constraint proposal_reviews_comments_length check (comments is null or length(comments) <= 10000),
  constraint proposal_reviews_revision_fkey
    foreign key (project_id, revision_number)
    references public.proposal_revisions (project_id, revision_number) on delete restrict
);

comment on table public.proposal_reviews is
  'Every proposal review decision, tied to the exact proposal revision reviewed. Append-only.';
