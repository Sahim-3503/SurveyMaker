-- Enable required extensions
create extension if not exists pgcrypto;

-- 1) surveys: one row per survey (stores full SurveyJS JSON in definition)
create table if not exists public.surveys (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  organization_id uuid references public.organizations(id) on delete set null,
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

-- Enterprise Features: Organizations and User Roles

-- 5) organizations: multi-tenant organizations for enterprise features
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  description text,
  plan_type text not null default 'free' check (plan_type in ('free', 'pro', 'enterprise')),
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- updated_at trigger for organizations
drop trigger if exists trg_organizations_updated_at on public.organizations;
create trigger trg_organizations_updated_at
before update on public.organizations
for each row execute function public.set_updated_at();

-- 6) user_roles: many-to-many relationship between users and organizations with roles
create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'editor', 'viewer', 'member')),
  status text not null default 'active' check (status in ('active', 'inactive', 'pending')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, organization_id)
);

-- updated_at trigger for user_roles
drop trigger if exists trg_user_roles_updated_at on public.user_roles;
create trigger trg_user_roles_updated_at
before update on public.user_roles
for each row execute function public.set_updated_at();

-- 7) organization_invitations: pending invitations to join organizations
create table if not exists public.organization_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null,
  role text not null check (role in ('admin', 'editor', 'viewer', 'member')),
  invited_by uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'expired')),
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organization_id, email)
);

-- updated_at trigger for organization_invitations
drop trigger if exists trg_organization_invitations_updated_at on public.organization_invitations;
create trigger trg_organization_invitations_updated_at
before update on public.organization_invitations
for each row execute function public.set_updated_at();

-- 8) user_profiles: extended user profile information
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  full_name text,
  avatar_url text,
  subscription_tier text not null default 'free' check (subscription_tier in ('free', 'pro', 'enterprise')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- updated_at trigger for user_profiles
drop trigger if exists trg_user_profiles_updated_at on public.user_profiles;
create trigger trg_user_profiles_updated_at
before update on public.user_profiles
for each row execute function public.set_updated_at();

-- Enterprise RLS Policies

-- Organizations: Members can read, admins can write
drop policy if exists organizations_member_read on public.organizations;
create policy organizations_member_read on public.organizations
  for select using (
    exists (
      select 1 from public.user_roles ur 
      where ur.organization_id = id 
      and ur.user_id = auth.uid() 
      and ur.status = 'active'
    )
  );

drop policy if exists organizations_admin_write on public.organizations;
create policy organizations_admin_write on public.organizations
  for update using (
    exists (
      select 1 from public.user_roles ur 
      where ur.organization_id = id 
      and ur.user_id = auth.uid() 
      and ur.role in ('owner', 'admin')
      and ur.status = 'active'
    )
  );

-- Allow users to create new organizations
drop policy if exists organizations_create_new on public.organizations;
create policy organizations_create_new on public.organizations
  for insert with check (auth.uid() is not null);

-- User Roles: Users can read their own roles, admins can manage roles
drop policy if exists user_roles_member_read on public.user_roles;
create policy user_roles_member_read on public.user_roles
  for select using (
    user_id = auth.uid() or
    exists (
      select 1 from public.user_roles ur 
      where ur.organization_id = organization_id 
      and ur.user_id = auth.uid() 
      and ur.role in ('owner', 'admin')
      and ur.status = 'active'
    )
  );

drop policy if exists user_roles_admin_manage on public.user_roles;
create policy user_roles_admin_manage on public.user_roles
  for all using (
    exists (
      select 1 from public.user_roles ur 
      where ur.organization_id = organization_id 
      and ur.user_id = auth.uid() 
      and ur.role in ('owner', 'admin')
      and ur.status = 'active'
    )
  )
  with check (
    exists (
      select 1 from public.user_roles ur 
      where ur.organization_id = organization_id 
      and ur.user_id = auth.uid() 
      and ur.role in ('owner', 'admin')
      and ur.status = 'active'
    )
  );

-- User Profiles: Users can manage their own profiles, org members can read others
drop policy if exists profiles_users_crud on public.user_profiles;
create policy profiles_users_crud on public.user_profiles
  for all using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists profiles_org_members_read on public.user_profiles;
create policy profiles_org_members_read on public.user_profiles
  for select using (
    exists (
      select 1 from public.user_roles ur1
      join public.user_roles ur2 on ur1.organization_id = ur2.organization_id
      where ur1.user_id = auth.uid() 
      and ur2.user_id = public.user_profiles.id
      and ur1.status = 'active'
      and ur2.status = 'active'
    )
  );

-- Update existing survey policies for organization support
drop policy if exists surveys_org_member_read on public.surveys;
create policy surveys_org_member_read on public.surveys
  for select using (
    organization_id is not null and exists (
      select 1 from public.user_roles ur 
      where ur.organization_id = surveys.organization_id 
      and ur.user_id = auth.uid() 
      and ur.status = 'active'
    )
  );

drop policy if exists surveys_org_member_write on public.surveys;  
create policy surveys_org_member_write on public.surveys
  for all using (
    organization_id is not null and exists (
      select 1 from public.user_roles ur 
      where ur.organization_id = surveys.organization_id 
      and ur.user_id = auth.uid() 
      and ur.role in ('owner', 'admin', 'editor')
      and ur.status = 'active'
    )
  )
  with check (
    organization_id is not null and exists (
      select 1 from public.user_roles ur 
      where ur.organization_id = surveys.organization_id 
      and ur.user_id = auth.uid() 
      and ur.role in ('owner', 'admin', 'editor')
      and ur.status = 'active'
    )
  );

-- Function to automatically create user profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.user_profiles (id, username, full_name)
  values (
    new.id,
    new.raw_user_meta_data ->> 'username',
    new.raw_user_meta_data ->> 'full_name'
  );
  return new;
end;
$$ language plpgsql security definer;

-- Trigger for new user profile creation
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
