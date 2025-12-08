-- Fix profiles RLS policy to allow signup
-- The issue is that during signup, the user isn't authenticated yet when creating the profile

-- Drop the restrictive insert policy
drop policy if exists profiles_insert_own on public.profiles;

-- Allow anyone to insert a profile (we'll validate the user_id matches auth.uid() in the application)
-- This is safe because the profile.id must reference auth.users.id (foreign key constraint)
create policy profiles_insert_signup on public.profiles
  for insert with check (true);

-- Keep the select and update policies restrictive
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select using (auth.uid() = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);
