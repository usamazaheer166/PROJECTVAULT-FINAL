-- =============================================================================
-- 042  ProjectVault AI Assistant (Gemini Chatbot Conversations & Messages)
-- =============================================================================
-- Additive, non-destructive migration. Stores private per-user AI chat
-- conversations and message history with strict Row Level Security so users
-- can only access, rename, clear, or delete their own conversations.

-- 1. AI Conversations (owned strictly by a single authenticated profile)
create table if not exists public.ai_conversations (
  id              uuid        primary key default gen_random_uuid(),
  user_id         uuid        not null references public.profiles (id) on delete cascade,
  title           text        not null default 'New conversation',
  role_context    text        not null default 'user',
  message_count   integer     not null default 0,
  last_message_at timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint ai_conversations_title_check   check (length(btrim(title)) between 1 and 120),
  constraint ai_conversations_role_check    check (role_context in ('admin', 'worker', 'user', 'hod', 'coordinator', 'examiner')),
  constraint ai_conversations_count_check   check (message_count >= 0)
);

create index if not exists ai_conversations_user_recent_idx
  on public.ai_conversations (user_id, last_message_at desc);

-- 2. AI Messages (user & assistant turns within a conversation)
create table if not exists public.ai_messages (
  id              uuid        primary key default gen_random_uuid(),
  conversation_id uuid        not null references public.ai_conversations (id) on delete cascade,
  user_id         uuid        not null references public.profiles (id) on delete cascade,
  role            text        not null,
  content         text        not null,
  metadata        jsonb       not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),

  constraint ai_messages_role_check    check (role in ('user', 'assistant')),
  constraint ai_messages_content_check check (length(btrim(content)) between 1 and 20000)
);

create index if not exists ai_messages_conv_created_idx
  on public.ai_messages (conversation_id, created_at asc);
create index if not exists ai_messages_user_idx
  on public.ai_messages (user_id);

-- 3. updated_at Trigger on ai_conversations
drop trigger if exists set_updated_at on public.ai_conversations;
create trigger set_updated_at
  before update on public.ai_conversations
  for each row execute function private.set_updated_at();

-- 4. Enable Row Level Security
alter table public.ai_conversations enable row level security;
alter table public.ai_messages      enable row level security;

-- 5. Least-Privilege GRANTs (zero privileges for public / anon)
revoke all on public.ai_conversations, public.ai_messages from public, anon;

grant select, insert, update, delete on public.ai_conversations to authenticated;
grant select, insert, delete         on public.ai_messages      to authenticated;

-- 6. Strict Per-User RLS Policies (each user sees & mutates ONLY their own chats)
drop policy if exists ai_conversations_select on public.ai_conversations;
create policy ai_conversations_select on public.ai_conversations for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists ai_conversations_insert on public.ai_conversations;
create policy ai_conversations_insert on public.ai_conversations for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists ai_conversations_update on public.ai_conversations;
create policy ai_conversations_update on public.ai_conversations for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists ai_conversations_delete on public.ai_conversations;
create policy ai_conversations_delete on public.ai_conversations for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists ai_messages_select on public.ai_messages;
create policy ai_messages_select on public.ai_messages for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.ai_conversations c
      where c.id = conversation_id and c.user_id = (select auth.uid())
    )
  );

drop policy if exists ai_messages_insert on public.ai_messages;
create policy ai_messages_insert on public.ai_messages for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.ai_conversations c
      where c.id = conversation_id and c.user_id = (select auth.uid())
    )
  );

drop policy if exists ai_messages_delete on public.ai_messages;
create policy ai_messages_delete on public.ai_messages for delete to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.ai_conversations c
      where c.id = conversation_id and c.user_id = (select auth.uid())
    )
  );
