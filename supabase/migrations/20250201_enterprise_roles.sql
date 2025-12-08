-- Enterprise Roles and Organizations Migration
-- This migration adds organizations, user roles, and tiered plans to support enterprise features

-- 1. Create organizations table
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  description text,
  website_url text,
  logo_url text,
  plan_type text not null default 'free' check (plan_type in ('free', 'pro', 'enterprise')),
  plan_limits jsonb not null default '{
    "max_surveys": 10,
    "max_responses_per_survey": 100,
    "max_members": 3,
    "features": ["basic_analytics", "survey_sharing"]
  }'::jsonb,
  subscription_status text not null default 'active' check (subscription_status in ('active', 'canceled', 'past_due', 'trialing')),
  trial_ends_at timestamptz,
  billing_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Indexes for organizations
create index if not exists idx_organizations_slug on public.organizations(slug);
create index if not exists idx_organizations_plan_type on public.organizations(plan_type);
create index if not exists idx_organizations_created_at on public.organizations(created_at);

-- Updated trigger for organizations
drop trigger if exists trg_organizations_updated_at on public.organizations;
create trigger trg_organizations_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

-- 2. Create user_roles table for organization membership
create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'editor', 'viewer', 'member')),
  permissions jsonb not null default '{
    "survey_create": false,
    "survey_edit": false,
    "survey_delete": false,
    "survey_view": true,
    "org_invite_users": false,
    "org_manage_members": false,
    "org_manage_settings": false,
    "org_manage_billing": false
  }'::jsonb,
  invited_by uuid references auth.users(id),
  invited_at timestamptz,
  joined_at timestamptz not null default now(),
  status text not null default 'active' check (status in ('invited', 'active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, organization_id)
);

-- Indexes for user_roles
create index if not exists idx_user_roles_user_id on public.user_roles(user_id);
create index if not exists idx_user_roles_org_id on public.user_roles(organization_id);
create index if not exists idx_user_roles_role on public.user_roles(role);
create index if not exists idx_user_roles_status on public.user_roles(status);

-- Updated trigger for user_roles
drop trigger if exists trg_user_roles_updated_at on public.user_roles;
create trigger trg_user_roles_updated_at
  before update on public.user_roles
  for each row execute function public.set_updated_at();

-- 3. Create organization_invitations table
create table if not exists public.organization_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('owner', 'admin', 'editor', 'viewer', 'member')),
  invited_by uuid not null references auth.users(id),
  invitation_token text not null unique,
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid references auth.users(id),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'expired', 'revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(organization_id, email)
);

-- Indexes for invitations
create index if not exists idx_org_invitations_org_id on public.organization_invitations(organization_id);
create index if not exists idx_org_invitations_email on public.organization_invitations(email);
create index if not exists idx_org_invitations_token on public.organization_invitations(invitation_token);
create index if not exists idx_org_invitations_status on public.organization_invitations(status);
create index if not exists idx_org_invitations_expires_at on public.organization_invitations(expires_at);

-- Updated trigger for invitations
drop trigger if exists trg_organization_invitations_updated_at on public.organization_invitations;
create trigger trg_organization_invitations_updated_at
  before update on public.organization_invitations
  for each row execute function public.set_updated_at();

-- 4. Update surveys table to support organization ownership
alter table public.surveys 
  add column if not exists organization_id uuid references public.organizations(id) on delete set null,
  add column if not exists visibility text not null default 'private' check (visibility in ('private', 'organization', 'public'));

-- Index for organization surveys
create index if not exists idx_surveys_organization_id on public.surveys(organization_id);
create index if not exists idx_surveys_visibility on public.surveys(visibility);

-- 5. Create user profiles table for extended user info
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  first_name text,
  last_name text,
  avatar_url text,
  timezone text default 'UTC',
  preferences jsonb not null default '{
    "email_notifications": true,
    "theme": "light",
    "language": "en"
  }'::jsonb,
  onboarded_at timestamptz,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Updated trigger for profiles
drop trigger if exists trg_user_profiles_updated_at on public.user_profiles;
create trigger trg_user_profiles_updated_at
  before update on public.user_profiles
  for each row execute function public.set_updated_at();

-- 6. Enable RLS on all new tables
alter table public.organizations enable row level security;
alter table public.user_roles enable row level security;
alter table public.organization_invitations enable row level security;
alter table public.user_profiles enable row level security;

