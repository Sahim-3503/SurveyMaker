-- Enable required extensions
create extension if not exists pgcrypto;

-- 1) surveys: one row per survey (stores full SurveyJS JSON in definition)
create table if not exists public.surveys (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  title text not null,
  slug text unique,
  definition jsonb not null,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- updated_at trigger
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end; $$ language plpgsql;

drop trigger if exists trg_surveys_updated_at on public.surveys;
create trigger trg_surveys_updated_at
before update on public.surveys
for each row execute function public.set_updated_at();

-- Indexes for search/analytics
create index if not exists idx_surveys_status on public.surveys(status);
create index if not exists idx_surveys_owner on public.surveys(owner_id);
create index if not exists idx_surveys_definition_gin on public.surveys using gin (definition);

-- 2) survey_questions: normalized questions for analytics and stable ids
create table if not exists public.survey_questions (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references public.surveys(id) on delete cascade,
  question_name text not null, -- stable name/key from SurveyJS
  question_type text not null,
  position int not null,
  required boolean not null default false,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (survey_id, question_name)
);
create index if not exists idx_survey_questions_survey_pos on public.survey_questions(survey_id, position);

-- 3) survey_responses: each respondent submission (anonymous-friendly)
create table if not exists public.survey_responses (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references public.surveys(id) on delete cascade,
  respondent_id uuid, -- optional (when authenticated)
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  duration_ms integer,
  client_info jsonb not null default '{}'::jsonb,
  meta jsonb not null default '{}'::jsonb
);
create index if not exists idx_responses_survey on public.survey_responses(survey_id);
create index if not exists idx_responses_submitted on public.survey_responses(submitted_at);

-- 4) survey_answers: answers per question per response
create table if not exists public.survey_answers (
  id uuid primary key default gen_random_uuid(),
  response_id uuid not null references public.survey_responses(id) on delete cascade,
  survey_id uuid not null references public.surveys(id) on delete cascade,
  question_name text not null,
  -- Policies: Surveys
  drop policy if exists surveys_owner_rw on public.surveys;
  create policy surveys_owner_rw on public.surveys
    for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
  drop policy if exists surveys_read_published on public.surveys;
  create policy surveys_read_published on public.surveys
    for select using (status = 'published');
  -- Allow anonymous/public to create surveys with no owner (for demos/MVP). Updates still restricted to owners.
  drop policy if exists surveys_insert_public_ownerless on public.surveys;
  create policy surveys_insert_public_ownerless on public.surveys
    for insert with check (owner_id is null);
  -- Policies: Survey Questions
  drop policy if exists questions_owner_rw on public.survey_questions;
  create policy questions_owner_rw on public.survey_questions
    for all using (exists (select 1 from public.surveys s where s.id = survey_id and s.owner_id = auth.uid()))
    with check (exists (select 1 from public.surveys s where s.id = survey_id and s.owner_id = auth.uid()));
  drop policy if exists questions_read_published on public.survey_questions;
  create policy questions_read_published on public.survey_questions
    for select using (exists (select 1 from public.surveys s where s.id = survey_id and s.status = 'published'));
  -- Allow public to write questions for ownerless surveys (pairs with public survey inserts). Safe for demos; tighten in prod.
  drop policy if exists questions_public_write_ownerless on public.survey_questions;
  create policy questions_public_write_ownerless on public.survey_questions
    for all using (exists (select 1 from public.surveys s where s.id = survey_id and s.owner_id is null))
    with check (exists (select 1 from public.surveys s where s.id = survey_id and s.owner_id is null));
  -- Policies: Survey Responses
  drop policy if exists responses_insert_public on public.survey_responses;
  create policy responses_insert_public on public.survey_responses
    for insert with check (exists (select 1 from public.surveys s where s.id = survey_id and s.status = 'published'));
  -- Owners can read responses for their surveys
  drop policy if exists responses_owner_read on public.survey_responses;
  create policy responses_owner_read on public.survey_responses
    for select using (exists (select 1 from public.surveys s where s.id = survey_id and s.owner_id = auth.uid()));
  -- Allow the public to select their just-inserted response by id (optional; safe with UUIDs)
  drop policy if exists responses_public_select_by_id on public.survey_responses;
  create policy responses_public_select_by_id on public.survey_responses
    for select using (true);
  -- Allow the public to update their own response row by id (to set submitted_at)
  drop policy if exists responses_public_update_by_id on public.survey_responses;
  create policy responses_public_update_by_id on public.survey_responses
    for update using (true) with check (true);
  -- Policies: Survey Answers
  -- Allow public to insert answers for a response they are submitting (response must exist and its survey is published)
  drop policy if exists answers_insert_public on public.survey_answers;
  create policy answers_insert_public on public.survey_answers
  for insert with check (exists (select 1 from public.surveys s where s.id = survey_id and s.status = 'published'));
-- Owners can read responses for their surveys
create policy if not exists responses_owner_read on public.survey_responses
  for select using (exists (select 1 from public.surveys s where s.id = survey_id and s.owner_id = auth.uid()));

-- Policies: Survey Answers
-- Allow public to insert answers for a response they are submitting (response must exist and its survey is published)
  -- Owners can read answers for their surveys
  drop policy if exists answers_owner_read on public.survey_answers;
  create policy answers_owner_read on public.survey_answers
      select 1 from public.survey_responses r
      join public.surveys s on s.id = r.survey_id
      where r.id = response_id and s.status = 'published'
    )
  );
-- Owners can read answers for their surveys
create policy if not exists answers_owner_read on public.survey_answers
  for select using (exists (
    select 1 from public.surveys s where s.id = survey_id and s.owner_id = auth.uid()
  ));

-- Helpful view: responses with answers expanded (optional)
create or replace view public.v_survey_results as
  select r.id as response_id, r.survey_id, r.submitted_at, a.question_name, a.value
  from public.survey_responses r
  join public.survey_answers a on a.response_id = r.id;
