-- Create profiles table for user metadata (username, etc.)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  email text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Add updated_at trigger for profiles
drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Enable RLS on profiles
alter table public.profiles enable row level security;

-- Policies: Users can read their own profile
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select using (auth.uid() = id);

-- Policies: Users can update their own profile
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Policies: Users can insert their own profile (after signup)
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert with check (auth.uid() = id);

-- Add index on username for fast lookups
create index if not exists idx_profiles_username on public.profiles(username);

-- Add index on email for lookups
create index if not exists idx_profiles_email on public.profiles(email);

-- Add index on phone for lookups
create index if not exists idx_profiles_phone on public.profiles(phone);