-- 7. RLS Policies for organizations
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
  for all using (
    exists (
      select 1 from public.user_roles ur 
      where ur.organization_id = id 
      and ur.user_id = auth.uid() 
      and ur.role in ('owner', 'admin')
      and ur.status = 'active'
    )
  )
  with check (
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

-- 8. RLS Policies for user_roles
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

-- Allow users to join organizations via invitations
drop policy if exists user_roles_join_invitation on public.user_roles;
create policy user_roles_join_invitation on public.user_roles
  for insert with check (user_id = auth.uid());

-- 9. RLS Policies for organization_invitations
drop policy if exists invitations_org_admin_manage on public.organization_invitations;
create policy invitations_org_admin_manage on public.organization_invitations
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

-- Allow users to view their own invitations by email
drop policy if exists invitations_view_own on public.organization_invitations;
create policy invitations_view_own on public.organization_invitations
  for select using (
    auth.jwt() ->> 'email' = email and status = 'pending'
  );

-- 10. RLS Policies for user_profiles
drop policy if exists profiles_users_crud on public.user_profiles;
create policy profiles_users_crud on public.user_profiles
  for all using (auth.uid() = id)
  with check (auth.uid() = id);

-- Organization members can view basic profiles of other members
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

-- 11. Update survey policies to respect organization membership
-- Organization members can view organization surveys
drop policy if exists surveys_org_member_read on public.surveys;
create policy surveys_org_member_read on public.surveys
  for select using (
    organization_id is not null and
    visibility in ('organization', 'public') and
    exists (
      select 1 from public.user_roles ur 
      where ur.organization_id = surveys.organization_id 
      and ur.user_id = auth.uid() 
      and ur.status = 'active'
    )
  );

-- Organization surveys can be managed by members with appropriate permissions
drop policy if exists surveys_org_member_write on public.surveys;
create policy surveys_org_member_write on public.surveys
  for all using (
    organization_id is not null and
    exists (
      select 1 from public.user_roles ur 
      where ur.organization_id = surveys.organization_id 
      and ur.user_id = auth.uid() 
      and ur.status = 'active'
      and (
        ur.role in ('owner', 'admin') or
        (ur.role in ('editor') and ur.permissions ->> 'survey_create' = 'true')
      )
    )
  )
  with check (
    organization_id is not null and
    exists (
      select 1 from public.user_roles ur 
      where ur.organization_id = surveys.organization_id 
      and ur.user_id = auth.uid() 
      and ur.status = 'active'
      and (
        ur.role in ('owner', 'admin') or
        (ur.role in ('editor') and ur.permissions ->> 'survey_create' = 'true')
      )
    )
  );

-- 12. Helpful views for organization management
create or replace view public.v_organization_members as
  select 
    o.id as organization_id,
    o.name as organization_name,
    o.plan_type,
    ur.id as user_role_id,
    ur.user_id,
    up.email,
    up.first_name,
    up.last_name,
    up.avatar_url,
    ur.role,
    ur.permissions,
    ur.status,
    ur.joined_at,
    ur.created_at
  from public.organizations o
  join public.user_roles ur on ur.organization_id = o.id
  left join public.user_profiles up on up.id = ur.user_id;

create or replace view public.v_user_organizations as
  select 
    ur.user_id,
    o.id as organization_id,
    o.name as organization_name,
    o.slug as organization_slug,
    o.plan_type,
    o.plan_limits,
    ur.role,
    ur.permissions,
    ur.status,
    ur.joined_at
  from public.user_roles ur
  join public.organizations o on o.id = ur.organization_id
  where ur.status = 'active';

-- 13. Functions for role-based permissions
create or replace function public.user_has_org_permission(
  organization_uuid uuid,
  permission_name text
) returns boolean
language plpgsql
security definer
as $$
begin
  return exists (
    select 1 from public.user_roles ur
    where ur.organization_id = organization_uuid
    and ur.user_id = auth.uid()
    and ur.status = 'active'
    and (
      ur.role in ('owner', 'admin') or
      (ur.permissions ->> permission_name)::boolean = true
    )
  );
end;
$$;

create or replace function public.get_user_org_role(
  organization_uuid uuid
) returns text
language plpgsql
security definer
as $$
declare
  user_role text;
begin
  select ur.role into user_role
  from public.user_roles ur
  where ur.organization_id = organization_uuid
  and ur.user_id = auth.uid()
  and ur.status = 'active';
  
  return coalesce(user_role, 'none');
end;
$$;

-- 14. Trigger to automatically create user profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.user_profiles (id, email, created_at, updated_at)
  values (new.id, new.email, now(), now())
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Create trigger for new user profile creation
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 15. Set default role permissions by role type
create or replace function public.get_default_permissions(role_name text)
returns jsonb
language plpgsql
as $$
begin
  return case role_name
    when 'owner' then '{
      "survey_create": true,
      "survey_edit": true,
      "survey_delete": true,
      "survey_view": true,
      "org_invite_users": true,
      "org_manage_members": true,
      "org_manage_settings": true,
      "org_manage_billing": true
    }'::jsonb
    when 'admin' then '{
      "survey_create": true,
      "survey_edit": true,
      "survey_delete": true,
      "survey_view": true,
      "org_invite_users": true,
      "org_manage_members": true,
      "org_manage_settings": true,
      "org_manage_billing": false
    }'::jsonb
    when 'editor' then '{
      "survey_create": true,
      "survey_edit": true,
      "survey_delete": false,
      "survey_view": true,
      "org_invite_users": false,
      "org_manage_members": false,
      "org_manage_settings": false,
      "org_manage_billing": false
    }'::jsonb
    when 'viewer' then '{
      "survey_create": false,
      "survey_edit": false,
      "survey_delete": false,
      "survey_view": true,
      "org_invite_users": false,
      "org_manage_members": false,
      "org_manage_settings": false,
      "org_manage_billing": false
    }'::jsonb
    else '{
      "survey_create": false,
      "survey_edit": false,
      "survey_delete": false,
      "survey_view": true,
      "org_invite_users": false,
      "org_manage_members": false,
      "org_manage_settings": false,
      "org_manage_billing": false
    }'::jsonb
  end;
end;
$$;

-- Grant necessary permissions to authenticated users
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;